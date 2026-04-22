import { ArrowExpression, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  readonly currentDepth: number
  readonly termsDepths: Map<TraversableTerm, number>
  readonly arrowsDepths: Map<ArrowExpression, number>
  readonly refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>
}

// SECTION Methods

export const getTermsDepths = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, term: RootConstStatement) => {
  const termsDepths = new Map<TraversableTerm, number>()
  const arrowsDepths = new Map<ArrowExpression, number>()

  traverseTerm({
    refsDeclarations,
    currentDepth: 1,
    arrowsDepths,
    termsDepths,
  }, term)

  while (arrowsDepths.size !== 0) {
    const [[arrow, depth]] = arrowsDepths.entries()

    arrowsDepths.delete(arrow)

    for (const param of arrow.params) {
      termsDepths.set(param, depth)
    }

    traverseTerm({
      currentDepth: depth,
      refsDeclarations,
      arrowsDepths,
      termsDepths,
    }, arrow.body)
  }

  return termsDepths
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

      state.termsDepths.set(term, funcDepth)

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
      traverseTerm(state, term.target)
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

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'arrow-expression': {
      state.termsDepths.set(term, state.currentDepth)
      state.arrowsDepths.set(term, state.currentDepth + 1)

      break
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'const-statement': {
      traverseTerm(state, term.value)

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

    case 'while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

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

    case 'let-statement': {
      traverseTerm(state, term.value)

      state.termsDepths.set(term, state.currentDepth)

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

    case 'negation-expression': {
      traverseTerm(state, term.expression)

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'or-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)

      state.termsDepths.set(term, state.currentDepth)

      break
    }

    default: {
      F.absurd(term)
    }
  }
}
