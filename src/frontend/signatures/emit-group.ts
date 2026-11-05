import { primitiveKindToResoledType, resolvedArrow, resolvedGeneric, resolvedAsyncIterable, resolvedIntersection, resolvedIterable, resolvedPromise, ResolvedType, resolvedTypesEqual, resolvedUnion, resolvedUnknown } from '../../resolved-types.ts'
import { Atom, isPrimitiveAtom, primitiveAtom, primitiveAtomKind, variableAtom, variableAtomId } from '../../atoms.ts'
import { applicationArgPolarity, FunctionPart, TypeGroup, variablesTypeGroup, walkTypeGroup } from '../../type-groups.ts'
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
const splitParam = (state: EmitState, param: TypeGroup, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<ResolvedType> => {
  // глобалы окружения инстанцируются одним вызовом; переменная, стоящая в той же группе сама по себе (`$4 & (p0: $4 | ..)`), выводится из всего аргумента
  const isOwn = (id: number) => {
    const owner = state.owners.get(id)

    return O.isSome(owner) && (owner === state.root)
  }

  const [own, rest] = A.separate(Array.from(param.variables), (id) => isOwn(id) && !naked.has(id) && !state.shapes.inlined.has(id))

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

  // TS при выводе сокращает union на совпавших членах: свою переменную от остатка отделяет только совпадение с уже зафиксированным членом
  // (чужая переменная, примитив, конструктор). Собственные переменные самой функции-входа и форма-колбэк так не сокращаются: union остаётся union'ом.
  // слот, подставленный формой-колбэком (`$11 ≥ b`), совпадает с функцией аргумента целиком: остатка от него переменной не достаётся
  const callbackOnly = (id: number) => (state.shapes.bounds.get(id) ?? []).every((shape) => O.isSome(shape.function) && shape.primitives.size === 0 && shape.applications.size === 0)
  const matched = rest.some((id) => !isOwn(id) || (state.shapes.inlined.has(id) && !callbackOnly(id))) || param.primitives.size > 0 || param.applications.size > 0

  if (!isPositivePolarity(polarity) || own.length === 0 || selfPromise || !matched) {
    return [emitGroup(state, param, polarity)]
  }

  return [
    emitGroup(state, variablesTypeGroup(new Set(own)), polarity),
    emitGroup(state, { ...param, variables: new Set(rest) }, polarity),
  ]
}

const emitArrows = (state: EmitState, f: FunctionPart, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<ResolvedType> => {
  const result = emitGroup(state, f.result, polarity)

  // в негативной группе функция — вход, её параметры позитивны: их union'ы и надо раскладывать
  const options = f.params.map((param) => isPositivePolarity(polarity) ? [emitGroup(state, param, flipPolarity(polarity))] : splitParam(state, param, flipPolarity(polarity), naked))

  const combinations = options.reduce<ReadonlyArray<ReadonlyArray<ResolvedType>>>((acc, choices) => acc.flatMap((prefix) => choices.map((choice) => [...prefix, choice])), [[]])

  return combinations.map((params) => resolvedArrow(params, result))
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
    : Array.from(group.variables).filter((id) => !state.shapes.inlined.has(id)).flatMap((id) => (state.shapes.bounds.get(id) ?? [])).map((shape) => emitGroup(state, shape, negativePolarity, true))

  const notImplied = (type: ResolvedType) => !boundShapes.some((shape) => resolvedTypesEqual(shape, type))

  const members: Array<ResolvedType> = [...vars, ...prims, ...func.filter(notImplied), ...apps.filter(notImplied)]

  return isPositivePolarity(polarity) ? resolvedUnion(members) : resolvedIntersection(members)
}
