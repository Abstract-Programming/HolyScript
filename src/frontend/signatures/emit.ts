import type { EmittedSignature } from './signatures.ts'
import { emitGroup, EmitState } from './emit-group.ts'
import type { ShapeBounds } from './shape-bounds.ts'
import type { Atom } from '../../atoms.ts'
import type { Root } from './roots.ts'

// MODULE Emit

// SECTION Library

/** Для стрелки, чьё тело — другая стрелка, читайте только params: result вложенной стрелки эмитит её собственный корень. */
export const emitRoot = (root: Root, owners: Map<number, Root>, bounds: ReadonlyMap<number, ReadonlyArray<Atom>>, shapes: ShapeBounds): EmittedSignature => {
  const state: EmitState = { bounds, generics: new Map(), owners, root, shapes }

  const type = emitGroup(state, root.typeGroup, root.polarity)

  const generics = Array.from(state.generics, ([id, upperBound]) => ({ id, upperBound })).sort((a, b) => a.id - b.id)

  return { generics, type }
}
