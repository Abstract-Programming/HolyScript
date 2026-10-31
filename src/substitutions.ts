import { PrimitiveType } from './types.ts'

// MODULE Substitutions

// SECTION Basic types

export type VariableSubstitution = Readonly<{ id: number, kind: 'variable' }>

export type PrimitiveSubstitution = Readonly<{ kind: 'primitive', primitive: PrimitiveType['kind'] }>

// → ⊥ в ⊔ / ⊤ в ⊓, т.е. просто выкинуть из группы
export type RemoveSubstitution = Readonly<{ kind: 'remove' }>

// SECTION Composite types

export type Substitution =
  | PrimitiveSubstitution
  | RemoveSubstitution
  | VariableSubstitution

// SECTION Constructors

export const variableSubstitution = (id: number): VariableSubstitution => ({ id, kind: 'variable' })

export const primitiveSubstitution = (primitive: PrimitiveType['kind']): PrimitiveSubstitution => ({ kind: 'primitive', primitive })

export const removeSubstitution: RemoveSubstitution = { kind: 'remove' }

// SECTION Extractors

export const variableSubstitutionId = (substitution: VariableSubstitution): number => substitution.id

export const substitutionPrimitive = (substitution: PrimitiveSubstitution): PrimitiveType['kind'] => substitution.primitive

// SECTION Predicates

export const isVariableSubstitution = (substitution: Substitution) => substitution.kind === 'variable'

export const isPrimitiveSubstitution = (substitution: Substitution) => substitution.kind === 'primitive'

export const isRemoveSubstitution = (substitution: Substitution) => substitution.kind === 'remove'
