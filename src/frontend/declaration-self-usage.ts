import type { Expression, RootConstStatement, TraversableTerm, VarDeclarator } from '../terms.ts'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray } from '../utils.ts'
import assert from 'node:assert'

// MODULE Declaration in itself usage check

// SECTION Types

export type SelfUsage = [VarDeclarator, Expression]

type TraverseState = {
  readonly declarationTerm: Option<VarDeclarator>
  readonly selfUsages: Array<SelfUsage>
}

// SECTION Library

const selfUsage = (declaration: VarDeclarator, usage: Expression) => [declaration, usage] satisfies SelfUsage

// SECTION Utils

const withDeclaratorTerm = (state: TraverseState, declarationTerm: Option<VarDeclarator>) => ({ ...state, declarationTerm })

// SECTION Methods

export const findDeclarationSelfUsages = (term: RootConstStatement) => {
  const selfUsages: Array<SelfUsage> = []

  traverseTerm({ declarationTerm: O.none, selfUsages }, term)

  return selfUsages
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'arrow-expression': {
      const newState = withDeclaratorTerm(state, O.none)

      traverseTerm(newState, term.body)

      break
    }

    case 'assignment-expression': {
      traverseTerm(state, term.target)
      traverseTerm(state, term.value)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)

      break
    }

    case 'basic-for-statement': {
      assert(O.isNone(state.declarationTerm))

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
      assert(O.isNone(state.declarationTerm))

      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      break
    }

    case 'const-declarator': {
      const newState = withDeclaratorTerm(state, term)

      traverseTerm(newState, term.value)

      break
    }

    case 'const-statement': {
      assert(O.isNone(state.declarationTerm))

      for (const declarator of term.declarators) {
        traverseTerm(state, declarator)
      }

      break
    }

    case 'do-while-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'empty-return-statement': {
      assert(O.isNone(state.declarationTerm))

      break
    }

    case 'expression-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.expression)

      break
    }

    case 'for-of-declarator': {
      return F.never()
    }

    case 'for-await-of-statement':
    case 'for-of-statement': {
      assert(O.isNone(state.declarationTerm))

      // переменная цикла появляется в области видимости только в теле, поэтому в iterable на неё сослаться нельзя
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
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.condition)
      traverseTerm(state, term.thenStatement)

      if (O.isSome(term.elseStatement)) {
        traverseTerm(state, term.elseStatement)
      }

      break
    }

    case 'let-declarator': {
      traverseTerm(withDeclaratorTerm(state, term), term.value)

      break
    }

    case 'let-statement': {
      assert(O.isNone(state.declarationTerm))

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
      if (O.isSome(state.declarationTerm) && state.declarationTerm.name === term.name) {
        state.selfUsages.push(selfUsage(state.declarationTerm, term))
      }

      break
    }

    case 'regular-parameter-declaration': {
      return F.never()
    }

    case 'return-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.expression)

      break
    }

    case 'root-const-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.value)

      break
    }

    case 'while-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    default: {
      return term satisfies never
    }
  }
}
