import { arrowRef, ExprLikeArrowRef, ExprRef, exprRef, getAtomicRefs, intersectionRef, isArrowRef, isExprLikeArrowRef, isExprLikeRef, isExprRef, isIntersectionRef, isPredefinedRef, isUnionRef, isVoidRef, Ref, refsEqual, replaceRef, serializeRef, UnionRef, unionRef, uniqueRefs } from './references.ts'
import { assignabilityRule, equalityRule, isAssignabilityRule, isEqualityRule, isSubtypeRule, replaceRefInRule, Rule, ruleName, serializeRule, serializeRuleAsConstructor, serializeRuleToCode, subtypeRule } from './rules.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { mutMap, zipArrays } from './utils.ts'
import { TraversableTerm } from './terms.ts'
import assert from 'node:assert'

// MODULE Unification

// SECTION Types

type RuleUnifier = (rule: Rule, state: UnificationState) => boolean

export type UnificationState = {
  nextRefId: number
  rules: Array<Rule>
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

const replaceRefInSemanticData = (state: UnificationState, from: Ref, to: Ref) => {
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

  try {
    for (const unifier of unifyRulesStepByStep(unifiers, state)) {
      const stepLine = `STEP ${step++}: ${unifier.name}`

      const stepsLine = Array.from(state.rules).map(serializeRule).join('\n')

      result.push(dashLine, stepLine, stepsLine)
    }
  } catch {}

  result.push(dashLine)

  return result.join('\n\n')
}

export const rulesToConstructors = (rules: ReadonlyArray<Rule>) => `[\n${rules.map(F.flow(serializeRuleAsConstructor, line => `  ${line},`)).join('\n')}\n]`

export const rulesToCode = (rules: ReadonlyArray<Rule>) => rules.map(F.flow(serializeRuleToCode, line => `// ${line}`)).join('\n')

// MODULE Rule unification testing

// function arrowCardinalityRule(rule: Rule, _state: UnificationState) {
//   if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
//     return false
//   }

//   if (rule.left.params.length !== rule.right.params.length) {
//     // TODO: proper error handling
//     throw new Error('Arrow cardinality error')
//   }

//   return false
// }

// function voidAssignabilityRule(rule: Rule, _state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (isVoidRef(rule.left)) {
//     // TODO: proper error handling
//     throw new Error('Void to something assignability error')
//   }

//   return false
// }

// function arrowToPredefinedRefEqualityAssignabilityRule(rule: Rule, _state: UnificationState) {
//   if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
//     return false
//   }

//   if (isPredefinedRef(rule.left) && isArrowRef(rule.right)) {
//     // TODO: proper error handling
//     throw new Error(`Arrow to ${serializeRef(rule.left)} ${ruleName(rule)}`)
//   }

//   if (isArrowRef(rule.left) && isPredefinedRef(rule.right)) {
//     // TODO: proper error handling
//     throw new Error(`Arrow to ${serializeRef(rule.right)} ${ruleName(rule)}`)
//   }

//   return false
// }

// function differentPredefinedRefsEqualityAssignabilityRule(rule: Rule, _state: UnificationState) {
//   if (!isEqualityRule(rule) && !isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isPredefinedRef(rule.left) || !isPredefinedRef(rule.right)) {
//     return false
//   }

//   if (!refsEqual(rule.left, rule.right)) {
//     throw new Error(`${serializeRef(rule.left)} to ${serializeRef(rule.right)} ${ruleName(rule)}`)
//   }

//   return false
// }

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

    replaceRefInSemanticData(state, rule.left, rule.right)

    return true
  }

  if (isExprRef(rule.right) && isPredefinedRef(rule.left)) {
    removeRule(state, rule)

    replaceRefInSemanticData(state, rule.right, rule.left)

    return true
  }

  return false
}

// function multipleSubtypeRule(rule: Rule, state: UnificationState) {
//   if (!isSubtypeRule(rule)) {
//     return false
//   }

//   const rulesToRemove = state.rules
//     .filter(_rule => isSubtypeRule(_rule))
//     .filter(_rule => refsEqual(rule.right, _rule.right))

//   if (rulesToRemove.length <= 1) {
//     return false
//   }

//   const refs = rulesToRemove.map(rule => rule.left)

//   if (refs.length !== 1 && refs.some(isVoidRef)) {
//     throw new Error('Arrow must be total or return nothing')
//   }

//   const newRule = subtypeRule(unionRef(refs), rule.right)

//   removeRules(state, rulesToRemove)
//   addRule(state, newRule)

//   return true
// }

// function subtypeReplacementRule(rule: Rule, state: UnificationState) {
//   if (!isSubtypeRule(rule)) {
//     return false
//   }

//   removeRule(state, rule)
//   addRule(state, equalityRule(rule.left, rule.right))

//   return true
// }

// function paramToExprEqualityRule(rule: Rule, state: UnificationState) {
//   if (!isEqualityRule(rule)) {
//     return false
//   }

//   if (!isParamRef(rule.left) || !isExprRef(rule.right)) {
//     return false
//   }

//   removeRule(state, rule)
//   replaceRefInSemanticData(state, rule.right, rule.left)

//   return true
// }

// function arrowToArrowEqualityRule(rule: Rule, state: UnificationState) {
//   if (!isEqualityRule(rule)) {
//     return false
//   }

//   if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
//     return false
//   }

//   const refsNewRefIds = new Map(getAtomicRefs(rule.left).filter(isParamRef).map(ref => [ref, nextRefId(state)]))
//   const refIdsNewRefIds = new Map(Array.from(refsNewRefIds).map(([ref, newId]) => <const>[ref.id, newId]))

//   const assignabilityRules = state.rules
//     .filter(rule => isAssignabilityRule(rule) || (isEqualityRule(rule) && [rule.left, rule.right].some(isPredefinedRef)))
//     .filter(rule => uniqueRefs([rule.left, rule.right].flatMap(getAtomicRefs)).some(ref => (isParamRef(ref) || isExprRef(ref)) && refIdsNewRefIds.has(ref.id)))

//   const paramRules = zipArrays(rule.left.params, rule.right.params, (left, right) => equalityRule(left, right))
//   const resultRule = equalityRule(rule.left.result, rule.right.result)

//   const startRules = [...assignabilityRules, ...paramRules, resultRule]

//   const paramRefs = Array.from(refsNewRefIds.entries().map(([from, to]) => <const>[from, paramRef(to, from.depth)]))

//   const newRules = startRules.map(rule => {
//     const exprRefs = uniqueRefs([rule.left, rule.right].flatMap(getAtomicRefs))
//       .filter(isExprRef).filter(ref => refIdsNewRefIds.has(ref.id))

//     const _rule = exprRefs.reduce<Rule>((acc, ref) => replaceRefInRule(acc, ref, exprRef(refIdsNewRefIds.get(ref.id) ?? Number.NaN, ref.depth)), rule)

//     return paramRefs.reduce<Rule>((acc, [from, to]) => replaceRefInRule(acc, from, to), _rule)
//   })

//   addRules(state, newRules)
//   removeRule(state, rule)

//   return true
// }

// function trivialRuleEliminationRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule) && !isEqualityRule(rule)) {
//     return false
//   }

//   if (!refsEqual(rule.left, rule.right)) {
//     return false
//   }

//   removeRule(state, rule)

//   return true
// }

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
  replaceRefInSemanticData(state, from, to)

  return true
}

// function unionToExprEqualityRule(rule: Rule, state: UnificationState) {
//   if (!isEqualityRule(rule)) {
//     return false
//   }

//   const applyRule = (union: UnionRef, expr: ExprRef) => {
//     removeRule(state, rule)
//     const atomicRefs = getAtomicRefs(union)

//     for (const ref of atomicRefs) {
//       assert(isExprRef(ref) || isParamRef(ref))

//       if (expr.depth < ref.depth) {
//         replaceRefInSemanticData(state, ref, exprRef(ref.id, expr.depth))
//       }
//     }

//     replaceRefInSemanticData(state, expr, union)
//   }

//   if (isUnionRef(rule.left) && isExprRef(rule.right)) {
//     applyRule(rule.left, rule.right)

//     return true
//   }

//   if (isUnionRef(rule.right) && isExprRef(rule.left)) {
//     applyRule(rule.right, rule.left)

//     return true
//   }

//   return false
// }

// function unionToExprArrowEqualityRule(rule: Rule, state: UnificationState) {
//   if (!isEqualityRule(rule)) {
//     return false
//   }

//   if (!isUnionRef(rule.left) || !isExprLikeArrowRef(rule.right)) {
//     return false
//   }

//   removeRule(state, rule)

//   const refsClones = new Map<ExprRef, Array<ExprRef>>()

//   const cloneExprArrowRef = (ref: ExprLikeArrowRef): Ref => {
//     const params = ref.params.map(param => {
//       assert(isExprRef(param))

//       const newParam = exprRef(nextRefId(state), param.depth)

//       MA.add(refsClones, param, newParam)

//       return newParam
//     })

//     const result = isExprLikeArrowRef(ref.result)
//       ? cloneExprArrowRef(ref.result)
//       : (() => {
//         const newResult = exprRef(nextRefId(state), ref.result.depth)

//         MA.add(refsClones, ref.result, newResult)

//         return newResult
//       })()

//     return arrowRef(params, result)
//   }

//   for (const ref of rule.left.refs) {
//     const arrowRef = cloneExprArrowRef(rule.right)

//     addRule(state, equalityRule(ref, arrowRef))
//   }

//   for (const [ref, refs] of refsClones) {
//     replaceRefInSemanticData(state, ref, unionRef(refs))
//   }

//   return true
// }

// function exprToParamHavingArrowEqualityRule(rule: Rule, state: UnificationState) {
//   if (!isEqualityRule(rule)) {
//     return false
//   }

//   if (!isExprRef(rule.left) || !isParamHavingArrowRef(rule.right)) {
//     return false
//   }

//   removeRule(state, rule)
//   replaceRefInSemanticData(state, rule.left, rule.right)

//   if (isExprLikeRef(rule.right)) {
//     replaceRefInSemanticData(state, exprRefToParamRef(rule.left), exprLikeRefToParamLikeRef(rule.right))
//   }

//   return true
// }

function exprToArrowEqualityRule(rule: Rule, state: UnificationState) {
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

  return true
}

// function arrowToExprEqualityRule(rule: Rule, state: UnificationState) {
//   if (!isEqualityRule(rule)) {
//     return false
//   }

//   if (!isArrowRef(rule.left) || !isExprRef(rule.right)) {
//     return false
//   }

//   removeRule(state, rule)
//   addRule(state, equalityRule(rule.right, rule.left))

//   return true
// }

// function exprOrArrowToParamAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if ((!isExprRef(rule.left) && !isArrowRef(rule.left)) || !isParamRef(rule.right)) {
//     return false
//   }

//   removeRule(state, rule)

//   replaceRefInSemanticData(state, rule.right, rule.left)
//   replaceRefInSemanticData(state, paramRefToExprRef(rule.right), rule.left)

//   return true
// }

// function paramToExprAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isParamRef(rule.left) || !isExprRef(rule.right)) {
//     return false
//   }

//   removeRule(state, rule)
//   replaceRefInSemanticData(state, rule.left, rule.right)
//   replaceRefInSemanticData(state, paramRefToExprRef(rule.left), rule.right)

//   return true
// }

// function paramHavingArrowToExprAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isParamHavingArrowRef(rule.left) || !isExprRef(rule.right)) {
//     return false
//   }

//   const paramRefs = getAtomicRefs(rule.left).filter(isParamRef)

//   if (paramRefs.length === 0) {
//     return false
//   }

//   for (const paramRef of paramRefs) {
//     replaceRefInSemanticData(state, paramRef, paramRefToExprRef(paramRef))
//   }

//   return true
// }

// function arrowToArrowAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
//     return false
//   }

//   const boundParamRules = zipArrays(rule.right.params, rule.left.params, assignabilityRule)
//   const resultRule = assignabilityRule(rule.left.result, rule.right.result)

//   removeRule(state, rule)
//   addRule(state, resultRule)
//   addRules(state, boundParamRules)

//   return true
// }

// function arrowToExprAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isArrowRef(rule.left) || !isExprRef(rule.right)) {
//     return false
//   }

//   const depth = rule.right.depth

//   const params = rule.left.params.map(() => exprRef(nextRefId(state), depth))
//   const result = exprRef(nextRefId(state), depth)

//   const exprArrow = arrowRef(params, result)

//   assert(isExprLikeArrowRef(exprArrow))

//   replaceRefInSemanticData(state, rule.right, exprArrow)
//   replaceRefInSemanticData(state, exprRefToParamRef(rule.right), exprLikeRefToParamLikeRef(exprArrow))

//   return true
// }

// function unionEliminationRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isUnionRef(rule.left)) {
//     return false
//   }

//   removeRule(state, rule)
//   addRules(state, rule.left.refs.map(ref => assignabilityRule(ref, rule.right)))

//   return true
// }

// function multipleExprAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isExprRef(rule.left) && !isExprRef(rule.left)) {
//     return false
//   }

//   const rulesToRemove = state.rules.filter(_rule => isAssignabilityRule(_rule) && refsEqual(rule.left, _rule.left))

//   if (rulesToRemove.length <= 1) {
//     return false
//   }

//   const newRule = assignabilityRule(rule.left, intersectionRef(rulesToRemove.map(rule => rule.right)))

//   removeRules(state, rulesToRemove)
//   addRule(state, newRule)

//   return true
// }

// function multipleExprLikeToExprAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isExprLikeRef(rule.left) || !isExprRef(rule.right)) {
//     return false
//   }

//   const depth = rule.right.depth

//   const rulesToRemove = state.rules
//     .filter(_rule => isAssignabilityRule(_rule))
//     .filter(_rule => refsEqual(rule.right, _rule.right))
//     .filter(_rule => false
//       || isExprLikeRef(_rule.left) && minExprParamLikeRefDepth(_rule.left) < depth
//       || isUnionRef(_rule.left) && _rule.left.refs.every(ref => isExprLikeRef(ref) && minExprParamLikeRefDepth(ref) < depth)
//     )

//   if (rulesToRemove.length <= 1) {
//     return false
//   }

//   const newRule = assignabilityRule(unionRef(rulesToRemove.map(rule => rule.left)), rule.right)

//   removeRules(state, rulesToRemove)
//   addRule(state, newRule)

//   return true
// }

// function exprLikeToExprAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isExprRef(rule.right)) {
//     return false
//   }

//   if (isExprRef(rule.left) && rule.right.depth <= rule.left.depth) {
//     return false
//   }

//   if (!isExprLikeRef(rule.left) && (!isUnionRef(rule.left) || !rule.left.refs.some(isExprLikeRef))) {
//     return false
//   }

//   removeRule(state, rule)
//   replaceRefInSemanticData(state, rule.right, rule.left)
//   replaceRefInSemanticData(state, exprRefToParamRef(rule.right), rule.left)

//   return true
// }

// function exprToHigherDepthOrParamHavingArrowAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isExprRef(rule.left) || !(isExprLikeArrowRef(rule.right) && rule.left.depth < maxExprParamLikeRefDepth(rule.right)) && !isParamHavingArrowRef(rule.right)) {
//     return false
//   }

//   const depth = rule.left.depth

//   const params = rule.right.params.map(() => exprRef(nextRefId(state), depth))
//   const result = exprRef(nextRefId(state), depth)

//   const exprArrow = arrowRef(params, result)

//   assert(isExprLikeArrowRef(exprArrow))

//   replaceRefInSemanticData(state, rule.left, exprArrow)
//   replaceRefInSemanticData(state, exprRefToParamRef(rule.left), exprLikeRefToParamLikeRef(exprArrow))

//   return true
// }

// function somethingToUnionAssignabilityRule(rule: Rule, state: UnificationState) {
//   if (!isAssignabilityRule(rule)) {
//     return false
//   }

//   if (!isUnionRef(rule.right)) {
//     return false
//   }

//   removeRule(state, rule)

//   for (const ref of rule.right.refs) {
//     addRule(state, assignabilityRule(rule.left, ref))
//   }

//   return true
// }

const unifiers = [
  // // Error checks
  // arrowCardinalityRule,
  // voidAssignabilityRule,
  // arrowToPredefinedRefEqualityAssignabilityRule,
  // differentPredefinedRefsEqualityAssignabilityRule,
  // // Trivial rules
  // trivialRuleEliminationRule,
  // // Subtypes
  // multipleSubtypeRule,
  // subtypeReplacementRule,
  // // Unions
  // unionToExprEqualityRule,
  // unionToExprArrowEqualityRule,
  // somethingToUnionAssignabilityRule,
  // // Parameters
  // paramToExprEqualityRule,
  // exprToParamHavingArrowEqualityRule,
  // exprOrArrowToParamAssignabilityRule,
  // paramToExprAssignabilityRule,
  // paramHavingArrowToExprAssignabilityRule,
  // // Expressions
  exprToExprEqualityRule,
  exprToArrowEqualityRule,
  // arrowToExprEqualityRule,
  // arrowToArrowEqualityRule,
  // arrowToArrowAssignabilityRule,
  // exprToHigherDepthOrParamHavingArrowAssignabilityRule,
  // arrowToExprAssignabilityRule,
  // multipleExprLikeToExprAssignabilityRule,
  // exprLikeToExprAssignabilityRule,
  // multipleExprAssignabilityRule,
  // // Union elimination
  // unionEliminationRule,
  // // Predefined types
  predefinedRefEqualityAssignabilityRule,
]

export const unifyState = (state: UnificationState) => ({ state, appliedRules: Array.from(unifyRulesStepByStep(unifiers, state).map(unifier => unifier.name)) })

export const getStepByStepLog = (state: UnificationState) => getUnificationStepByStepLog(unifiers, state)
