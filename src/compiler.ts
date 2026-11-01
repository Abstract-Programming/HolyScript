import { buildTypeVarUsage, dumpAbsorbedSection, dumpBoundsSection, dumpCompactedSection, dumpCooccurrencesSection, dumpDebug, dumpGeneratedCodeSection, dumpOwnersSection, dumpPolaritiesSection, dumpSignaturesSection, dumpSimplifySection, dumpUnionSplitSection } from './debug.ts'
import { getArrowsAsLowerDepthArguments } from './frontend/arrow-as-lower-depth-arguments.ts'
import { getArrowsReturnedExpressions } from './frontend/arrows-returned-expressions.ts'
import { getArrowIteratingExpressions } from './frontend/arrow-iterating-expressions.ts'
import { getArrowAwaitingExpressions } from './frontend/arrow-awaiting-expressions.ts'
import { computeAbsorption, dropAbsorbed } from './frontend/signatures/absorption.ts'
import { findDuplicateRootConstants } from './frontend/duplicate-root-constants.ts'
import { getDeeplyArrowExpressions } from './frontend/deeply-arrow-expressions.ts'
import { getArrowToLetAssignments } from './frontend/arrow-to-let-assignment.ts'
import { findDuplicateDeclarations } from './frontend/duplicate-declarations.ts'
import { findDeclarationSelfUsages } from './frontend/declaration-self-usage.ts'
import { negativePolarity, Polarity, positivePolarity } from './polarities.ts'
import { ArrowExpression, isArrowExpression, isLetDeclarator, RefExpression, Term } from './terms.ts'
import { getNonAsyncArrowAwaits } from './frontend/non-async-arrow-awaits.ts'
import { activeRoots, collectVars, computeOwners, rankOf, Root } from './frontend/signatures/roots.ts'
import { mapTypeGroup } from './type-groups.ts'
import { inlineAppBounds } from './frontend/signatures/inline-app-bounds.ts'
import { simplify, SimplifyRound } from './frontend/signatures/simplify.ts'
import { computeShapeBounds } from './frontend/signatures/shape-bounds.ts'
import { findNonLetAssignments } from './frontend/non-let-assignment.ts'
import { getRefsDeclarations } from './frontend/refs-declarations.ts'
import { splitResults } from './frontend/signatures/split-results.ts'
import { splitUnions } from './frontend/signatures/split-unions.ts'
import { getArrowsTotalities } from './frontend/arrows-totality.ts'
import { buildTermsTypes } from './frontend/signatures/traverse.ts'
import { mergeTwins } from './frontend/signatures/merge-twins.ts'
import { computeBounds } from './frontend/signatures/bounds.ts'
import { compact } from './frontend/signatures/compaction.ts'
import { getTermsDepths } from './frontend/terms-depths.ts'
import { analyze } from './frontend/signatures/analyze.ts'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import { getArrowCalls } from './frontend/arrow-calls.ts'
import { emitRoot } from './frontend/signatures/emit.ts'
import * as E from '@awerlogus/data-types/lib/either.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { getTokensFromSourceCode } from './lexer.ts'
import { codegen, CodegenData } from './codegen.ts'
import { parseRootCstNode } from './parser.ts'
import { parseCst } from './cst-parser.ts'
import { isTypeVar, Type } from './types.ts'

export type CompilerOptions = { debug: boolean }

export const compileSourceCode = (sourceCode: string, compilerOptions?: CompilerOptions) => {
  const dump = (value: string) => {
    if (O.isSome(compilerOptions) && compilerOptions.debug) {
      console.log(value)
    }
  }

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

  const rootTerm = parseRootCstNode(E.get(cstParseResult))

  const duplicateRootConstants = findDuplicateRootConstants(rootTerm)

  if (duplicateRootConstants.length > 0) {
    throw new Error('Duplicate root constants')
    // throw duplicateRootConstants
  }

  const a = rootTerm.statements.map((rootConst) => {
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

    dump(dumpDebug({ globalsTypes, root: rootConst, termsTypes }))

    const polarityCalculateTypes = new Map<Type, { depth: number, passenger: boolean, polarity: Polarity }>()
    const letUpperTypes = new Map<Term, Type>()

    for (const globalType of globalsTypes.values()) {
      polarityCalculateTypes.set(globalType, { depth: 0, passenger: false, polarity: negativePolarity })
    }

    for (const [term, type] of termsTypes.entries()) {
      if (isLetDeclarator(term)) {
        // нижние границы (union того, что кладут в let) и верхние (пересечение того, что требуют от let): тип let — их пересечение
        const upperKey = { ...type }

        letUpperTypes.set(term, upperKey)

        polarityCalculateTypes.set(type, {
          depth: termsDepths.get(term) ?? 0,
          passenger: true,
          polarity: positivePolarity,
        })

        polarityCalculateTypes.set(upperKey, {
          depth: termsDepths.get(term) ?? 0,
          passenger: true,
          polarity: negativePolarity,
        })
      }

      if (isArrowExpression(term)) {
        polarityCalculateTypes.set(type, {
          depth: termsDepths.get(term) ?? 0,
          passenger: false,
          polarity: positivePolarity,
        })
      }
    }

    const usage = buildTypeVarUsage(termsTypes, globalsTypes)

    const compactedRoots = Array.from(polarityCalculateTypes, ([type, { depth, passenger, polarity }]) => ({
      depth,
      passenger,
      polarity,
      type,
      typeGroup: compact(type, polarity),
    }))

    // Переменные, которых нет ни в одной сигнатуре (сама let-переменная, промежуточные), в аннотацию не попадают: всё нужное несут их границы
    const signatureVars = new Set(activeRoots(compactedRoots).flatMap((root) => Array.from(collectVars(root.typeGroup))))

    const compacted: ReadonlyArray<Root> = compactedRoots.map((root) => root.passenger
      ? { ...root, typeGroup: mapTypeGroup(root.typeGroup, (group, mapped) => ({ ...mapped, primitives: group.primitives, variables: new Set(Array.from(group.variables).filter((id) => signatureVars.has(id) && id !== (isTypeVar(root.type) ? root.type.id : -1))) }), root.polarity) }
      : root)

    dump(dumpCompactedSection(usage, compacted))

    const rounds: Array<SimplifyRound> = []
    const collapseRounds: Array<SimplifyRound> = []
    const simplified = simplify(compacted, rounds)
    const inlinedRoots = inlineAppBounds(simplified)
    const preSplit = inlinedRoots === simplified ? simplified : simplify(inlinedRoots, collapseRounds)

    dump(dumpPolaritiesSection(rounds))
    dump(dumpSimplifySection(usage, rounds))

    const resultsSplit = splitResults(preSplit)
    const preUnions = resultsSplit === preSplit ? preSplit : simplify(resultsSplit, collapseRounds)

    const { introduced: collapsed, roots: splitRoots } = splitUnions(preUnions)
    const finalRoots = splitRoots === preUnions ? preUnions : simplify(splitRoots, collapseRounds)

    dump(dumpUnionSplitSection(usage, collapsed, collapseRounds))

    const finalCooccurrences = analyze(finalRoots)
    // после выкидывания из union'а переменная может оказаться объявленной глубже слота (инстанцируется позже): тогда поглощение теряет общность

    let absorbed = computeAbsorption(finalCooccurrences, computeOwners(finalRoots), finalRoots)
    let emittedRoots: ReadonlyArray<Root> = finalRoots
    let owners = computeOwners(finalRoots)

    for (let stable = false; !stable;) {
      emittedRoots = finalRoots.map((root) => ({ ...root, typeGroup: dropAbsorbed(root.typeGroup, root.polarity, absorbed) }))
      owners = computeOwners(emittedRoots)

      const kept = new Map(Array.from(absorbed).filter(([id, slot]) => rankOf(owners)(id) === rankOf(owners)(slot)))

      stable = kept.size === absorbed.size
      absorbed = kept
    }

    dump(dumpOwnersSection(usage, owners))
    dump(dumpCooccurrencesSection(finalCooccurrences))
    dump(dumpAbsorbedSection(absorbed))

    const bounds = computeBounds(finalCooccurrences, owners, absorbed)

    dump(dumpBoundsSection(bounds))

    const shapes = computeShapeBounds(emittedRoots, owners)
    const emittedActive = new Map(emittedRoots.filter((root) => !root.passenger).map((root) => [root, emitRoot(root, owners, bounds, shapes)]))
    const knownGlobals = new Map(Array.from(emittedActive).filter(([root]) => root.depth === 0 && isTypeVar(root.type)).map(([root, signature]) => [isTypeVar(root.type) ? root.type.id : -1, signature.type] as const))
    const merged = mergeTwins(emittedRoots.map((root) => emittedActive.get(root) ?? emitRoot(root, owners, bounds, shapes, knownGlobals)), emittedRoots.map((root) => root.depth), emittedRoots.map((root) => root.passenger))
    const signatures = new Map(emittedRoots.map((root, i) => [root.type, merged[i]]))

    dump(dumpSignaturesSection(usage, signatures))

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
      letUpperTypes,
      termsTypes,
    }

    dump(dumpGeneratedCodeSection(() => codegen(new Map([[rootConst, { ...codegenData, instantiatedGenericIds: new Map(), nextId: 1 }]]))))

    return E.right(([rootConst, codegenData] as const))
  })

  return codegen(new Map(a.filter(E.isRight).map(E.get)))
}
