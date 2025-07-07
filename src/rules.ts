import * as F from '@awerlogus/data-types/lib/function.js'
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

type ExprRef = Readonly<{ type: 'expr', id: number, depth: number }>

type ParamRef = Readonly<{ type: 'param', id: number }>

type ResultRef = Readonly<{ type: 'result', id: number }>

type ArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<Ref>, result: Ref }>

type UnionRef = Readonly<{ type: 'union', refs: ReadonlyArray<Ref> }>

type IntersectionRef = Readonly<{ type: 'intersection', refs: ReadonlyArray<Ref> }>

type Ref = ExprRef | ResultRef | ParamRef | ArrowRef | UnionRef | IntersectionRef | VoidRef

type ExprArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<ExprLikeRef>, result: ExprLikeRef }>

type ParamArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<ParamLikeRef>, result: ParamLikeRef }>

type ExprParamArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<ExprParamLikeRef>, result: ExprParamLikeRef }>

type ExprLikeRef = ExprRef | ExprArrowRef

type ParamLikeRef = ParamRef | ParamArrowRef

type ExprParamLikeRef = ExprRef | ParamRef | ExprParamArrowRef

type VoidRef = Readonly<{ type: 'void' }>

// SECTION Library

// Constructors

export const exprRef = (id: number, depth: number): Ref => ({ type: 'expr', id, depth })

export const paramRef = (id: number): Ref => ({ type: 'param', id })

export const resultRef = (id: number): Ref => ({ type: 'result', id })

export const arrowRef = (params: ReadonlyArray<Ref>, result: Ref): Ref => ({ type: 'arrow', params, result })

export const unionRef = (refs: ReadonlyArray<Ref>): Ref => _unionRef(refs.flatMap(ref => isUnionRef(ref) ? ref.refs : [ref]))

const _unionRef = (refs: ReadonlyArray<Ref>): Ref => __unionRef(uniqueRefs(refs))

const __unionRef = (refs: ReadonlyArray<Ref>): Ref => refs.length === 1 ? refs[0] : ___unionRef(refs)

const ___unionRef = (refs: ReadonlyArray<Ref>): Ref => ({ type: 'union', refs })

export const intersectionRef = (refs: ReadonlyArray<Ref>): Ref => _intersectionRef(refs.flatMap(ref => isIntersectionRef(ref) ? ref.refs : [ref]))

const _intersectionRef = (refs: ReadonlyArray<Ref>): Ref => __intersectionRef(uniqueRefs(refs))

const __intersectionRef = (refs: ReadonlyArray<Ref>): Ref => refs.length === 1 ? refs[0] : ___intersectionRef(refs)

const ___intersectionRef = (refs: ReadonlyArray<Ref>): Ref => ({ type: 'intersection', refs })

const exprRefToParamRef = (ref: ExprRef): Ref => paramRef(ref.id)

const paramRefToExprRef = (ref: ParamRef): Ref => exprRef(ref.id, Number.NaN)

const exprLikeRefToParamLikeRef = (ref: ExprLikeRef): Ref => {
  if (isExprRef(ref)) {
    return exprRefToParamRef(ref)
  }

  const params = ref.params.map(exprLikeRefToParamLikeRef)
  const result = exprLikeRefToParamLikeRef(ref.result)

  return arrowRef(params, result)
}

export const voidRef: VoidRef = { type: 'void' }

// Getters

const minExprLikeRefDepth = (ref: ExprLikeRef): number => {
  if (isExprRef(ref)) {
    return ref.depth
  }

  const paramDepths = ref.params.map(minExprLikeRefDepth)
  const resultDepth = minExprLikeRefDepth(ref.result)

  return Math.min(...paramDepths, resultDepth)
}

const maxExprLikeRefDepth = (ref: ExprLikeRef): number => {
  if (isExprRef(ref)) {
    return ref.depth
  }

  const paramDepths = ref.params.map(minExprLikeRefDepth)
  const resultDepth = minExprLikeRefDepth(ref.result)

  return Math.max(...paramDepths, resultDepth)
}

const atomicRefsOfExprRef = (ref: ExprRef) => [ref]

const atomicRefsOfParamRef = (ref: ParamRef) => [ref]

const atomicRefsOfResultRef = (ref: ResultRef) => [ref]

const atomicRefsOfArrowRef = (ref: ArrowRef) => uniqueRefs([...ref.params, ref.result].flatMap(getAtomicRefs))

const atomicRefsOfUnionRef = (ref: UnionRef) => uniqueRefs(ref.refs)

const atomicRefsOfIntersectionRef = (ref: IntersectionRef) => uniqueRefs(ref.refs)

const atomicRefsOfVoidRef = (ref: VoidRef) => [ref]

const getAtomicRefs = (ref: Ref): ReadonlyArray<Ref> => {
  switch (ref.type) {
    case 'expr': return atomicRefsOfExprRef(ref)
    case 'param': return atomicRefsOfParamRef(ref)
    case 'result': return atomicRefsOfResultRef(ref)
    case 'arrow': return atomicRefsOfArrowRef(ref)
    case 'union': return atomicRefsOfUnionRef(ref)
    case 'intersection': return atomicRefsOfIntersectionRef(ref)
    case 'void': return atomicRefsOfVoidRef(ref)
    default: F.absurd(ref)
  }
}

// Predicates

const isExprRef = (ref: Ref): ref is ExprRef => ref.type === 'expr'

const isParamRef = (ref: Ref): ref is ParamRef => ref.type === 'param'

const isResultRef = (ref: Ref): ref is ResultRef => ref.type === 'result'

const isArrowRef = (ref: Ref): ref is ArrowRef => ref.type === 'arrow'

const isUnionRef = (ref: Ref): ref is UnionRef => ref.type === 'union'

const isIntersectionRef = (ref: Ref): ref is IntersectionRef => ref.type === 'intersection'

const isExprArrowRef = (ref: Ref): ref is ExprArrowRef => isArrowRef(ref) && ref.params.every(isExprLikeRef) && isExprLikeRef(ref.result)

const isParamArrowRef = (ref: Ref): ref is ParamArrowRef => isArrowRef(ref) && ref.params.every(isParamLikeRef) && isParamLikeRef(ref.result)

const isParamHavingArrowRef = (ref: Ref): ref is ExprParamArrowRef => isArrowRef(ref) && (ref.params.some(isParamHavingRef) || isParamHavingRef(ref.result))

const isExprLikeRef = (ref: Ref): ref is ExprLikeRef => isExprRef(ref) || isExprArrowRef(ref)

const isParamLikeRef = (ref: Ref): ref is ParamLikeRef => isParamRef(ref) || isParamArrowRef(ref)

const isParamHavingRef = (ref: Ref): ref is ExprParamLikeRef => isParamRef(ref) || isParamHavingArrowRef(ref)

const isVoidRef = (ref: Ref): ref is VoidRef => ref.type === 'void'

// Serialization

const serializeExprRef = (ref: ExprRef): string => `$${ref.id}:${ref.depth}`

const serializeParamRef = (ref: ParamRef): string => `'${ref.id}`

const serializeResultRef = (ref: ResultRef): string => `#${ref.id}`

const serializeArrowRef = (ref: ArrowRef): string => `[(${ref.params.map(serializeRef).join(', ')}) => ${serializeRef(ref.result)}]`

const serializeUnionRef = (ref: UnionRef): string => `[${ref.refs.map(serializeRef).join(' | ')}]`

const serializeIntersectionRef = (ref: IntersectionRef): string => `[${ref.refs.map(serializeRef).join(' & ')}]`

const serializeVoidRef = (_ref: VoidRef): string => 'void'

const serializeRef = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRef(ref)
    case 'param': return serializeParamRef(ref)
    case 'result': return serializeResultRef(ref)
    case 'arrow': return serializeArrowRef(ref)
    case 'union': return serializeUnionRef(ref)
    case 'intersection': return serializeIntersectionRef(ref)
    case 'void': return serializeVoidRef(ref)
    default: F.absurd(ref)
  }
}

const serializeExprRefAsConstructor = (ref: ExprRef): string => `exprRef(${ref.id}, ${ref.depth})`

const serializeParamRefAsConstructor = (ref: ParamRef): string => `paramRef(${ref.id})`

const serializeResultRefAsConstructor = (ref: ResultRef): string => `resultRef(${ref.id})`

const serializeArrowRefAsConstructor = (ref: ArrowRef): string => `arrowRef([${ref.params.map(serializeRefAsConstructor).join(', ')}], ${serializeRefAsConstructor(ref.result)})`

const serializeUnionRefAsConstructor = (ref: UnionRef): string => `unionRef([${ref.refs.map(serializeRefAsConstructor).join(', ')}])`

const serializeIntersectionRefAsConstructor = (ref: IntersectionRef): string => `intersectionRef([${ref.refs.map(serializeRefAsConstructor).join(', ')}])`

const serializeVoidRefAsConstructor = (_ref: VoidRef): string => `voidRef`

const serializeRefAsConstructor = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRefAsConstructor(ref)
    case 'param': return serializeParamRefAsConstructor(ref)
    case 'result': return serializeResultRefAsConstructor(ref)
    case 'arrow': return serializeArrowRefAsConstructor(ref)
    case 'union': return serializeUnionRefAsConstructor(ref)
    case 'intersection': return serializeIntersectionRefAsConstructor(ref)
    case 'void': return serializeVoidRefAsConstructor(ref)
    default: F.absurd(ref)
  }
}

const serializeExprRefToCode = (ref: ExprRef): string => `$${ref.id}`

const serializeParamRefToCode = (ref: ParamRef): string => `$${ref.id}`

const serializeResultRefToCode = (ref: ResultRef): string => `$${ref.id}`

const serializeArrowRefToCode = (ref: ArrowRef): string => `((${ref.params.map((param, i) => `p${i}: ${serializeRefToCode(param)}`).join(', ')}) => ${serializeRefToCode(ref.result)})`

const serializeUnionRefToCode = (ref: UnionRef): string => ref.refs.map(serializeRefToCode).join(' | ')

const serializeIntersectionRefToCode = (ref: IntersectionRef): string => ref.refs.map(serializeRefToCode).join(' & ')

const serializeVoidRefToCode = (_ref: VoidRef): string => 'void'

const serializeRefToCode = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRefToCode(ref)
    case 'param': return serializeParamRefToCode(ref)
    case 'result': return serializeResultRefToCode(ref)
    case 'arrow': return serializeArrowRefToCode(ref)
    case 'union': return serializeUnionRefToCode(ref)
    case 'intersection': return serializeIntersectionRefToCode(ref)
    case 'void': return serializeVoidRefToCode(ref)
    default: F.absurd(ref)
  }
}

// Equality

const exprRefsEqual = (ref1: ExprRef, ref2: ExprRef): boolean => ref1.id === ref2.id

const paramRefsEqual = (ref1: ParamRef, ref2: ParamRef): boolean => ref1.id === ref2.id

const resultRefsEqual = (ref1: ResultRef, ref2: ResultRef): boolean => ref1.id === ref2.id

const arrowRefsEqual = (ref1: ArrowRef, ref2: ArrowRef): boolean => refArraysEqual(ref1.params, ref2.params) && refsEqual(ref1.result, ref2.result)

const unionRefsEqual = (ref1: UnionRef, ref2: UnionRef): boolean => uniqueRefs([...ref1.refs, ...ref2.refs]).length === ref1.refs.length

const intersectionRefsEqual = (ref1: IntersectionRef, ref2: IntersectionRef): boolean => uniqueRefs([...ref1.refs, ...ref2.refs]).length === ref1.refs.length

const refsEqual = (ref1: Ref, ref2: Ref): boolean => {
  switch (ref1.type) {
    case 'expr': return isExprRef(ref2) && exprRefsEqual(ref1, ref2)
    case 'param': return isParamRef(ref2) && paramRefsEqual(ref1, ref2)
    case 'result': return isResultRef(ref2) && resultRefsEqual(ref1, ref2)
    case 'arrow': return isArrowRef(ref2) && arrowRefsEqual(ref1, ref2)
    case 'union': return isUnionRef(ref2) && unionRefsEqual(ref1, ref2)
    case 'intersection': return isIntersectionRef(ref2) && intersectionRefsEqual(ref1, ref2)
    case 'void': return isVoidRef(ref2)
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

const replaceRefInParamRef = (ref: ParamRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : ref

const replaceRefInResultRef = (ref: ResultRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : ref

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

const replaceRefInVoidRef = (ref: VoidRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : ref

const replaceRef = (inRef: Ref, from: Ref, to: Ref): Ref => {
  switch (inRef.type) {
    case 'expr': return replaceRefInExprRef(inRef, from, to)
    case 'param': return replaceRefInParamRef(inRef, from, to)
    case 'result': return replaceRefInResultRef(inRef, from, to)
    case 'arrow': return replaceRefInArrowRef(inRef, from, to)
    case 'union': return replaceRefInUnionRef(inRef, from, to)
    case 'intersection': return replaceRefInIntersectionRef(inRef, from, to)
    case 'void': return replaceRefInVoidRef(inRef, from, to)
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

const serializeAssignabilityRuleToCode = (rule: AssignabilityRule): string => `${serializeRefToCode(rule.left)} extends ${serializeRefToCode(rule.right)}`

const serializeExprTypeRuleToCode = (rule: ExprTypeRule): string => `${rule.left}: ${serializeRefToCode(rule.right)}`

const serializeRuleToCode = (rule: Rule): string => {
  switch (rule.type) {
    case ':-': return serializeAssignabilityRuleToCode(rule)
    case ':': return serializeExprTypeRuleToCode(rule)
    default: F.never()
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

  const [from, to] = rule.left.depth <= rule.right.depth
    ? [rule.left, rule.right]
    : [rule.right, rule.left]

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
  arrowToExprEqualityRule,
  exprToExprEqualityRule,
  exprToArrowEqualityRule,
  arrowToArrowEqualityRule,
  exprToParamAssignabilityRule,
  paramToExprAssignabilityRule,
  multipleExprLikeToExprAssignabilityRule,
  arrowToExprAssignabilityRule,
  exprLikeToExprAssignabilityRule,
  arrowToArrowAssignabilityRule,
  exprToLowerDepthOrParamHavingArrowAssignabilityRule,
  multipleExprAssignabilityRule,
]

export const unifyState = (state: State) => ({ state, appliedRules: Array.from(unifyRulesStepByStep(unifiers, state).map(unifier => unifier.name)) })

export const getStepByStepLog = (state: State) => getUnificationStepByStepLog(unifiers, state)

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
