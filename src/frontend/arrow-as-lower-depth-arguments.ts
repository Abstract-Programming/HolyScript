import type { Expression, RootConstStatement, TraversableTerm } from '../terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray } from '../utils.ts'
import assert from 'node:assert'

// Detects function calls whose argument is an arrow expression or ref to an arrow expression and the callee is declared deeper than that arrow expression.
//
// Example:
//
// const a = () => {
//   const b = () => {} // b.depth = 2
//   const c = (d) => { d(b) } // d.depth = 3 -> 2 < 3 -> error
// }
//
// This must be prohibited to support rank-1 inference only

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
    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'arrow-expression': {
      traverseTerm(state, term.body)

      break
    }

    case 'assignment-expression': {
      traverseTerm(state, term.value)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)

      break
    }

    case 'basic-for-statement': {
      if (O.isSome(term.init)) {
        if (isArray(term.init)) {
          for (const statement of term.init) {
            traverseTerm(state, statement)
          }
        } else {
          traverseTerm(state, term.init)
        }
      }

      if (O.isSome(term.condition)) {
        traverseTerm(state, term.condition)
      }

      for (const statement of term.update) {
        traverseTerm(state, statement)
      }

      traverseTerm(state, term.body)

      break
    }

    case 'block-statement': {
      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      break
    }

    case 'const-declarator': {
      traverseTerm(state, term.value)

      break
    }

    case 'const-statement': {
      for (const declarator of term.declarators) {
        traverseTerm(state, declarator)
      }

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'empty-return-statement': {
      break
    }

    case 'expression-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'for-of-declarator': {
      return F.never()
    }

    case 'for-await-of-statement':
    case 'for-of-statement': {
      traverseTerm(state, term.iterable)
      traverseTerm(state, term.body)

      break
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

    case 'if-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.thenStatement)

      if (O.isSome(term.elseStatement)) {
        traverseTerm(state, term.elseStatement)
      }

      break
    }

    case 'let-declarator': {
      traverseTerm(state, term.value)

      break
    }

    case 'let-statement': {
      for (const declarator of term.declarators) {
        traverseTerm(state, declarator)
      }

      break
    }

    case 'negation-expression': {
      traverseTerm(state, term.expression)

      break
    }

    case 'or-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'ref-expression': {
      break
    }

    case 'regular-parameter-declaration': {
      return F.never()
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    default: {
      return term satisfies never
    }
  }
}
