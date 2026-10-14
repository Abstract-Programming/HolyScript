import { flipPolarity, isPositivePolarity, negativePolarity, positivePolarity } from '../../polarity.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import type { Polarity } from '../../polarity.ts'
import { zipArrays } from '../../utils.ts'

// MODULE Compact

// SECTION Types

export type Prim = 'boolean' | 'void'

export type Func = { params: Array<Compact>, result: Compact }

/** Одна группа: один ⊔ (positivePolarity) или один ⊓ (negativePolarity). */
export type Compact = {
  apps: Apps
  func?: Func
  prims: ReadonlySet<Prim>
  vars: ReadonlySet<number>
}

export type Variance = 'contravariant' | 'covariant'

/**
 * Конструкторы типов с аргументами, кроме стрелки (`Promise<T>`; позже Iterable, Array, Generator, AsyncIterable, AsyncGenerator).
 * Все алгоритмы работают с ними через эту таблицу: арность и вариантность аргументов задаются здесь, а не в коде алгоритмов.
 * `unionInlinable`: TS сначала сопоставляет значение с `Ctor<$1>`, остаток достаётся самой переменной (`$1 | Ctor<$1>`).
 */
export type AppKind = 'promise'

/** Аргументы применения конструктора по виду конструктора; у одной группы не больше одного применения каждого вида. */
export type Apps = ReadonlyMap<AppKind, ReadonlyArray<Compact>>

export type App = { args: ReadonlyArray<Compact>, kind: AppKind }

/** Роль группы в родителе: корень, параметр функции, результат функции или аргумент конструктора. */
type GroupRole = 'arg' | 'param' | 'result' | 'root'

type MappedChildren = { apps: Apps, func: Func | undefined }

// SECTION Library

export const appTraits: Record<AppKind, { name: string, unionInlinable: boolean, variances: ReadonlyArray<Variance> }> = {
  promise: { name: 'Promise', unionInlinable: true, variances: ['covariant'] },
}

export const createCompact = (): Compact => ({ apps: new Map(), func: O.none, prims: new Set(), vars: new Set() })

/** Полярность аргумента `index` конструктора `kind` в группе полярности `polarity`. */
export const argPolarity = (kind: AppKind, index: number, polarity: Polarity) => appTraits[kind].variances[index] === 'covariant' ? polarity : flipPolarity(polarity)

export const appsOf = (c: Compact): ReadonlyArray<App> => Array.from(c.apps, ([kind, args]) => ({ args, kind }))

export const createApps = (...apps: ReadonlyArray<App>): Apps => new Map(apps.map(({ args, kind }) => [kind, args]))

/**
 * Слияние двух групп одной полярности `pol`.
 * Атомы объединяются как множества (и для ⊔, и для ⊓).
 * (a→b) ⊔ (c→d) = (a⊓c)→(b⊔d);  (a→b) ⊓ (c→d) = (a⊔c)→(b⊓d):
 * параметры сливаются с противоположной полярностью.
 * Аргументы конструкторов сливаются по их вариантности (Promise ковариантен: полярность сохраняется).
 */
export const mergeCompacts = (a: Compact, b: Compact, polarity: Polarity): Compact => ({
  apps: mergeApps(a.apps, b.apps, polarity),
  func: O.isSome(a.func) ? O.isSome(b.func) ? mergeFuncs(a.func, b.func, polarity) : a.func : b.func,
  prims: new Set([...a.prims, ...b.prims]),
  vars: new Set([...a.vars, ...b.vars]),
})

const mergeApps = (a: Apps, b: Apps, polarity: Polarity): Apps => {
  const merged = new Map(a)

  for (const [kind, args] of b) {
    const mine = merged.get(kind)

    merged.set(kind, O.isSome(mine) ? zipArrays(mine, args, (x, y) => [x, y] as const).map(([x, y], index) => mergeCompacts(x, y, argPolarity(kind, index, polarity))) : args)
  }

  return merged
}

const mergeFuncs = (a: Func, b: Func, polarity: Polarity) => {
  if (a.params.length === b.params.length) {
    return mergeFuncsParams(a, b, polarity)
  }

  // Объединение значений: функция с меньшим числом параметров годится везде, где передаётся больше (лишние аргументы игнорируются),
  // поэтому её недостающие параметры — пустые группы. Пересечение — это вызовы одного значения с разным числом аргументов: ошибка.
  if (!isPositivePolarity(polarity)) {
    throw new Error('Arrow cardinality error')
  }

  const size = Math.max(a.params.length, b.params.length)
  const pad = (f: Func): Func => ({ params: [...f.params, ...Array.from({ length: size - f.params.length }, createCompact)], result: f.result })

  return mergeFuncsParams(pad(a), pad(b), polarity)
}

const mergeFuncsParams = (a: Func, b: Func, polarity: Polarity) => ({
  params: zipArrays(a.params, b.params, (x, y) => mergeCompacts(x, y, flipPolarity(polarity))),
  result: mergeCompacts(a.result, b.result, polarity),
})

/** Обход всех групп сверху вниз с полярностью: параметры меняют полярность, результат и промис сохраняют. */
export const walkCompact = (c: Compact, polarity: Polarity, visit: (group: Compact, polarity: Polarity, role: GroupRole) => void, role: GroupRole = 'root') => {
  visit(c, polarity, role)

  if (O.isSome(c.func)) {
    for (const param of c.func.params) {
      walkCompact(param, flipPolarity(polarity), visit, 'param')
    }

    walkCompact(c.func.result, polarity, visit, 'result')
  }

  for (const { args, kind } of appsOf(c)) {
    args.forEach((arg, index) => {
      walkCompact(arg, argPolarity(kind, index, polarity), visit, 'arg')
    })
  }
}

/** Пересборка дерева: `rebuild` получает исходную группу, уже пересобранные функцию и применения конструкторов и полярность группы. */
export const mapCompact = (c: Compact, rebuild: (group: Compact, mapped: MappedChildren, polarity: Polarity) => Compact, polarity: Polarity = positivePolarity): Compact => rebuild(c, {
  apps: new Map(appsOf(c).map(({ args, kind }) => [kind, args.map((arg, index) => mapCompact(arg, rebuild, argPolarity(kind, index, polarity)))])),
  func: O.map(c.func, (f) => ({ params: f.params.map((param) => mapCompact(param, rebuild, flipPolarity(polarity))), result: mapCompact(f.result, rebuild, polarity) })),
}, polarity)

export const cloneCompact = (root: Compact): Compact => mapCompact(root, (c, mapped) => ({ ...mapped, prims: new Set(c.prims), vars: new Set(c.vars) }))

export const collectVars = (c: Compact, into: Set<number>): Set<number> => {
  walkCompact(c, positivePolarity, (group) => {
    for (const id of group.vars) {
      into.add(id)
    }
  })

  return into
}

/** Переменные, стоящие позитивно, считая от полярности `polarity` корня группы. */
export const collectPositiveVars = (c: Compact, polarity: Polarity, into: Set<number>) => {
  walkCompact(c, polarity, (group, groupPolarity) => {
    if (isPositivePolarity(groupPolarity)) {
      for (const id of group.vars) {
        into.add(id)
      }
    }
  })
}

export const collectResultVars = (c: Compact, into: Set<number>) => {
  for (const v of c.vars) {
    into.add(v)
  }

  // результат стрелки вместе с ковариантными аргументами конструкторов (`Promise<$1>`)
  for (const { args, kind } of appsOf(c)) {
    args.forEach((arg, index) => {
      if (appTraits[kind].variances[index] === 'covariant') {
        collectResultVars(arg, into)
      }
    })
  }
}
