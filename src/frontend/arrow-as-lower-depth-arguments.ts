import { Expression, RootConstStatement, TraversableTerm } from '../terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  readonly arrowsAsLowerDepthArguments: Array<Expression>
  readonly deeplyArrowExpressions: ReadonlySet<Expression>
  readonly termsDepths: ReadonlyMap<TraversableTerm, number>
}

// SECTION Methods

export const getArrowsAsLowerDepthArguments = (termsDepths: ReadonlyMap<TraversableTerm, number>, deeplyArrowExpressions: ReadonlySet<Expression>, term: RootConstStatement) => {
  const arrowsAsLowerDepthArguments: Array<Expression> = []

  traverseTerm({
    arrowsAsLowerDepthArguments,
    deeplyArrowExpressions,
    termsDepths,
  }, term)

  return arrowsAsLowerDepthArguments
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'regular-parameter-declaration': {
      F.never()
    }

    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      const funcDepth = state.termsDepths.get(term.func)

      assert(O.isSome(funcDepth))

      for (const arg of term.args) {
        if (!state.deeplyArrowExpressions.has(arg)) {
          continue
        }

        const argDepth = state.termsDepths.get(arg)

        assert(O.isSome(argDepth))

        if (argDepth < funcDepth) {
          state.arrowsAsLowerDepthArguments.push(arg)
        }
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

    case 'root-const-statement': {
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
