import type { ParameterDeclaration, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as I from '@awerlogus/data-types/lib/iterable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isVarDeclaration } from '../terms.ts'
import { concat } from '../utils.ts'

// SECTION Types

export type DuplicateDeclarations = Array<VarDeclaration> | Array<ParameterDeclaration>

// SECTION Constants

const noDuplicates: Array<DuplicateDeclarations> = []

// SECTION Methods

export const findDuplicateDeclarations = (term: RootConstStatement) => traverseTerm(term)

export const traverseTerm = (term: TraversableTerm): Array<DuplicateDeclarations> => {
  switch (term.type) {
    case 'root-const-statement': {
      return traverseTerm(term.value)
    }

    case 'regular-parameter-declaration': {
      return noDuplicates
    }

    case 'function-call-expression': {
      const funcResult = traverseTerm(term.func)
      const argsResults = term.args.flatMap(arg => traverseTerm(arg))

      return concat(funcResult, argsResults)
    }

    case 'empty-return-statement': {
      return noDuplicates
    }

    case 'expression-statement': {
      return traverseTerm(term.expression)
    }

    case 'assignment-statement': {
      return traverseTerm(term.value)
    }

    case 'basic-for-statement': {
      const initResult = O.fold(term.init, init => traverseTerm(init), noDuplicates)
      const conditionResult = O.fold(term.condition, condition => traverseTerm(condition), noDuplicates)
      const updateResult = O.fold(term.update, update => traverseTerm(update), noDuplicates)
      const bodyResult = traverseTerm(term.body)

      return concat(initResult, conditionResult, updateResult, bodyResult)
    }

    case 'do-while-statement': {
      const conditionResult = traverseTerm(term.condition)
      const bodyResult = traverseTerm(term.body)

      return concat(conditionResult, bodyResult)
    }

    case 'arrow-expression': {
      const paramsNamesParams = new Map<string, Array<ParameterDeclaration>>()

      for (const param of term.params) {
        MA.add(paramsNamesParams, param.name, param)
      }

      const paramsResult = Array.from(I.filter(paramsNamesParams.values(), (params) => params.length > 1))

      const bodyResult = traverseTerm(term.body)

      return concat(paramsResult, bodyResult)
    }

    case 'return-statement': {
      return traverseTerm(term.expression)
    }

    case 'const-statement': {
      return traverseTerm(term.value)
    }

    case 'block-statement': {
      const namesDeclarations = new Map<string, Array<VarDeclaration>>()

      for (const statement of term.statements) {
        if (isVarDeclaration(statement)) {
          MA.add(namesDeclarations, statement.name, statement)
        }
      }

      const declarationsResult = Array.from(I.filter(namesDeclarations.values(), (declarations) => declarations.length > 1))

      const statementsResult = term.statements.flatMap(statement => traverseTerm(statement))

      return concat(declarationsResult, statementsResult)
    }

    case 'while-statement': {
      const conditionResult = traverseTerm(term.condition)
      const bodyResult = traverseTerm(term.body)

      return concat(conditionResult, bodyResult)
    }

    case 'ref-expression': {
      return noDuplicates
    }

    case 'let-statement': {
      return O.fold(term.value, value => traverseTerm(value), noDuplicates)
    }

    case 'if-statement': {
      const conditionResult = traverseTerm(term.condition)
      const thenResult = traverseTerm(term.thenStatement)
      const elseResult = O.fold(term.elseStatement, elseStatement => traverseTerm(elseStatement), noDuplicates)

      return concat(conditionResult, thenResult, elseResult)
    }

    default: {
      return noDuplicates
    }
  }
}
