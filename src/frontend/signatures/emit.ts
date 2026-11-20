import type { EmittedSignature } from './signatures.ts'
import { emitGroup, EmitState } from './emit-group.ts'
import type { ShapeBounds } from './shape-bounds.ts'
import type { Atom } from '../../atoms.ts'
import { isPositivePolarity } from '../../polarities.ts'
import { collectVars, type Root } from './roots.ts'
import { resolvedUnion, resolvedUnknown, type ResolvedType } from '../../resolved-types.ts'
import { isTypeVar } from '../../types.ts'
import { mapTypeGroup } from '../../type-groups.ts'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Emit

// SECTION Types

/** Тип входа (глобала окружения или параметра стрелки) и глубина его переменной: в аннотацию let попадает только то, что объявлено не глубже let */
export type KnownType = { depth: number, type: ResolvedType }

// SECTION Library

/**
 * Тип `let`: переменная без владельца (убрана упрощением как односторонняя) даёт `unknown`;
 * переменные, объявленные глубже самого `let`, в аннотации ещё не существуют, их члены выбрасываем.
 */
const emitUpper = (state: EmitState): ResolvedType => {
  const { owners, root } = state

  const group = mapTypeGroup(root.typeGroup, (inner, mapped) => ({
    ...mapped,
    primitives: inner.primitives,
    variables: new Set(Array.from(inner.variables).filter((id) => (owners.get(id)?.depth ?? Infinity) <= scopeDepth(root))),
  }), root.polarity)

  const type = emitGroup(state, group, root.polarity)

  return type.kind === 'unknown' || type.kind === 'never' ? resolvedUnknown : type
}

/** Глубина, до которой переменные видны в аннотации `let`: глубина стрелки с самим `let` (его параметры и все внешние входы) */
const scopeDepth = (root: Root) => isTypeVar(root.type) ? Math.max(root.depth, root.type.scope) : root.depth

/**
 * `known` — типы входов по id их переменной: убранная упрощением переменная входа в нижней границе let — это сам тип входа (если он объявлен не глубже let).
 */
const emitPassenger = (state: EmitState, known: ReadonlyMap<number, KnownType>): ResolvedType => {
  const { owners, root } = state
  const vars = collectVars(root.typeGroup)

  // верхняя граница: переменная без владельца ничего не требует от let
  if (!isPositivePolarity(root.polarity)) {
    return emitUpper(state)
  }

  const unowned = Array.from(root.typeGroup.variables).filter((id) => O.isNone(owners.get(id)))
  const isKnown = (id: number) => (known.get(id)?.depth ?? Infinity) <= scopeDepth(root)

  if (Array.from(vars).some((id) => O.isNone(owners.get(id)) && !isKnown(id))) {
    return resolvedUnknown
  }

  const group = mapTypeGroup(root.typeGroup, (inner, mapped) => ({
    ...mapped,
    primitives: inner.primitives,
    variables: new Set(Array.from(inner.variables).filter((id) => O.isSome(owners.get(id)) && (owners.get(id)?.depth ?? 0) <= scopeDepth(root))),
  }), root.polarity)

  const type = emitGroup(state, group, root.polarity)
  const knownTypes = unowned.map((id) => known.get(id)?.type).filter(O.isSome)
  const members = type.kind === 'never' ? knownTypes : [type, ...knownTypes]

  return members.length === 0 ? resolvedUnknown : resolvedUnion(members)
}

/** Для стрелки, чьё тело — другая стрелка, читайте только params: result вложенной стрелки эмитит её собственный корень. */
export const emitRoot = (root: Root, owners: Map<number, Root>, bounds: ReadonlyMap<number, ReadonlyArray<Atom>>, shapes: ShapeBounds, known: ReadonlyMap<number, KnownType> = new Map(), joins: ReadonlyMap<number, ReadonlySet<number>> = new Map(), roots: ReadonlyArray<Root> = []): EmittedSignature => {
  const state: EmitState = { bounds, generics: new Map(), joins, owners, root, roots, shapes }

  if (root.passenger) {
    return { generics: [], type: emitPassenger(state, known) }
  }

  const type = emitGroup(state, root.typeGroup, root.polarity)

  const generics = Array.from(state.generics, ([id, upperBound]) => ({ id, upperBound })).sort((a, b) => a.id - b.id)

  return { generics, type }
}
