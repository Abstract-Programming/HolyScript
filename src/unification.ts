import { arrowRef, ExprRef, exprRef, getExprRefs, intersectionRef, isArrowRef, isExprLikeArrowRef, isExprLikeRef, isExprRef, isIntersectionRef, isPredefinedRef, isPromiseRef, isUnionRef, isVoidRef, maxExprLikeRefDepth, minExprLikeRefDepth, promiseRef, Ref, refsEqual, replaceRef, serializeRef, UnionRef, unionRef } from './references.ts'
import { assignabilityRule, equalityRule, isAssignabilityRule, isEqualityRule, replaceRefInRule, Rule, ruleName, serializeRule, serializeRuleAsConstructor } from './rules.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { mutMap, zipArrays } from './utils.ts'
import { TraversableTerm } from './terms.ts'
import { isPromise } from 'node:util/types'
import assert from 'node:assert'

// MODULE Unification

// SECTION Types

type RuleUnifier = (rule: Rule, state: UnificationState) => boolean

export type UnificationState = {
  nextRefId: number
  rules: Array<Rule>
  nonTermRefIds: Set<number>
  globalsRefs: Map<string, Ref>
  termsRefs: Map<TraversableTerm, Ref>
}

// SECTION Library

const addRule = (state: UnificationState, rule: Rule) => state.rules.push(rule)

const addRules = (state: UnificationState, rulesToAdd: ReadonlyArray<Rule>) => state.rules.push(...rulesToAdd)

const removeRule = (state: UnificationState, rule: Rule) => {
  const index = state.rules.indexOf(rule)

  if (index !== -1) {
    state.rules.splice(index, 1)
  }
}

const removeRules = (state: UnificationState, rulesToRemove: Array<Rule>) => {
  for (const ruleToRemove of rulesToRemove) {
    removeRule(state, ruleToRemove)
  }
}

const replaceRefInState = (state: UnificationState, from: Ref, to: Ref) => {
  mutMap(state.rules, rule => replaceRefInRule(rule, from, to))

  for (const [term, ref] of state.termsRefs) {
    state.termsRefs.set(term, replaceRef(ref, from, to))
  }

  for (const [name, ref] of state.globalsRefs) {
    state.globalsRefs.set(name, replaceRef(ref, from, to))
  }
}

const nextRefId = (state: UnificationState) => state.nextRefId++

// SECTION Methods

const stepStateRulesUnification = (unifiers: ReadonlyArray<RuleUnifier>, state: UnificationState) => {
  for (const unifier of unifiers) {
    for (const rule of state.rules) {
      if (unifier(rule, state)) {
        return unifier
      }
    }
  }

  return O.none
}

function* unifyRulesStepByStep(unifiers: ReadonlyArray<RuleUnifier>, state: UnificationState) {
  while (true) {
    const unifier = stepStateRulesUnification(unifiers, state)

    if (O.isNone(unifier)) {
      return
    }

    yield unifier
  }
}

const getUnificationStepByStepLog = (unifiers: ReadonlyArray<RuleUnifier>, state: UnificationState) => {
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

// MODULE Rule unification testing

function arrowCardinalityRule(rule: Rule, _state: UnificationState) {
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

function voidAssignabilityRule(rule: Rule, _state: UnificationState) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (isVoidRef(rule.left)) {
    // TODO: proper error handling
    throw new Error('Void to something assignability error')
  }

  return false
}

function arrowToPredefinedRefOrPromiseEqualityAssignabilityRule(rule: Rule, _state: UnificationState) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  if ((isPredefinedRef(rule.left) || isPromiseRef(rule.left)) && isArrowRef(rule.right)) {
    // TODO: proper error handling
    throw new Error(`Arrow to ${isPromiseRef(rule.left) ? 'Promise' : serializeRef(rule.left)} ${ruleName(rule)}`)
  }

  if (isArrowRef(rule.left) && (isPredefinedRef(rule.right) || isPromiseRef(rule.right))) {
    // TODO: proper error handling
    throw new Error(`Arrow to ${isPromiseRef(rule.right) ? 'Promise' : serializeRef(rule.right)} ${ruleName(rule)}`)
  }

  return false
}

function predefinedRefsPromisesEqualityAssignabilityRule(rule: Rule, state: UnificationState) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  let badCase = false

  if (isPredefinedRef(rule.left)) {
    if (isPromiseRef(rule.right)) {
      badCase = true
    } else if (isPredefinedRef(rule.right)) {
      badCase = !refsEqual(rule.left, rule.right)

      removeRule(state, rule)
    }
  } else if (isPromiseRef(rule.left)) {
    badCase = isPredefinedRef(rule.right)
  }

  if (badCase) {
    throw new Error(`${serializeRef(rule.left)} to ${serializeRef(rule.right)} ${ruleName(rule)}`)
  }

  return false
}

function predefinedRefEqualityAssignabilityRule(rule: Rule, state: UnificationState) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  if ((isUnionRef(rule.left) || isIntersectionRef(rule.left)) && isPredefinedRef(rule.right)) {
    removeRule(state, rule)

    for (const ref of rule.left.refs) {
      addRule(state, equalityRule(ref, rule.right))
    }

    return true
  }

  if ((isUnionRef(rule.right) || isIntersectionRef(rule.right)) && isPredefinedRef(rule.left)) {
    removeRule(state, rule)

    for (const ref of rule.right.refs) {
      addRule(state, equalityRule(ref, rule.left))
    }

    return true
  }

  if (isExprRef(rule.left) && isPredefinedRef(rule.right)) {
    removeRule(state, rule)

    replaceRefInState(state, rule.left, rule.right)

    return true
  }

  if (isExprRef(rule.right) && isPredefinedRef(rule.left)) {
    removeRule(state, rule)

    replaceRefInState(state, rule.right, rule.left)

    return true
  }

  return false
}

function arrowToArrowEqualityRule(rule: Rule, state: UnificationState) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  removeRule(state, rule)

  addRules(state, zipArrays(rule.left.params, rule.right.params, (left, right) => equalityRule(left, right)))
  addRule(state, equalityRule(rule.left.result, rule.right.result))

  return true
}

function exprToExprEqualityRule(rule: Rule, state: UnificationState) {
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
  replaceRefInState(state, from, to)

  return true
}

function unionToExprEqualityRule(rule: Rule, state: UnificationState) {
  if (!isEqualityRule(rule)) {
    return false
  }

  const applyRule = (union: UnionRef, expr: ExprRef) => {
    removeRule(state, rule)
    const exprRefs = getExprRefs(union)

    for (const ref of exprRefs) {
      if (expr.depth < ref.depth) {
        replaceRefInState(state, ref, exprRef(ref.id, expr.depth))
      }
    }

    replaceRefInState(state, expr, union)
  }

  if (isUnionRef(rule.left) && isExprRef(rule.right)) {
    applyRule(rule.left, rule.right)

    return true
  }

  if (isUnionRef(rule.right) && isExprRef(rule.left)) {
    applyRule(rule.right, rule.left)

    return true
  }

  return false
}

function unionToExprAssignabilityRule(rule: Rule, state: UnificationState) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isUnionRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  removeRule(state, rule)

  for (const ref of rule.left.refs) {
    addRule(state, assignabilityRule(ref, rule.right))
  }

  return true
}

function exprToArrowEqualityRule(rule: Rule, state: UnificationState) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  removeRule(state, rule)
  replaceRefInState(state, rule.left, rule.right)

  return true
}

function arrowToExprEqualityRule(rule: Rule, state: UnificationState) {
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

function arrowToArrowAssignabilityRule(rule: Rule, state: UnificationState) {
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

function arrowToExprAssignabilityRule(rule: Rule, state: UnificationState) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  const depth = rule.right.depth

  const isNonTermRef = state.nonTermRefIds.has(rule.right.id)

  const params = rule.left.params.map(() => {
    const id = nextRefId(state)

    if (isNonTermRef) {
      state.nonTermRefIds.add(id)
    }

    return exprRef(id, depth)
  })

  const resultId = nextRefId(state)

  if (isNonTermRef) {
    state.nonTermRefIds.add(resultId)
  }

  const result = exprRef(resultId, depth)

  const exprArrow = arrowRef(params, result)

  assert(isExprLikeArrowRef(exprArrow))

  replaceRefInState(state, rule.right, exprArrow)

  return true
}

function multipleExprAssignabilityRule(rule: Rule, state: UnificationState) {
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

function exprToHigherDepthArrowAssignabilityRule(rule: Rule, state: UnificationState) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !(isExprLikeArrowRef(rule.right) && rule.left.depth < maxExprLikeRefDepth(rule.right))) {
    return false
  }

  const depth = rule.left.depth

  const params = rule.right.params.map(() => exprRef(nextRefId(state), depth))
  const result = exprRef(nextRefId(state), depth)

  const exprArrow = arrowRef(params, result)

  replaceRefInState(state, rule.left, exprArrow)

  return true
}

function exprToHigherDepthExprAssignabilityRule(rule: Rule, state: UnificationState) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  if (rule.right.depth <= rule.left.depth) {
    return false
  }

  replaceRefInState(state, rule.right, exprRef(rule.right.id, rule.left.depth))

  state.nonTermRefIds.add(rule.right.id)

  return true
}

function nonTermAssignabilityReduceRule(rule: Rule, state: UnificationState) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  const { right } = rule

  if (!isExprRef(right) || !state.nonTermRefIds.has(right.id)) {
    return false
  }

  const rules = state.rules.filter(rule => isAssignabilityRule(rule) && refsEqual(rule.right, right) && isExprLikeRef(rule.left) && minExprLikeRefDepth(rule.left) <= right.depth)

  removeRules(state, rules)
  replaceRefInState(state, rule.right, unionRef(rules.map(rule => rule.left)))

  return true
}

function promiseToPromiseEqualityAssignabilityRule(rule: Rule, state: UnificationState) {
  if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
    return false
  }

  if (!isPromiseRef(rule.left) || !isPromiseRef(rule.right)) {
    return false
  }

  removeRule(state, rule)

  if (isEqualityRule(rule)) {
    addRule(state, equalityRule(rule.left.ref, rule.right.ref))
  } else {
    addRule(state, assignabilityRule(rule.left.ref, rule.right.ref))
  }

  return true
}

function promiseToExprEqualityRule(rule: Rule, state: UnificationState) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!(isPromiseRef(rule.left) && isExprRef(rule.right) || isPromiseRef(rule.right) && isExprRef(rule.left))) {
    return false
  }

  if (isExprRef(rule.left)) {
    replaceRefInState(state, rule.left, promiseRef(exprRef(nextRefId(state), rule.left.depth)))
  }

  if (isExprRef(rule.right)) {
    replaceRefInState(state, rule.right, promiseRef(exprRef(nextRefId(state), rule.right.depth)))
  }

  return true
}

function promiseToExprAssignabilityRule(rule: Rule, state: UnificationState) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isPromiseRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  replaceRefInState(state, rule.right, promiseRef(exprRef(nextRefId(state), rule.right.depth)))

  return true
}

function somethingToPromiseAssignabilityRule(rule: Rule, state: UnificationState) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isPromiseRef(rule.right)) {
    return false
  }

  const ref = rule.right.ref

  if (refsEqual(rule.left, ref)) {
    removeRule(state, rule)

    return true
  }

  const rulesToReplace = state.rules.filter(rule => {
    if (!isAssignabilityRule(rule)) {
      return false
    }

    return refsEqual(ref, rule.right) || refsEqual(promiseRef(ref), rule.right)
  })

  const rulesToReadd = rulesToReplace.filter(rule => !isPromiseRef(rule.left) && isPromiseRef(rule.right))

  removeRules(state, rulesToReplace)

  const newRef = unionRef(rulesToReplace.map(rule => isPromiseRef(rule.right) ? promiseRef(rule.left) : rule.left))

  for (const rule of rulesToReadd) {
    assert(isPromiseRef(rule.right))

    addRule(state, assignabilityRule(rule.left, rule.right.ref))
  }

  replaceRefInState(state, rule.right, newRef)
  replaceRefInState(state, rule.right.ref, newRef)

  return true
}

const unifiers = [
  // Error checks
  arrowCardinalityRule,
  voidAssignabilityRule,
  arrowToPredefinedRefOrPromiseEqualityAssignabilityRule,
  predefinedRefsPromisesEqualityAssignabilityRule,
  // Unions
  unionToExprEqualityRule,
  unionToExprAssignabilityRule,
  // Expressions
  exprToExprEqualityRule,
  exprToArrowEqualityRule,
  arrowToExprEqualityRule,
  arrowToArrowEqualityRule,
  arrowToArrowAssignabilityRule,
  arrowToExprAssignabilityRule,
  exprToHigherDepthExprAssignabilityRule,
  exprToHigherDepthArrowAssignabilityRule,
  nonTermAssignabilityReduceRule,
  promiseToPromiseEqualityAssignabilityRule,
  promiseToExprEqualityRule,
  promiseToExprAssignabilityRule,
  somethingToPromiseAssignabilityRule,
  multipleExprAssignabilityRule,
  // Predefined types
  predefinedRefEqualityAssignabilityRule,
]

export const unifyState = (state: UnificationState) => ({ state, appliedRules: Array.from(unifyRulesStepByStep(unifiers, state).map(unifier => unifier.name)) })

export const getStepByStepLog = (state: UnificationState) => getUnificationStepByStepLog(unifiers, state)
