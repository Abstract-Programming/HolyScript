import type { EmittedSignature } from './signatures.ts'
import type { ShapeBounds } from './shape-bounds.ts'
import type { EmitState } from './emit-group.ts'
import type { Owners, Root } from './roots.ts'
import { emitGroup } from './emit-group.ts'
import type { Atom } from './atoms.ts'

// MODULE Emit

// SECTION Library

/** Для стрелки, чьё тело — другая стрелка, читайте только params: result вложенной стрелки эмитит её собственный корень. */
export const emitRoot = (root: Root, owners: Owners, bounds: ReadonlyMap<number, ReadonlyArray<Atom>>, shapes: ShapeBounds): EmittedSignature => {
  const state: EmitState = { bounds, generics: new Map(), owners, root, shapes }

  const type = emitGroup(state, root.compact, root.polarity)

  const generics = Array.from(state.generics, ([id, upperBound]) => ({ id, upperBound })).sort((a, b) => a.id - b.id)

  return { generics, type }
}
