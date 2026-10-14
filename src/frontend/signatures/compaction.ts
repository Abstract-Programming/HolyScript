import { isArrowType, isBooleanType, isPromiseType, isTypeVar, isVoidType } from '../../types.ts'
import type { ArrowType, PromiseType, Type, TypeVar } from '../../types.ts'
import { createApps, createCompact, mergeCompacts } from './compact.ts'
import { flipPolarity, isPositivePolarity } from '../../polarity.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import type { Compact, Prim } from './compact.ts'
import type { Polarity } from '../../polarity.ts'
import { occurrenceKey } from './atoms.ts'

// MODULE Compaction

// SECTION Types

type CompactState = {
  depth: number
  /** ключ (id, pol) → глубина по конструкторам (→, Promise), на которой переменная начала раскрываться */
  inProcess: Map<string, number>
}

// SECTION Library

const compactTypeVar = (state: CompactState, type: TypeVar, polarity: Polarity): Compact => {
  const key = occurrenceKey(type.id, polarity)
  const seenAt = state.inProcess.get(key)

  if (O.isSome(seenAt)) {
    // α ≤ β ≤ α без конструктора между ними: тривиальный цикл, информации не несёт
    if (seenAt === state.depth) {
      return createCompact()
    }

    // тот же (id, pol) через → / Promise: настоящий бесконечный тип
    throw new Error(`infinite type: ${type.id}`)
  }

  state.inProcess.set(key, state.depth)

  const bounds = (isPositivePolarity(polarity) ? type.lowerBounds : type.upperBounds).reduce(
    (a, b) => mergeCompacts(a, compactType(state, b, polarity), polarity),
    createCompact(),
  )

  state.inProcess.delete(key)

  return mergeCompacts({ ...createCompact(), vars: new Set([type.id]) }, bounds, polarity)
}

const compactFunc = (state: CompactState, type: ArrowType, polarity: Polarity): Compact => ({
  ...createCompact(),
  func: {
    params: type.params.map((param) => compactType(state, param, flipPolarity(polarity))),
    result: compactType(state, type.result, polarity),
  },
})

const compactPromise = (state: CompactState, type: PromiseType, polarity: Polarity): Compact => ({
  ...createCompact(),
  apps: createApps({ args: [compactType(state, type.inner, polarity)], kind: 'promise' }),
})

const compactType = (state: CompactState, type: Type, polarity: Polarity): Compact => {
  if (isTypeVar(type)) {
    return compactTypeVar(state, type, polarity)
  }

  if (isArrowType(type)) {
    state.depth++

    const result = compactFunc(state, type, polarity)

    state.depth--

    return result
  }

  if (isPromiseType(type)) {
    state.depth++

    const result = compactPromise(state, type, polarity)

    state.depth--

    return result
  }

  if (isBooleanType(type)) {
    return { ...createCompact(), prims: new Set<Prim>(['boolean']) }
  }

  if (isVoidType(type)) {
    return { ...createCompact(), prims: new Set<Prim>(['void']) }
  }

  return F.absurd(type)
}

export const compact = (type: Type, polarity: Polarity) => compactType({ depth: 0, inProcess: new Map() }, type, polarity)

// // MODULE Co-occurrence analysis
