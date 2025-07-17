import { arrowRef, exprLikeRefToParamLikeRef, exprRef, exprRefToParamRef, getAtomicRefs, intersectionRef, isArrowRef, isExprArrowRef, isExprLikeRef, isExprRef, isParamHavingArrowRef, isParamRef, isResultRef, isUnionRef, isVoidRef, maxExprLikeRefDepth, minExprLikeRefDepth, paramRef, paramRefToExprRef, Ref, refsEqual, unionRef, uniqueRefs, voidRef } from './references.ts'
import { assignabilityRule, equalityRule, isAssignabilityRule, isEqualityRule, isSubtypeRule, replaceRefInRule, Rule, serializeRule, serializeRuleAsConstructor, serializeRuleToCode, subtypeRule } from './rules.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { mutMap, zipArrays } from './utils.ts'
import assert from 'node:assert'

// MODULE Unification

// SECTION Types

type State = {
  nextRefId: number
  rules: Array<Rule>
}

type RuleUnifier = (rule: Rule, state: State) => boolean

// SECTION Library

const addRule = (rules: Array<Rule>, rule: Rule) => rules.push(rule)

const addRules = (rules: Array<Rule>, rulesToAdd: ReadonlyArray<Rule>) => rules.push(...rulesToAdd)

const removeRule = (rules: Array<Rule>, rule: Rule) => {
  const index = rules.indexOf(rule)

  if (index !== -1) {
    rules.splice(index, 1)
  }
}

const removeRules = (rules: Array<Rule>, rulesToRemove: Array<Rule>) => {
  for (const ruleToRemove of rulesToRemove) {
    removeRule(rules, ruleToRemove)
  }
}

const replaceRefInRules = (rules: Array<Rule>, from: Ref, to: Ref) => mutMap(rules, rule => replaceRefInRule(rule, from, to))

const nextRefId = (state: State) => state.nextRefId++

// SECTION Methods

const stepStateRulesUnification = (unifiers: ReadonlyArray<RuleUnifier>, state: State) => {
  for (const unifier of unifiers) {
    for (const rule of state.rules) {
      if (unifier(rule, state)) {
        return unifier
      }
    }
  }

  return O.none
}

function* unifyRulesStepByStep(unifiers: ReadonlyArray<RuleUnifier>, state: State) {
  while (true) {
    const unifier = stepStateRulesUnification(unifiers, state)

    if (O.isNone(unifier)) {
      return
    }

    yield unifier
  }
}

const getUnificationStepByStepLog = (unifiers: ReadonlyArray<RuleUnifier>, state: State) => {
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

function arrowCardinalityRule(rule: Rule, _state: State) {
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

function multipleSubtypeRule(rule: Rule, state: State) {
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

  removeRules(state.rules, rulesToRemove)
  addRule(state.rules, newRule)

  return true
}

function subtypeReplacementRule(rule: Rule, state: State) {
  if (!isSubtypeRule(rule)) {
    return false
  }

  assert(isResultRef(rule.right))

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.right, rule.left)

  return true
}

function resultRefEliminationRule(rule: Rule, state: State) {
  const refs = (() => {
    switch (rule.type) {
      case '=': return [rule.left, rule.right]
      case '<:': return [rule.left, rule.right]
      case ':-': return [rule.left, rule.right]
      case ':': return [rule.right]
      default: F.absurd(rule)
    }
  })()

  const resultRefs = refs.flatMap(getAtomicRefs).filter(isResultRef)

  if (resultRefs.length === 0) {
    return false
  }

  for (const ref of resultRefs) {
    replaceRefInRules(state.rules, ref, voidRef)
  }

  return true
}

function havingVoidEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  if (!isVoidRef(rule.left) && !isVoidRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)

  if (!isEqualityRule(rule)) {
    return true
  }

  if (!isVoidRef(rule.left)) {
    replaceRefInRules(state.rules, rule.left, voidRef)
  }

  if (!isVoidRef(rule.right)) {
    replaceRefInRules(state.rules, rule.right, voidRef)
  }

  return true
}

function paramToExprEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isParamRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.right, rule.left)

  return true
}

function arrowToArrowEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  assert(isExprArrowRef(rule.right))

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

  addRules(state.rules, newRules)
  removeRule(state.rules, rule)

  return true
}

function exprToExprEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  const [from, to] = rule.left.depth < rule.right.depth
    ? [rule.right, rule.left]
    : [rule.left, rule.right]

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, from, to)
  replaceRefInRules(state.rules, exprRefToParamRef(from), exprRefToParamRef(to))

  return true
}

function exprToArrowEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.left, rule.right)

  if (isExprLikeRef(rule.right)) {
    replaceRefInRules(state.rules, exprRefToParamRef(rule.left), exprLikeRefToParamLikeRef(rule.right))
  }

  return true
}

function arrowToExprEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  addRule(state.rules, equalityRule(rule.right, rule.left))

  return true
}

function exprToParamAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isParamRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.right, rule.left)
  replaceRefInRules(state.rules, paramRefToExprRef(rule.right), rule.left)

  return true
}

function paramToExprAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isParamRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.left, rule.right)
  replaceRefInRules(state.rules, paramRefToExprRef(rule.left), rule.right)

  return true
}

function arrowToArrowAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  const boundParamRules = zipArrays(rule.right.params, rule.left.params, assignabilityRule)
  const resultRule = assignabilityRule(rule.left.result, rule.right.result)

  removeRule(state.rules, rule)
  addRule(state.rules, resultRule)
  addRules(state.rules, boundParamRules)

  return true
}

function arrowToExprAssignabilityRule(rule: Rule, state: State) {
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

  replaceRefInRules(state.rules, rule.right, exprArrow)
  replaceRefInRules(state.rules, exprRefToParamRef(rule.right), exprLikeRefToParamLikeRef(exprArrow))

  return true
}

function unionEliminationRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule) && !isEqualityRule(rule)) {
    return false
  }

  if (!isUnionRef(rule.left)) {
    return false
  }

  const ruleConstructor = isEqualityRule(rule) ? equalityRule : assignabilityRule

  removeRule(state.rules, rule)
  addRules(state.rules, rule.left.refs.map(ref => ruleConstructor(ref, rule.right)))

  return true
}

function multipleExprAssignabilityRule(rule: Rule, state: State) {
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

  removeRules(state.rules, rulesToRemove)
  addRule(state.rules, newRule)

  return true
}

function multipleExprLikeToExprAssignabilityRule(rule: Rule, state: State) {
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
    .filter(_rule => isExprLikeRef(_rule.left) && minExprLikeRefDepth(_rule.left) < depth)

  if (rulesToRemove.length <= 1) {
    return false
  }

  const newRule = assignabilityRule(unionRef(rulesToRemove.map(rule => rule.left)), rule.right)

  removeRules(state.rules, rulesToRemove)
  addRule(state.rules, newRule)

  return true
}

function exprLikeToExprAssignabilityRule(rule: Rule, state: State) {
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

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.right, rule.left)
  replaceRefInRules(state.rules, exprRefToParamRef(rule.right), rule.left)

  return true
}

function exprToLowerDepthOrParamHavingArrowAssignabilityRule(rule: Rule, state: State) {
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

  replaceRefInRules(state.rules, rule.left, exprArrow)
  replaceRefInRules(state.rules, exprRefToParamRef(rule.left), exprLikeRefToParamLikeRef(exprArrow))

  return true
}

const unifiers = [
  arrowCardinalityRule,
  havingVoidEqualityRule,
  multipleSubtypeRule,
  subtypeReplacementRule,
  resultRefEliminationRule,
  paramToExprEqualityRule,
  exprToParamAssignabilityRule,
  paramToExprAssignabilityRule,
  arrowToExprEqualityRule,
  exprToExprEqualityRule,
  exprToArrowEqualityRule,
  arrowToArrowEqualityRule,
  multipleExprLikeToExprAssignabilityRule,
  arrowToExprAssignabilityRule,
  arrowToArrowAssignabilityRule,
  exprLikeToExprAssignabilityRule,
  unionEliminationRule,
  exprToLowerDepthOrParamHavingArrowAssignabilityRule,
  multipleExprAssignabilityRule,
]

export const unifyState = (state: State) => ({ state, appliedRules: Array.from(unifyRulesStepByStep(unifiers, state).map(unifier => unifier.name)) })

export const getStepByStepLog = (state: State) => getUnificationStepByStepLog(unifiers, state)

// const a = (b) => {
//   const c = (d) => (e) => f(e, d)
//
//   return c(b)(b)
// }

// const a = (b, c) => {
//   const d = (e) => e
//
//   d(b)
//   d(c)
//
//   return d
// }

// const a = (b, c) => {
//   const d = (e) => e
//
//   return d(b)(c)
// }

// const a = (b, c) => {
//   const d = (e) => {
//     return (f) => {
//       if (f(e)) {
//         return d(g(e))(f)
//       }
//
//       return d(c)(f)
//     }
//   }
//
//   return d(b)(h)
// }
