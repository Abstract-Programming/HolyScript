import { isVarDeclaration, type ParameterDeclaration, type RootConstStatement, type TraversableTerm, type VarDeclarator } from '../terms.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray } from '../utils.ts'

// SECTION Types

export type DuplicateDeclarations = Array<ParameterDeclaration> | Array<VarDeclarator>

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
      const namesDeclarators = new Map<string, Array<VarDeclarator>>()

      for (const statement of term.statements) {
        if (isVarDeclaration(statement)) {
          for (const declarator of statement.declarators) {
            MA.add(namesDeclarators, declarator.name, declarator)
          }
        }
      }

      for (const declarators of namesDeclarators.values()) {
        if (declarators.length > 1) {
          state.duplicateDeclarations.push(declarators)
        }
      }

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
      return term satisfies never
    }
  }
}
