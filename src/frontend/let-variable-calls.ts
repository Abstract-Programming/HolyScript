import { FunctionCallExpression, isConstStatement, isLetStatement, isParameterDeclaration, isRefExpression, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// SECTION Types

type traverseTerm = {
  refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>
  letVariableCalls: Array<FunctionCallExpression>
}

// SECTION Utils

const deepRefDeclaration = (state: traverseTerm, ref: RefExpression) => {
  const declaration = state.refsDeclarations.get(ref)

  assert(O.isSome(declaration))

  if (N.isNull(declaration)) {
    return null
  }

  if (isConstStatement(declaration) && isRefExpression(declaration.value)) {
    return deepRefDeclaration(state, declaration.value)
  }

  return declaration
}

// SECTION Methods

export const getLetVariableCalls = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, term: RootConstStatement) => {
  const letVariableCalls: Array<FunctionCallExpression> = []

  traverseTerm({
    letVariableCalls,
    refsDeclarations,
  }, term)

  return letVariableCalls
}

const traverseTerm = (state: traverseTerm, term: TraversableTerm) => {
  switch (term.type) {
    case 'regular-parameter-declaration': {
      F.never()
    }

    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      if (isRefExpression(term.func)) {
        const declaration = deepRefDeclaration(state, term.func)

        if (N.isSome(declaration) && isLetStatement(declaration)) {
          state.letVariableCalls.push(term)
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
      traverseTerm(state, term.body)
      traverseTerm(state, term.condition)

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
