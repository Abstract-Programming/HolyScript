import { PrimitiveType } from './types.ts'

// MODULE Atoms

// SECTION Basic types

export type VariableAtom = `v${number}`

export type PrimitiveAtom = `p${PrimitiveType['kind']}`

// SECTION Composite types

export type Atom = PrimitiveAtom | VariableAtom

// SECTION Constants

export const variableAtomPrefix: VariableAtom extends `${infer prefix}${number}` ? prefix : never = 'v'

export const primitiveAtomPrefix: PrimitiveAtom extends `${infer prefix}${PrimitiveType['kind']}` ? prefix : never = 'p'

// SECTION Constructors

export const variableAtom = (id: number): VariableAtom => `${variableAtomPrefix}${id}`

export const primitiveAtom = (kind: PrimitiveType['kind']): PrimitiveAtom => `${primitiveAtomPrefix}${kind}`

// SECTION Extractors

export const variableAtomId = (atom: VariableAtom): number => Number.parseInt(atom.slice(variableAtomPrefix.length), 10)

export const primitiveAtomKind = (atom: PrimitiveAtom) => atom.slice(primitiveAtomPrefix.length) as PrimitiveType['kind']

// SECTION Predicates

export const isVariableAtom = (atom: Atom): atom is VariableAtom => atom.startsWith(variableAtomPrefix)

export const isPrimitiveAtom = (atom: Atom): atom is PrimitiveAtom => atom.startsWith(primitiveAtomPrefix)
