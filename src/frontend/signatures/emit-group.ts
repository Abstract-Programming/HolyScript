import { primitiveKindToResoledType, resolvedArrow, resolvedGeneric, resolvedAsyncIterable, resolvedAwaited, resolvedIntersection, resolvedIterable, resolvedPromise, ResolvedType, resolvedTypesEqual, resolvedUnion, resolvedUnknown } from '../../resolved-types.ts'
import { Atom, isPrimitiveAtom, primitiveAtom, primitiveAtomKind, variableAtom, variableAtomId } from '../../atoms.ts'
import { applicationArgPolarity, FunctionPart, mergeTypeGroups, TypeGroup, variablesTypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { flipPolarity, isPositivePolarity, negativePolarity, Polarity, positivePolarity } from '../../polarities.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as A from '@awerlogus/data-types/lib/array.js'
import * as S from '@awerlogus/data-types/lib/set.js'
import type { ShapeBounds } from './shape-bounds.ts'
import { collectVars, type Root } from './roots.ts'
import { ApplicableType } from '../../types.ts'

// MODULE Emit group

// SECTION Types

export type EmitState = {
  bounds: ReadonlyMap<number, ReadonlyArray<Atom>>
  generics: Map<number, ResolvedType>
  /** `let`-соединение → переменные его источников: сама переменная нигде не объявлена, ссылка на неё — это объединение источников */
  joins: ReadonlyMap<number, ReadonlySet<number>>
  owners: Map<number, Root>
  root: Root
  /** все корни программы: полученное снаружи включает входы вложенных стрелок */
  roots: ReadonlyArray<Root>
  shapes: ShapeBounds
}

/** Вариант параметра перегрузки: какая группа переменных идёт в параметр (`vars` — какие именно переменные, если выбор не весь параметр) и вызов ли это самого значения. */
type ParamChoice = { group: TypeGroup, self: boolean, vars?: ReadonlySet<number> }

// SECTION Library

/**
 * Переменные, которые корень получает снаружи (негативные вхождения его сигнатуры и сигнатур вложенных стрелок): у них есть свой источник, не связанный с потоком слота.
 * Вложенная стрелка — часть сигнатуры внешней независимо от того, лежит ли она в `typeGroup` корня (каррированная функция) или в своём корне (окружение).
 */
const collectReceivedVars = (root: Root, roots: ReadonlyArray<Root>): ReadonlySet<number> => {
  const received = new Set<number>()

  for (const other of roots.filter((candidate) => candidate === root || candidate.depth > root.depth)) {
    walkTypeGroup(other.typeGroup, other.polarity, (group, polarity) => {
      if (!isPositivePolarity(polarity)) {
        for (const id of group.variables) {
          received.add(id)
        }
      }
    })
  }

  return received
}

/**
 * Собственная форма источника при слотах-связках: параметры и результат его вызовов (`c(e)`, `c(f)`) питают приёмников — теперь у них свои экземпляры формы.
 * В собственной форме остаются только переменные с реальным источником (значения, которые корень получает снаружи); результат вызова никем не используется.
 */
const ownShape = (state: EmitState, func: FunctionPart): FunctionPart => {
  const receivedByOwner = new Map<Root, ReadonlySet<number>>()

  const isReceived = (id: number) => {
    const owner = state.owners.get(id)

    if (owner === undefined) {
      return true
    }

    const received = receivedByOwner.get(owner) ?? collectReceivedVars(owner, state.roots)

    receivedByOwner.set(owner, received)

    return received.has(id)
  }

  // результат вызова может питать место другого значения (`g(b(h))`): тогда переменная места встречается в сигнатуре владельца и результат формы её сохраняет
  const mentionedByOwner = (id: number) => {
    const owner = state.owners.get(id)
    let found = false

    if (owner !== undefined) {
      walkTypeGroup(owner.typeGroup, owner.polarity, (group) => void (found ||= group.variables.has(id)))
    }

    return found
  }

  const trim = (part: FunctionPart): FunctionPart => ({
    params: part.params.map((param) => ({ ...param, variables: new Set(Array.from(param.variables).filter(isReceived)) })),
    result: { ...part.result, variables: new Set(Array.from(part.result.variables).filter((id) => isReceived(id) || mentionedByOwner(id))) },
  })

  return { ...trim(func), ...(func.calls === undefined ? {} : { calls: func.calls.map(trim) }) }
}

/**
 * Форма-граница слота, подставленная в тип провайдера (`d: ((p0: $9) => …)` при `$9 ≥ b`, где `b: (p0: $3 | $5) => $4`): параметры формы — то, что провайдер подаёт нашему
 * колбэку. В них остаются только переменные, которых питает сам слот (свободные, без собственного источника у корня). Остальные (`$3` — это `c`) приходят из других мест
 * и объединяются с потоком провайдера лишь в параметре `b`, который объявлен глубже: ему они нужны, провайдеру нет.
 */
const feedOnlyShape = (shape: TypeGroup, received: ReadonlySet<number>): TypeGroup => O.isNone(shape.function)
  ? shape
  : {
    ...shape,
    function: {
      result: shape.function.result,
      params: shape.function.params.map((param) => {
        const free = Array.from(param.variables).filter((id) => !received.has(id))

        return free.length > 0 && free.length < param.variables.size ? { ...param, variables: new Set(free) } : param
      }),
    },
  }

/** `from` — переменная, чья это граница: источник соединения, ограниченный самим соединением, ссылается на него как на приёмник (`$1 extends $2`), а не на его раскрытие */
const emitAtom = (state: EmitState, atom: Atom, from?: number): ResolvedType => isPrimitiveAtom(atom)
  ? primitiveKindToResoledType(primitiveAtomKind(atom))
  : emitVar(state, variableAtomId(atom), from !== undefined && state.joins.get(variableAtomId(atom))?.has(from) ? positivePolarity : negativePolarity)

/** Переменная-соединение (`let`) нигде не объявлена: ссылка на неё — это объединение её источников. */
const emitVar = (state: EmitState, id: number, polarity: Polarity = negativePolarity): ResolvedType => {
  // в положительной группе соединение — приёмник (параметр вызова, куда течёт `let`), он объявляется как есть; в отрицательной группе и в границах — тип самого `let`
  const sources = isPositivePolarity(polarity) ? undefined : state.joins.get(id)

  if (sources !== undefined) {
    // что требуется от самого соединения (форма, границы), остаётся его верхней границей
    const required = resolvedIntersection([
      ...(state.bounds.get(id) ?? []).map((atom) => emitAtom(state, atom)),
      ...(state.shapes.bounds.get(id) ?? []).map((shape) => emitGroup(state, shape, negativePolarity, true)),
    ])

    return resolvedIntersection([resolvedUnion(Array.from(sources, (source) => emitVar(state, source))), required])
  }

  const instance = state.shapes.decoupled.get(id)

  if (instance !== undefined) {
    return emitGroup(state, instance, negativePolarity, true)
  }

  // переменная экземпляра формы объявляется корнем своего слота, остальные корни лишь ссылаются на неё
  const slot = state.shapes.freshOwners.get(id)

  if (slot !== undefined) {
    if (state.owners.get(slot) === state.root && !state.generics.has(id)) {
      state.generics.set(id, resolvedUnknown)
    }

    return resolvedGeneric(id)
  }

  const shapeBounds = state.shapes.bounds.get(id) ?? []
  const idBounds = state.bounds.get(id) ?? []

  if (state.shapes.inlined.has(id) && idBounds.length === 0) {
    // слот, объявленный этим корнем, стоит в его собственной сигнатуре: форма подставляется в тип провайдера
    const received = state.owners.get(id) === state.root ? collectReceivedVars(state.root, state.roots) : new Set<number>()

    return resolvedIntersection(shapeBounds.map((shape) => emitGroup(state, received.size > 0 ? feedOnlyShape(shape, received) : shape, negativePolarity, true)))
  }

  // объявляем только то, что принадлежит этой стрелке; иначе это ссылка на generic внешней стрелки
  if (state.owners.get(id) === state.root && !state.generics.has(id)) {
    state.generics.set(id, resolvedUnknown)

    state.generics.set(id, resolvedIntersection([
      ...idBounds.map((atom) => emitAtom(state, atom, id)),
      ...shapeBounds.map((shape) => emitGroup(state, shape, negativePolarity, true)),
    ]))
  }

  return resolvedGeneric(id)
}

/**
 * Параметр-union, где вместе стоят generic'и этой стрелки (выводятся из аргумента) и всё остальное (уже зафиксировано внешним вызовом),
 * TS при выводе сокращает на совпавших членах: `(p0: $1 | $3)` при `$1 = string` даёт `$3` только остаток аргумента.
 * Поэтому такой параметр разделяем на две части и пишем функцию пересечением стрелок: `(A | B) => R` ≡ `(A) => R & (B) => R`.
 */
const planParam = (state: EmitState, param: TypeGroup, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<ParamChoice> => {
  // экземпляр формы слота-связки — вызов со своим слотом: всегда своя перегрузка, остальное планируется как обычно
  const instances = Array.from(param.variables).filter((id) => state.shapes.decoupled.has(id))

  if (isPositivePolarity(polarity) && instances.length > 0) {
    const others = { ...param, variables: new Set(Array.from(param.variables).filter((id) => !instances.includes(id))) }
    const hasOthers = others.variables.size > 0 || others.primitives.size > 0 || O.isSome(others.function) || others.applications.size > 0
    const base = hasOthers ? planParam(state, others, polarity, naked) : []

    return [
      ...base.filter(({ self }) => !self),
      ...instances.map((id) => ({ group: variablesTypeGroup(new Set([id])), self: false, vars: new Set([id]) })),
      ...base.filter(({ self }) => self),
    ]
  }

  // источник с формой — отдельный источник: свой слот-перегрузка плюс требование «параметр — функция такой структуры»; остальные источники планируются как обычно
  const demands = Array.from(param.variables).filter((id) => state.shapes.demanded.has(id))

  if (isPositivePolarity(polarity) && demands.length > 0) {
    const others = { ...param, variables: new Set(Array.from(param.variables).filter((id) => !demands.includes(id))) }
    const hasOthers = others.variables.size > 0 || others.primitives.size > 0 || O.isSome(others.function) || others.applications.size > 0
    // остальные источники обслуживают только свои вызовы: результат перегрузки — результаты этих вызовов
    const base = hasOthers ? planParam(state, others, polarity, naked).map((choice) => ({ ...choice, vars: choice.vars ?? others.variables })) : []

    return [
      ...base.filter(({ self }) => !self),
      ...demands.flatMap((id) => [
        { group: variablesTypeGroup(new Set([id])), self: false, vars: new Set([id]) },
        { group: state.shapes.demanded.get(id) as TypeGroup, self: false, vars: new Set([id]) },
      ]),
      ...base.filter(({ self }) => self),
    ]
  }

  // глобалы окружения инстанцируются одним вызовом; переменная, стоящая в той же группе сама по себе (`$4 & (p0: $4 | ..)`), выводится из всего аргумента
  const isOwn = (id: number) => {
    const owner = state.owners.get(id)

    return O.isSome(owner) && (owner === state.root)
  }

  // каждый вызов значения со своим слотом или с самим значением (`c(c)`, `c(d)`) — своя перегрузка; остальное (внешние generic'и) вызовы одинаково зафиксированы и собираются в одну
  const [own, rest] = A.separate(Array.from(param.variables), (id) => (isOwn(id) || naked.has(id)) && !state.shapes.inlined.has(id))

  // `$1 | Promise<$1>`: TS сначала сопоставляет промис с `Promise<$1>`, остаток достаётся самой переменной, поэтому разделение не нужно.
  // Переменная, заменённая своей формой-промисом, в группе тоже выглядит как `Promise<$1>`.
  const inlinedRest = rest.filter(S.hasCR(state.shapes.inlined))
  const shapes = inlinedRest.flatMap((id) => state.shapes.bounds.get(id) ?? [])
  const apps = [param.applications, ...shapes.map((shape) => shape.applications)]

  const appVars = new Set<number>()

  for (const applications of apps) {
    for (const args of applications.values()) {
      for (const arg of args) {
        collectVars(arg, appVars)
      }
    }
  }

  const selfPromise = rest.length === inlinedRest.length
    && param.primitives.size === 0
    && O.isNone(param.function)
    && shapes.every((shape) => O.isNone(shape.function))
    && own.every((S.hasCR(appVars)))

  const hasRest = rest.length > 0 || param.primitives.size > 0 || O.isSome(param.function) || param.applications.size > 0

  if (!isPositivePolarity(polarity) || own.length === 0 || selfPromise || (!hasRest && (own.length === 1 || !own.some((id) => naked.has(id))))) {
    return [{ group: param, self: own.some((id) => naked.has(id)) }]
  }

  // перегрузка вызова самого значения идёт последней
  return [
    ...own.filter((id) => !naked.has(id)).map((id) => ({ group: variablesTypeGroup(new Set([id])), self: false, vars: new Set([id]) })),
    ...(hasRest ? [{ group: { ...param, variables: new Set(rest) }, self: false, vars: new Set(rest) }] : []),
    ...own.filter((id) => naked.has(id)).map((id) => ({ group: variablesTypeGroup(new Set([id])), self: true, vars: new Set([id]) })),
  ]
}

/** Одна перегрузка функции-входа: выбор для каждого параметра и группа результата. */
type Overload = { params: ReadonlyArray<ParamChoice>, result: TypeGroup }

/**
 * План перегрузок функции: решение без печати типов.
 * Из перекрёстного произведения выборов параметров остаются только сочетания, которые действительно были вызовом (`FunctionPart.calls`),
 * результат сочетания — объединение результатов согласованных с ним вызовов. Перегрузки вызова самого значения идут последними.
 */
const planArrows = (state: EmitState, f: FunctionPart, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<Overload> => {
  // в негативной группе функция — вход, её параметры позитивны: их union'ы и надо раскладывать
  const options = f.params.map((param): ReadonlyArray<ParamChoice> => isPositivePolarity(polarity) ? [{ group: param, self: true }] : planParam(state, param, flipPolarity(polarity), naked))

  const allCombinations = options.reduce<ReadonlyArray<ReadonlyArray<ParamChoice>>>((acc, choices) => acc.flatMap((prefix) => choices.map((choice) => [...prefix, choice])), [[]])

  // функция без записанных вызовов — единственный вызов самой себя
  const calls = f.calls ?? [f]

  // вызовы, согласованные со всеми одиночными выборами сочетания; объединённые выборы (`$1 | $2`) должны покрываться вызовами из этого множества
  const hasAny = (call: FunctionPart, i: number, vars: ReadonlySet<number>) => Array.from(vars).some((id) => call.params[i]?.variables.has(id) ?? false)

  // объединённый выбор обслуживает вызовы, где есть хоть одна из его переменных (если вызовы их не знают — любые)
  const consistentCalls = (combo: ReadonlyArray<ParamChoice>) => calls.filter((call) => combo.every((choice, i) => {
    if (choice.vars === undefined) {
      return true
    }

    if (choice.vars.size === 1) {
      return hasAny(call, i, choice.vars)
    }

    return hasAny(call, i, choice.vars) || !calls.some((other) => hasAny(other, i, choice.vars as ReadonlySet<number>))
  }))

  const matches = (combo: ReadonlyArray<ParamChoice>) => {
    const pool = consistentCalls(combo)

    return pool.length > 0 && combo.every((choice, i) => choice.vars === undefined || Array.from(choice.vars).every((id) => pool.some((call) => call.params[i]?.variables.has(id) ?? false)))
  }

  const filtered = allCombinations.filter(matches)

  return (filtered.length > 0 ? filtered : allCombinations)
    .toSorted((x, y) => Number(x.some(({ self }) => self)) - Number(y.some(({ self }) => self)))
    .map((params) => ({ params, result: filtered.length > 0 ? consistentCalls(params).map((call) => call.result).reduce((a, b) => mergeTypeGroups(a, b, polarity)) : f.result }))
}

const emitArrows = (state: EmitState, f: FunctionPart, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<ResolvedType> => planArrows(state, f, polarity, naked)
  .map(({ params, result }) => resolvedArrow(params.map(({ group }) => emitGroup(state, group, flipPolarity(polarity))), emitGroup(state, result, polarity)))

/** Как собрать итоговый тип из применения конструктора. */
const appResolvers: Record<ApplicableType['kind'], (args: ReadonlyArray<ResolvedType>) => ResolvedType> = {
  'async-iterable': (args) => resolvedAsyncIterable(args[0] ?? resolvedUnknown),
  // async-возврат переменной без известной формы TS выводит как `Promise<$X>`, а не `Promise<Awaited<$X>>`: `Awaited` от голой переменной не печатаем
  awaited: (args) => args[0] !== undefined && args[0].kind === 'generic' ? args[0] : resolvedAwaited(args[0] ?? resolvedUnknown),
  iterable: (args) => resolvedIterable(args[0] ?? resolvedUnknown),
  promise: (args) => resolvedPromise(args[0] ?? resolvedUnknown),
}

const emitApp = (state: EmitState, kind: ApplicableType['kind'], args: ReadonlyArray<TypeGroup>, polarity: Polarity) => appResolvers[kind](args.map((arg) => emitGroup(state, arg, applicationArgPolarity(kind, polarity))))

export const emitGroup = (state: EmitState, group: TypeGroup, polarity: Polarity, keepImplied = false): ResolvedType => {
  // `V extends X` уже влечёт `V & X`, поэтому X в негативной группе с V не повторяем
  const implied = new Set<Atom>()

  if (!isPositivePolarity(polarity)) {
    for (const id of group.variables) {
      for (const atom of state.bounds.get(id) ?? []) {
        implied.add(atom)
      }
    }
  }

  const vars = Array.from(group.variables).filter((id) => !implied.has(variableAtom(id))).toSorted((x, y) => Number(state.shapes.inlined.has(x)) - Number(state.shapes.inlined.has(y))).map((id) => emitVar(state, id, polarity))

  const prims = Array.from(group.primitives).filter((p) => !implied.has(primitiveAtom(p))).map(primitiveKindToResoledType)

  const decoupledSource = !isPositivePolarity(polarity) && Array.from(group.variables).some((id) => state.shapes.demanded.has(id))

  const func = O.toArray(O.map(O.isSome(group.function) && !keepImplied && state.shapes.implied.has(group.function) ? O.none : group.function, (f) => emitArrows(state, decoupledSource ? ownShape(state, f) : f, polarity, group.variables))).flat()

  const apps = Array.from(group.applications.entries())
    .filter(([, args]) => keepImplied || !state.shapes.implied.has(args))
    .map(([kind, args]) => emitApp(state, kind, args, polarity))

  // `V extends F` уже влечёт `V & F`: форму, равную границе-форме переменной этой группы, не повторяем
  const boundShapes = isPositivePolarity(polarity) || keepImplied
    ? []
    : Array.from(group.variables).filter((id) => !state.shapes.inlined.has(id)).flatMap((id) => state.shapes.bounds.get(id) ?? []).map((shape) => emitGroup(state, shape, negativePolarity, true))

  const notImplied = (type: ResolvedType) => !boundShapes.some((shape) => resolvedTypesEqual(shape, type))

  const members: Array<ResolvedType> = [...vars, ...prims, ...func.filter(notImplied), ...apps.filter(notImplied)]

  return isPositivePolarity(polarity) ? resolvedUnion(members) : resolvedIntersection(members)
}
