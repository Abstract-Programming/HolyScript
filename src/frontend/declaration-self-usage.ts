import type { Expression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { concat } from '../utils.ts'
import assert from 'node:assert'

// MODULE Declaration in itself usage check

// SECTION Types

export type SelfUsage = readonly [VarDeclaration, Expression]

// SECTION Constants

const noUsages: ReadonlyArray<SelfUsage> = []

// SECTION Library

const selfUsage = (declaration: VarDeclaration, usage: Expression) => <const>[declaration, usage]

// SECTION Methods

export const findDeclarationSelfUsages = (term: RootConstStatement) => traverseTerm(O.none, term)

const traverseTerm = (declarationTerm: Option<VarDeclaration>, term: TraversableTerm): ReadonlyArray<SelfUsage> => {
  switch (term.type) {
    case 'regular-parameter-declaration': {
      assert(O.isNone(declarationTerm))

      return noUsages
    }

    case 'function-call-expression': {
      const funcResult = traverseTerm(declarationTerm, term.func)
      const argsResults = term.args.flatMap(arg => traverseTerm(declarationTerm, arg))


      return concat(funcResult, argsResults)
    }

    case 'empty-return-statement': {
      assert(O.isNone(declarationTerm))

      return noUsages
    }

    case 'expression-statement': {
      assert(O.isNone(declarationTerm))

      return traverseTerm(declarationTerm, term.expression)
    }

    case 'assignment-statement': {
      assert(O.isNone(declarationTerm))

      return traverseTerm(declarationTerm, term.value)
    }

    case 'root-const-statement': {
      assert(O.isNone(declarationTerm))

      return traverseTerm(declarationTerm, term.value)
    }

    case 'basic-for-statement': {
      assert(O.isNone(declarationTerm))

      const initResult = O.map(term.init, init => traverseTerm(declarationTerm, init)) ?? noUsages
      const conditionResult = O.map(term.condition, condition => traverseTerm(declarationTerm, condition)) ?? noUsages
      const updateResult = O.map(term.update, update => traverseTerm(declarationTerm, update)) ?? noUsages
      const bodyResult = traverseTerm(declarationTerm, term.body)

      return concat(initResult, conditionResult, updateResult, bodyResult)
    }

    case 'do-while-statement': {
      assert(O.isNone(declarationTerm))

      const conditionResult = traverseTerm(declarationTerm, term.condition)
      const bodyResult = traverseTerm(declarationTerm, term.body)

      return concat(conditionResult, bodyResult)
    }

    case 'arrow-expression': {
      const paramsResult = term.params.flatMap(param => traverseTerm(O.none, param))
      const bodyResult = traverseTerm(O.none, term.body)

      return concat(paramsResult, bodyResult)
    }

    case 'return-statement': {
      assert(O.isNone(declarationTerm))

      return traverseTerm(declarationTerm, term.expression)
    }

    case 'const-statement': {
      assert(O.isNone(declarationTerm))

      return traverseTerm(term, term.value)
    }

    case 'block-statement': {
      assert(O.isNone(declarationTerm))

      return term.statements.flatMap(statement => traverseTerm(declarationTerm, statement))
    }

    case 'while-statement': {
      assert(O.isNone(declarationTerm))

      const conditionResult = traverseTerm(declarationTerm, term.condition)
      const bodyResult = traverseTerm(declarationTerm, term.body)

      return concat(conditionResult, bodyResult)
    }

    case 'ref-expression': {
      return O.isSome(declarationTerm) && declarationTerm.name === term.name
        ? [selfUsage(declarationTerm, term)]
        : noUsages
    }

    case 'let-statement': {
      assert(O.isNone(declarationTerm))

      return O.map(term.value, value => traverseTerm(term, value)) ?? noUsages
    }

    case 'if-statement': {
      assert(O.isNone(declarationTerm))

      const conditionResult = traverseTerm(declarationTerm, term.condition)
      const thenResult = traverseTerm(declarationTerm, term.thenStatement)
      const elseResult = O.map(term.elseStatement, elseStatement => traverseTerm(declarationTerm, elseStatement)) ?? noUsages

      return concat(conditionResult, thenResult, elseResult)
    }

    default: {
      F.absurd(term)
    }
  }
}
