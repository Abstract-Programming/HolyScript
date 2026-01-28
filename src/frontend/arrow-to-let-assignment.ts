import type { AssignmentStatement, Expression, LetStatement, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  arrowToLetAssignments: Array<AssignmentStatement | LetStatement>
  refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>
}

// SECTION Methods

export const getArrowToLetAssignments = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, term: RootConstStatement) => {
  const arrowToLetAssignments: Array<AssignmentStatement> = []

  traverseTerm({
    arrowToLetAssignments,
    refsDeclarations,
  }, term)

  return arrowToLetAssignments
}

const isDeeplyArrowExpression = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, expression: Expression) => {
  switch (expression.type) {
    case 'ref-expression': {
      const declaration = refsDeclarations.get(expression)

      assert(O.isSome(declaration))

      if (N.isNull(declaration)) {
        return false
      }

      switch (declaration.type) {
        case 'const-statement': {
          return isDeeplyArrowExpression(refsDeclarations, declaration.value)
        }

        case 'let-statement': {
          return false
        }

        case 'regular-parameter-declaration': {
          return false
        }

        default: {
          F.absurd(declaration)
        }
      }
    }

    case 'function-call-expression': {
      return false
    }

    case 'arrow-expression': {
      return true
    }

    default: {
      F.absurd(expression)
    }
  }
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      break
    }

    case 'ref-expression': {
      break
    }

    case 'const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'let-statement': {
      traverseTerm(state, term.value)

      if (isDeeplyArrowExpression(state.refsDeclarations, term.value)) {
        state.arrowToLetAssignments.push(term)
      }

      break
    }

    case 'regular-parameter-declaration': {
      F.never()
    }

    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'empty-return-statement': {
      break
    }

    case 'expression-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'assignment-statement': {
      traverseTerm(state, term.value)

      if (isDeeplyArrowExpression(state.refsDeclarations, term.value)) {
        state.arrowToLetAssignments.push(term)
      }

      break
    }

    case 'basic-for-statement': {
      if (O.isSome(term.init)) {
        traverseTerm(state, term.init)
      }

      if (O.isSome(term.condition)) {
        traverseTerm(state, term.condition)
      }

      if (O.isSome(term.update)) {
        traverseTerm(state, term.update)
      }

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'arrow-expression': {
      traverseTerm(state, term.body)

      break
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'block-statement': {
      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      break
    }

    case 'while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'if-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.thenStatement)

      if (O.isSome(term.elseStatement)) {
        traverseTerm(state, term.elseStatement)
      }

      break
    }

    default: {
      F.absurd(term)
    }
  }
}
