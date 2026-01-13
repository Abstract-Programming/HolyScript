import type { AssignmentStatement, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { concat } from '../utils.ts'
import assert from 'node:assert'

// SECTION Constants

const noBadAssignments: Array<AssignmentStatement> = []

// SECTION Methods

export const findNonLetAssignments = (refsDeclarations: Map<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, term: RootConstStatement) => traverseTerm(refsDeclarations, term)

const traverseTerm = (refsDeclarations: Map<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, term: TraversableTerm): Array<AssignmentStatement> => {
  switch (term.type) {
    case 'root-const-statement': {
      return traverseTerm(refsDeclarations, term.value)
    }

    case 'regular-parameter-declaration': {
      return noBadAssignments
    }

    case 'function-call-expression': {
      const funcResult = traverseTerm(refsDeclarations, term.func)
      const argsResults = term.args.flatMap(arg => traverseTerm(refsDeclarations, arg))

      return concat(funcResult, argsResults)
    }

    case 'empty-return-statement': {
      return noBadAssignments
    }

    case 'expression-statement': {
      return traverseTerm(refsDeclarations, term.expression)
    }

    case 'assignment-statement': {
      const declaration = refsDeclarations.get(term.target)

      assert(O.isSome(declaration))

      return N.isNull(declaration) || declaration.type !== 'let-statement' ? [term] : noBadAssignments
    }

    case 'basic-for-statement': {
      const initResult = O.fold(term.init, init => traverseTerm(refsDeclarations, init), noBadAssignments)
      const conditionResult = O.fold(term.condition, condition => traverseTerm(refsDeclarations, condition), noBadAssignments)
      const updateResult = O.fold(term.update, update => traverseTerm(refsDeclarations, update), noBadAssignments)
      const bodyResult = traverseTerm(refsDeclarations, term.body)

      return concat(initResult, conditionResult, updateResult, bodyResult)
    }

    case 'do-while-statement': {
      const conditionResult = traverseTerm(refsDeclarations, term.condition)
      const bodyResult = traverseTerm(refsDeclarations, term.body)

      return concat(conditionResult, bodyResult)
    }

    case 'arrow-expression': {
      return traverseTerm(refsDeclarations, term.body)
    }

    case 'return-statement': {
      return traverseTerm(refsDeclarations, term.expression)
    }

    case 'const-statement': {
      return traverseTerm(refsDeclarations, term.value)
    }

    case 'block-statement': {
      return term.statements.flatMap(statement => traverseTerm(refsDeclarations, statement))
    }

    case 'while-statement': {
      const conditionResult = traverseTerm(refsDeclarations, term.condition)
      const bodyResult = traverseTerm(refsDeclarations, term.body)

      return concat(conditionResult, bodyResult)
    }

    case 'ref-expression': {
      return noBadAssignments
    }

    case 'let-statement': {
      return O.fold(term.value, value => traverseTerm(refsDeclarations, value), noBadAssignments)
    }

    case 'if-statement': {
      const conditionResult = traverseTerm(refsDeclarations, term.condition)
      const thenResult = traverseTerm(refsDeclarations, term.thenStatement)
      const elseResult = O.fold(term.elseStatement, elseStatement => traverseTerm(refsDeclarations, elseStatement), noBadAssignments)

      return concat(conditionResult, thenResult, elseResult)
    }

    default: {
      F.absurd(term)
    }
  }
}
