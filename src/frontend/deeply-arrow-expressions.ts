import { ArrowExpression, Expression, isConstStatement, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  readonly arrowsToHandle: Set<ArrowExpression>
  readonly deeplyArrowExpressions: Set<Expression>
  readonly refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>
}

// SECTION Methods

export const getDeeplyArrowExpressions = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, term: RootConstStatement) => {
  const deeplyArrowExpressions = new Set<Expression>()
  const arrowsToHandle = new Set<ArrowExpression>()

  traverseTerm({
    deeplyArrowExpressions,
    refsDeclarations,
    arrowsToHandle,
  }, term)

  while (arrowsToHandle.size !== 0) {
    const [arrow] = arrowsToHandle.values()

    arrowsToHandle.delete(arrow)

    traverseTerm({
      deeplyArrowExpressions,
      refsDeclarations,
      arrowsToHandle,
    }, arrow.body)
  }

  return deeplyArrowExpressions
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

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'arrow-expression': {
      state.deeplyArrowExpressions.add(term)
      state.arrowsToHandle.add(term)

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
      const declaration = state.refsDeclarations.get(term)

      assert(O.isSome(declaration))

      if (N.isNull(declaration)) {
        break
      }

      if (!isConstStatement(declaration)) {
        break
      }

      if (state.deeplyArrowExpressions.has(declaration.value)) {
        state.deeplyArrowExpressions.add(term)
      }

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
