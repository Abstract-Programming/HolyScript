import * as M from '@awerlogus/data-types/lib/map.js'
import * as A from '@awerlogus/data-types/lib/array.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// SECTION Types

// D1–D3 теории v2: типы графа ограничений в духе simple-sub (Parreaux, ICFP 2020) с уровнями; `Awaited` и признак `settled` появляются в модуле 2 вместе с `async`

export type FormKind = 'promise' | 'iterable' | 'async-iterable'

export type TypeVar = {
  readonly kind: 'var'
  readonly id: number
  level: number
  readonly lower: Array<Type>
  readonly upper: Array<Type>
}

export type ArrowType = {
  readonly kind: 'arrow'
  readonly params: ReadonlyArray<Type>
  readonly result: Type
}

export type FormType = {
  readonly kind: FormKind
  readonly inner: Type
}

export type BooleanType = {
  readonly kind: 'boolean'
}

export type VoidType = {
  readonly kind: 'void'
}

// Внутренний верхний предел переменной: всё, что в неё придёт, разворачивается как `Awaited` и течёт в `target` (см. `awaitInto`); в сигнатурах не встречается
export type AwaitSink = {
  readonly kind: 'await-sink'
  readonly target: Type
}

export type Type = TypeVar | ArrowType | FormType | BooleanType | VoidType | AwaitSink

export type Graph = {
  nextId: number
  readonly cache: Map<Type, Set<Type>>
}

// SECTION Constructors

export const newGraph = (): Graph => ({ nextId: 0, cache: new Map() })

export const newVar = (graph: Graph, level: number): TypeVar => ({ kind: 'var', id: graph.nextId++, level, lower: [], upper: [] })

// D3/D4: место результата стрелки не извлекает переменные возвращаемых стрелок, а поднимается до уровня содержимого (вложенный ∀: переменные `(c) => …` остаются на своём уровне, а не сливаются с уровнем внешней стрелки)
export const constrainResult = (graph: Graph, value: Type, result: TypeVar): void => {
  result.level = Math.max(result.level, levelOf(value))

  constrain(graph, value, result)
}

export const arrow = (params: ReadonlyArray<Type>, result: Type): ArrowType => ({ kind: 'arrow', params, result })

export const form = (kind: FormKind, inner: Type): FormType => ({ kind, inner })

export const awaitSink = (target: Type): AwaitSink => ({ kind: 'await-sink', target })

export const booleanType: BooleanType = { kind: 'boolean' }

export const voidType: VoidType = { kind: 'void' }

// SECTION Methods

// Уровень типа — наибольший уровень переменных внутри (типы без переменных — 0)
export const levelOf = (value: Type): number => {
  switch (value.kind) {
    case 'var': {
      return value.level
    }

    case 'arrow': {
      return Math.max(levelOf(value.result), ...value.params.map(levelOf))
    }

    case 'promise':
    case 'iterable':
    case 'async-iterable': {
      return levelOf(value.inner)
    }

    case 'await-sink': {
      return levelOf(value.target)
    }

    case 'boolean':
    case 'void': {
      return 0
    }

    default: {
      value satisfies never

      throw new Error('Unreachable')
    }
  }
}

export const showType = (value: Type): string => {
  switch (value.kind) {
    case 'var': {
      return `$${value.id}@${value.level}`
    }

    case 'arrow': {
      return `(${value.params.map(showType).join(', ')}) => ${showType(value.result)}`
    }

    case 'promise':
    case 'iterable':
    case 'async-iterable': {
      return `${value.kind}<${showType(value.inner)}>`
    }

    case 'await-sink': {
      return `awaited(${showType(value.target)})`
    }

    case 'boolean':
    case 'void': {
      return value.kind
    }

    default: {
      value satisfies never

      throw new Error('Unreachable')
    }
  }
}

// Копия типа на уровне `level`: переменные глубже `level` заменяются свежими переменными этого уровня, границы переносятся с учётом полярности (simple-sub, extrude)
const extrude = (graph: Graph, value: Type, positive: boolean, level: number, cache: Map<TypeVar, Map<boolean, TypeVar>>): Type => {
  switch (value.kind) {
    case 'var': {
      if (value.level <= level) {
        return value
      }

      const cached = M.get(cache, value)

      if (O.isSome(cached)) {
        const known = M.get(cached, positive)

        if (O.isSome(known)) {
          return known
        }
      }

      const fresh = newVar(graph, level)

      if (O.isSome(cached)) {
        cached.set(positive, fresh)
      } else {
        cache.set(value, new Map([[positive, fresh]]))
      }

      if (positive) {
        value.upper.push(fresh)

        fresh.lower.push(...value.lower.map((bound) => extrude(graph, bound, positive, level, cache)))
      } else {
        value.lower.push(fresh)

        fresh.upper.push(...value.upper.map((bound) => extrude(graph, bound, positive, level, cache)))
      }

      return fresh
    }

    case 'arrow': {
      return arrow(value.params.map((param) => extrude(graph, param, !positive, level, cache)), extrude(graph, value.result, positive, level, cache))
    }

    case 'promise':
    case 'iterable':
    case 'async-iterable': {
      return form(value.kind, extrude(graph, value.inner, positive, level, cache))
    }

    case 'await-sink': {
      return awaitSink(extrude(graph, value.target, positive, level, cache))
    }

    case 'boolean':
    case 'void': {
      return value
    }

    default: {
      value satisfies never

      throw new Error('Unreachable')
    }
  }
}

const isForm = (value: Type): value is FormType => value.kind === 'promise' || value.kind === 'iterable' || value.kind === 'async-iterable'

const isConstrained = (graph: Graph, lhs: Type, rhs: Type) => {
  const known = M.get(graph.cache, lhs)

  if (O.isSome(known) && known.has(rhs)) {
    return true
  }

  if (O.isSome(known)) {
    known.add(rhs)
  } else {
    graph.cache.set(lhs, new Set([rhs]))
  }

  return false
}

// D6: `Awaited<source> ≤ target`; промис разворачивается по внутренней форме, не-промис проходит как есть (по условию владельца), переменная откладывает развёртку до появления нижних границ
export const awaitInto = (graph: Graph, source: Type, target: Type): void => {
  if (source.kind === 'promise') {
    awaitInto(graph, source.inner, target)

    return
  }

  if (source.kind === 'var') {
    constrain(graph, source, awaitSink(target))

    return
  }

  constrain(graph, source, target)
}

// D2: поток `lhs ≤ rhs`; D1/D3: параметры стрелки контравариантны, результат и формы ковариантны; переменная глубже собеседника извлекается на его уровень (D4)
export const constrain = (graph: Graph, lhs: Type, rhs: Type): void => {
  if (lhs === rhs) {
    return
  }

  if (lhs.kind === 'var' || rhs.kind === 'var') {
    if (isConstrained(graph, lhs, rhs)) {
      return
    }
  }

  if (lhs.kind === 'var' && levelOf(rhs) <= lhs.level) {
    lhs.upper.push(rhs)

    for (const bound of [...lhs.lower]) {
      constrain(graph, bound, rhs)
    }

    return
  }

  if (rhs.kind === 'var' && levelOf(lhs) <= rhs.level) {
    rhs.lower.push(lhs)

    for (const bound of [...rhs.upper]) {
      constrain(graph, lhs, bound)
    }

    return
  }

  if (lhs.kind === 'var') {
    constrain(graph, lhs, extrude(graph, rhs, false, lhs.level, new Map()))

    return
  }

  if (rhs.kind === 'var') {
    constrain(graph, extrude(graph, lhs, true, rhs.level, new Map()), rhs)

    return
  }

  if (rhs.kind === 'await-sink') {
    awaitInto(graph, lhs, rhs.target)

    return
  }

  if (lhs.kind === 'arrow' && rhs.kind === 'arrow') {
    if (lhs.params.length !== rhs.params.length) {
      throw new Error(`Arity mismatch: ${showType(lhs)} <: ${showType(rhs)}`)
    }

    A.zip(lhs.params, rhs.params, (lhsParam, rhsParam) => {
      constrain(graph, rhsParam, lhsParam)
    })

    constrain(graph, lhs.result, rhs.result)

    return
  }

  if (isForm(lhs) && isForm(rhs) && lhs.kind === rhs.kind) {
    constrain(graph, lhs.inner, rhs.inner)

    return
  }

  if ((lhs.kind === 'boolean' || lhs.kind === 'void') && lhs.kind === rhs.kind) {
    return
  }

  throw new Error(`Cannot constrain ${showType(lhs)} <: ${showType(rhs)}`)
}
