import { isVarDeclaration, type ParameterDeclaration, type RootConstStatement, type TraversableTerm, type VarDeclaration } from '../terms.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// SECTION Types

export type DuplicateDeclarations = Array<ParameterDeclaration> | Array<VarDeclaration>

type TraverseState = {
  readonly duplicateDeclarations: Array<DuplicateDeclarations>
}

// SECTION Methods

export const findDuplicateDeclarations = (term: RootConstStatement) => {
  const duplicateDeclarations: Array<DuplicateDeclarations> = []

  traverseTerm({ duplicateDeclarations }, term)

  return duplicateDeclarations
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'arrow-expression': {
      const paramsNamesParams = new Map<string, Array<ParameterDeclaration>>()

      for (const param of term.params) {
        MA.add(paramsNamesParams, param.name, param)
      }

      for (const params of paramsNamesParams.values()) {
        if (params.length > 1) {
          state.duplicateDeclarations.push(params)
        }
      }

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
      const namesDeclarations = new Map<string, Array<VarDeclaration>>()

      for (const statement of term.statements) {
        if (isVarDeclaration(statement)) {
          MA.add(namesDeclarations, statement.name, statement)
        }
      }

      for (const params of namesDeclarations.values()) {
        if (params.length > 1) {
          state.duplicateDeclarations.push(params)
        }
      }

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

      break
    }

    default: {
      return F.absurd(term)
    }
  }
}
