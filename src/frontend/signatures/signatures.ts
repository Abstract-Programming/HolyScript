import type { ResolvedType } from '../../resolved-types.ts'

// MODULE Signatures

// SECTION Types

export type Generic = { id: number, upperBound: ResolvedType }

export type EmittedSignature = {
  /** только generic'и этой стрелки; внешние (объявленные выше) сюда не попадают */
  generics: ReadonlyArray<Generic>
  type: ResolvedType
}
