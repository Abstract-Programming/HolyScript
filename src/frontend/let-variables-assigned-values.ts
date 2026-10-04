import { Expression, isLetStatement, LetStatement, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as NL from '@awerlogus/data-types/lib/nilable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  readonly letVariablesValues: Map<LetStatement, Array<Expression>>
  readonly refsDeclarations: ReadonlyMap<RefExpression, Nullable<ParameterDeclaration | VarDeclaration>>
}

// SECTION Methods

export const getLetStatementsAssignedValues = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<ParameterDeclaration | VarDeclaration>>, term: RootConstStatement) => {
  const letVariablesValues = new Map<LetStatement, Array<Expression>>()

  traverseTerm({ letVariablesValues, refsDeclarations }, term)

  return letVariablesValues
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

      const declaration = state.refsDeclarations.get(term.target)

      assert(NL.isSome(declaration) && isLetStatement(declaration))

      MA.add(state.letVariablesValues, declaration, term.value)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)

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

    case 'block-statement': {
      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      break
    }

    case 'const-statement': {
      traverseTerm(state, term.value)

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

    case 'for-of-statement': {
      return F.absurd(term)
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

    case 'let-statement': {
      MA.add(state.letVariablesValues, term, term.value)

      traverseTerm(state, term.value)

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
      return F.absurd(term)
    }
  }
}
