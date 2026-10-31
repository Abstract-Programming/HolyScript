import { type ArrowExpression, type Expression, isConstDeclarator, type ParameterDeclaration, type RefExpression, type RootConstStatement, type TraversableTerm, type VarDeclarator } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray } from '../utils.ts'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  readonly arrowsToHandle: Set<ArrowExpression>
  readonly deeplyArrowExpressions: Set<Expression>
  readonly refsDeclarations: ReadonlyMap<RefExpression, Nullable<ParameterDeclaration | VarDeclarator>>
}

// SECTION Methods

export const getDeeplyArrowExpressions = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<ParameterDeclaration | VarDeclarator>>, term: RootConstStatement) => {
  const deeplyArrowExpressions = new Set<Expression>()
  const arrowsToHandle = new Set<ArrowExpression>()

  traverseTerm({
    arrowsToHandle,
    deeplyArrowExpressions,
    refsDeclarations,
  }, term)

  while (arrowsToHandle.size > 0) {
    const [arrow] = arrowsToHandle.values()

    arrowsToHandle.delete(arrow)

    traverseTerm({
      arrowsToHandle,
      deeplyArrowExpressions,
      refsDeclarations,
    }, arrow.body)
  }

  return deeplyArrowExpressions
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'arrow-expression': {
      state.deeplyArrowExpressions.add(term)
      state.arrowsToHandle.add(term)

      break
    }

    case 'assignment-expression': {
      traverseTerm(state, term.target)
      traverseTerm(state, term.value)

      if (state.deeplyArrowExpressions.has(term.value)) {
        state.deeplyArrowExpressions.add(term)
      }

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
      const declaration = state.refsDeclarations.get(term)

      assert(O.isSome(declaration))

      if (N.isNull(declaration)) {
        break
      }

      if (!isConstDeclarator(declaration)) {
        break
      }

      if (state.deeplyArrowExpressions.has(declaration.value)) {
        state.deeplyArrowExpressions.add(term)
      }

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
