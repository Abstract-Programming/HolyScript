import { arrowRef, booleanRef, ExprArrowRef, exprLikeRefToParamLikeRef, ExprRef, exprRef, exprRefToParamRef, getAtomicRefs, intersectionRef, isArrowRef, isBooleanRef, isExprArrowRef, isExprLikeRef, isExprRef, isIntersectionRef, isParamHavingArrowRef, isParamRef, isResultRef, isUnionRef, isVoidRef, maxExprLikeRefDepth, minExprLikeRefDepth, paramRef, paramRefToExprRef, Ref, refsEqual, replaceRef, UnionRef, unionRef, uniqueRefs, voidRef } from './references.ts'
import { assignabilityRule, equalityRule, isAssignabilityRule, isEqualityRule, isSubtypeRule, replaceRefInRule, Rule, serializeRule, serializeRuleAsConstructor, serializeRuleToCode, subtypeRule } from './rules.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { TermSemanticData } from './semantic.ts'
import { mutMap, zipArrays } from './utils.ts'
import assert from 'node:assert'

// MODULE Unification

// SECTION Types

type RuleUnifier = (rule: Rule, state: TermSemanticData) => boolean

// SECTION Library

const addRule = (state: TermSemanticData, rule: Rule) => state.rules.push(rule)

const addRules = (state: TermSemanticData, rulesToAdd: ReadonlyArray<Rule>) => state.rules.push(...rulesToAdd)

const removeRule = (state: TermSemanticData, rule: Rule) => {
  const index = state.rules.indexOf(rule)

  if (index !== -1) {
    state.rules.splice(index, 1)
  }
}

const removeRules = (state: TermSemanticData, rulesToRemove: Array<Rule>) => {
  for (const ruleToRemove of rulesToRemove) {
    removeRule(state, ruleToRemove)
  }
}

const replaceRefInSemanticData = (state: TermSemanticData, from: Ref, to: Ref) => {
  mutMap(state.rules, rule => replaceRefInRule(rule, from, to))

  for (const [term, ref] of state.termsRefs) {
    state.termsRefs.set(term, replaceRef(ref, from, to))
  }

  for (const [name, ref] of state.globalRefs) {
    state.globalRefs.set(name, replaceRef(ref, from, to))
  }
}

const nextRefId = (state: TermSemanticData) => state.nextRefId++

const replaceExprRefWithUnionRef = (state: TermSemanticData, exprRef: ExprRef, union: UnionRef) => replaceRefInSemanticData(state, exprRef, unionRef(union.refs.filter(ref => !refsEqual(ref, exprRef))))

// SECTION Methods

const stepStateRulesUnification = (unifiers: ReadonlyArray<RuleUnifier>, state: TermSemanticData) => {
  for (const unifier of unifiers) {
    for (const rule of state.rules) {
      if (unifier(rule, state)) {
        return unifier
      }
    }
  }

  return O.none
}

function* unifyRulesStepByStep(unifiers: ReadonlyArray<RuleUnifier>, state: TermSemanticData) {
  while (true) {
    const unifier = stepStateRulesUnification(unifiers, state)

    if (O.isNone(unifier)) {
      return
    }

    yield unifier
  }
}

const getUnificationStepByStepLog = (unifiers: ReadonlyArray<RuleUnifier>, state: TermSemanticData) => {
  const result: Array<String> = []

  const dashLine = '-------------------------'

  let step = 0

  const stepLine = `STEP ${step++}`

  const stepsLine = Array.from(state.rules).map(serializeRule).join('\n')

  result.push(dashLine, stepLine, stepsLine)

  for (const unifier of unifyRulesStepByStep(unifiers, state)) {
    const stepLine = `STEP ${step++}: ${unifier.name}`

    const stepsLine = Array.from(state.rules).map(serializeRule).join('\n')

    result.push(dashLine, stepLine, stepsLine)
  }

  result.push(dashLine)

  return result.join('\n\n')
}

export const rulesToConstructors = (rules: ReadonlyArray<Rule>) => `[\n${rules.map(F.flow(serializeRuleAsConstructor, line => `  ${line},`)).join('\n')}\n]`

export const rulesToCode = (rules: ReadonlyArray<Rule>) => rules.map(F.flow(serializeRuleToCode, line => `// ${line}`)).join('\n')

// MODULE Rule unification testing

function arrowCardinalityRule(rule: Rule, _state: TermSemanticData) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  if (rule.left.params.length !== rule.right.params.length) {
    // TODO: proper error handling
    throw new Error('Arrow cardinality error')
  }

  return false
}

function voidAssignabilityRule(rule: Rule, _state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (isVoidRef(rule.left)) {
    // TODO: proper error handling
    throw new Error('Void to something assignability error')
  }

  return false
}

function arrowToBooleanEqualityAssignabilityRule(rule: Rule, _state: TermSemanticData) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  if (isArrowRef(rule.left) && isBooleanRef(rule.right) || isBooleanRef(rule.left) && isArrowRef(rule.right)) {
    // TODO: proper error handling
    throw new Error(`Arrow to boolean ${isEqualityRule(rule) ? 'equality' : 'assignability'}`)
  }

  return false
}

function unionOrIntersectionAndBooleanEqualityAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  if ((isUnionRef(rule.left) || isIntersectionRef(rule.left)) && isBooleanRef(rule.right)) {
    removeRule(state, rule)

    for (const ref of rule.left.refs) {
      addRule(state, equalityRule(ref, booleanRef))
    }

    return true
  }

  if ((isUnionRef(rule.right) || isIntersectionRef(rule.right)) && isBooleanRef(rule.left)) {
    removeRule(state, rule)

    for (const ref of rule.right.refs) {
      addRule(state, equalityRule(ref, booleanRef))
    }

    return true
  }

  return false
}

function paramOrExprToBooleanEqualityAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  if ((isExprRef(rule.left) || isParamRef(rule.left)) && isBooleanRef(rule.right)) {
    removeRule(state, rule)

    replaceRefInSemanticData(state, rule.left, booleanRef)

    if (isExprRef(rule.left)) {
      replaceRefInSemanticData(state, exprRefToParamRef(rule.left), booleanRef)
    }

    return true
  }

  if ((isExprRef(rule.right) || isParamRef(rule.right)) && isBooleanRef(rule.left)) {
    removeRule(state, rule)

    replaceRefInSemanticData(state, rule.right, booleanRef)

    if (isExprRef(rule.right)) {
      replaceRefInSemanticData(state, exprRefToParamRef(rule.right), booleanRef)
    }

    return true
  }

  return false
}

function multipleSubtypeRule(rule: Rule, state: TermSemanticData) {
  if (!isSubtypeRule(rule)) {
    return false
  }

  assert(isResultRef(rule.right))

  const rulesToRemove = state.rules
    .filter(_rule => isSubtypeRule(_rule))
    .filter(_rule => refsEqual(rule.right, _rule.right))

  if (rulesToRemove.length <= 1) {
    return false
  }

  const newRule = subtypeRule(unionRef(rulesToRemove.map(rule => rule.left)), rule.right)

  removeRules(state, rulesToRemove)
  addRule(state, newRule)

  return true
}

function subtypeReplacementRule(rule: Rule, state: TermSemanticData) {
  if (!isSubtypeRule(rule)) {
    return false
  }

  assert(isResultRef(rule.right))

  removeRule(state, rule)
  replaceRefInSemanticData(state, rule.right, rule.left)

  return true
}

function resultRefEliminationRule(rule: Rule, state: TermSemanticData) {
  const refs = (() => {
    switch (rule.type) {
      case '=': return [rule.left, rule.right]
      case '<:': return [rule.left, rule.right]
      case ':-': return [rule.left, rule.right]
      default: F.absurd(rule)
    }
  })()

  const resultRefs = refs.flatMap(getAtomicRefs).filter(isResultRef)

  if (resultRefs.length === 0) {
    return false
  }

  for (const ref of resultRefs) {
    replaceRefInSemanticData(state, ref, voidRef)
  }

  return true
}

function havingVoidEqualityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  if (!isVoidRef(rule.left) && !isVoidRef(rule.right)) {
    return false
  }

  removeRule(state, rule)

  if (!isEqualityRule(rule)) {
    return true
  }

  if (!isVoidRef(rule.left)) {
    replaceRefInSemanticData(state, rule.left, voidRef)
  }

  if (!isVoidRef(rule.right)) {
    replaceRefInSemanticData(state, rule.right, voidRef)
  }

  return true
}

function paramToExprEqualityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isParamRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  removeRule(state, rule)
  replaceRefInSemanticData(state, rule.right, rule.left)

  return true
}

function arrowToArrowEqualityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  assert(getAtomicRefs(rule.right).every(ref => isExprRef(ref) || isVoidRef(ref) || isBooleanRef(ref)))

  const refIdsNewRefIds = new Map(getAtomicRefs(rule.left).filter(isParamRef).map(ref => [ref.id, nextRefId(state)]))

  const assignabilityRules = state.rules
    .filter(rule => isAssignabilityRule(rule))
    .filter(rule => uniqueRefs([rule.left, rule.right].flatMap(getAtomicRefs)).some(ref => (isParamRef(ref) || isExprRef(ref)) && refIdsNewRefIds.has(ref.id)))

  const paramRules = zipArrays(rule.left.params, rule.right.params, (left, right) => equalityRule(left, right))
  const resultRule = equalityRule(rule.left.result, rule.right.result)

  const startRules = [...assignabilityRules, ...paramRules, resultRule]

  const paramRefs = Array.from(refIdsNewRefIds.entries().map(([from, to]) => <const>[paramRef(from), paramRef(to)]))

  const newRules = startRules.map(rule => {
    const exprRefs = uniqueRefs([rule.left, rule.right].flatMap(getAtomicRefs))
      .filter(isExprRef).filter(ref => refIdsNewRefIds.has(ref.id))

    const _rule = exprRefs.reduce<Rule>((acc, ref) => replaceRefInRule(acc, ref, exprRef(refIdsNewRefIds.get(ref.id) ?? Number.NaN, ref.depth)), rule)

    return paramRefs.reduce<Rule>((acc, [from, to]) => replaceRefInRule(acc, from, to), _rule)
  })

  addRules(state, newRules)
  removeRule(state, rule)

  return true
}

function exprToExprEqualityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  const [from, to] = rule.left.depth < rule.right.depth
    ? [rule.right, rule.left]
    : [rule.left, rule.right]

  removeRule(state, rule)
  replaceRefInSemanticData(state, from, to)
  replaceRefInSemanticData(state, exprRefToParamRef(from), exprRefToParamRef(to))

  return true
}

function unionToExprEqualityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (isUnionRef(rule.left) && isExprRef(rule.right)) {
    removeRule(state, rule)
    replaceExprRefWithUnionRef(state, rule.right, rule.left)

    return true
  }

  if (isUnionRef(rule.right) && isExprRef(rule.left)) {
    removeRule(state, rule)
    replaceExprRefWithUnionRef(state, rule.left, rule.right)

    return true
  }

  return false
}

function unionToExprArrowEqualityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isUnionRef(rule.left) || !isExprArrowRef(rule.right)) {
    return false
  }

  removeRule(state, rule)

  const refsClones = new Map<ExprRef, Array<ExprRef>>()

  const cloneExprArrowRef = (ref: ExprArrowRef): Ref => {
    const params = ref.params.map(param => {
      assert(isExprRef(param))

      const newParam = exprRef(nextRefId(state), param.depth)

      MA.add(refsClones, param, newParam)

      return newParam
    })

    const result = isExprArrowRef(ref.result)
      ? cloneExprArrowRef(ref.result)
      : (() => {
        const newResult = exprRef(nextRefId(state), ref.result.depth)

        MA.add(refsClones, ref.result, newResult)

        return newResult
      })()

    return arrowRef(params, result)
  }

  for (const ref of rule.left.refs) {
    const arrowRef = cloneExprArrowRef(rule.right)

    addRule(state, equalityRule(ref, arrowRef))
  }

  for (const [ref, refs] of refsClones) {
    replaceRefInSemanticData(state, ref, unionRef(refs))
  }

  return true
}

function exprToParamHavingArrowEqualityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isParamHavingArrowRef(rule.right)) {
    return false
  }

  removeRule(state, rule)
  replaceRefInSemanticData(state, rule.left, rule.right)

  if (isExprLikeRef(rule.right)) {
    replaceRefInSemanticData(state, exprRefToParamRef(rule.left), exprLikeRefToParamLikeRef(rule.right))
  }

  return true
}

function exprToArrowEqualityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  removeRule(state, rule)
  replaceRefInSemanticData(state, rule.left, rule.right)

  const arrowAtomicRefs = getAtomicRefs(rule.right).filter(isExprRef)

  for (const ref of arrowAtomicRefs) {
    if (rule.left.depth < ref.depth) {
      replaceRefInSemanticData(state, ref, exprRef(ref.id, rule.left.depth))
    }
  }

  if (isExprLikeRef(rule.right)) {
    replaceRefInSemanticData(state, exprRefToParamRef(rule.left), exprLikeRefToParamLikeRef(rule.right))
  }

  return true
}

function arrowToExprEqualityRule(rule: Rule, state: TermSemanticData) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  removeRule(state, rule)
  addRule(state, equalityRule(rule.right, rule.left))

  return true
}

function exprOrArrowToParamAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if ((!isExprRef(rule.left) && !isArrowRef(rule.left)) || !isParamRef(rule.right)) {
    return false
  }

  removeRule(state, rule)

  replaceRefInSemanticData(state, rule.right, rule.left)
  replaceRefInSemanticData(state, paramRefToExprRef(rule.right), rule.left)

  return true
}

function paramToExprAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isParamRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  removeRule(state, rule)
  replaceRefInSemanticData(state, rule.left, rule.right)
  replaceRefInSemanticData(state, paramRefToExprRef(rule.left), rule.right)

  return true
}

function paramHavingArrowToExprAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isParamHavingArrowRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  const paramRefs = getAtomicRefs(rule.left).filter(isParamRef)

  if (paramRefs.length === 0) {
    return false
  }

  for (const paramRef of paramRefs) {
    replaceRefInSemanticData(state, paramRef, paramRefToExprRef(paramRef))
  }

  return true
}

function arrowToArrowAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  const boundParamRules = zipArrays(rule.right.params, rule.left.params, assignabilityRule)
  const resultRule = assignabilityRule(rule.left.result, rule.right.result)

  removeRule(state, rule)
  addRule(state, resultRule)
  addRules(state, boundParamRules)

  return true
}

function arrowToExprAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  const depth = rule.right.depth

  const params = rule.left.params.map(() => exprRef(nextRefId(state), depth))
  const result = exprRef(nextRefId(state), depth)

  const exprArrow = arrowRef(params, result)

  assert(isExprArrowRef(exprArrow))

  replaceRefInSemanticData(state, rule.right, exprArrow)
  replaceRefInSemanticData(state, exprRefToParamRef(rule.right), exprLikeRefToParamLikeRef(exprArrow))

  return true
}

function unionEliminationRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isUnionRef(rule.left)) {
    return false
  }

  const ruleConstructor = isEqualityRule(rule) ? equalityRule : assignabilityRule

  removeRule(state, rule)
  addRules(state, rule.left.refs.map(ref => ruleConstructor(ref, rule.right)))

  return true
}

function multipleExprAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) && !isExprRef(rule.left)) {
    return false
  }

  const rulesToRemove = state.rules.filter(_rule => isAssignabilityRule(_rule) && refsEqual(rule.left, _rule.left))

  if (rulesToRemove.length <= 1) {
    return false
  }

  const newRule = assignabilityRule(rule.left, intersectionRef(rulesToRemove.map(rule => rule.right)))

  removeRules(state, rulesToRemove)
  addRule(state, newRule)

  return true
}

function multipleExprLikeToExprAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprLikeRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  const depth = rule.right.depth

  const rulesToRemove = state.rules
    .filter(_rule => isAssignabilityRule(_rule))
    .filter(_rule => refsEqual(rule.right, _rule.right))
    .filter(_rule => false
      || isExprLikeRef(_rule.left) && minExprLikeRefDepth(_rule.left) < depth
      || isUnionRef(_rule.left) && _rule.left.refs.every(ref => isExprLikeRef(ref) && minExprLikeRefDepth(ref) < depth)
    )

  if (rulesToRemove.length <= 1) {
    return false
  }

  const newRule = assignabilityRule(unionRef(rulesToRemove.map(rule => rule.left)), rule.right)

  removeRules(state, rulesToRemove)
  addRule(state, newRule)

  return true
}

function exprLikeToExprAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.right)) {
    return false
  }

  if (isExprRef(rule.left) && rule.right.depth <= rule.left.depth) {
    return false
  }

  if (!isExprLikeRef(rule.left) && (!isUnionRef(rule.left) || !rule.left.refs.some(isExprLikeRef))) {
    return false
  }

  removeRule(state, rule)
  replaceRefInSemanticData(state, rule.right, rule.left)
  replaceRefInSemanticData(state, exprRefToParamRef(rule.right), rule.left)

  return true
}

function exprToLowerDepthOrParamHavingArrowAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !(isExprArrowRef(rule.right) && rule.left.depth < maxExprLikeRefDepth(rule.right)) && !isParamHavingArrowRef(rule.right)) {
    return false
  }

  const depth = rule.left.depth

  const params = rule.right.params.map(() => exprRef(nextRefId(state), depth))
  const result = exprRef(nextRefId(state), depth)

  const exprArrow = arrowRef(params, result)

  assert(isExprArrowRef(exprArrow))

  replaceRefInSemanticData(state, rule.left, exprArrow)
  replaceRefInSemanticData(state, exprRefToParamRef(rule.left), exprLikeRefToParamLikeRef(exprArrow))

  return true
}

function somethingToUnionAssignabilityRule(rule: Rule, state: TermSemanticData) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isUnionRef(rule.right)) {
    return false
  }

  removeRule(state, rule)

  for (const ref of rule.right.refs) {
    addRule(state, assignabilityRule(rule.left, ref))
  }

  return true
}

const unifiers = [
  arrowCardinalityRule,
  voidAssignabilityRule,
  arrowToBooleanEqualityAssignabilityRule,
  unionOrIntersectionAndBooleanEqualityAssignabilityRule,
  paramOrExprToBooleanEqualityAssignabilityRule,
  havingVoidEqualityRule,
  multipleSubtypeRule,
  somethingToUnionAssignabilityRule,
  subtypeReplacementRule,
  resultRefEliminationRule,
  paramToExprEqualityRule,
  exprOrArrowToParamAssignabilityRule,
  paramToExprAssignabilityRule,
  paramHavingArrowToExprAssignabilityRule,
  arrowToExprEqualityRule,
  exprToExprEqualityRule,
  exprToParamHavingArrowEqualityRule,
  exprToArrowEqualityRule,
  arrowToArrowEqualityRule,
  unionToExprEqualityRule,
  unionToExprArrowEqualityRule,
  multipleExprLikeToExprAssignabilityRule,
  arrowToExprAssignabilityRule,
  arrowToArrowAssignabilityRule,
  exprLikeToExprAssignabilityRule,
  unionEliminationRule,
  exprToLowerDepthOrParamHavingArrowAssignabilityRule,
  multipleExprAssignabilityRule,
]

export const unifyState = (state: TermSemanticData) => ({ state, appliedRules: Array.from(unifyRulesStepByStep(unifiers, state).map(unifier => unifier.name)) })

export const getStepByStepLog = (state: TermSemanticData) => getUnificationStepByStepLog(unifiers, state)
