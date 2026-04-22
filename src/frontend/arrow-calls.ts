import type { Expression, FunctionCallExpression, RootConstStatement, TraversableTerm } from '../terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// SECTION Types

type TraverseState = {
  readonly arrowCalls: Array<FunctionCallExpression>
  readonly deeplyArrowExpressions: ReadonlySet<Expression>
}

// SECTION Methods

export const getArrowCalls = (deeplyArrowExpressions: ReadonlySet<Expression>, term: RootConstStatement) => {
  const arrowCalls: Array<FunctionCallExpression> = []

  traverseTerm({
    deeplyArrowExpressions,
    arrowCalls,
  }, term)

  return arrowCalls
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      if (state.deeplyArrowExpressions.has(term.func)) {
        state.arrowCalls.push(term)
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
