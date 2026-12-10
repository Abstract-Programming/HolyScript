import type { ArrowExpression, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclarator } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray } from '../utils.ts'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  readonly arrowsDepths: Map<ArrowExpression, number>
  readonly currentDepth: number
  readonly refsDeclarations: ReadonlyMap<RefExpression, Nullable<ParameterDeclaration | VarDeclarator>>
  readonly termsDepths: Map<TraversableTerm, number>
}

// SECTION Methods

export const getTermsDepths = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<ParameterDeclaration | VarDeclarator>>, term: RootConstStatement) => {
  const termsDepths = new Map<TraversableTerm, number>()
  const arrowsDepths = new Map<ArrowExpression, number>()

  traverseTerm({
    arrowsDepths,
    currentDepth: 1,
    refsDeclarations,
    termsDepths,
  }, term)

  while (arrowsDepths.size > 0) {
    const [[arrow, depth]] = arrowsDepths.entries()

    arrowsDepths.delete(arrow)

    for (const param of arrow.params) {
      termsDepths.set(param, depth)
    }

    traverseTerm({
      arrowsDepths,
      currentDepth: depth,
      refsDeclarations,
      termsDepths,
    }, arrow.body)
  }

  return termsDepths
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'arrow-expression': {
      state.termsDepths.set(term, state.currentDepth)
      state.arrowsDepths.set(term, state.currentDepth + 1)

      break
    }

    case 'assignment-expression': {
      traverseTerm(state, term.target)
      traverseTerm(state, term.value)

      const valueDepth = state.termsDepths.get(term.value)

      assert(O.isSome(valueDepth))

      state.termsDepths.set(term, valueDepth)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)

      const expressionDepth = state.termsDepths.get(term.expression)

      assert(O.isSome(expressionDepth))

      state.termsDepths.set(term, expressionDepth)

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

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'block-statement': {
      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'const-declarator': {
      traverseTerm(state, term.value)

      const valueDepth = state.termsDepths.get(term.value)

      assert(O.isSome(valueDepth))

      state.termsDepths.set(term, valueDepth)

      break
    }

    case 'const-statement': {
      for (const declarator of term.declarators) {
        traverseTerm(state, declarator)
      }

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      state.termsDepths.set(term, state.currentDepth)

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
      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'for-await-of-statement':
    case 'for-of-statement': {
      traverseTerm(state, term.iterable)

      const iterableDepth = state.termsDepths.get(term.iterable)

      assert(O.isSome(iterableDepth))

      state.termsDepths.set(term.declarator, iterableDepth)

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

      state.termsDepths.set(term, funcDepth)

      break
    }

    case 'if-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.thenStatement)

      if (O.isSome(term.elseStatement)) {
        traverseTerm(state, term.elseStatement)
      }

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'let-declarator': {
      traverseTerm(state, term.value)

      const valueDepth = state.termsDepths.get(term.value)

      assert(O.isSome(valueDepth))

      state.termsDepths.set(term, valueDepth)

      break
    }

    case 'let-statement': {
      for (const declarator of term.declarators) {
        traverseTerm(state, declarator)
      }

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'negation-expression': {
      traverseTerm(state, term.expression)

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'or-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'ref-expression': {
      const declaration = state.refsDeclarations.get(term)

      assert(O.isSome(declaration))

      if (N.isNull(declaration)) {
        state.termsDepths.set(term, 0)

        break
      }

      const depth = state.termsDepths.get(declaration)

      assert(O.isSome(depth))

      state.termsDepths.set(term, depth)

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

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    default: {
      return term satisfies never
    }
  }
}
