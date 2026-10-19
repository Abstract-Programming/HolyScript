import { getArrowsAsLowerDepthArguments } from './frontend/arrow-as-lower-depth-arguments.ts'
import { getArrowsReturnedExpressions } from './frontend/arrows-returned-expressions.ts'
import { getArrowIteratingExpressions } from './frontend/arrow-iterating-expressions.ts'
import { getArrowAwaitingExpressions } from './frontend/arrow-awaiting-expressions.ts'
import { findDuplicateRootConstants } from './frontend/duplicate-root-constants.ts'
import { getDeeplyArrowExpressions } from './frontend/deeply-arrow-expressions.ts'
import { findDeclarationSelfUsages } from './frontend/declaration-self-usage.ts'
import { findDuplicateDeclarations } from './frontend/duplicate-declarations.ts'
import { getArrowToLetAssignments } from './frontend/arrow-to-let-assignment.ts'
import { ArrowExpression, isArrowExpression, RefExpression } from './terms.ts'
import { negativePolarity, Polarity, positivePolarity } from './polarities.ts'
import { getNonAsyncArrowAwaits } from './frontend/non-async-arrow-awaits.ts'
import { findNonLetAssignments } from './frontend/non-let-assignment.ts'
import { getRefsDeclarations } from './frontend/refs-declarations.ts'
import { getArrowsTotalities } from './frontend/arrows-totality.ts'
import { buildTermsTypes } from './frontend/signatures/traverse.ts'
import { traceSignatures } from './frontend/signatures/trace.ts'
import { getTermsDepths } from './frontend/terms-depths.ts'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import { getArrowCalls } from './frontend/arrow-calls.ts'
import * as E from '@awerlogus/data-types/lib/either.js'
import { getTokensFromSourceCode } from './lexer.ts'
import { codegen, CodegenData } from './codegen.ts'
import { parseRootCstNode } from './parser.ts'
import { parseCst } from './cst-parser.ts'
import { Type } from './types.ts'

// import { dumpDebug, dumpPipelineDebug } from './debug.ts'

export const compileSourceCode = (sourceCode: string) => {
  const lexerResult = getTokensFromSourceCode(sourceCode)

  if (lexerResult.errors.length > 0) {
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

  if (duplicateRootConstants.length > 0) {
    throw new Error('Duplicate root constants')
    // throw duplicateRootConstants
  }

  const a = root.statements.map((rootConst) => {
    const duplicateDeclarations = findDuplicateDeclarations(rootConst)

    if (duplicateDeclarations.length > 0) {
      throw new Error('Duplicate declarations')
      // throw duplicateDeclarations
    }

    const selfUsages = findDeclarationSelfUsages(rootConst)

    if (selfUsages.length > 0) {
      throw new Error('Declaration self usages')
      // throw selfUsages
    }

    const refsDeclarations = getRefsDeclarations(rootConst)
    // const declarationUsages = getDeclarationUsages(refsDeclarations)

    const nonLetAssignments = findNonLetAssignments(refsDeclarations, rootConst)

    if (nonLetAssignments.length > 0) {
      throw new Error('Non let assignments')
      // throw nonLetAssignments
    }

    const arrowsTotalities = getArrowsTotalities(rootConst)

    const partialArrows = new Set<ArrowExpression>()

    for (const [arrow, totality] of arrowsTotalities) {
      if (totality === 'partial') {
        partialArrows.add(arrow)
      }
    }

    if (partialArrows.size > 0) {
      throw new Error('Arrow must be total or return nothing')
    }

    const deeplyArrowExpressions = getDeeplyArrowExpressions(refsDeclarations, rootConst)

    const arrowCalls = getArrowCalls(deeplyArrowExpressions, rootConst)

    if (arrowCalls.length > 0) {
      throw new Error('Arrow calls')
      // throw arrowCalls
    }

    const arrowToLetAssignments = getArrowToLetAssignments(deeplyArrowExpressions, rootConst)

    if (arrowToLetAssignments.length > 0) {
      throw new Error('Arrow to let assignments')
      // throw arrowToLetAssignments
    }

    const arrowAwaitingExpressions = getArrowAwaitingExpressions(deeplyArrowExpressions, rootConst)

    if (arrowAwaitingExpressions.length > 0) {
      throw new Error('Awaiting arrow expression')
      // throw arrowAwaitingExpressions
    }

    const arrowIteratingExpressions = getArrowIteratingExpressions(deeplyArrowExpressions, rootConst)

    if (arrowIteratingExpressions.length > 0) {
      throw new Error('Iterating arrow expression')
      // throw arrowIteratingExpressions
    }

    const nonAsyncArrowAwaits = getNonAsyncArrowAwaits(rootConst)

    if (nonAsyncArrowAwaits.size > 0) {
      throw new Error('Non async arrow awaits')
      // throw nonAsyncArrowAwaits
    }

    const arrowsReturnedExpressions = getArrowsReturnedExpressions(rootConst)

    const termsDepths = getTermsDepths(refsDeclarations, rootConst)

    const arrowsAsLowerDepthArguments = getArrowsAsLowerDepthArguments(termsDepths, deeplyArrowExpressions, rootConst)

    if (arrowsAsLowerDepthArguments.length > 0) {
      throw new Error('Arrow is passed to higher depth function')
      // throw arrowsAsLowerDepthArguments
    }

    const arrowsIsTotal = new Map<ArrowExpression, boolean>()

    for (const [arrow, totality] of arrowsTotalities) {
      arrowsIsTotal.set(arrow, totality === 'total')
    }

    const { globalsTypes, termsTypes } = buildTermsTypes(
      refsDeclarations, termsDepths, arrowsIsTotal, arrowsReturnedExpressions, rootConst,
    )

    // console.log(dumpDebug({ globalsTypes, root: rootConst, termsTypes }))

    const polarityCalculateTypes = new Map<Type, { depth: number, polarity: Polarity }>()

    for (const globalType of globalsTypes.values()) {
      polarityCalculateTypes.set(globalType, { depth: 0, polarity: negativePolarity })
    }

    for (const [term, type] of termsTypes.entries()) {
      if (isArrowExpression(term)) {
        polarityCalculateTypes.set(type, {
          depth: termsDepths.get(term) ?? 0,
          polarity: positivePolarity,
        })
      }
    }

    const { signatures, trace } = traceSignatures(polarityCalculateTypes)
    const refsToGlobal = new Set<RefExpression>()

    for (const [ref, term] of refsDeclarations) {
      if (N.isNull(term)) {
        refsToGlobal.add(ref)
      }
    }

    const codegenData: CodegenData = {
      globalsTypes,
      instantiatedGenericIds: new Map(),
      nextId: 1,
      refsToGlobal,
      signatures,
      termsTypes,
    }

    // console.log(dumpPipelineDebug({
    //   generateCode: () => codegen(new Map([[rootConst, { ...codegenData, instantiatedGenericIds: new Map(), nextId: 1 }]])),
    //   globalsTypes,
    //   signatures,
    //   termsTypes,
    //   trace,
    // }))

    return E.right(([rootConst, codegenData] as const))
  })

  return codegen(new Map(a.filter(E.isRight).map(E.get)))
}
