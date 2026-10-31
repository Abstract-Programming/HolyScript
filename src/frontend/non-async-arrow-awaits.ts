import type { ArrowExpression, Expression, ForAwaitOfStatement, RootConstStatement, TraversableTerm } from '../terms.ts'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray } from '../utils.ts'

// SECTION Types

type TraverseState = {
  readonly currentArrow: Option<ArrowExpression>
  readonly nonAsyncArrowAwaits: Map<ArrowExpression, Array<Expression | ForAwaitOfStatement>>
}

// SECTION Utils

const withCurrentArrow = (state: TraverseState, currentArrow: ArrowExpression) => ({ ...state, currentArrow })

// SECTION Methods

export const getNonAsyncArrowAwaits = (term: RootConstStatement) => {
  const nonAsyncArrowAwaits = new Map<ArrowExpression, Array<Expression | ForAwaitOfStatement>>()

  traverseTerm({ currentArrow: O.none, nonAsyncArrowAwaits }, term)

  return nonAsyncArrowAwaits
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'arrow-expression': {
      traverseTerm(withCurrentArrow(state, term), term.body)

      break
    }

    case 'assignment-expression': {
      traverseTerm(state, term.value)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)

      if (O.isSome(state.currentArrow) && !state.currentArrow.async) {
        MA.add(state.nonAsyncArrowAwaits, state.currentArrow, term)
      }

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

    case 'for-await-of-statement': {
      traverseTerm(state, term.iterable)
      traverseTerm(state, term.body)

      if (O.isSome(state.currentArrow) && !state.currentArrow.async) {
        MA.add(state.nonAsyncArrowAwaits, state.currentArrow, term)
      }

      break
    }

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
