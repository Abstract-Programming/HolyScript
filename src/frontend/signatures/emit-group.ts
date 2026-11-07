import { primitiveKindToResoledType, resolvedArrow, resolvedGeneric, resolvedAsyncIterable, resolvedIntersection, resolvedIterable, resolvedPromise, ResolvedType, resolvedTypesEqual, resolvedUnion, resolvedUnknown } from '../../resolved-types.ts'
import { Atom, isPrimitiveAtom, primitiveAtom, primitiveAtomKind, variableAtom, variableAtomId } from '../../atoms.ts'
import { applicationArgPolarity, FunctionPart, mergeTypeGroups, TypeGroup, variablesTypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { flipPolarity, isPositivePolarity, negativePolarity, Polarity } from '../../polarities.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as A from '@awerlogus/data-types/lib/array.js'
import * as S from '@awerlogus/data-types/lib/set.js'
import type { ShapeBounds } from './shape-bounds.ts'
import type { SlotRelays } from './split-relays.ts'
import { collectVars, type Root } from './roots.ts'
import { ApplicableType } from '../../types.ts'

// MODULE Emit group

// SECTION Types

export type EmitState = {
  bounds: ReadonlyMap<number, ReadonlyArray<Atom>>
  generics: Map<number, ResolvedType>
  owners: Map<number, Root>
  root: Root
  shapes: ShapeBounds
}

// SECTION Library

/**
 * Переменные, которые корень получает снаружи (негативные вхождения его собственной сигнатуры): у них есть свой источник, не связанный с потоком слота.
 */
const collectReceivedVars = (root: Root): ReadonlySet<number> => {
  const received = new Set<number>()

  walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
    if (!isPositivePolarity(polarity)) {
      for (const id of group.variables) {
        received.add(id)
      }
    }
  })

  return received
}

/**
 * Форма-граница слота, подставленная в тип провайдера (`d: ((p0: $9) => …)` при `$9 ≥ b`, где `b: (p0: $3 | $5) => $4`): параметры формы — то, что провайдер подаёт нашему
 * колбэку. В них остаются только переменные, которых питает сам слот (свободные, без собственного источника у корня). Остальные (`$3` — это `c`) приходят из других мест
 * и объединяются с потоком провайдера лишь в параметре `b`, который объявлен глубже: ему они нужны, провайдеру нет.
 */
const feedOnlyShape = (shape: TypeGroup, received: ReadonlySet<number>, relays: O.Option<SlotRelays>): TypeGroup => O.isNone(shape.function)
  ? shape
  : {
    ...shape,
    function: {
      // у слота, переданного в параметры разных функций, свои реле: параметры и результат только его
      result: O.isSome(relays) ? { ...shape.function.result, variables: new Set([relays.result]) } : shape.function.result,
      params: shape.function.params.map((param, k) => {
        const own = O.isSome(relays) ? [relays.params[k] as number] : []
        const free = own.length > 0 ? own : Array.from(param.variables).filter((id) => !received.has(id))

        return free.length > 0 && (own.length > 0 || free.length < param.variables.size) ? { ...param, variables: new Set(free) } : param
      }),
    },
  }

const emitAtom = (state: EmitState, atom: Atom): ResolvedType => isPrimitiveAtom(atom)
  ? primitiveKindToResoledType(primitiveAtomKind(atom))
  : emitVar(state, variableAtomId(atom))

const emitVar = (state: EmitState, id: number): ResolvedType => {
  const shapeBounds = state.shapes.bounds.get(id) ?? []
  const idBounds = state.bounds.get(id) ?? []

  if (state.shapes.inlined.has(id) && idBounds.length === 0) {
    // слот, объявленный этим корнем, стоит в его собственной сигнатуре: форма подставляется в тип провайдера
    const received = state.owners.get(id) === state.root ? collectReceivedVars(state.root) : new Set<number>()

    return resolvedIntersection(shapeBounds.map((shape) => emitGroup(state, received.size > 0 ? feedOnlyShape(shape, received, state.shapes.slotRelays.get(id)) : shape, negativePolarity, true)))
  }

  // объявляем только то, что принадлежит этой стрелке; иначе это ссылка на generic внешней стрелки
  if (state.owners.get(id) === state.root && !state.generics.has(id)) {
    state.generics.set(id, resolvedUnknown)

    state.generics.set(id, resolvedIntersection([
      ...idBounds.map((atom) => emitAtom(state, atom)),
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
const splitParam = (state: EmitState, param: TypeGroup, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<{ type: ResolvedType, self: boolean, vars?: ReadonlySet<number> }> => {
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
    return [{ type: emitGroup(state, param, polarity), self: own.some((id) => naked.has(id)) }]
  }

  // перегрузка вызова самого значения идёт последней
  return [
    ...own.filter((id) => !naked.has(id)).map((id) => ({ type: emitGroup(state, variablesTypeGroup(new Set([id])), polarity), self: false, vars: new Set([id]) })),
    ...(hasRest ? [{ type: emitGroup(state, { ...param, variables: new Set(rest) }, polarity), self: false, vars: new Set(rest) }] : []),
    ...own.filter((id) => naked.has(id)).map((id) => ({ type: emitGroup(state, variablesTypeGroup(new Set([id])), polarity), self: true, vars: new Set([id]) })),
  ]
}

const emitArrows = (state: EmitState, f: FunctionPart, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<ResolvedType> => {
  const fullResult = emitGroup(state, f.result, polarity)

  // результат вызова не-самого значения не упоминает самих значений: часть результата, выраженная через них, принадлежит вызову `c(c)`
  const mentionsNaked = (func: FunctionPart) => Array.from([...func.params, func.result].flatMap((part) => Array.from(collectVars(part)))).some((id) => naked.has(id))

  const resultMentionsNaked = Array.from(f.result.variables).some((id) => naked.has(id)) || (O.isSome(f.result.function) && mentionsNaked(f.result.function))

  const otherResult = () => !resultMentionsNaked ? fullResult : emitGroup(state, {
    ...f.result,
    variables: new Set(Array.from(f.result.variables).filter((id) => !naked.has(id))),
    function: O.isSome(f.result.function) && mentionsNaked(f.result.function) ? O.none : f.result.function,
  }, polarity)

  // в негативной группе функция — вход, её параметры позитивны: их union'ы и надо раскладывать
  const options = f.params.map((param) => isPositivePolarity(polarity) ? [{ type: emitGroup(state, param, flipPolarity(polarity)), self: true }] : splitParam(state, param, flipPolarity(polarity), naked))

  const allCombinations = options.reduce<ReadonlyArray<ReadonlyArray<{ type: ResolvedType, self: boolean, vars?: ReadonlySet<number> }>>>((acc, choices) => acc.flatMap((prefix) => choices.map((choice) => [...prefix, choice])), [[]])

  // Исходные вызовы значения: из перекрёстного произведения оставляем только сочетания, которые действительно были вызовом.
  // Сверка с самой функцией защищает от устаревших id: если вызовы не покрывают параметры, информации о них нет.
  const calls = f.calls ?? []

  const callsAreFresh = calls.length > 1 && f.params.every((param, i) => Array.from(param.variables).every((id) => calls.some((call) => call.params[i]?.variables.has(id) ?? false)))

  // вызовы, согласованные со всеми одиночными выборами сочетания; объединённые выборы (`$1 | $2`) должны покрываться вызовами из этого множества
  const consistentCalls = (combo: ReadonlyArray<{ vars?: ReadonlySet<number> }>) => calls.filter((call) => combo.every((choice, i) => choice.vars === undefined || choice.vars.size !== 1 || Array.from(choice.vars).every((id) => call.params[i]?.variables.has(id) ?? false)))

  const matches = (combo: ReadonlyArray<{ vars?: ReadonlySet<number> }>) => {
    const pool = consistentCalls(combo)

    return pool.length > 0 && combo.every((choice, i) => choice.vars === undefined || Array.from(choice.vars).every((id) => pool.some((call) => call.params[i]?.variables.has(id) ?? false)))
  }

  const filtered = callsAreFresh ? allCombinations.filter(matches) : allCombinations
  // перегрузки вызова самого значения идут последними
  const combinations = (filtered.length > 0 ? filtered : allCombinations).toSorted((x, y) => Number(x.some(({ self }) => self)) - Number(y.some(({ self }) => self)))

  // результат сочетания — объединение результатов вызовов, которым оно соответствует
  const callResult = (combo: ReadonlyArray<{ vars?: ReadonlySet<number> }>) => emitGroup(state, consistentCalls(combo).map((call) => call.result).reduce((a, b) => mergeTypeGroups(a, b, polarity)), polarity)

  return combinations.map((params) => resolvedArrow(params.map(({ type }) => type), callsAreFresh && filtered.length > 0 ? callResult(params) : isPositivePolarity(polarity) || options.every((choices) => choices.length === 1) || params.some(({ self }) => self) ? fullResult : otherResult()))
}

/** Как собрать итоговый тип из применения конструктора. */
const appResolvers: Record<ApplicableType['kind'], (args: ReadonlyArray<ResolvedType>) => ResolvedType> = {
  'async-iterable': (args) => resolvedAsyncIterable(args[0] ?? resolvedUnknown),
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

  const vars = Array.from(group.variables).filter((id) => !implied.has(variableAtom(id))).toSorted((x, y) => Number(state.shapes.inlined.has(x)) - Number(state.shapes.inlined.has(y))).map((id) => emitVar(state, id))

  const prims = Array.from(group.primitives).filter((p) => !implied.has(primitiveAtom(p))).map(primitiveKindToResoledType)

  const func = O.toArray(O.map(O.isSome(group.function) && !keepImplied && state.shapes.implied.has(group.function) ? O.none : group.function, (f) => emitArrows(state, f, polarity, group.variables))).flat()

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
