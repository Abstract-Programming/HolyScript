import { isBlockStatement, ArrowExpression, Expression, RootConstStatement, TraversableTerm } from '../terms.ts'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  readonly currentArrow: Option<ArrowExpression>
  readonly arrowsReturnedExpressions: Map<ArrowExpression, Array<Expression>>
}

// SECTION Utils

const withCurrentArrow = (state: TraverseState, currentArrow: ArrowExpression) => ({ ...state, currentArrow })

// SECTION Methods

export const getArrowsReturnedExpressions = (term: RootConstStatement) => {
  const arrowsReturnedExpressions = new Map<ArrowExpression, Array<Expression>>()

  traverseTerm({ arrowsReturnedExpressions, currentArrow: O.none }, term)

  return arrowsReturnedExpressions
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'regular-parameter-declaration': {
      F.never()
    }

    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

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

      traverseTerm(state, term.body)

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'arrow-expression': {
      traverseTerm(withCurrentArrow(state, term), term.body)

      if (!isBlockStatement(term.body)) {
        MA.add(state.arrowsReturnedExpressions, term, term.body)
      }

      break
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      assert(O.isSome(state.currentArrow))

      MA.add(state.arrowsReturnedExpressions, state.currentArrow, term.expression)

      break
    }

    case 'const-statement': {
      traverseTerm(state, term.value)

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

    case 'ref-expression': {
      break
    }

    case 'let-statement': {
      traverseTerm(state, term.value)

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

    case 'negation-expression': {
      traverseTerm(state, term.expression)

      break
    }

    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'or-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)

      break
    }

    default: {
      F.absurd(term)
    }
  }
}
