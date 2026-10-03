import type { Expression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// MODULE Declaration in itself usage check

// SECTION Types

export type SelfUsage = [VarDeclaration, Expression]

type TraverseState = {
  readonly declarationTerm: Option<VarDeclaration>
  readonly selfUsages: Array<SelfUsage>
}

// SECTION Library

const selfUsage = (declaration: VarDeclaration, usage: Expression) => [declaration, usage] satisfies SelfUsage

// SECTION Utils

const withDeclarationTerm = (state: TraverseState, declarationTerm: Option<VarDeclaration>) => ({ ...state, declarationTerm })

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
      const newState = withDeclarationTerm(state, O.none)

      traverseTerm(newState, term.body)

      break
    }

    case 'assignment-statement': {
      assert(O.isNone(state.declarationTerm))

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
      assert(O.isNone(state.declarationTerm))

      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      break
    }

    case 'const-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(withDeclarationTerm(state, term), term.value)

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
      assert(O.isNone(state.declarationTerm))

      traverseTerm(state, term.condition)
      traverseTerm(state, term.thenStatement)

      if (O.isSome(term.elseStatement)) {
        traverseTerm(state, term.elseStatement)
      }

      break
    }

    case 'let-statement': {
      assert(O.isNone(state.declarationTerm))

      traverseTerm(withDeclarationTerm(state, term), term.value)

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
      return F.absurd(term)
    }
  }
}
