import { ArrowExpression, isArrowExpression, isLetStatement, RefExpression } from './terms.ts'
import { getArrowsAsLowerDepthArguments } from './frontend/arrow-as-lower-depth-arguments.ts'
import { getLetStatementsAssignedValues } from './frontend/let-variables-assigned-values.ts'
import { getArrowsReturnedExpressions } from './frontend/arrows-returned-expressions.ts'
import { getArrowAwaitingExpressions } from './frontend/arrow-awaiting-expressions.ts'
import { findDuplicateRootConstants } from './frontend/duplicate-root-constants.ts'
import { getDeeplyArrowExpressions } from './frontend/deeply-arrow-expressions.ts'
import { findDeclarationSelfUsages } from './frontend/declaration-self-usage.ts'
import { findDuplicateDeclarations } from './frontend/duplicate-declarations.ts'
import { getArrowToLetAssignments } from './frontend/arrow-to-let-assignment.ts'
import { getNonAsyncArrowAwaits } from './frontend/non-async-arrow-awaits.ts'
import { buildTermsTypes, computePolarities } from './frontend/builder.ts'
import { findNonLetAssignments } from './frontend/non-let-assignment.ts'
import { getDeclarationUsages } from './frontend/declaration-usages.ts'
import { getLetVariableCalls } from './frontend/let-variable-calls.ts'
import { getRefsDeclarations } from './frontend/refs-declarations.ts'
import { getArrowsTotalities } from './frontend/arrows-totality.ts'
import { getTermsDepths } from './frontend/terms-depths.ts'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import { getArrowCalls } from './frontend/arrow-calls.ts'
import * as E from '@awerlogus/data-types/lib/either.js'
import { getTokensFromSourceCode } from './lexer.ts'
import { codegen, CodegenData } from './codegen.ts'
import { arrowType, voidType } from './types.ts'
import { parseRootCstNode } from './parser.ts'
import { parseCst } from './cst-parser.ts'

export const compileSourceCode = (sourceCode: string) => {
  const lexerResult = getTokensFromSourceCode(sourceCode)

  if (lexerResult.errors.length !== 0) {
    console.log('Lexer errors', lexerResult.errors)

    throw new Error('Lexer errors')
  }

  const cstParseResult = parseCst(lexerResult.tokens)

  if (E.isLeft(cstParseResult)) {
    console.log(E.get(cstParseResult))

    return
  }

  const root = parseRootCstNode(E.get(cstParseResult))

  const duplicateRootConstants = findDuplicateRootConstants(root)

  if (duplicateRootConstants.length !== 0) {
    throw new Error('Duplicate root constants')
    throw duplicateRootConstants
  }

  const a = root.statements.map(term => {
    const duplicateDeclarations = findDuplicateDeclarations(term)

    if (duplicateDeclarations.length !== 0) {
      throw new Error('Duplicate declarations')
      throw duplicateDeclarations
    }

    const selfUsages = findDeclarationSelfUsages(term)

    if (selfUsages.length !== 0) {
      throw new Error('Declaration self usages')
      throw selfUsages
    }

    const refsDeclarations = getRefsDeclarations(term)
    const declarationUsages = getDeclarationUsages(refsDeclarations)

    const nonLetAssignments = findNonLetAssignments(refsDeclarations, term)

    if (nonLetAssignments.length !== 0) {
      throw new Error('Non let assignments')
      throw nonLetAssignments
    }

    const arrowsTotalities = getArrowsTotalities(term)

    const partialArrows = new Set<ArrowExpression>()

    for (const [arrow, totality] of arrowsTotalities) {
      if (totality === 'partial') {
        partialArrows.add(arrow)
      }
    }

    if (partialArrows.size !== 0) {
      throw new Error('Arrow must be total or return nothing')
    }

    const deeplyArrowExpressions = getDeeplyArrowExpressions(refsDeclarations, term)

    const arrowCalls = getArrowCalls(deeplyArrowExpressions, term)

    if (arrowCalls.length !== 0) {
      throw new Error('Arrow calls')
      throw arrowCalls
    }

    const arrowToLetAssignments = getArrowToLetAssignments(deeplyArrowExpressions, term)

    if (arrowToLetAssignments.length !== 0) {
      throw new Error('Arrow to let assignments')
      throw arrowToLetAssignments
    }

    const arrowAwaitingExpressions = getArrowAwaitingExpressions(deeplyArrowExpressions, term)

    if (arrowAwaitingExpressions.length !== 0) {
      throw new Error('Awaiting arrow expression')
      throw arrowAwaitingExpressions
    }

    const nonAsyncArrowAwaits = getNonAsyncArrowAwaits(term)

    if (nonAsyncArrowAwaits.size !== 0) {
      throw new Error('Non async arrow awaits')
      throw nonAsyncArrowAwaits
    }

    const arrowsReturnedExpressions = getArrowsReturnedExpressions(term)

    const letVariablesAssignedValues = getLetStatementsAssignedValues(refsDeclarations, term)

    const termsDepths = getTermsDepths(refsDeclarations, term)

    const arrowsAsLowerDepthArguments = getArrowsAsLowerDepthArguments(termsDepths, deeplyArrowExpressions, term)

    // if (arrowsAsLowerDepthArguments.length !== 0) {
    //   throw new Error('Arrow is passed to higher depth function')
    //   throw arrowsAsLowerDepthArguments
    // }

    const arrowsIsTotal = new Map<ArrowExpression, boolean>()

    for (const [arrow, totality] of arrowsTotalities) {
      arrowsIsTotal.set(arrow, totality === 'total')
    }

    const letVariableCalls = getLetVariableCalls(refsDeclarations, term)

    if (letVariableCalls.length !== 0) {
      throw new Error('Let variable call')
      throw letVariableCalls
    }

    const { termsTypes, globalsTypes } = buildTermsTypes(
      refsDeclarations, termsDepths, arrowsIsTotal, arrowsReturnedExpressions, term
    )

    const polarityCalculateTypes = Array.from(termsTypes.entries())
      .filter(([term, _type]) => isArrowExpression(term) || isLetStatement(term))
      .map(([_term, type]) => type)

    const polarities = computePolarities([
      arrowType(Array.from(globalsTypes.values()), voidType),
      ...polarityCalculateTypes,
    ])

    const refsToGlobal = new Set<RefExpression>()

    for (const [ref, term] of refsDeclarations) {
      if (N.isNull(term)) {
        refsToGlobal.add(ref)
      }
    }

    const codegenData: CodegenData = {
      instantiatedGenericIds: new Map(),
      inlinedGenerics: new Set(),
      globalsTypes: globalsTypes,
      termsTypes: termsTypes,
      refsToGlobal,
      polarities,
      nextId: 1
    }

    return E.right(<const>[term, codegenData])
  })

  return codegen(new Map(a.filter(E.isRight).map(E.get)))
}
