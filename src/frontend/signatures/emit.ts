import type { EmittedSignature } from './signatures.ts'
import { emitGroup, EmitState } from './emit-group.ts'
import type { ShapeBounds } from './shape-bounds.ts'
import type { Atom } from '../../atoms.ts'
import { isPositivePolarity } from '../../polarities.ts'
import { collectVars, type Root } from './roots.ts'
import { resolvedUnknown, type ResolvedType } from '../../resolved-types.ts'
import { mapTypeGroup } from '../../type-groups.ts'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Emit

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
    variables: new Set(Array.from(inner.variables).filter((id) => (owners.get(id)?.depth ?? Infinity) <= root.depth)),
  }), root.polarity)

  const type = emitGroup(state, group, root.polarity)

  return type.kind === 'unknown' || type.kind === 'never' ? resolvedUnknown : type
}

const emitPassenger = (state: EmitState): ResolvedType => {
  const { owners, root } = state
  const vars = collectVars(root.typeGroup)

  // верхняя граница: переменная без владельца ничего не требует от let
  if (!isPositivePolarity(root.polarity)) {
    return emitUpper(state)
  }

  if (Array.from(vars).some((id) => O.isNone(owners.get(id)))) {
    return resolvedUnknown
  }

  const group = mapTypeGroup(root.typeGroup, (inner, mapped) => ({
    ...mapped,
    primitives: inner.primitives,
    variables: new Set(Array.from(inner.variables).filter((id) => (owners.get(id)?.depth ?? 0) <= root.depth)),
  }), root.polarity)

  const type = emitGroup(state, group, root.polarity)

  return type.kind === 'never' ? resolvedUnknown : type
}

/** Для стрелки, чьё тело — другая стрелка, читайте только params: result вложенной стрелки эмитит её собственный корень. */
export const emitRoot = (root: Root, owners: Map<number, Root>, bounds: ReadonlyMap<number, ReadonlyArray<Atom>>, shapes: ShapeBounds): EmittedSignature => {
  const state: EmitState = { bounds, generics: new Map(), owners, root, shapes }

  if (root.passenger) {
    return { generics: [], type: emitPassenger(state) }
  }

  const type = emitGroup(state, root.typeGroup, root.polarity)

  const generics = Array.from(state.generics, ([id, upperBound]) => ({ id, upperBound })).sort((a, b) => a.id - b.id)

  return { generics, type }
}
