import { buildTypeVarUsage, dumpAbsorbedSection, dumpBoundsSection, dumpCompactedSection, dumpCooccurrencesSection, dumpDebug, dumpGeneratedCodeSection, dumpOwnersSection, dumpPolaritiesSection, dumpSignaturesSection, dumpSimplifySection, dumpSlotPlanSection, dumpUnionSplitSection } from './debug.ts'
import { getArrowsAsLowerDepthArguments } from './frontend/arrow-as-lower-depth-arguments.ts'
import { getArrowsReturnedExpressions } from './frontend/arrows-returned-expressions.ts'
import { getArrowIteratingExpressions } from './frontend/arrow-iterating-expressions.ts'
import { getArrowAwaitingExpressions } from './frontend/arrow-awaiting-expressions.ts'
import { computeAbsorption, dropAbsorbed, introduceSlots } from './frontend/signatures/absorption.ts'
import { findDuplicateRootConstants } from './frontend/duplicate-root-constants.ts'
import { getDeeplyArrowExpressions } from './frontend/deeply-arrow-expressions.ts'
import { getArrowToLetAssignments } from './frontend/arrow-to-let-assignment.ts'
import { findDuplicateDeclarations } from './frontend/duplicate-declarations.ts'
import { findDeclarationSelfUsages } from './frontend/declaration-self-usage.ts'
import { isPositivePolarity, negativePolarity, Polarity, positivePolarity } from './polarities.ts'
import { ArrowExpression, isArrowExpression, isLetDeclarator, RefExpression, Term } from './terms.ts'
import { getNonAsyncArrowAwaits } from './frontend/non-async-arrow-awaits.ts'
import { activeRoots, collectPositiveVars, collectVars, computeOwners, rankOf, Root } from './frontend/signatures/roots.ts'
import { functionTypeGroup, mapTypeGroup, typeGroup } from './type-groups.ts'
import { inlineAppBounds } from './frontend/signatures/inline-app-bounds.ts'
import { simplify, SimplifyRound } from './frontend/signatures/simplify.ts'
import { computeShapeBounds } from './frontend/signatures/shape-bounds.ts'
import { findNonLetAssignments } from './frontend/non-let-assignment.ts'
import { getRefsDeclarations } from './frontend/refs-declarations.ts'
import { splitResults } from './frontend/signatures/split-results.ts'
import { splitParams } from './frontend/signatures/split-params.ts'
import { splitCallbacks } from './frontend/signatures/split-callbacks.ts'
import { buildSlotPlan, hasRole, withAbsorption } from './frontend/signatures/slot-plan.ts'
import { splitRelays } from './frontend/signatures/split-relays.ts'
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
import { emitRoot, KnownType } from './frontend/signatures/emit.ts'
import type { EmittedSignature } from './frontend/signatures/signatures.ts'
import * as E from '@awerlogus/data-types/lib/either.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { getTokensFromSourceCode } from './lexer.ts'
import { codegen, CodegenData } from './codegen.ts'
import { parseRootCstNode } from './parser.ts'
import { parseCst } from './cst-parser.ts'
import { arrowType, isTypeVar, Type, TypeVar, voidType } from './types.ts'
import { ResolvedType } from './resolved-types.ts'
import assert from 'node:assert'

export type CompilerOptions = { debug: boolean, /** Отдаёт граф ограничений сразу после обхода, до упрощения (эталонная реализация сигнатур) */ onRawGraph?: (raw: { globalsTypes: ReadonlyMap<string, TypeVar>, termsTypes: ReadonlyMap<Term, TypeVar> }) => void }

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

    compilerOptions?.onRawGraph?.({ globalsTypes, termsTypes: termsTypes as ReadonlyMap<Term, TypeVar> })

    dump(dumpDebug({ globalsTypes, root: rootConst, termsTypes }))

    const polarityCalculateTypes = new Map<Type, { depth: number, polarity: Polarity }>()
    const letUpperTypes = new Map<Term, Type>()

    for (const globalType of globalsTypes.values()) {
      polarityCalculateTypes.set(globalType, { depth: 0, polarity: negativePolarity })
    }

    for (const [term, type] of termsTypes.entries()) {
      if (isLetDeclarator(term)) {
        // нижние границы (union того, что кладут в let) и верхние (пересечение того, что требуют от let): тип let — их пересечение
        const upperKey = { ...type }

        letUpperTypes.set(term, upperKey)

        polarityCalculateTypes.set(type, {
          depth: termsDepths.get(term) ?? 0,
          polarity: positivePolarity,
        })

        polarityCalculateTypes.set(upperKey, {
          depth: termsDepths.get(term) ?? 0,
          polarity: negativePolarity,
        })
      }

      if (isArrowExpression(term)) {
        polarityCalculateTypes.set(type, {
          depth: termsDepths.get(term) ?? 0,
          polarity: positivePolarity,
        })
      }
    }

    const usage = buildTypeVarUsage(termsTypes, globalsTypes)

    const compactedRoots = Array.from(polarityCalculateTypes, ([type, { depth, polarity }]) => ({
      depth,
      // переменная-соединение (let) не участвует в анализе: её тип — аннотация, а не сигнатура
      passenger: isTypeVar(type) && type.join,
      polarity,
      type,
      typeGroup: compact(type, polarity),
    }))

    // Переменные, которых нет ни в одной сигнатуре (сама let-переменная, промежуточные), в аннотацию не попадают: всё нужное несут их границы
    const signatureVars = new Set(activeRoots(compactedRoots).flatMap((root) => Array.from(collectVars(root.typeGroup))))

    const compactedAll: ReadonlyArray<Root> = compactedRoots.map((root) => root.passenger
      ? { ...root, typeGroup: mapTypeGroup(root.typeGroup, (group, mapped) => ({ ...mapped, primitives: group.primitives, variables: new Set(Array.from(group.variables).filter((id) => signatureVars.has(id) && id !== (isTypeVar(root.type) ? root.type.id : -1))) }), root.polarity) }
      : root)

    // Глобалы окружения — параметры одной неявной внешней стрелки (глубина 0): все они инстанцируются одним вызовом окружения
    const globalNames = Array.from(globalsTypes.keys()).toSorted((x, y) => x.localeCompare(y))
    const globalTypes = globalNames.map((name) => globalsTypes.get(name) as TypeVar)

    const envRoot: Root = {
      depth: 0,
      passenger: false,
      polarity: positivePolarity,
      type: arrowType(globalTypes, voidType),
      typeGroup: functionTypeGroup({ params: globalTypes.map((type) => (compactedAll.find((root) => root.type === type) as Root).typeGroup), result: typeGroup() }),
    }

    const compacted: ReadonlyArray<Root> = globalTypes.length === 0 ? compactedAll : [envRoot, ...compactedAll.filter((root) => !globalTypes.includes(root.type as TypeVar))]

    dump(dumpCompactedSection(usage, compacted))

    const rounds: Array<SimplifyRound> = []
    const collapseRounds: Array<SimplifyRound> = []
    const simplified0 = simplify(compacted, rounds)

    // let-соединение с источниками: единственный источник заменяет его; несколько — в положительной группе рядом с ними оно избыточно (это их объединение), в отрицательной остаётся границей
    const joinSources = new Map(simplified0.flatMap((root): Array<[number, ReadonlySet<number>]> => root.passenger && isPositivePolarity(root.polarity) && isTypeVar(root.type) && collectVars(root.typeGroup).size > 0 ? [[root.type.id, collectVars(root.typeGroup)]] : []))

    const simplified = joinSources.size === 0
      ? simplified0
      : simplified0.map((root) => root.passenger
        ? root
        : { ...root, typeGroup: mapTypeGroup(root.typeGroup, (group, mapped, polarity) => ({ ...group, ...mapped, variables: new Set(Array.from(group.variables).flatMap((id) => {
          const sources = joinSources.get(id)

          if (sources === undefined) {
            return [id]
          }

          if (sources.size === 1 && isPositivePolarity(polarity)) {
            return Array.from(sources)
          }

          return isPositivePolarity(polarity) && Array.from(sources).some((source) => group.variables.has(source)) ? [] : [id]
        })) }), root.polarity) })

    const inlinedRoots = inlineAppBounds(simplified)
    const preSplit = inlinedRoots === simplified ? simplified : simplify(inlinedRoots, collapseRounds)

    dump(dumpPolaritiesSection(rounds))
    dump(dumpSimplifySection(usage, rounds))

    const { roots: resultsSplit, split: resultSplit } = splitResults(preSplit)
    const { slotLinks, roots: paramsSplit0, extended: extended0, split: paramSplit0 } = splitParams(resultsSplit)
    const { roots: paramsSplit, split: callbackSplit } = splitCallbacks(paramsSplit0)
    const extended = new Map([...extended0, ...callbackSplit])
    const paramSplit = new Map([...paramSplit0, ...callbackSplit])
    const preUnions = paramsSplit === preSplit ? preSplit : simplify(paramsSplit, collapseRounds)

    const { introduced: collapsed, roots: splitRoots } = splitUnions(preUnions)
    const simplifiedRoots = splitRoots === preUnions ? preUnions : simplify(splitRoots, collapseRounds)

    dump(dumpUnionSplitSection(usage, collapsed, collapseRounds))

    const { roots: slottedRoots, slots } = introduceSlots(analyze(simplifiedRoots), computeOwners(simplifiedRoots), simplifiedRoots)
    // реле слотов создаются после всех упрощений: во внешнем корне они видны только через границы-формы, и упрощение приняло бы их за лишние
    const { roots: finalRoots, slots: slotRelays } = splitRelays(slottedRoots)
    const plan = buildSlotPlan({ resultSplit, paramSplit, extended, slotLinks, covers: collapsed, relays: slotRelays })
    // независимые от поглощения переменные — копии для приёмников и реле; связки поглощению не мешают
    const independent = new Set(Array.from(plan.keys()).filter((id) => hasRole(plan, id, 'receiver', 'relay')))
    const finalCooccurrences = analyze(finalRoots)
    // после выкидывания из union'а переменная может оказаться объявленной глубже слота (инстанцируется позже): тогда поглощение теряет общность

    let absorbed = new Map([...computeAbsorption(finalCooccurrences, computeOwners(finalRoots), finalRoots, independent), ...slots])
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
    const absorbedPlan = withAbsorption(plan, absorbed)

    dump(dumpSlotPlanSection(absorbedPlan))

    const joins = new Map(emittedRoots.flatMap((root): Array<[number, ReadonlySet<number>]> => root.passenger && isPositivePolarity(root.polarity) && isTypeVar(root.type) && collectVars(root.typeGroup).size > 0 ? [[root.type.id, collectVars(root.typeGroup)]] : []))

    const shapes = computeShapeBounds(emittedRoots, owners, slotRelays, plan)
    const bounds = computeBounds(finalCooccurrences, owners, absorbedPlan, shapes.inlined, joins)

    dump(dumpBoundsSection(bounds))

    const emittedActive = new Map(emittedRoots.filter((root) => !root.passenger).map((root) => [root, emitRoot(root, owners, bounds, shapes, new Map(), joins)]))
    // Тип входа по id его переменной. Глобал окружения — тот же параметр, только неявной внешней стрелки (глубина 0).
    // Убранная упрощением переменная входа в границе let — это именно его тип.
    const inputs = new Map<Type, { type: ResolvedType, var: TypeVar }>()

    const envSignature = emittedActive.get(emittedRoots.find((root) => root.type === envRoot.type) as Root)

    if (O.isSome(envSignature)) {
      assert(envSignature.type.kind === 'arrow')

      const { params } = envSignature.type

      globalTypes.forEach((type, i) => {
        inputs.set(type, { type: params[i] as ResolvedType, var: type })
      })
    }

    for (const [term, type] of termsTypes) {
      if (!isArrowExpression(term)) {
        continue
      }

      const signature = emittedActive.get(emittedRoots.find((root) => root.type === type) as Root)

      if (O.isSome(signature) && signature.type.kind === 'arrow') {
        const { params } = signature.type

        term.params.forEach((param, i) => {
          const paramType = termsTypes.get(param)
          const resolved = params[i]

          if (O.isSome(paramType) && O.isSome(resolved)) {
            inputs.set(paramType, { type: resolved, var: paramType })
          }
        })
      }
    }

    const knownTypes = new Map<number, KnownType>(Array.from(inputs.values(), ({ type, var: typeVar }) => [typeVar.id, { depth: typeVar.depth, type }]))
    const merged = mergeTwins(emittedRoots.map((root) => emittedActive.get(root) ?? emitRoot(root, owners, bounds, shapes, knownTypes, joins)), emittedRoots.map((root) => root.depth), emittedRoots.map((root) => root.passenger))
    const signatures = new Map(emittedRoots.flatMap((root, i): Array<[Type, EmittedSignature]> => {
      const signature = merged[i] as EmittedSignature

      // сигнатура внешней стрелки раскладывается обратно по глобалам: generic'и у них общие
      if (root.type === envRoot.type) {
        assert(signature.type.kind === 'arrow')

        const { params } = signature.type

        return globalTypes.map((type, j) => [type, { generics: signature.generics, type: params[j] as ResolvedType }])
      }

      return [[root.type, signature]]
    }))

    dump(dumpSignaturesSection(usage, signatures))

    const refsToGlobal = new Set<RefExpression>()

    for (const [ref, term] of refsDeclarations) {
      if (N.isNull(term)) {
        refsToGlobal.add(ref)
      }
    }

    const genericBounds = new Map(Array.from(signatures.values()).flatMap((signature) => signature.generics.map((generic) => [generic.id, generic.upperBound] as const)))

    const flowsOut = new Set<number>()

    // На глубине владельца позитивные места в параметрах входов — потребители; вытекает результат стрелки и всё, что стоит позитивно в стрелке глубже владельца.
    for (const root of activeRoots(emittedRoots)) {
      const own = collectPositiveVars(root.typeGroup, root.polarity, new Set<number>())
      const results = O.isSome(root.typeGroup.function) && isPositivePolarity(root.polarity) ? root.typeGroup.function.result.variables : new Set<number>()

      for (const id of own) {
        const depth = owners.get(id)?.depth ?? 0

        if (root.depth > depth || (root.depth > 0 && results.has(id))) {
          flowsOut.add(id)
        }
      }
    }

    const codegenData: CodegenData = {
      flowsOut,
      genericBounds,
      globalsTypes,
      instantiatedGenericIds: new Map(),
      nextId: 1,
      noInfer: new Map(),
      checkOnly: new Set(),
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
