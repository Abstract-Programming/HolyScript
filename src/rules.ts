import * as F from '@awerlogus/data-types/lib/function.js'
import * as I from '@awerlogus/data-types/lib/iterable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// MODULE Library

// SECTION Types

type Equal<T> = (x: T, y: T) => boolean

// SECTION Library

const mutMap = <T>(array: Array<T>, func: (elem: T) => T) => {
  const length = array.length

  for (let i = 0; i < length; ++i) {
    array[i] = func(array[i])
  }
}

const zipArrays = <T1, T2, R>(array1: ReadonlyArray<T1>, array2: ReadonlyArray<T2>, zipper: (a: T1, b: T2) => R): Array<R> => {
  const result: Array<R> = []

  const minLength = Math.min(array1.length, array2.length)

  for (let i = 0; i < minLength; ++i) {
    result.push(zipper(array1[i], array2[i]))
  }

  return result
}

const diffArrays = <T>(array1: ReadonlyArray<T>, array2: ReadonlyArray<T>): Array<T> => {
  const set = new Set(array2)

  return array1.filter(el => !set.has(el))
}

const intersectArrays = <T>(array1: ReadonlyArray<T>, array2: ReadonlyArray<T>, eq: Equal<T>): Array<T> => {
  const result: Array<T> = []

  for (const item1 of array1) {
    for (const item2 of array2) {
      if (eq(item1, item2)) {
        result.push(item1)
      }
    }
  }

  return result
}

// MODULE References

// SECTION Types

type ExprRef = Readonly<{ type: 'expr', id: number }>

type ResultRef = Readonly<{ type: 'result', id: number }>

type FreeParamRef = Readonly<{ type: 'free-param', id: number }>

type BoundParamRef = Readonly<{ type: 'bound-param', id: number }>

type ArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<Ref>, result: Ref }>

type UnionRef = Readonly<{ type: 'union', refs: ReadonlyArray<Ref> }>

type IntersectionRef = Readonly<{ type: 'intersection', refs: ReadonlyArray<Ref> }>

type Ref = ExprRef | ResultRef | FreeParamRef | BoundParamRef | ArrowRef | UnionRef | IntersectionRef

type ExprArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<ExprLikeRef>, result: ExprLikeRef }>

type FreeParamArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<FreeParamLikeRef>, result: FreeParamLikeRef }>

type BoundParamArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<BoundParamLikeRef>, result: BoundParamLikeRef }>

type ExprBoundParamArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<ExprBoundParamLikeRef>, result: ExprBoundParamLikeRef }>

type ExprLikeRef = ExprRef | ExprArrowRef

type FreeParamLikeRef = FreeParamRef | FreeParamArrowRef

type BoundParamLikeRef = BoundParamRef | BoundParamArrowRef

type ExprBoundParamLikeRef = ExprLikeRef | BoundParamLikeRef | ExprBoundParamArrowRef

// SECTION Library

// Constructors

export const exprRef = (id: number): Ref => ({ type: 'expr', id })

export const resultRef = (id: number): Ref => ({ type: 'result', id })

export const freeParamRef = (id: number): Ref => ({ type: 'free-param', id })

export const boundParamRef = (id: number): Ref => ({ type: 'bound-param', id })

export const arrowRef = (params: ReadonlyArray<Ref>, result: Ref): Ref => ({ type: 'arrow', params, result })

export const unionRef = (refs: ReadonlyArray<Ref>): Ref => _unionRef(refs.flatMap(ref => isUnionRef(ref) ? ref.refs : [ref]))

const _unionRef = (refs: ReadonlyArray<Ref>): Ref => __unionRef(uniqueRefs(refs))

const __unionRef = (refs: ReadonlyArray<Ref>): Ref => refs.length === 1 ? refs[0] : ___unionRef(refs)

const ___unionRef = (refs: ReadonlyArray<Ref>): Ref => ({ type: 'union', refs })

export const intersectionRef = (refs: ReadonlyArray<Ref>): Ref => _intersectionRef(refs.flatMap(ref => isIntersectionRef(ref) ? ref.refs : [ref]))

const _intersectionRef = (refs: ReadonlyArray<Ref>): Ref => __intersectionRef(uniqueRefs(refs))

const __intersectionRef = (refs: ReadonlyArray<Ref>): Ref => refs.length === 1 ? refs[0] : ___intersectionRef(refs)

const ___intersectionRef = (refs: ReadonlyArray<Ref>): Ref => ({ type: 'intersection', refs })

const exprRefToBoundParamRef = (ref: ExprRef): Ref => boundParamRef(ref.id)

const boundParamRefToFreeParamRef = (ref: BoundParamRef): Ref => freeParamRef(ref.id)

const boundParamLikeRefToFreeParamLikeRef = (ref: BoundParamLikeRef): Ref => {
  if (isBoundParamRef(ref)) {
    return boundParamRefToFreeParamRef(ref)
  }

  const params = ref.params.map(boundParamLikeRefToFreeParamLikeRef)
  const result = boundParamLikeRefToFreeParamLikeRef(ref.result)

  return arrowRef(params, result)
}

// Predicates

const isExprRef = (ref: Ref): ref is ExprRef => ref.type === 'expr'

const isResultRef = (ref: Ref): ref is ResultRef => ref.type === 'result'

const isFreeParamRef = (ref: Ref): ref is FreeParamRef => ref.type === 'free-param'

const isBoundParamRef = (ref: Ref): ref is BoundParamRef => ref.type === 'bound-param'

const isArrowRef = (ref: Ref): ref is ArrowRef => ref.type === 'arrow'

const isUnionRef = (ref: Ref): ref is UnionRef => ref.type === 'union'

const isIntersectionRef = (ref: Ref): ref is IntersectionRef => ref.type === 'intersection'

const isExprArrowRef = (ref: Ref): ref is ExprArrowRef => {
  if (!isArrowRef(ref)) {
    return false
  }

  for (const boundParam of ref.params) {
    if (!isExprLikeRef(boundParam)) {
      return false
    }
  }

  if (!isExprLikeRef(ref.result)) {
    return false
  }

  return true
}

const isBoundParamArrowRef = (ref: Ref): ref is BoundParamArrowRef => {
  if (!isArrowRef(ref)) {
    return false
  }

  for (const boundParam of ref.params) {
    if (!isBoundParamLikeRef(boundParam)) {
      return false
    }
  }

  if (!isBoundParamLikeRef(ref.result)) {
    return false
  }

  return true
}

const isExprBoundParamArrowRef = (ref: Ref): ref is ExprBoundParamArrowRef => {
  if (!isArrowRef(ref)) {
    return false
  }

  for (const boundParam of ref.params) {
    if (!isExprBoundParamLikeRef(boundParam)) {
      return false
    }
  }

  if (!isExprBoundParamLikeRef(ref.result)) {
    return false
  }

  return true
}

const isExprLikeRef = (ref: Ref): ref is ExprLikeRef => isExprRef(ref) || isExprArrowRef(ref)

const isBoundParamLikeRef = (ref: Ref): ref is BoundParamLikeRef => isBoundParamRef(ref) || isBoundParamArrowRef(ref)

const isExprBoundParamLikeRef = (ref: Ref): ref is ExprBoundParamLikeRef => isExprRef(ref) || isBoundParamRef(ref) || isExprBoundParamArrowRef(ref)

// Serialization

const serializeExprRef = (ref: ExprRef): string => `$${ref.id}`

const serializeResultRef = (ref: ResultRef): string => `#${ref.id}`

const serializeFreeParamRef = (ref: FreeParamRef): string => `\`${ref.id}`

const serializeBoundParamRef = (ref: BoundParamRef): string => `'${ref.id}`

const serializeArrowRef = (ref: ArrowRef): string => `[(${ref.params.map(serializeRef).join(', ')}) => ${serializeRef(ref.result)}]`

const serializeUnionRef = (ref: UnionRef): string => `[${ref.refs.map(serializeRef).join(' | ')}]`

const serializeIntersectionRef = (ref: IntersectionRef): string => `[${ref.refs.map(serializeRef).join(' & ')}]`

const serializeRef = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRef(ref)
    case 'result': return serializeResultRef(ref)
    case 'free-param': return serializeFreeParamRef(ref)
    case 'bound-param': return serializeBoundParamRef(ref)
    case 'arrow': return serializeArrowRef(ref)
    case 'union': return serializeUnionRef(ref)
    case 'intersection': return serializeIntersectionRef(ref)
    default: F.absurd(ref)
  }
}

const serializeExprRefAsConstructor = (ref: ExprRef): string => `exprRef(${ref.id})`

const serializeResultRefAsConstructor = (ref: ResultRef): string => `resultRef(${ref.id})`

const serializeFreeParamRefAsConstructor = (ref: FreeParamRef): string => `freeParamRef(${ref.id})`

const serializeBoundParamRefAsConstructor = (ref: BoundParamRef): string => `boundParamRef(${ref.id})`

const serializeArrowRefAsConstructor = (ref: ArrowRef): string => `arrowRef([${ref.params.map(serializeRefAsConstructor).join(', ')}], ${serializeRefAsConstructor(ref.result)})`

const serializeUnionRefAsConstructor = (ref: UnionRef): string => `unionRef([${ref.refs.map(serializeRefAsConstructor).join(', ')}])`

const serializeIntersectionRefAsConstructor = (ref: IntersectionRef): string => `intersectionRef([${ref.refs.map(serializeRefAsConstructor).join(', ')}])`

const serializeRefAsConstructor = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRefAsConstructor(ref)
    case 'result': return serializeResultRefAsConstructor(ref)
    case 'free-param': return serializeFreeParamRefAsConstructor(ref)
    case 'bound-param': return serializeBoundParamRefAsConstructor(ref)
    case 'arrow': return serializeArrowRefAsConstructor(ref)
    case 'union': return serializeUnionRefAsConstructor(ref)
    case 'intersection': return serializeIntersectionRefAsConstructor(ref)
    default: F.absurd(ref)
  }
}

// Equality

const exprRefsEqual = (ref1: ExprRef, ref2: ExprRef): boolean => ref1.id === ref2.id

const resultRefsEqual = (ref1: ResultRef, ref2: ResultRef): boolean => ref1.id === ref2.id

const freeParamRefsEqual = (ref1: FreeParamRef, ref2: FreeParamRef): boolean => ref1.id === ref2.id

const boundParamRefsEqual = (ref1: BoundParamRef, ref2: BoundParamRef): boolean => ref1.id === ref2.id

const arrowRefsEqual = (ref1: ArrowRef, ref2: ArrowRef): boolean => refArraysEqual(ref1.params, ref2.params) && refsEqual(ref1.result, ref2.result)

const unionRefsEqual = (ref1: UnionRef, ref2: UnionRef): boolean => uniqueRefs([...ref1.refs, ...ref2.refs]).length === ref1.refs.length

const intersectionRefsEqual = (ref1: IntersectionRef, ref2: IntersectionRef): boolean => uniqueRefs([...ref1.refs, ...ref2.refs]).length === ref1.refs.length

const refsEqual = (ref1: Ref, ref2: Ref): boolean => {
  switch (ref1.type) {
    case 'expr': return isExprRef(ref2) && exprRefsEqual(ref1, ref2)
    case 'result': return isResultRef(ref2) && resultRefsEqual(ref1, ref2)
    case 'free-param': return isFreeParamRef(ref2) && freeParamRefsEqual(ref1, ref2)
    case 'bound-param': return isBoundParamRef(ref2) && boundParamRefsEqual(ref1, ref2)
    case 'arrow': return isArrowRef(ref2) && arrowRefsEqual(ref1, ref2)
    case 'union': return isUnionRef(ref2) && unionRefsEqual(ref1, ref2)
    case 'intersection': return isIntersectionRef(ref2) && intersectionRefsEqual(ref1, ref2)
    default: F.absurd(ref1)
  }
}

const refsEqualC = (ref1: Ref) => (ref2: Ref) => refsEqual(ref1, ref2)

const refArraysEqual = (refs1: ReadonlyArray<Ref>, refs2: ReadonlyArray<Ref>) => refs1.length === refs2.length && zipArrays(refs1, refs2, refsEqual).every(Boolean)

const uniqueRefs = (refs: ReadonlyArray<Ref>): ReadonlyArray<Ref> => {
  const result: Array<Ref> = []

  for (const ref of refs) {
    if (!result.some(refsEqualC(ref))) {
      result.push(ref)
    }
  }

  return result
}

// Ref replacement

const replaceRefInExprRef = (ref: ExprRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : ref

const replaceRefInResultRef = (ref: ResultRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : ref

const replaceRefInFreeParamRef = (ref: FreeParamRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : ref

const replaceRefInBoundParamRef = (ref: BoundParamRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : ref

const replaceRefInsideArrowRef = (ref: ArrowRef, from: Ref, to: Ref): Ref => arrowRef(ref.params.map(boundParam => replaceRef(boundParam, from, to)), replaceRef(ref.result, from, to))

const replaceRefInArrowRef = (ref: ArrowRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : replaceRefInsideArrowRef(ref, from, to)

const replaceUnionRefInUnionRef = (ref: UnionRef, from: UnionRef, to: Ref): Ref => {
  if (ref.refs.length < from.refs.length) {
    return ref
  }

  const overlaps = intersectArrays(ref.refs, from.refs, refsEqual)

  if (overlaps.length !== from.refs.length) {
    return ref
  }

  return unionRef([...diffArrays(ref.refs, overlaps), to])
}

const replaceRefInUnionRef = (ref: UnionRef, from: Ref, to: Ref): Ref => isUnionRef(from)
  ? replaceUnionRefInUnionRef(ref, from, to)
  : unionRef(ref.refs.map(subRef => replaceRef(subRef, from, to)))

const replaceIntersectionRefInIntersectionRef = (ref: IntersectionRef, from: IntersectionRef, to: Ref): Ref => {
  if (ref.refs.length < from.refs.length) {
    return ref
  }

  const overlaps = intersectArrays(ref.refs, from.refs, refsEqual)

  if (overlaps.length !== from.refs.length) {
    return ref
  }

  return intersectionRef([...diffArrays(ref.refs, overlaps), to])
}

const replaceRefInIntersectionRef = (ref: IntersectionRef, from: Ref, to: Ref): Ref => isIntersectionRef(from)
  ? replaceIntersectionRefInIntersectionRef(ref, from, to)
  : intersectionRef(ref.refs.map(subRef => replaceRef(subRef, from, to)))

const replaceRef = (inRef: Ref, from: Ref, to: Ref): Ref => {
  switch (inRef.type) {
    case 'expr': return replaceRefInExprRef(inRef, from, to)
    case 'result': return replaceRefInResultRef(inRef, from, to)
    case 'free-param': return replaceRefInFreeParamRef(inRef, from, to)
    case 'bound-param': return replaceRefInBoundParamRef(inRef, from, to)
    case 'arrow': return replaceRefInArrowRef(inRef, from, to)
    case 'union': return replaceRefInUnionRef(inRef, from, to)
    case 'intersection': return replaceRefInIntersectionRef(inRef, from, to)
    default: F.absurd(inRef)
  }
}

// MODULE Rules

// SECTION Types

type EqualityRule = Readonly<{ left: Ref, type: '=', right: Ref }>

type SubtypeRule = Readonly<{ left: Ref, type: '<:', right: Ref }>

type AssignabilityRule = Readonly<{ left: Ref, type: ':-', right: Ref }>

type ExprTypeRule = Readonly<{ left: string, type: ':', right: Ref }>

type Rule = EqualityRule | SubtypeRule | AssignabilityRule | ExprTypeRule

// SECTION Library

// Constructors

export const equalityRule = (left: Ref, right: Ref): EqualityRule => ({ left, type: '=', right })

export const subtypeRule = (left: Ref, right: Ref): SubtypeRule => ({ left, type: '<:', right })

export const assignabilityRule = (left: Ref, right: Ref): AssignabilityRule => ({ left, type: ':-', right })

export const exprTypeRule = (left: string, right: Ref): ExprTypeRule => ({ left, type: ':', right })

// Predicates

const isEqualityRule = (rule: Rule): rule is EqualityRule => rule.type === '='

const isSubtypeRule = (rule: Rule): rule is SubtypeRule => rule.type === '<:'

const isAssignabilityRule = (rule: Rule): rule is AssignabilityRule => rule.type === ':-'

const isExprTypeRule = (rule: Rule): rule is ExprTypeRule => rule.type === ':'

// Serialization

const serializeEqualityRule = (rule: EqualityRule): string => `${serializeRef(rule.left)} ${rule.type} ${serializeRef(rule.right)}`

const serializeSubtypeRule = (rule: SubtypeRule): string => `${serializeRef(rule.left)} ${rule.type} ${serializeRef(rule.right)}`

const serializeAssignabilityRule = (rule: AssignabilityRule): string => `${serializeRef(rule.left)} ${rule.type} ${serializeRef(rule.right)}`

const serializeExprTypeRule = (rule: ExprTypeRule): string => `${rule.left}${rule.type} ${serializeRef(rule.right)}`

const serializeRule = (rule: Rule): string => {
  switch (rule.type) {
    case '=': return serializeEqualityRule(rule)
    case '<:': return serializeSubtypeRule(rule)
    case ':-': return serializeAssignabilityRule(rule)
    case ':': return serializeExprTypeRule(rule)
    default: F.absurd(rule)
  }
}

const serializeEqualityRuleAsConstructor = (rule: EqualityRule): string => `equalityRule(${serializeRefAsConstructor(rule.left)}, ${serializeRefAsConstructor(rule.right)})`

const serializeSubtypeRuleAsConstructor = (rule: SubtypeRule): string => `subtypeRule(${serializeRefAsConstructor(rule.left)}, ${serializeRefAsConstructor(rule.right)})`

const serializeAssignabilityRuleAsConstructor = (rule: AssignabilityRule): string => `assignabilityRule(${serializeRefAsConstructor(rule.left)}, ${serializeRefAsConstructor(rule.right)})`

const serializeExprTypeRuleAsConstructor = (rule: ExprTypeRule): string => `exprTypeRule('${rule.left}', ${serializeRefAsConstructor(rule.right)})`

const serializeRuleAsConstructor = (rule: Rule): string => {
  switch (rule.type) {
    case '=': return serializeEqualityRuleAsConstructor(rule)
    case '<:': return serializeSubtypeRuleAsConstructor(rule)
    case ':-': return serializeAssignabilityRuleAsConstructor(rule)
    case ':': return serializeExprTypeRuleAsConstructor(rule)
    default: F.absurd(rule)
  }
}

// Ref replacement

const replaceRefInEqualityRule = (rule: EqualityRule, from: Ref, to: Ref): Rule => equalityRule(replaceRef(rule.left, from, to), replaceRef(rule.right, from, to))

const replaceRefInSubtypeRule = (rule: SubtypeRule, from: Ref, to: Ref): Rule => subtypeRule(replaceRef(rule.left, from, to), replaceRef(rule.right, from, to))

const replaceRefInAssignabilityRule = (rule: AssignabilityRule, from: Ref, to: Ref): Rule => assignabilityRule(replaceRef(rule.left, from, to), replaceRef(rule.right, from, to))

const replaceRefInExprTypeRule = (rule: ExprTypeRule, from: Ref, to: Ref): Rule => exprTypeRule(rule.left, replaceRef(rule.right, from, to))

const replaceRefInRule = (rule: Rule, from: Ref, to: Ref): Rule => {
  switch (rule.type) {
    case '=': return replaceRefInEqualityRule(rule, from, to)
    case '<:': return replaceRefInSubtypeRule(rule, from, to)
    case ':-': return replaceRefInAssignabilityRule(rule, from, to)
    case ':': return replaceRefInExprTypeRule(rule, from, to)
    default: F.absurd(rule)
  }
}

// MODULE Rule unification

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

function arrowsEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  const paramRules = zipArrays(rule.left.params, rule.right.params, (left, right) => equalityRule(left, right))
  const resultRule = equalityRule(rule.left.result, rule.right.result)

  addRules(state.rules, paramRules)
  addRule(state.rules, resultRule)
  removeRule(state.rules, rule)

  return true
}

function exprEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.left, rule.right)

  return true
}

function boundParamsEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isBoundParamRef(rule.left) || !isBoundParamRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.left, rule.right)
  replaceRefInRules(state.rules, boundParamRefToFreeParamRef(rule.left), boundParamRefToFreeParamRef(rule.right))

  return true
}

function exprArrowEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isArrowRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.left, rule.right)

  return true
}

function exprBoundParamEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !isBoundParamRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.left, rule.right)

  return true
}

function boundParamExprArrowEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isBoundParamRef(rule.left) || !isExprArrowRef(rule.right)) {
    return false
  }

  const replaceArrowRefs = (arrowRef: ExprArrowRef) => {
    const refs = I.concat(arrowRef.params, [arrowRef.result])

    for (const ref of refs) {
      if (isArrowRef(ref)) {
        replaceArrowRefs(ref)
      } else {
        replaceRefInRules(state.rules, ref, exprRefToBoundParamRef(ref))
      }
    }
  }

  replaceArrowRefs(rule.right)

  return true
}

function boundParamBoundParamArrowEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isBoundParamRef(rule.left) || !isBoundParamArrowRef(rule.right)) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.left, rule.right)
  replaceRefInRules(state.rules, boundParamRefToFreeParamRef(rule.left), boundParamLikeRefToFreeParamLikeRef(rule.right))

  return true
}

function arrowToAtomEqualityRule(rule: Rule, state: State) {
  if (!isEqualityRule(rule)) {
    return false
  }

  if (!isArrowRef(rule.left) || !(isExprRef(rule.right) || isBoundParamRef(rule.right))) {
    return false
  }

  removeRule(state.rules, rule)
  addRule(state.rules, equalityRule(rule.right, rule.left))

  return true
}

function arrowsAssignabilityRule(rule: Rule, state: State) {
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

function exprBoundParamArrowToExprAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprBoundParamArrowRef(rule.left) || !isExprRef(rule.right)) {
    return false
  }

  const params = rule.left.params.map(() => exprRef(nextRefId(state)))
  const result = exprRef(nextRefId(state))

  replaceRefInRules(state.rules, rule.right, arrowRef(params, result))

  return true
}

function exprBoundParamArrowToBoundParamAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprBoundParamArrowRef(rule.left) || !isBoundParamRef(rule.right)) {
    return false
  }

  const params = rule.left.params.map(() => boundParamRef(nextRefId(state)))
  const result = boundParamRef(nextRefId(state))

  const boundParamArrow = arrowRef(params, result)

  assert(isBoundParamArrowRef(boundParamArrow))

  replaceRefInRules(state.rules, rule.right, arrowRef(params, result))
  replaceRefInRules(state.rules, boundParamRefToFreeParamRef(rule.right), boundParamLikeRefToFreeParamLikeRef(boundParamArrow))

  return true
}

function multipleExprOrBoundParamAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isBoundParamRef(rule.left) && !isExprRef(rule.left)) {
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

function multipleExprLikeToBoundParamAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprLikeRef(rule.left) || !isBoundParamRef(rule.right)) {
    return false
  }

  const rulesToRemove = state.rules
    .filter(_rule => isAssignabilityRule(_rule))
    .filter(_rule => refsEqual(rule.right, _rule.right))
    .filter(_rule => isExprLikeRef(_rule.left))

  if (rulesToRemove.length <= 1) {
    return false
  }

  const newRule = assignabilityRule(unionRef(rulesToRemove.map(rule => rule.left)), rule.right)

  removeRules(state.rules, rulesToRemove)
  addRule(state.rules, newRule)

  return true
}

function exprLikeToBoundParamAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isBoundParamRef(rule.right)) {
    return false
  }

  if (!isExprLikeRef(rule.left) && (!isUnionRef(rule.left) || !rule.left.refs.some(isExprLikeRef))) {
    return false
  }

  removeRule(state.rules, rule)
  replaceRefInRules(state.rules, rule.right, rule.left)
  replaceRefInRules(state.rules, boundParamRefToFreeParamRef(rule.right), rule.left)

  return true
}

function boundParamArrowToBoundParamAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isBoundParamArrowRef(rule.left) || !isBoundParamRef(rule.right)) {
    return false
  }

  const params = rule.left.params.map(() => boundParamRef(nextRefId(state)))
  const result = boundParamRef(nextRefId(state))

  const boundParamArrow = arrowRef(params, result)

  assert(isBoundParamArrowRef(boundParamArrow))

  replaceRefInRules(state.rules, rule.right, arrowRef(params, result))
  replaceRefInRules(state.rules, boundParamRefToFreeParamRef(rule.right), boundParamLikeRefToFreeParamLikeRef(boundParamArrow))

  return true
}

function exprToBoundParamHavingArrowAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isExprRef(rule.left) || !(isExprBoundParamArrowRef(rule.right) && !isExprArrowRef(rule.right))) {
    return false
  }

  const params = rule.right.params.map(() => exprRef(nextRefId(state)))
  const result = exprRef(nextRefId(state))

  replaceRefInRules(state.rules, rule.left, arrowRef(params, result))

  return true
}

function unionToArrowAssignabilityRule(rule: Rule, state: State) {
  if (!isAssignabilityRule(rule)) {
    return false
  }

  if (!isUnionRef(rule.left) || !(isArrowRef(rule.right) || isUnionRef(rule.right) || isIntersectionRef(rule.right))) {
    return false
  }

  removeRule(state.rules, rule)

  for (const ref of rule.left.refs) {
    addRule(state.rules, assignabilityRule(ref, rule.right))
  }

  return true
}

const unifiers = [
  arrowCardinalityRule,
  arrowToAtomEqualityRule,
  boundParamExprArrowEqualityRule,
  boundParamBoundParamArrowEqualityRule,
  exprBoundParamEqualityRule,
  exprEqualityRule,
  boundParamsEqualityRule,
  exprArrowEqualityRule,
  arrowsEqualityRule,
  unionToArrowAssignabilityRule,
  multipleExprLikeToBoundParamAssignabilityRule,
  exprBoundParamArrowToBoundParamAssignabilityRule,
  exprBoundParamArrowToExprAssignabilityRule,
  exprLikeToBoundParamAssignabilityRule,
  arrowsAssignabilityRule,
  boundParamArrowToBoundParamAssignabilityRule,
  exprToBoundParamHavingArrowAssignabilityRule,
  multipleExprOrBoundParamAssignabilityRule,
]

export const unifyState = (state: State) => ({ state, unifiers: Array.from(unifyRulesStepByStep(unifiers, state).map(unifier => unifier.name)) })

export const getStepByStepLog = (state: State) => getUnificationStepByStepLog(unifiers, state)

// nested top arrow
// return types
// ifs
// nested arrows

// const a = (b, c, d) => {
//   b(c)
//   b(d)
// }

// const a = (b) => {
//   return () => {
//     return b
//   }
// }

// const a = (b) => {
//   const c = (d) => {
//     return d
//   }
//
//   return c(b)
// }

// const a = (b) => {
//   const c = (d) => {
//     d(e)
//   }
//
//   c(b)
// }

// const a = (b) => {
//   const c = (d) => {
//     return e(d)
//   }
//
//   return c(b)
// }

// const a = (b) => {
//   const c = (d) => {
//     return e(d)
//   }
//
//   return e(c)
// }

// const a = (b) => {
//   const c = (d) => {
//     return (e) => {
//       return f(e, d)
//     }
//   }
//   return c(b)
// }

// const a = (b) => {
//   const c = (d) => {
//     return (e) => {
//       return d(e)
//     }
//   }
//
//   return c(b)
// }

// const a = (b) => {
//   const c = (d) => {
//     return (e) => {
//       return e(d)
//     }
//   }
//
//   return c(b)
// }

// const a = (b) => {
//   const c = (d) => {
//     const e = (f) => {
//       return g(f)
//     }
//
//     return e(d)
//   }
//
//   return c(b)
// }

// const a = (b) => {
//   const c = (d) => {
//     return (e) => {
//       return f(e, d)
//     }
//   }
//
//   return c(b)(b)
// }

// const a = (b, c) => {
//   const d = (e) => {
//     return e
//   }
//
//   d(b)
//   d(c)
//
//   return d
// }

// const a = (b, c) => {
//   const d = (e) => {
//     return e
//   }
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
