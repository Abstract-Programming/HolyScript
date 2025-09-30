import { diffArrays, intersectArrays, zipArrays } from './utils.ts'
import * as F from '@awerlogus/data-types/lib/function.js'

// MODULE References

// SECTION Types

export type ExprRef = Readonly<{ type: 'expr', id: number, depth: number }>

export type ParamRef = Readonly<{ type: 'param', id: number, depth: number }>

export type ArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<Ref>, result: Ref }>

export type UnionRef = Readonly<{ type: 'union', refs: ReadonlyArray<Ref> }>

export type IntersectionRef = Readonly<{ type: 'intersection', refs: ReadonlyArray<Ref> }>

export type Ref = ExprRef | ParamRef | ArrowRef | UnionRef | IntersectionRef | VoidRef | BooleanRef

export type ExprLikeArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<ExprLikeRef>, result: ExprLikeRef }>

export type ExprLikeUnionRef = Readonly<{ type: 'union', refs: ReadonlyArray<ExprLikeRef> }>

export type ParamLikeArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<ParamLikeRef>, result: ParamLikeRef }>

export type ParamLikeUnionRef = Readonly<{ type: 'union', refs: ReadonlyArray<ParamLikeRef> }>

export type ExprParamLikeArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<ExprParamLikeRef>, result: ExprParamLikeRef }>

export type ExprParamLikeUnionRef = Readonly<{ type: 'union', refs: ReadonlyArray<ExprParamLikeRef> }>

export type ExprLikeRef = ExprRef | ExprLikeArrowRef | ExprLikeUnionRef

export type ParamLikeRef = ParamRef | ParamLikeArrowRef | ParamLikeUnionRef

export type ExprParamLikeRef = ExprRef | ParamRef | ExprParamLikeArrowRef | ExprParamLikeUnionRef

export type VoidRef = Readonly<{ type: 'void' }>

export type BooleanRef = Readonly<{ type: 'boolean' }>

export type PredefinedRef = VoidRef | BooleanRef

// SECTION Library

// Constructors

export const exprRef = (id: number, depth: number): Ref => ({ type: 'expr', id, depth })

export const paramRef = (id: number, depth: number): Ref => ({ type: 'param', id, depth })

export const arrowRef = (params: ReadonlyArray<Ref>, result: Ref): Ref => ({ type: 'arrow', params, result })

export const unionRef = (refs: ReadonlyArray<Ref>): Ref => _unionRef(refs.flatMap(ref => isUnionRef(ref) ? ref.refs : [ref]))

const _unionRef = (refs: ReadonlyArray<Ref>): Ref => __unionRef(uniqueRefs(refs))

const __unionRef = (refs: ReadonlyArray<Ref>): Ref => refs.length === 1 ? refs[0] : ___unionRef(refs)

const ___unionRef = (refs: ReadonlyArray<Ref>): Ref => ({ type: 'union', refs })

export const intersectionRef = (refs: ReadonlyArray<Ref>): Ref => _intersectionRef(refs.flatMap(ref => isIntersectionRef(ref) ? ref.refs : [ref]))

const _intersectionRef = (refs: ReadonlyArray<Ref>): Ref => __intersectionRef(uniqueRefs(refs))

const __intersectionRef = (refs: ReadonlyArray<Ref>): Ref => refs.length === 1 ? refs[0] : ___intersectionRef(refs)

const ___intersectionRef = (refs: ReadonlyArray<Ref>): Ref => ({ type: 'intersection', refs })

export const exprRefToParamRef = (ref: ExprRef): Ref => paramRef(ref.id, ref.depth)

export const paramRefToExprRef = (ref: ParamRef): Ref => exprRef(ref.id, ref.depth)

export const exprLikeRefToParamLikeRef = (ref: ExprLikeRef): Ref => {
  if (isExprRef(ref)) {
    return exprRefToParamRef(ref)
  }

  if (isUnionRef(ref)) {
    return unionRef(ref.refs.map(exprLikeRefToParamLikeRef))
  }

  if (isArrowRef(ref)) {
    const params = ref.params.map(exprLikeRefToParamLikeRef)
    const result = exprLikeRefToParamLikeRef(ref.result)

    return arrowRef(params, result)
  }

  F.absurd(ref)
}

export const voidRef: VoidRef = { type: 'void' }

export const booleanRef: BooleanRef = { type: 'boolean' }

// Getters

export const minExprParamLikeRefDepth = (ref: ExprParamLikeRef): number => {
  if (isExprRef(ref) || isParamRef(ref)) {
    return ref.depth
  }

  if (isUnionRef(ref)) {
    return Math.min(...ref.refs.map(minExprParamLikeRefDepth))
  }

  if (isArrowRef(ref)) {
    const paramDepths = ref.params.map(minExprParamLikeRefDepth)
    const resultDepth = minExprParamLikeRefDepth(ref.result)

    return Math.min(...paramDepths, resultDepth)
  }

  F.absurd(ref)
}

export const maxExprParamLikeRefDepth = (ref: ExprParamLikeRef): number => {
  if (isExprRef(ref) || isParamRef(ref)) {
    return ref.depth
  }

  if (isUnionRef(ref)) {
    return Math.max(...ref.refs.map(minExprParamLikeRefDepth))
  }

  if (isArrowRef(ref)) {
    const paramDepths = ref.params.map(minExprParamLikeRefDepth)
    const resultDepth = minExprParamLikeRefDepth(ref.result)

    return Math.max(...paramDepths, resultDepth)
  }

  F.absurd(ref)
}

const atomicRefsOfExprRef = (ref: ExprRef) => [ref]

const atomicRefsOfParamRef = (ref: ParamRef) => [ref]

const atomicRefsOfArrowRef = (ref: ArrowRef) => uniqueRefs([...ref.params, ref.result].flatMap(getAtomicRefs))

const atomicRefsOfUnionRef = (ref: UnionRef) => uniqueRefs(ref.refs.flatMap(getAtomicRefs))

const atomicRefsOfIntersectionRef = (ref: IntersectionRef) => uniqueRefs(ref.refs.flatMap(getAtomicRefs))

const atomicRefsOfVoidRef = (ref: VoidRef) => [ref]

const atomicRefsOfBooleanRef = (ref: BooleanRef) => [ref]

export const getAtomicRefs = (ref: Ref): ReadonlyArray<Ref> => {
  switch (ref.type) {
    case 'expr': return atomicRefsOfExprRef(ref)
    case 'param': return atomicRefsOfParamRef(ref)
    case 'arrow': return atomicRefsOfArrowRef(ref)
    case 'union': return atomicRefsOfUnionRef(ref)
    case 'intersection': return atomicRefsOfIntersectionRef(ref)
    case 'void': return atomicRefsOfVoidRef(ref)
    case 'boolean': return atomicRefsOfBooleanRef(ref)
    default: F.absurd(ref)
  }
}

// Predicates

export const isExprRef = (ref: Ref): ref is ExprRef => ref.type === 'expr'

export const isParamRef = (ref: Ref): ref is ParamRef => ref.type === 'param'

export const isArrowRef = (ref: Ref): ref is ArrowRef => ref.type === 'arrow'

export const isUnionRef = (ref: Ref): ref is UnionRef => ref.type === 'union'

export const isIntersectionRef = (ref: Ref): ref is IntersectionRef => ref.type === 'intersection'

export const isExprLikeArrowRef = (ref: Ref): ref is ExprLikeArrowRef => isArrowRef(ref) && ref.params.every(isExprLikeRef) && isExprLikeRef(ref.result)

export const isParamLikeArrowRef = (ref: Ref): ref is ParamLikeArrowRef => isArrowRef(ref) && ref.params.every(isParamLikeRef) && isParamLikeRef(ref.result)

export const isExprParamLikeArrowRef = (ref: Ref): ref is ExprParamLikeArrowRef => isArrowRef(ref) && ref.params.every(isExprParamLikeRef) && isExprParamLikeRef(ref.result)

export const isParamHavingArrowRef = (ref: Ref): ref is ExprParamLikeArrowRef => isArrowRef(ref) && (ref.params.some(isParamHavingRef) || isParamHavingRef(ref.result))

export const isExprLikeUnionRef = (ref: Ref): ref is ExprLikeUnionRef => isUnionRef(ref) && ref.refs.every(isExprLikeRef)

export const isParamLikeUnionRef = (ref: Ref): ref is ParamLikeUnionRef => isUnionRef(ref) && ref.refs.every(isParamLikeRef)

export const isExprParamLikeUnionRef = (ref: Ref): ref is ExprParamLikeUnionRef => isUnionRef(ref) && ref.refs.every(isExprParamLikeRef)

export const isParamHavingUnionRef = (ref: Ref): ref is ExprParamLikeUnionRef => isUnionRef(ref) && ref.refs.some(isParamHavingRef)

export const isExprLikeRef = (ref: Ref): ref is ExprLikeRef => isExprRef(ref) || isExprLikeArrowRef(ref) || isExprLikeUnionRef(ref)

export const isParamLikeRef = (ref: Ref): ref is ParamLikeRef => isParamRef(ref) || isParamLikeArrowRef(ref) || isParamLikeUnionRef(ref)

export const isParamHavingRef = (ref: Ref): ref is ExprParamLikeRef => isParamRef(ref) || isParamHavingArrowRef(ref) || isParamHavingUnionRef(ref)

export const isExprParamLikeRef = (ref: Ref): ref is ExprParamLikeRef => isExprRef(ref) || isParamRef(ref) || isExprParamLikeArrowRef(ref) || isExprParamLikeUnionRef(ref)

export const isVoidRef = (ref: Ref): ref is VoidRef => ref.type === 'void'

export const isBooleanRef = (ref: Ref): ref is BooleanRef => ref.type === 'boolean'

export const isPredefinedRef = (ref: Ref): ref is PredefinedRef => isVoidRef(ref) || isBooleanRef(ref)

// Serialization

const serializeExprRef = (ref: ExprRef): string => `$${ref.id}:${ref.depth}`

const serializeParamRef = (ref: ParamRef): string => `'${ref.id}:${ref.depth}`

const serializeArrowRef = (ref: ArrowRef): string => `[(${ref.params.map(serializeRef).join(', ')}) => ${serializeRef(ref.result)}]`

const serializeUnionRef = (ref: UnionRef): string => `[${ref.refs.map(serializeRef).join(' | ')}]`

const serializeIntersectionRef = (ref: IntersectionRef): string => `[${ref.refs.map(serializeRef).join(' & ')}]`

const serializeVoidRef = (_ref: VoidRef): string => 'void'

const serializeBooleanRef = (_ref: BooleanRef): string => 'boolean'

export const serializeRef = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRef(ref)
    case 'param': return serializeParamRef(ref)
    case 'arrow': return serializeArrowRef(ref)
    case 'union': return serializeUnionRef(ref)
    case 'intersection': return serializeIntersectionRef(ref)
    case 'void': return serializeVoidRef(ref)
    case 'boolean': return serializeBooleanRef(ref)
    default: F.absurd(ref)
  }
}

const serializeExprRefAsConstructor = (ref: ExprRef): string => `exprRef(${ref.id}, ${ref.depth})`

const serializeParamRefAsConstructor = (ref: ParamRef): string => `paramRef(${ref.id}, ${ref.depth})`

const serializeArrowRefAsConstructor = (ref: ArrowRef): string => `arrowRef([${ref.params.map(serializeRefAsConstructor).join(', ')}], ${serializeRefAsConstructor(ref.result)})`

const serializeUnionRefAsConstructor = (ref: UnionRef): string => `unionRef([${ref.refs.map(serializeRefAsConstructor).join(', ')}])`

const serializeIntersectionRefAsConstructor = (ref: IntersectionRef): string => `intersectionRef([${ref.refs.map(serializeRefAsConstructor).join(', ')}])`

const serializeVoidRefAsConstructor = (_ref: VoidRef): string => 'voidRef'

const serializeBooleanRefAsConstructor = (_ref: BooleanRef): string => 'booleanRef'

export const serializeRefAsConstructor = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRefAsConstructor(ref)
    case 'param': return serializeParamRefAsConstructor(ref)
    case 'arrow': return serializeArrowRefAsConstructor(ref)
    case 'union': return serializeUnionRefAsConstructor(ref)
    case 'intersection': return serializeIntersectionRefAsConstructor(ref)
    case 'void': return serializeVoidRefAsConstructor(ref)
    case 'boolean': return serializeBooleanRefAsConstructor(ref)
    default: F.absurd(ref)
  }
}

const serializeExprRefToCode = (ref: ExprRef): string => `$${ref.id}`

const serializeParamRefToCode = (ref: ParamRef): string => `$${ref.id}`

const serializeArrowRefToCode = (ref: ArrowRef): string => `((${ref.params.map((param, i) => `p${i}: ${serializeRefToCode(param)}`).join(', ')}) => ${serializeRefToCode(ref.result)})`

const serializeUnionRefToCode = (ref: UnionRef): string => ref.refs.map(serializeRefToCode).join(' | ')

const serializeIntersectionRefToCode = (ref: IntersectionRef): string => ref.refs.map(serializeRefToCode).join(' & ')

const serializeVoidRefToCode = (_ref: VoidRef): string => 'void'

const serializeBooleanRefToCode = (_ref: BooleanRef): string => 'boolean'

export const serializeRefToCode = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRefToCode(ref)
    case 'param': return serializeParamRefToCode(ref)
    case 'arrow': return serializeArrowRefToCode(ref)
    case 'union': return serializeUnionRefToCode(ref)
    case 'intersection': return serializeIntersectionRefToCode(ref)
    case 'void': return serializeVoidRefToCode(ref)
    case 'boolean': return serializeBooleanRefToCode(ref)
    default: F.absurd(ref)
  }
}

// Equality

const exprRefsEqual = (ref1: ExprRef, ref2: ExprRef): boolean => ref1.id === ref2.id

const paramRefsEqual = (ref1: ParamRef, ref2: ParamRef): boolean => ref1.id === ref2.id

const arrowRefsEqual = (ref1: ArrowRef, ref2: ArrowRef): boolean => refArraysEqual(ref1.params, ref2.params) && refsEqual(ref1.result, ref2.result)

const unionRefsEqual = (ref1: UnionRef, ref2: UnionRef): boolean => uniqueRefs([...ref1.refs, ...ref2.refs]).length === ref1.refs.length

const intersectionRefsEqual = (ref1: IntersectionRef, ref2: IntersectionRef): boolean => uniqueRefs([...ref1.refs, ...ref2.refs]).length === ref1.refs.length

export const refsEqual = (ref1: Ref, ref2: Ref): boolean => {
  switch (ref1.type) {
    case 'expr': return isExprRef(ref2) && exprRefsEqual(ref1, ref2)
    case 'param': return isParamRef(ref2) && paramRefsEqual(ref1, ref2)
    case 'arrow': return isArrowRef(ref2) && arrowRefsEqual(ref1, ref2)
    case 'union': return isUnionRef(ref2) && unionRefsEqual(ref1, ref2)
    case 'intersection': return isIntersectionRef(ref2) && intersectionRefsEqual(ref1, ref2)
    case 'void': return isVoidRef(ref2)
    case 'boolean': return isBooleanRef(ref2)
    default: F.absurd(ref1)
  }
}

export const refsEqualC = (ref1: Ref) => (ref2: Ref) => refsEqual(ref1, ref2)

export const refArraysEqual = (refs1: ReadonlyArray<Ref>, refs2: ReadonlyArray<Ref>) => refs1.length === refs2.length && zipArrays(refs1, refs2, refsEqual).every(Boolean)

export const uniqueRefs = (refs: ReadonlyArray<Ref>): ReadonlyArray<Ref> => {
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

const replaceRefInBooleanRef = (ref: BooleanRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : ref

export const replaceRef = (inRef: Ref, from: Ref, to: Ref): Ref => {
  switch (inRef.type) {
    case 'expr': return replaceRefInExprRef(inRef, from, to)
    case 'param': return replaceRefInParamRef(inRef, from, to)
    case 'arrow': return replaceRefInArrowRef(inRef, from, to)
    case 'union': return replaceRefInUnionRef(inRef, from, to)
    case 'intersection': return replaceRefInIntersectionRef(inRef, from, to)
    case 'void': return replaceRefInVoidRef(inRef, from, to)
    case 'boolean': return replaceRefInBooleanRef(inRef, from, to)
    default: F.absurd(inRef)
  }
}
