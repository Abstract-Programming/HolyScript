import type { Polarity } from '../../polarity.ts'
import type { Prim } from './compact.ts'

// MODULE Atoms

// SECTION Types

/** Атом co-occurrence: переменная или примитив. Строка, чтобы атомы сравнивались как значения в `Set`. */
export type VarAtom = `v${number}`

export type PrimAtom = `p${Prim}`

export type Atom = PrimAtom | VarAtom

// SECTION Library

export const occurrenceKey = (id: number, polarity: Polarity) => `${id}${polarity}`

export const occurrenceId = (key: string) => Number(key.slice(0, -1))

export const varAtom = (id: number): VarAtom => `v${id}`

export const primAtom = (prim: Prim): PrimAtom => `p${prim}`

export const isVarAtom = (atom: Atom): atom is VarAtom => atom.startsWith('v')

export const atomId = (atom: VarAtom) => Number(atom.slice(1))

export const atomPrim = (atom: PrimAtom) => atom.slice(1) as Prim

export const atomLabel = (atom: Atom) => isVarAtom(atom) ? `$${atomId(atom)}` : atomPrim(atom)
