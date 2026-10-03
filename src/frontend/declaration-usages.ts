import type { ParameterDeclaration, RefExpression, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as MS from '@awerlogus/data-types/lib/map-set.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'

// SECTION Methods

export const getDeclarationUsages = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<ParameterDeclaration | VarDeclaration>>) => {
  const declarationsRefs = new Map<ParameterDeclaration | VarDeclaration, Set<RefExpression>>()

  for (const [ref, declaration] of refsDeclarations) {
    if (N.isSome(declaration)) {
      MS.add(declarationsRefs, declaration, ref)
    }
  }

  return declarationsRefs
}
