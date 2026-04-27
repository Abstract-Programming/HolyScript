import * as F from '@awerlogus/data-types/lib/function.js'

// MODULE Resolved type

// SECTION Types

export type ResolvedType =
  | ResolvedGeneric
  | ResolvedArrow
  | ResolvedPromise
  | ResolvedUnion
  | ResolvedIntersection
  | ResolvedBoolean
  | ResolvedVoid
  | ResolvedUnknown

export type ResolvedGeneric = {
  readonly id: number
  readonly kind: 'generic'
  readonly upperBound: ResolvedType
}

export type ResolvedArrow = {
  readonly kind: 'arrow'
  readonly result: ResolvedType
  readonly params: ReadonlyArray<ResolvedType>
}

export type ResolvedPromise = {
  readonly kind: 'promise'
  readonly inner: ResolvedType
}

export type ResolvedUnion = {
  readonly kind: 'union'
  readonly members: ReadonlyArray<ResolvedType>
}

export type ResolvedIntersection = {
  readonly kind: 'intersection'
  readonly members: ReadonlyArray<ResolvedType>
}

export type ResolvedBoolean = { readonly kind: 'boolean' }

export type ResolvedVoid = { readonly kind: 'void' }

export type ResolvedUnknown = { readonly kind: 'unknown' }

// SECTION Constructors

export const resolvedGeneric = (id: number, upperBound: ResolvedType) => <const>({ kind: 'generic', id, upperBound })

export const resolvedArrow = (params: ReadonlyArray<ResolvedType>, result: ResolvedType) => <const>({ kind: 'arrow', params, result })

export const resolvedPromise = (inner: ResolvedType): ResolvedPromise => isResolvedPromise(inner) ? inner : _resolvedPromise(inner)

const _resolvedPromise = (inner: ResolvedType): ResolvedPromise => ___resolvedPromise(
  isResolvedUnion(inner)
    ? resolvedUnion(inner.members.map(type => isResolvedPromise(type) ? type.inner : type))
    : isResolvedIntersection(inner)
      ? resolvedIntersection(inner.members.map(type => isResolvedPromise(type) ? type.inner : type))
      : inner
)

const ___resolvedPromise = (inner: ResolvedType): ResolvedPromise => ({ kind: 'promise', inner })

export const resolvedUnion = (members: ReadonlyArray<ResolvedType>) => _resolvedUnion(members.flatMap(member => isResolvedUnion(member) ? member.members : [member]))

const _resolvedUnion = (members: ReadonlyArray<ResolvedType>) => __resolvedUnion(uniqueResolvedTypes(members).filter(type => !isResolvedVoid(type)))

const __resolvedUnion = (members: ReadonlyArray<ResolvedType>) => members.length === 0 ? resolvedVoid : members.length === 1 ? members[0] : ___resolvedUnion(members)

const ___resolvedUnion = (members: ReadonlyArray<ResolvedType>) => <const>({ kind: 'union', members })

export const resolvedIntersection = (members: ReadonlyArray<ResolvedType>) => _resolvedIntersection(members.flatMap(member => isResolvedIntersection(member) ? member.members : [member]))

const _resolvedIntersection = (members: ReadonlyArray<ResolvedType>) => __resolvedIntersection(uniqueResolvedTypes(members).filter(type => !isResolvedUnknown(type)))

const __resolvedIntersection = (members: ReadonlyArray<ResolvedType>) => members.length === 0 ? resolvedUnknown : members.length === 1 ? members[0] : ___resolvedIntersection(members)

const ___resolvedIntersection = (members: ReadonlyArray<ResolvedType>) => <const>({ kind: 'intersection', members })

export const resolvedBoolean = <const>{ kind: 'boolean' }

export const resolvedVoid = <const>{ kind: 'void' }

export const resolvedUnknown = <const>{ kind: 'unknown' }

// SECTION Predicates

export const isResolvedGeneric = (type: ResolvedType): type is ResolvedGeneric => type.kind === 'generic'

export const isResolvedArrow = (type: ResolvedType): type is ResolvedArrow => type.kind === 'arrow'

export const isResolvedPromise = (type: ResolvedType): type is ResolvedPromise => type.kind === 'promise'

export const isResolvedUnion = (type: ResolvedType): type is ResolvedUnion => type.kind === 'union'

export const isResolvedIntersection = (type: ResolvedType): type is ResolvedIntersection => type.kind === 'intersection'

export const isResolvedBoolean = (type: ResolvedType): type is ResolvedBoolean => type.kind === 'boolean'

export const isResolvedVoid = (type: ResolvedType): type is ResolvedVoid => type.kind === 'void'

export const isResolvedUnknown = (type: ResolvedType): type is ResolvedUnknown => type.kind === 'unknown'

export const isResolvedPredefined = (type: ResolvedType) => isResolvedBoolean(type) || isResolvedVoid(type) || isResolvedUnknown(type)

// SECTION Equality

const resolvedGenericsEqual = (type1: ResolvedGeneric, type2: ResolvedGeneric) => type1.id === type2.id

const resolvedArrowsEqual = (type1: ResolvedArrow, type2: ResolvedArrow) =>
  type1.params.length === type2.params.length &&
  resolvedTypesEqual(type1.result, type2.result) &&
  type1.params.every((type1Param, i) => resolvedTypesEqual(type1Param, type2.params[i]))

const resolvedPromisesEqual = (type1: ResolvedPromise, type2: ResolvedPromise) => resolvedTypesEqual(type1.inner, type2.inner)

const resolvedUnionsEqual = (type1: ResolvedUnion, type2: ResolvedUnion) => {
  if (type1.members.length !== type2.members.length) {
    return false
  }

  const all = [...type1.members, ...type2.members]

  return uniqueResolvedTypes(all).length === type1.members.length
}

const resolvedIntersectionsEqual = (type1: ResolvedIntersection, type2: ResolvedIntersection) => {
  if (type1.members.length !== type2.members.length) {
    return false
  }

  const all = [...type1.members, ...type2.members]

  return uniqueResolvedTypes(all).length === type1.members.length
}

export const resolvedTypesEqual = (type1: ResolvedType, type2: ResolvedType): boolean => {
  if (type1.kind !== type2.kind) {
    return false
  }

  if (isResolvedGeneric(type1)) {
    return resolvedGenericsEqual(type1, type2 as ResolvedGeneric)
  }

  if (isResolvedArrow(type1)) {
    return resolvedArrowsEqual(type1, type2 as ResolvedArrow)
  }

  if (isResolvedPromise(type1)) {
    return resolvedPromisesEqual(type1, type2 as ResolvedPromise)
  }

  if (isResolvedUnion(type1)) {
    return resolvedUnionsEqual(type1, type2 as ResolvedUnion)
  }

  if (isResolvedIntersection(type1)) {
    return resolvedIntersectionsEqual(type1, type2 as ResolvedIntersection)
  }

  if (isResolvedPredefined(type1)) {
    return true
  }

  F.absurd(type1)
}

// SECTION Library

export const uniqueResolvedTypes = <T extends ResolvedType>(types: ReadonlyArray<T>): ReadonlyArray<T> => {
  const result: Array<T> = []

  for (const type1 of types) {
    if (!result.some(type2 => resolvedTypesEqual(type1, type2))) {
      result.push(type1)
    }
  }

  return result
}

// SECTION Generic extraction

const genericsOfResolvedGeneric = (type: ResolvedGeneric) => [type]

const genericsOfResolvedArrow = (type: ResolvedArrow) => [...type.params, type.result].flatMap(_getResolvedTypeGenerics)

const genericsOfResolvedUnion = (type: ResolvedUnion) => type.members.flatMap(_getResolvedTypeGenerics)

const genericOfResolvedIntersection = (type: ResolvedIntersection) => type.members.flatMap(_getResolvedTypeGenerics)

const genericsOfResolvedVoid = (_type: ResolvedVoid) => []

const genericsOfResolvedBoolean = (_type: ResolvedBoolean) => []

const genericsOfResolvedUnknown = (_type: ResolvedUnknown) => []

const genericsOfResolvedPromise = (type: ResolvedPromise) => _getResolvedTypeGenerics(type.inner)

const _getResolvedTypeGenerics = (type: ResolvedType): ReadonlyArray<ResolvedGeneric> => {
  switch (type.kind) {
    case 'generic': return genericsOfResolvedGeneric(type)
    case 'arrow': return genericsOfResolvedArrow(type)
    case 'union': return genericsOfResolvedUnion(type)
    case 'intersection': return genericOfResolvedIntersection(type)
    case 'void': return genericsOfResolvedVoid(type)
    case 'boolean': return genericsOfResolvedBoolean(type)
    case 'promise': return genericsOfResolvedPromise(type)
    case 'unknown': return genericsOfResolvedUnknown(type)
    default: F.absurd(type)
  }
}

export const getResolvedTypeGenerics = (type: ResolvedType) => uniqueResolvedTypes(_getResolvedTypeGenerics(type))
