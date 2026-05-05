import * as F from '@awerlogus/data-types/lib/function.js'
import { memoizeW } from './utils.ts'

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

export const resolvedTypesEqual = (type1: ResolvedType, type2: ResolvedType) => serializeResolvedType(type1) === serializeResolvedType(type2)

// SECTION Serialization

const serializeResolvedGeneric = (type: ResolvedGeneric) => `$${type.id}`

const serializeResolvedArrow = (type: ResolvedArrow) => `(${type.params.map(serializeResolvedType).join(', ')}) => ${serializeResolvedType(type.result)}`

const serializeResolvedPromise = (type: ResolvedPromise) => `Promise<${serializeResolvedType(type.inner)}>`

const serializeResolvedUnion = (type: ResolvedUnion) => type.members.map(serializeResolvedType).toSorted().join(' | ')

const serializeResolvedIntersection = (type: ResolvedIntersection) => type.members.map(serializeResolvedType).toSorted().join(' & ')

const serializeResolvedBoolean = (_type: ResolvedBoolean) => 'boolean'

const serializeResolvedVoid = (_type: ResolvedVoid) => 'void'

const serializeResolvedUnknown = (_type: ResolvedUnknown) => 'unknown'

const _serializeResolvedType = (type: ResolvedType): string => {
  switch (type.kind) {
    case 'generic': return serializeResolvedGeneric(type)
    case 'arrow': return serializeResolvedArrow(type)
    case 'promise': return serializeResolvedPromise(type)
    case 'union': return serializeResolvedUnion(type)
    case 'intersection': return serializeResolvedIntersection(type)
    case 'boolean': return serializeResolvedBoolean(type)
    case 'void': return serializeResolvedVoid(type)
    case 'unknown': return serializeResolvedUnknown(type)
    default: F.absurd(type)
  }
}

const serializeResolvedType = memoizeW(_serializeResolvedType)

// SECTION Library

export const uniqueResolvedTypes = <T extends ResolvedType>(types: ReadonlyArray<T>) => {
  const added = new Set<string>()

  return types.filter(type => {
    const serialized = serializeResolvedType(type)

    if (added.has(serialized)) {
      return false
    }

    added.add(serialized)

    return true
  })
}


// SECTION Generic extraction

const genericsOfResolvedGeneric = (type: ResolvedGeneric) => [type]

const genericsOfResolvedArrow = (type: ResolvedArrow) => [...type.params, type.result].flatMap(getResolvedTypeGenerics)

const genericsOfResolvedUnion = (type: ResolvedUnion) => type.members.flatMap(getResolvedTypeGenerics)

const genericOfResolvedIntersection = (type: ResolvedIntersection) => type.members.flatMap(getResolvedTypeGenerics)

const genericsOfResolvedVoid = (_type: ResolvedVoid) => []

const genericsOfResolvedBoolean = (_type: ResolvedBoolean) => []

const genericsOfResolvedUnknown = (_type: ResolvedUnknown) => []

const genericsOfResolvedPromise = (type: ResolvedPromise) => getResolvedTypeGenerics(type.inner)

export const getResolvedTypeGenerics = (type: ResolvedType): ReadonlyArray<ResolvedGeneric> => {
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

export const getUniqueResolvedTypeGenerics = (type: ResolvedType) => uniqueResolvedTypes(getResolvedTypeGenerics(type))
