import { isLetStatement, Expression, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as NL from '@awerlogus/data-types/lib/nilable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  readonly varDeclarationsValues: Map<VarDeclaration, Array<Expression>>
  readonly refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>
}

// SECTION Methods

export const getLetVariablesAssignedValues = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, term: RootConstStatement) => {
  const varDeclarationsValues = new Map<VarDeclaration, Array<Expression>>()

  traverseTerm({ varDeclarationsValues, refsDeclarations }, term)

  return varDeclarationsValues
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'let-statement': {
      MA.add(state.varDeclarationsValues, term, term.value)

      traverseTerm(state, term.value)

      break
    }

    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      break
    }

    case 'arrow-expression': {
      traverseTerm(state, term.body)

      break
    }

    case 'ref-expression': {
      break
    }

    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'regular-parameter-declaration': {
      F.never()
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

      const declaration = state.refsDeclarations.get(term.target)

      assert(NL.isSome(declaration) && isLetStatement(declaration))

      MA.add(state.varDeclarationsValues, declaration, term.value)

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

    default: {
      F.absurd(term)
    }
  }
}
