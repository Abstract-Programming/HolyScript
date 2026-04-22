import type { ParameterDeclaration, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isVarDeclaration } from '../terms.ts'

// SECTION Types

export type DuplicateDeclarations = Array<VarDeclaration> | Array<ParameterDeclaration>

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
    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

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

    case 'return-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'const-statement': {
      traverseTerm(state, term.value)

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

    case 'while-statement': {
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
