import { applicationArgPolarity, applicationTypeGroup, functionTypeGroup, mergeTypeGroups, primitiveTypeGroup, typeGroup, TypeGroup, variableTypeGroup } from '../../type-groups.ts'
import { ApplicableType, ArrowType, awaitedType, AwaitedType, isApplicableType, isAwaitedType, isPromiseType, isArrowType, isPrimitiveType, isTypeVar, Type, TypeVar } from '../../types.ts'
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

  // Соединение β (результат стрелки, `let`) равно ⊔ своих нижних границ, поэтому `α ≤ β` для её нижней границы α выполняется по определению:
  // `α ⊓ β` в негативной группе лишнее и склеивает независимые α через общую β. Связь нужна только более глубоким входам β (они не в её нижних границах): они сами лежат в `deeperInputs`.
  // Вместо самой β берём её верхние границы: `α ≤ β ≤ γ` даёт `α ≤ γ`, а связь с β нужна лишь более глубоким входам β.
  const expandJoins = (bounds: ReadonlyArray<Type>): ReadonlyArray<Type> => bounds.flatMap((bound) => isTypeVar(bound) && bound.join && !bound.deeperInputs.includes(type) ? expandJoins(bound.upperBounds) : [bound])
  const relevantBounds = isPositivePolarity(polarity) ? type.lowerBounds : expandJoins(type.upperBounds)

  const bounds = relevantBounds.reduce(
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

/**
 * `Awaited<$X>` разрешается по границам `$X`: верхняя граница-промис `Promise<U>` даёт `Awaited<U>` (значение уже известно как промис, а результат только шире),
 * нижние границы разворачиваются каждая отдельно; остаток — `Awaited<$X>` для переменной без формы.
 */
const compactAwaited = (state: CompactState, type: AwaitedType, polarity: Polarity): TypeGroup => {
  const { inner } = type

  if (!isTypeVar(inner)) {
    return compactType(state, awaitedType(inner), polarity)
  }

  if (inner.settled) {
    return compactType(state, inner, polarity)
  }

  const upper = inner.upperBounds.find(isPromiseType)

  if (O.isSome(upper)) {
    return compactType(state, awaitedType(upper.inner), polarity)
  }

  const key = occurrenceKey(inner.id, polarity)

  if (O.isSome(state.inProcess.get(key))) {
    return typeGroup()
  }

  state.inProcess.set(key, state.depth)

  const lowers = inner.lowerBounds.reduce(
    (group, bound) => mergeTypeGroups(group, compactType(state, awaitedType(bound), polarity), polarity),
    typeGroup(),
  )

  state.inProcess.delete(key)

  // переменная с нижними границами (`let`, соединение) равна их объединению: форма известна без `Awaited<$X>`
  return inner.lowerBounds.length > 0 ? lowers : mergeTypeGroups(applicationTypeGroup('awaited', [variableTypeGroup(inner.id)]), lowers, polarity)
}

const compactApplication = (state: CompactState, type: ApplicableType, polarity: Polarity): TypeGroup =>
  applicationTypeGroup(type.kind, [compactType(state, type.inner, applicationArgPolarity(type.kind, polarity))])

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

  if (isAwaitedType(type)) {
    return compactAwaited(state, type, polarity)
  }

  if (isApplicableType(type)) {
    state.depth++

    const result = compactApplication(state, type, polarity)

    state.depth--

    return result
  }

  if (isPrimitiveType(type)) {
    return primitiveTypeGroup(type.kind)
  }

  return type satisfies never
}

export const compact = (type: Type, polarity: Polarity) => compactType({ depth: 0, inProcess: new Map() }, type, polarity)
