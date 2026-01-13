import type { ArrowExpression, returnStatement, RootConstStatement, Term, TraversableTerm } from '../terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { mergeMaps } from '../utils.ts'

// SECTION Types

export type ArrowTotality = 'total' | 'partial' | 'empty'

type TraverseState = {
  emptyReturnContainingStatements: Set<Term>
  returnContainingStatements: Set<Term>
  returningStatements: Set<Term>
}

// SECTION Constants

const noArrows = new Map<ArrowExpression, ArrowTotality>()

// SECTION Methods

export const getArrowsTotalities = (term: RootConstStatement) => traverseTerm({
  emptyReturnContainingStatements: new Set(),
  returnContainingStatements: new Set(),
  returningStatements: new Set(),
}, term)

const traverseTerm = (state: TraverseState, term: TraversableTerm): Map<ArrowExpression, ArrowTotality> => {
  switch (term.type) {
    case 'regular-parameter-declaration': {
      return noArrows
    }

    case 'function-call-expression': {
      const funcResult = traverseTerm(state, term.func)
      const argsResult = term.args.map(arg => traverseTerm(state, arg))

      return mergeMaps(funcResult, ...argsResult)
    }

    case 'empty-return-statement': {
      state.emptyReturnContainingStatements.add(term)

      return noArrows
    }

    case 'expression-statement': {
      return traverseTerm(state, term.expression)
    }

    case 'assignment-statement': {
      return traverseTerm(state, term.value)
    }

    case 'root-const-statement': {
      return traverseTerm(state, term.value)
    }

    case 'basic-for-statement': {
      const initResult = O.fold(term.init, init => traverseTerm(state, init), noArrows)
      const conditionResult = O.fold(term.condition, condition => traverseTerm(state, condition), noArrows)
      const updateResult = O.fold(term.update, update => traverseTerm(state, update), noArrows)
      const bodyResult = traverseTerm(state, term.body)

      if (state.emptyReturnContainingStatements.has(term.body)) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (state.returnContainingStatements.has(term.body)) {
        state.returnContainingStatements.add(term)
      }

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

      return mergeMaps(initResult, conditionResult, updateResult, bodyResult)
    }

    case 'do-while-statement': {
      const conditionResult = traverseTerm(state, term.condition)
      const bodyResult = traverseTerm(state, term.body)

      if (state.emptyReturnContainingStatements.has(term.body)) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (state.returnContainingStatements.has(term.body)) {
        state.returnContainingStatements.add(term)
      }

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

      return mergeMaps(conditionResult, bodyResult)
    }

    case 'arrow-expression': {
      const bodyResult = traverseTerm(state, term.body)

      const arrowType = (() => {
        if (term.body.type !== 'block-statement') {
          return 'total'
        }

        if (!state.returnContainingStatements.has(term.body)) {
          return 'empty'
        }

        const hasEmptyReturns = state.emptyReturnContainingStatements.has(term.body)
        const returningBody = state.returningStatements.has(term.body)

        if (hasEmptyReturns || !returningBody) {
          return 'partial'
        }

        return 'total'
      })()

      return new Map([...bodyResult, [term, arrowType]])
    }

    case 'return-statement': {
      const expressionResult = traverseTerm(state, term.expression)

      state.returnContainingStatements.add(term)
      state.returningStatements.add(term)

      return expressionResult
    }

    case 'const-statement': {
      return traverseTerm(state, term.value)
    }

    case 'block-statement': {
      const statementResults = term.statements.map(statement => traverseTerm(state, statement))

      if (term.statements.some(statement => state.emptyReturnContainingStatements.has(statement))) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (term.statements.some(statement => state.returnContainingStatements.has(statement))) {
        state.returnContainingStatements.add(term)
      }

      if (term.statements.some(statement => state.returningStatements.has(statement))) {
        state.returningStatements.add(term)
      }

      return mergeMaps(...statementResults)
    }

    case 'while-statement': {
      const conditionResult = traverseTerm(state, term.condition)
      const bodyResult = traverseTerm(state, term.body)

      if (state.emptyReturnContainingStatements.has(term.body)) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (state.returnContainingStatements.has(term.body)) {
        state.returnContainingStatements.add(term)
      }

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

      return mergeMaps(conditionResult, bodyResult)
    }

    case 'ref-expression': {
      return noArrows
    }

    case 'let-statement': {
      return O.fold(term.value, value => traverseTerm(state, value), noArrows)
    }

    case 'if-statement': {
      const conditionResult = traverseTerm(state, term.condition)
      const thenResult = traverseTerm(state, term.thenStatement)
      const elseResult = O.fold(term.elseStatement, elseStatement => traverseTerm(state, elseStatement), noArrows)

      const statements = O.isSome(term.elseStatement) ? [term.thenStatement, term.elseStatement] : [term.thenStatement]

      if (statements.some(statement => state.emptyReturnContainingStatements.has(statement))) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (statements.some(statement => state.returnContainingStatements.has(statement))) {
        state.returnContainingStatements.add(term)
      }

      if (O.isSome(term.elseStatement) && statements.every(statement => state.returningStatements.has(statement))) {
        state.returningStatements.add(term)
      }

      return mergeMaps(conditionResult, thenResult, elseResult)
    }

    default: {
      F.absurd(term)
    }
  }
}
