import { getArrowsAsLowerDepthArguments } from './frontend/arrow-as-lower-depth-arguments.ts'
import { getLetVariablesAssignedValues } from './frontend/let-variables-assigned-values.ts'
import { getArrowsReturnedExpressions } from './frontend/arrows-returned-expressions.ts'
import { getAtomicRefs, isExprRef, Ref, replaceRef, uniqueRefs } from './references.ts'
import { findDuplicateRootConstants } from './frontend/duplicate-root-constants.ts'
import { getDeeplyArrowExpressions } from './frontend/deeply-arrow-expressions.ts'
import { ArrowTotality, getArrowsTotalities } from './frontend/arrows-totality.ts'
import { getStepByStepLog, UnificationState, unifyState } from './unification.ts'
import { findDeclarationSelfUsages } from './frontend/declaration-self-usage.ts'
import { findDuplicateDeclarations } from './frontend/duplicate-declarations.ts'
import { getArrowToLetAssignments } from './frontend/arrow-to-let-assignment.ts'
import { findNonLetAssignments } from './frontend/non-let-assignment.ts'
import { getDeclarationUsages } from './frontend/declaration-usages.ts'
import { getRefsDeclarations } from './frontend/refs-declarations.ts'
import { buildTermsRules } from './frontend/terms-rule-builder.ts'
import { ArrowExpression, TraversableTerm } from './terms.ts'
import { getTermsDepths } from './frontend/terms-depths.ts'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import { getArrowCalls } from './frontend/arrow-calls.ts'
import * as E from '@awerlogus/data-types/lib/either.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { getTokensFromSourceCode } from './lexer.ts'
import { codegen, CodegenData } from './codegen.ts'
import { isAssignabilityRule } from './rules.ts'
import { parseRootCstNode } from './parser.ts'
import { parseCst } from './cst-parser.ts'
import assert from 'node:assert'

const normalizeRefIds = (data: CodegenData) => {
  const refIds = uniqueRefs([
    ...data.globalsRefs.values(),
    ...data.termsRefs.values(),
    ...data.refAssignability.values(),
  ].flatMap(getAtomicRefs))
    .filter(isExprRef)
    .toSorted((x, y) => x.id - y.id)
    .map((x, i) => <const>[x, i + 1])

  for (const [oldRef, newRefId] of refIds) {
    for (const [name, ref] of data.globalsRefs) {
      data.globalsRefs.set(name, replaceRef(ref, oldRef, { ...oldRef, id: newRefId }))
    }

    for (const [refId, ref] of data.refAssignability) {
      data.refAssignability.set(refId, replaceRef(ref, oldRef, { ...oldRef, id: newRefId }))
    }

    for (const [term, ref] of data.termsRefs) {
      data.termsRefs.set(term, replaceRef(ref, oldRef, { ...oldRef, id: newRefId }))
    }

    const assignabilityRef = data.refAssignability.get(oldRef.id)

    if (O.isSome(assignabilityRef)) {
      data.refAssignability.delete(oldRef.id)

      data.refAssignability.set(newRefId, assignabilityRef)
    }
  }
}

export const compileSourceCode = (sourceCode: string) => {
  const lexerResult = getTokensFromSourceCode(sourceCode)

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

    if(selfUsages.length !== 0) {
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

    const arrowsReturnedExpressions = getArrowsReturnedExpressions(term)

    const letVariablesAssignedValues = getLetVariablesAssignedValues(refsDeclarations, term)

    const termsDepths = getTermsDepths(refsDeclarations, term)

    const arrowsAsLowerDepthArguments = getArrowsAsLowerDepthArguments(termsDepths, deeplyArrowExpressions, term)

    if (arrowsAsLowerDepthArguments.length !== 0) {
      throw new Error('arrow is passed to higher depth function')
      throw arrowsAsLowerDepthArguments
    }

    const arrowsIsTotal = new Map<ArrowExpression, boolean>()

    for (const [arrow, totality] of arrowsTotalities) {
      arrowsIsTotal.set(arrow, totality === 'total')
    }

    const unificationState = buildTermsRules(refsDeclarations, termsDepths, arrowsIsTotal, arrowsReturnedExpressions, term)

    unifyState(unificationState)

    assert(unificationState.rules.every(isAssignabilityRule))

    const refAssignability = unificationState.rules.map(rule => isExprRef(rule.left) ? <const>[rule.left.id, rule.right] : O.none)

    assert(refAssignability.every(O.isSome))

    const refsToGlobal = new Set<TraversableTerm>()

    for (const [ref, term] of refsDeclarations) {
      if (N.isNull(term)) {
        refsToGlobal.add(ref)
      }
    }

    const codegenData: CodegenData = {
      refAssignability: new Map(refAssignability),
      globalsRefs: unificationState.globalsRefs,
      termsRefs: unificationState.termsRefs,
      instantiatedRefIds: new Set(),
      refsToGlobal,
    }

    normalizeRefIds(codegenData)

    return E.right(<const>[term, codegenData])
  })

  return codegen(new Map(a.filter(E.isRight).map(E.get)))
}
