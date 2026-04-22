import { diffArrays, intersectArrays, zipArrays } from './utils.ts'
import * as F from '@awerlogus/data-types/lib/function.js'

// MODULE References

// SECTION Types

export type ExprRef = Readonly<{ type: 'expr', id: number, depth: number }>

export type ArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<Ref>, result: Ref }>

export type UnionRef = Readonly<{ type: 'union', refs: ReadonlyArray<Ref> }>

export type IntersectionRef = Readonly<{ type: 'intersection', refs: ReadonlyArray<Ref> }>

export type Ref = ExprRef | ArrowRef | UnionRef | IntersectionRef | VoidRef | BooleanRef | PromiseRef

export type ExprLikeArrowRef = Readonly<{ type: 'arrow', params: ReadonlyArray<ExprLikeRef>, result: ExprLikeRef }>

export type ExprLikeUnionRef = Readonly<{ type: 'union', refs: ReadonlyArray<ExprLikeRef> }>

export type ExprLikeRef = ExprRef | ExprLikeArrowRef | ExprLikeUnionRef

export type VoidRef = Readonly<{ type: 'void' }>

export type BooleanRef = Readonly<{ type: 'boolean' }>

export type PromiseRef = Readonly<{ type: 'promise', ref: Ref }>

export type PredefinedRef = VoidRef | BooleanRef

// SECTION Library

// Constructors

export const exprRef = (id: number, depth: number): Ref => ({ type: 'expr', id, depth })

export const arrowRef = (params: ReadonlyArray<Ref>, result: Ref): Ref => ({ type: 'arrow', params, result })

export const unionRef = (refs: ReadonlyArray<Ref>): Ref => _unionRef(refs.flatMap(ref => isUnionRef(ref) ? ref.refs : [ref]))

const _unionRef = (refs: ReadonlyArray<Ref>): Ref => __unionRef(uniqueRefs(refs))

const __unionRef = (refs: ReadonlyArray<Ref>): Ref => refs.length === 1 ? refs[0] : ___unionRef(refs)

const ___unionRef = (refs: ReadonlyArray<Ref>): Ref => ({ type: 'union', refs })

export const intersectionRef = (refs: ReadonlyArray<Ref>): Ref => _intersectionRef(refs.flatMap(ref => isIntersectionRef(ref) ? ref.refs : [ref]))

const _intersectionRef = (refs: ReadonlyArray<Ref>): Ref => __intersectionRef(uniqueRefs(refs))

const __intersectionRef = (refs: ReadonlyArray<Ref>): Ref => refs.length === 1 ? refs[0] : ___intersectionRef(refs)

const ___intersectionRef = (refs: ReadonlyArray<Ref>): Ref => ({ type: 'intersection', refs })

export const voidRef: VoidRef = { type: 'void' }

export const booleanRef: BooleanRef = { type: 'boolean' }

export const promiseRef = (ref: Ref): PromiseRef => isPromiseRef(ref) ? ref : _promiseRef(ref)

const _promiseRef = (ref: Ref): PromiseRef => ___promiseRef(
  isUnionRef(ref)
    ? unionRef(ref.refs.map(ref => isPromiseRef(ref) ? ref.ref : ref))
    : isIntersectionRef(ref)
      ? intersectionRef(ref.refs.map(ref => isPromiseRef(ref) ? ref.ref : ref))
      : ref
)

const ___promiseRef = (ref: Ref): PromiseRef => ({ type: 'promise', ref })

// Getters

export const minExprLikeRefDepth = (ref: ExprLikeRef): number => {
  if (isExprRef(ref)) {
    return ref.depth
  }

  if (isUnionRef(ref)) {
    return Math.min(...ref.refs.map(minExprLikeRefDepth))
  }

  if (isArrowRef(ref)) {
    const paramDepths = ref.params.map(minExprLikeRefDepth)
    const resultDepth = minExprLikeRefDepth(ref.result)

    return Math.min(...paramDepths, resultDepth)
  }

  F.absurd(ref)
}

export const maxExprLikeRefDepth = (ref: ExprLikeRef): number => {
  if (isExprRef(ref)) {
    return ref.depth
  }

  if (isUnionRef(ref)) {
    return Math.max(...ref.refs.map(minExprLikeRefDepth))
  }

  if (isArrowRef(ref)) {
    const paramDepths = ref.params.map(minExprLikeRefDepth)
    const resultDepth = minExprLikeRefDepth(ref.result)

    return Math.max(...paramDepths, resultDepth)
  }

  F.absurd(ref)
}

const exprRefsOfExprRef = (ref: ExprRef) => [ref]

const exprRefsOfArrowRef = (ref: ArrowRef) => [...ref.params, ref.result].flatMap(_getExprRefs)

const exprRefsOfUnionRef = (ref: UnionRef) => ref.refs.flatMap(_getExprRefs)

const exprRefsOfIntersectionRef = (ref: IntersectionRef) => ref.refs.flatMap(_getExprRefs)

const exprRefsOfVoidRef = (_ref: VoidRef) => []

const exprRefsOfBooleanRef = (_ref: BooleanRef) => []

const exprRefsOfPromiseRef = (ref: PromiseRef) => _getExprRefs(ref.ref)

const _getExprRefs = (ref: Ref): ReadonlyArray<ExprRef> => {
  switch (ref.type) {
    case 'expr': return exprRefsOfExprRef(ref)
    case 'arrow': return exprRefsOfArrowRef(ref)
    case 'union': return exprRefsOfUnionRef(ref)
    case 'intersection': return exprRefsOfIntersectionRef(ref)
    case 'void': return exprRefsOfVoidRef(ref)
    case 'boolean': return exprRefsOfBooleanRef(ref)
    case 'promise': return exprRefsOfPromiseRef(ref)
    default: F.absurd(ref)
  }
}

export const getExprRefs = (ref: Ref) => uniqueRefs(_getExprRefs(ref))

// Predicates

export const isExprRef = (ref: Ref): ref is ExprRef => ref.type === 'expr'

export const isArrowRef = (ref: Ref): ref is ArrowRef => ref.type === 'arrow'

export const isUnionRef = (ref: Ref): ref is UnionRef => ref.type === 'union'

export const isIntersectionRef = (ref: Ref): ref is IntersectionRef => ref.type === 'intersection'

export const isExprLikeArrowRef = (ref: Ref): ref is ExprLikeArrowRef => isArrowRef(ref) && ref.params.every(isExprLikeRef) && isExprLikeRef(ref.result)

export const isExprLikeUnionRef = (ref: Ref): ref is ExprLikeUnionRef => isUnionRef(ref) && ref.refs.every(isExprLikeRef)

export const isExprLikeRef = (ref: Ref): ref is ExprLikeRef => isExprRef(ref) || isExprLikeArrowRef(ref) || isExprLikeUnionRef(ref)

export const isVoidRef = (ref: Ref): ref is VoidRef => ref.type === 'void'

export const isBooleanRef = (ref: Ref): ref is BooleanRef => ref.type === 'boolean'

export const isPredefinedRef = (ref: Ref): ref is PredefinedRef => isVoidRef(ref) || isBooleanRef(ref)

export const isPromiseRef = (ref: Ref): ref is PromiseRef => ref.type === 'promise'

// Serialization

const serializeExprRef = (ref: ExprRef): string => `$${ref.id}:${ref.depth}`

const serializeArrowRef = (ref: ArrowRef): string => `[(${ref.params.map(serializeRef).join(', ')}) => ${serializeRef(ref.result)}]`

const serializeUnionRef = (ref: UnionRef): string => `[${ref.refs.map(serializeRef).join(' | ')}]`

const serializeIntersectionRef = (ref: IntersectionRef): string => `[${ref.refs.map(serializeRef).join(' & ')}]`

const serializeVoidRef = (_ref: VoidRef): string => 'void'

const serializeBooleanRef = (_ref: BooleanRef): string => 'boolean'

const serializePromiseRef = (ref: PromiseRef): string => `Promise<${serializeRef(ref.ref)}>`

export const serializeRef = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRef(ref)
    case 'arrow': return serializeArrowRef(ref)
    case 'union': return serializeUnionRef(ref)
    case 'intersection': return serializeIntersectionRef(ref)
    case 'void': return serializeVoidRef(ref)
    case 'boolean': return serializeBooleanRef(ref)
    case 'promise': return serializePromiseRef(ref)
    default: F.absurd(ref)
  }
}

const serializeExprRefAsConstructor = (ref: ExprRef): string => `exprRef(${ref.id}, ${ref.depth})`

const serializeArrowRefAsConstructor = (ref: ArrowRef): string => `arrowRef([${ref.params.map(serializeRefAsConstructor).join(', ')}], ${serializeRefAsConstructor(ref.result)})`

const serializeUnionRefAsConstructor = (ref: UnionRef): string => `unionRef([${ref.refs.map(serializeRefAsConstructor).join(', ')}])`

const serializeIntersectionRefAsConstructor = (ref: IntersectionRef): string => `intersectionRef([${ref.refs.map(serializeRefAsConstructor).join(', ')}])`

const serializeVoidRefAsConstructor = (_ref: VoidRef): string => 'voidRef'

const serializeBooleanRefAsConstructor = (_ref: BooleanRef): string => 'booleanRef'

const serializePromiseRefAsConstructor = (ref: PromiseRef): string => `promiseRef(${serializeRefAsConstructor(ref.ref)})`

export const serializeRefAsConstructor = (ref: Ref): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRefAsConstructor(ref)
    case 'arrow': return serializeArrowRefAsConstructor(ref)
    case 'union': return serializeUnionRefAsConstructor(ref)
    case 'intersection': return serializeIntersectionRefAsConstructor(ref)
    case 'void': return serializeVoidRefAsConstructor(ref)
    case 'boolean': return serializeBooleanRefAsConstructor(ref)
    case 'promise': return serializePromiseRefAsConstructor(ref)
    default: F.absurd(ref)
  }
}

// Equality

const exprRefsEqual = (ref1: ExprRef, ref2: ExprRef): boolean => ref1.id === ref2.id

const arrowRefsEqual = (ref1: ArrowRef, ref2: ArrowRef): boolean => refArraysEqual(ref1.params, ref2.params) && refsEqual(ref1.result, ref2.result)

const unionRefsEqual = (ref1: UnionRef, ref2: UnionRef): boolean => uniqueRefs([...ref1.refs, ...ref2.refs]).length === ref1.refs.length

const intersectionRefsEqual = (ref1: IntersectionRef, ref2: IntersectionRef): boolean => uniqueRefs([...ref1.refs, ...ref2.refs]).length === ref1.refs.length

const promiseRefsEqual = (ref1: PromiseRef, ref2: PromiseRef): boolean => refsEqual(ref1.ref, ref2.ref)

export const refsEqual = (ref1: Ref, ref2: Ref): boolean => {
  switch (ref1.type) {
    case 'expr': return isExprRef(ref2) && exprRefsEqual(ref1, ref2)
    case 'arrow': return isArrowRef(ref2) && arrowRefsEqual(ref1, ref2)
    case 'union': return isUnionRef(ref2) && unionRefsEqual(ref1, ref2)
    case 'intersection': return isIntersectionRef(ref2) && intersectionRefsEqual(ref1, ref2)
    case 'void': return isVoidRef(ref2)
    case 'boolean': return isBooleanRef(ref2)
    case 'promise': return isPromiseRef(ref2) && promiseRefsEqual(ref1, ref2)
    default: F.absurd(ref1)
  }
}

export const refsEqualC = (ref1: Ref) => (ref2: Ref) => refsEqual(ref1, ref2)

export const refArraysEqual = (refs1: ReadonlyArray<Ref>, refs2: ReadonlyArray<Ref>) => refs1.length === refs2.length && zipArrays(refs1, refs2, refsEqual).every(Boolean)

export const uniqueRefs = <T extends Ref>(refs: ReadonlyArray<T>): ReadonlyArray<T> => {
  const result: Array<T> = []

  for (const ref of refs) {
    if (!result.some(refsEqualC(ref))) {
      result.push(ref)
    }
  }

  return result
}

// Ref replacement

const replaceRefInExprRef = (ref: ExprRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : ref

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

const replaceRefInPromiseRef = (ref: PromiseRef, from: Ref, to: Ref): Ref => refsEqual(ref, from) ? to : promiseRef(replaceRef(ref.ref, from, to))

export const replaceRef = (inRef: Ref, from: Ref, to: Ref): Ref => {
  switch (inRef.type) {
    case 'expr': return replaceRefInExprRef(inRef, from, to)
    case 'arrow': return replaceRefInArrowRef(inRef, from, to)
    case 'union': return replaceRefInUnionRef(inRef, from, to)
    case 'intersection': return replaceRefInIntersectionRef(inRef, from, to)
    case 'void': return replaceRefInVoidRef(inRef, from, to)
    case 'boolean': return replaceRefInBooleanRef(inRef, from, to)
    case 'promise': return replaceRefInPromiseRef(inRef, from, to)
    default: F.absurd(inRef)
  }
}
