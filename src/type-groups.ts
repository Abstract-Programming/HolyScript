import { flipPolarity, isPositivePolarity, Polarity } from './polarities.ts'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import { ApplicableType, PrimitiveType } from './types.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { zipArraysMax, zipArraysMin } from './utils.ts'
import * as S from '@awerlogus/data-types/lib/set.js'
import assert from 'node:assert'

// MODULE Type groups

// SECTION Types

/**
 * `calls` — для пересечения (вход, вызванный несколько раз) исходные вызовы до слияния: `(a→b) ⊓ (c→d)` слитое в `(a⊔c)→(b⊓d)` теряет, какой результат у какого вызова.
 * Это справочная информация: проходы, не знающие про неё, её теряют, а потребитель обязан сверить её с самой функцией.
 */
export type FunctionPart = Readonly<{ params: ReadonlyArray<TypeGroup>, result: TypeGroup, calls?: ReadonlyArray<FunctionPart> }>

export type ApplicationsPart = ReadonlyMap<ApplicableType['kind'], ReadonlyArray<TypeGroup>>

export type PrimitivesPart = ReadonlySet<PrimitiveType['kind']>

export type VariablesPart = ReadonlySet<number>

/** Одна группа: один ⊔ (positivePolarity) или один ⊓ (negativePolarity). */
export type TypeGroup = {
  applications: ApplicationsPart
  function?: FunctionPart
  primitives: PrimitivesPart
  variables: VariablesPart
}

// SECTION Constructors

export const typeGroup = (): TypeGroup => ({ applications: new Map(), function: O.none, primitives: new Set(), variables: new Set() })

export const variablesTypeGroup = (ids: ReadonlySet<number>): TypeGroup => ({ ...typeGroup(), variables: ids })

export const variableTypeGroup = (id: number): TypeGroup => variablesTypeGroup(new Set([id]))

export const functionTypeGroup = (func: FunctionPart): TypeGroup => ({ ...typeGroup(), function: func })

export const applicationTypeGroup = (kind: ApplicableType['kind'], inner: ReadonlyArray<TypeGroup>): TypeGroup =>
  ({ ...typeGroup(), applications: new Map([[kind, inner]]) })

export const primitiveTypeGroup = (kind: PrimitiveType['kind']): TypeGroup => ({ ...typeGroup(), primitives: new Set([kind]) })

// SECTION Type groups merge

const mergeApplicationParts = (a: ApplicationsPart, b: ApplicationsPart, polarity: Polarity): ApplicationsPart => {
  const merged = new Map(a)

  for (const [kind, args] of b) {
    const mine = merged.get(kind)

    if (O.isNone(mine)) {
      merged.set(kind, args)

      continue
    }

    assert(mine.length === args.length)

    merged.set(kind, zipArraysMin(mine, args, (x, y) => mergeTypeGroups(x, y, applicationArgPolarity(kind, polarity))))
  }

  return merged
}

const mergeFunctionParts = (a: Option<FunctionPart>, b: Option<FunctionPart>, polarity: Polarity): Option<FunctionPart> => {
  if (O.isNone(a)) {
    return b
  }

  if (O.isNone(b)) {
    return a
  }

  if (a.params.length !== b.params.length && !isPositivePolarity(polarity)) {
    throw new Error('Arrow cardinality error')
  }

  const calls = isPositivePolarity(polarity) ? undefined : [...(a.calls ?? [a]), ...(b.calls ?? [b])]

  return {
    ...(calls === undefined ? {} : { calls }),
    // Объединение значений: функция с меньшим числом параметров годится везде, где передаётся больше (лишние аргументы игнорируются),
    // поэтому её недостающие параметры — пустые группы. Пересечение — это вызовы одного значения с разным числом аргументов: ошибка.
    params: zipArraysMax(a.params, b.params, (x, y) => mergeTypeGroups(x ?? typeGroup(), y ?? typeGroup(), flipPolarity(polarity))),
    result: mergeTypeGroups(a.result, b.result, polarity),
  }
}

const mergePrimitiveParts = (a: PrimitivesPart, b: PrimitivesPart): PrimitivesPart => S.union(a, b)

const mergeVariableParts = (a: VariablesPart, b: VariablesPart): VariablesPart => S.union(a, b)

/**
 * Слияние двух групп одной полярности `pol`.
 * Атомы объединяются как множества (и для ⊔, и для ⊓).
 * (a→b) ⊔ (c→d) = (a⊓c)→(b⊔d);  (a→b) ⊓ (c→d) = (a⊔c)→(b⊓d):
 * параметры сливаются с противоположной полярностью.
 * Аргументы конструкторов сливаются по их вариантности (Promise ковариантен: полярность сохраняется).
 */
export const mergeTypeGroups = (a: TypeGroup, b: TypeGroup, polarity: Polarity): TypeGroup => ({
  applications: mergeApplicationParts(a.applications, b.applications, polarity),
  function: mergeFunctionParts(a.function, b.function, polarity),
  primitives: mergePrimitiveParts(a.primitives, b.primitives),
  variables: mergeVariableParts(a.variables, b.variables),
})

// MODULE Type group traverse

// SECTION Types

/** Роль группы в родителе: корень, параметр функции, результат функции или аргумент конструктора. */
type GroupRole = 'arg' | 'param' | 'result' | 'root'

// SECTION traverse logic

/**
 * Подстановка `$1 | Ctor<$1>` вместо `$2 extends Ctor<$1>` проверена только для Promise:
 * TS сначала сопоставляет значение с `Promise<$1>`, остаток достаётся самой переменной.
 */
export const isUnionInlineableApplication = (kind: ApplicableType['kind']): boolean => {
  switch (kind) {
    case 'async-iterable':
    case 'awaited':
    case 'iterable': {
      return false
    }

    case 'promise': {
      return true
    }

    default: {
      return kind satisfies never
    }
  }
}

/** Полярность аргумента конструктора относительно полярности его группы (Promise ковариантен). */
export const applicationArgPolarity = (kind: ApplicableType['kind'], polarity: Polarity): Polarity => {
  switch (kind) {
    case 'async-iterable':
    case 'awaited':
    case 'iterable':
    case 'promise': {
      return polarity
    }

    default: {
      return kind satisfies never
    }
  }
}

export const walkTypeGroup = (group: TypeGroup, polarity: Polarity, visit: (group: TypeGroup, polarity: Polarity, role: GroupRole) => void, role: GroupRole = 'root') => {
  visit(group, polarity, role)

  if (O.isSome(group.function)) {
    for (const param of group.function.params) {
      walkTypeGroup(param, flipPolarity(polarity), visit, 'param')
    }

    walkTypeGroup(group.function.result, polarity, visit, 'result')
  }

  for (const [kind, args] of group.applications) {
    for (const arg of args) {
      walkTypeGroup(arg, applicationArgPolarity(kind, polarity), visit, 'arg')
    }
  }
}

/**
 * Пересборка дерева: `rebuild` получает исходную группу, уже пересобранные функцию и применения конструкторов, полярность группы и её ключ.
 * Ключ группы — та группа, по идентичности которой проходы хранят свои решения. Для обычной группы это она сама; для группы внутри
 * вызова (`FunctionPart.calls`) — соответствующая ей по положению группа объединённой функции: вызов — часть объединения и получает те же решения.
 */
export const mapTypeGroup = (group: TypeGroup, rebuild: (group: TypeGroup, mapped: { applications: ApplicationsPart, function: Option<FunctionPart> }, polarity: Polarity, key: TypeGroup) => TypeGroup, polarity: Polarity, key: TypeGroup = group): TypeGroup => {
  const applications = new Map<ApplicableType['kind'], ReadonlyArray<TypeGroup>>()

  for (const [kind, args] of group.applications) {
    const keys = key.applications.get(kind)

    applications.set(kind, args.map((arg, i) => mapTypeGroup(arg, rebuild, applicationArgPolarity(kind, polarity), keys?.[i] ?? arg)))
  }

  const mapFunction = (f: FunctionPart): FunctionPart => {
    const keyFunction = key.function

    const mapPart = (part: FunctionPart): FunctionPart => ({
      params: part.params.map((param, i) => mapTypeGroup(param, rebuild, flipPolarity(polarity), keyFunction?.params[i] ?? param)),
      result: mapTypeGroup(part.result, rebuild, polarity, keyFunction?.result ?? part.result),
    })

    return { ...mapPart(f), ...(f.calls === undefined ? {} : { calls: f.calls.map(mapPart) }) }
  }

  const func = O.map(group.function, mapFunction)

  return rebuild(group, { applications, function: func }, polarity, key)
}
