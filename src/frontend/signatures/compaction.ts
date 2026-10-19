import { applicationTypeGroup, functionTypeGroup, mergeTypeGroups, primitiveTypeGroup, typeGroup, TypeGroup, variableTypeGroup } from '../../type-groups.ts'
import { ArrowType, isArrowType, isBooleanType, isPromiseType, isTypeVar, isVoidType, PromiseType, Type, TypeVar } from '../../types.ts'
import { flipPolarity, isPositivePolarity, Polarity } from '../../polarities.ts'
import { OccurrenceKey, occurrenceKey } from '../../occurrences.ts'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Compaction

// SECTION Types

type CompactState = {
  depth: number
  /** ключ (id, pol) → глубина по конструкторам (→, Promise), на которой переменная начала раскрываться */
  inProcess: Map<OccurrenceKey, number>
}

// SECTION Library

const compactTypeVar = (state: CompactState, type: TypeVar, polarity: Polarity): TypeGroup => {
  const key = occurrenceKey(type.id, polarity)
  const seenAt = state.inProcess.get(key)

  if (O.isSome(seenAt)) {
    // α ≤ β ≤ α без конструктора между ними: тривиальный цикл, информации не несёт
    if (seenAt === state.depth) {
      return typeGroup()
    }

    // тот же (id, pol) через → / Promise: настоящий бесконечный тип
    throw new Error(`infinite type: ${type.id}`)
  }

  state.inProcess.set(key, state.depth)

  const bounds = (isPositivePolarity(polarity) ? type.lowerBounds : type.upperBounds).reduce(
    (a, b) => mergeTypeGroups(a, compactType(state, b, polarity), polarity),
    typeGroup(),
  )

  state.inProcess.delete(key)

  return mergeTypeGroups(variableTypeGroup(type.id), bounds, polarity)
}

const compactFunc = (state: CompactState, type: ArrowType, polarity: Polarity): TypeGroup => functionTypeGroup({
  params: type.params.map((param) => compactType(state, param, flipPolarity(polarity))),
  result: compactType(state, type.result, polarity),
})

const compactPromise = (state: CompactState, type: PromiseType, polarity: Polarity): TypeGroup =>
  applicationTypeGroup('promise', [compactType(state, type.inner, polarity)])

const compactType = (state: CompactState, type: Type, polarity: Polarity): TypeGroup => {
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
    return primitiveTypeGroup('boolean')
  }

  if (isVoidType(type)) {
    return primitiveTypeGroup('void')
  }

  return type satisfies never
}

export const compact = (type: Type, polarity: Polarity) => compactType({ depth: 0, inProcess: new Map() }, type, polarity)
