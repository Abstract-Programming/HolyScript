import { type ArrowExpression, isBlockStatement, type RootConstStatement, type Term, type TraversableTerm } from '../terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray } from '../utils.ts'

// SECTION Types

export type ArrowTotality = 'empty' | 'partial' | 'total'

type TraverseState = {
  readonly arrowsTotalities: Map<ArrowExpression, ArrowTotality>
  readonly emptyReturnContainingStatements: Set<Term>
  readonly returnContainingStatements: Set<Term>
  readonly returningStatements: Set<Term>
}

// SECTION Methods

export const getArrowsTotalities = (term: RootConstStatement) => {
  const arrowsTotalities = new Map<ArrowExpression, ArrowTotality>()

  traverseTerm({
    arrowsTotalities,
    emptyReturnContainingStatements: new Set(),
    returnContainingStatements: new Set(),
    returningStatements: new Set(),
  }, term)

  return arrowsTotalities
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'arrow-expression': {
      traverseTerm(state, term.body)

      if (!isBlockStatement(term.body)) {
        state.arrowsTotalities.set(term, 'total')

        break
      }

      if (!state.returnContainingStatements.has(term.body)) {
        state.arrowsTotalities.set(term, 'empty')

        break
      }

      const hasEmptyReturns = state.emptyReturnContainingStatements.has(term.body)
      const returningBody = state.returningStatements.has(term.body)

      if (hasEmptyReturns || !returningBody) {
        state.arrowsTotalities.set(term, 'partial')

        break
      }

      state.arrowsTotalities.set(term, 'total')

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

      if (state.emptyReturnContainingStatements.has(term.body)) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (state.returnContainingStatements.has(term.body)) {
        state.returnContainingStatements.add(term)
      }

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

      break
    }

    case 'block-statement': {
      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      if (term.statements.some((statement) => state.emptyReturnContainingStatements.has(statement))) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (term.statements.some((statement) => state.returnContainingStatements.has(statement))) {
        state.returnContainingStatements.add(term)
      }

      if (term.statements.some((statement) => state.returningStatements.has(statement))) {
        state.returningStatements.add(term)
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

      if (state.emptyReturnContainingStatements.has(term.body)) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (state.returnContainingStatements.has(term.body)) {
        state.returnContainingStatements.add(term)
      }

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

      break
    }

    case 'empty-return-statement': {
      state.emptyReturnContainingStatements.add(term)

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

      if (state.emptyReturnContainingStatements.has(term.body)) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (state.returnContainingStatements.has(term.body)) {
        state.returnContainingStatements.add(term)
      }

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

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

      const statements = O.isSome(term.elseStatement) ? [term.thenStatement, term.elseStatement] : [term.thenStatement]

      if (statements.some((statement) => state.emptyReturnContainingStatements.has(statement))) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (statements.some((statement) => state.returnContainingStatements.has(statement))) {
        state.returnContainingStatements.add(term)
      }

      if (O.isSome(term.elseStatement) && statements.every((statement) => state.returningStatements.has(statement))) {
        state.returningStatements.add(term)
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

      state.returnContainingStatements.add(term)
      state.returningStatements.add(term)

      break
    }

    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      if (state.emptyReturnContainingStatements.has(term.body)) {
        state.emptyReturnContainingStatements.add(term)
      }

      if (state.returnContainingStatements.has(term.body)) {
        state.returnContainingStatements.add(term)
      }

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

      break
    }

    default: {
      return term satisfies never
    }
  }
}
