import type { Expression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// MODULE Declaration in itself usage check

// SECTION Types

export type SelfUsage = [VarDeclaration, Expression]

type TraverseState = {
  readonly selfUsages: Array<SelfUsage>
  readonly declarationTerm: Option<VarDeclaration>
}

// SECTION Library

const selfUsage = (declaration: VarDeclaration, usage: Expression) => [declaration, usage] satisfies SelfUsage

// SECTION Utils

const withDeclarationTerm = (state: TraverseState, declarationTerm: Option<VarDeclaration>) => ({ ...state, declarationTerm })

// SECTION Methods

export const findDeclarationSelfUsages = (term: RootConstStatement) => {
  const selfUsages: Array<SelfUsage> = []

  traverseTerm({ selfUsages, declarationTerm: O.none }, term)

  return selfUsages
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
      assert(O.isNone(state.declarationTerm))

      break
    }

    case 'expression-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.expression)

      break
    }

    case 'assignment-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.value)

      break
    }

    case 'root-const-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.value)

      break
    }

    case 'basic-for-statement': {
      assert(O.isNone(state.declarationTerm))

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
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'arrow-expression': {
      const newState = withDeclarationTerm(state, O.none)

      traverseTerm(newState, term.body)

      break
    }

    case 'return-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.expression)

      break
    }

    case 'const-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(withDeclarationTerm(state, term), term.value)

      break
    }

    case 'block-statement': {
      assert(O.isNone(state.declarationTerm))

      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      break
    }

    case 'while-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'ref-expression': {
      if (O.isSome(state.declarationTerm) && state.declarationTerm.name === term.name) {
        state.selfUsages.push(selfUsage(state.declarationTerm, term))
      }

      break
    }

    case 'let-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(withDeclarationTerm(state, term), term.value)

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
