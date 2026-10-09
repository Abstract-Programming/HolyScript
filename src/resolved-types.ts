import { memoizeW } from './utils.ts'

// MODULE Resolved type

// SECTION Types

export type ResolvedType =
  | ResolvedArrow
  | ResolvedBoolean
  | ResolvedGeneric
  | ResolvedIntersection
  | ResolvedNever
  | ResolvedPromise
  | ResolvedUnion
  | ResolvedUnknown
  | ResolvedVoid

export type ResolvedGeneric = {
  readonly id: number
  readonly kind: 'generic'
  readonly upperBound: ResolvedType
}

export type ResolvedArrow = {
  readonly kind: 'arrow'
  readonly params: ReadonlyArray<ResolvedType>
  readonly result: ResolvedType
}

export type ResolvedPromise = {
  readonly inner: ResolvedType
  readonly kind: 'promise'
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

export type ResolvedUnknown = { readonly kind: 'unknown' }

export type ResolvedNever = { readonly kind: 'never' }

export type ResolvedVoid = { readonly kind: 'void' }

// SECTION Constructors

export const resolvedGeneric = (id: number, upperBound: ResolvedType): ResolvedGeneric => ({ id, kind: 'generic', upperBound })

export const resolvedArrow = (params: ReadonlyArray<ResolvedType>, result: ResolvedType): ResolvedArrow => ({ kind: 'arrow', params, result })

export const resolvedPromise = (inner: ResolvedType): ResolvedPromise => isResolvedPromise(inner) ? inner : _resolvedPromise(inner)

const _resolvedPromise = (inner: ResolvedType): ResolvedPromise => ___resolvedPromise(
  isResolvedUnion(inner)
    ? resolvedUnion(inner.members.map((type) => isResolvedPromise(type) ? type.inner : type))
    : isResolvedIntersection(inner)
      ? resolvedIntersection(inner.members.map((type) => isResolvedPromise(type) ? type.inner : type))
      : inner,
)

const ___resolvedPromise = (inner: ResolvedType): ResolvedPromise => ({ inner, kind: 'promise' })

export const resolvedUnion = (members: ReadonlyArray<ResolvedType>) => _resolvedUnion(members.flatMap((member) => isResolvedUnion(member) ? member.members : [member]))

const _resolvedUnion = (members: ReadonlyArray<ResolvedType>) => __resolvedUnion(uniqueResolvedTypes(members).filter((type) => !isResolvedNever(type)))

const __resolvedUnion = (members: ReadonlyArray<ResolvedType>) => members.length === 0 ? resolvedNever : members.length === 1 ? members[0] : ___resolvedUnion(members)

const ___resolvedUnion = (members: ReadonlyArray<ResolvedType>): ResolvedUnion => ({ kind: 'union', members })

export const resolvedIntersection = (members: ReadonlyArray<ResolvedType>) => _resolvedIntersection(members.flatMap((member) => isResolvedIntersection(member) ? member.members : [member]))

const _resolvedIntersection = (members: ReadonlyArray<ResolvedType>) => __resolvedIntersection(uniqueResolvedTypes(members).filter((type) => !isResolvedUnknown(type)))

const __resolvedIntersection = (members: ReadonlyArray<ResolvedType>) => members.length === 0 ? resolvedUnknown : members.length === 1 ? members[0] : ___resolvedIntersection(members)

const ___resolvedIntersection = (members: ReadonlyArray<ResolvedType>): ResolvedIntersection => ({ kind: 'intersection', members })

export const resolvedBoolean: ResolvedBoolean = { kind: 'boolean' }

export const resolvedUnknown: ResolvedUnknown = { kind: 'unknown' }

export const resolvedNever: ResolvedNever = { kind: 'never' }

export const resolvedVoid: ResolvedVoid = { kind: 'void' }

// SECTION Predicates

export const isResolvedGeneric = (type: ResolvedType): type is ResolvedGeneric => type.kind === 'generic'

export const isResolvedArrow = (type: ResolvedType): type is ResolvedArrow => type.kind === 'arrow'

export const isResolvedPromise = (type: ResolvedType): type is ResolvedPromise => type.kind === 'promise'

export const isResolvedUnion = (type: ResolvedType): type is ResolvedUnion => type.kind === 'union'

export const isResolvedIntersection = (type: ResolvedType): type is ResolvedIntersection => type.kind === 'intersection'

export const isResolvedBoolean = (type: ResolvedType): type is ResolvedBoolean => type.kind === 'boolean'

export const isResolvedNever = (type: ResolvedType): type is ResolvedNever => type.kind === 'never'

export const isResolvedUnknown = (type: ResolvedType): type is ResolvedUnknown => type.kind === 'unknown'

export const isResolvedPredefined = (type: ResolvedType) => isResolvedBoolean(type) || isResolvedNever(type) || isResolvedUnknown(type)

export const resolvedTypesEqual = (type1: ResolvedType, type2: ResolvedType) => serializeResolvedType(type1) === serializeResolvedType(type2)

// SECTION Serialization

const serializeResolvedGeneric = (type: ResolvedGeneric) => `$${type.id}`

const serializeResolvedArrow = (type: ResolvedArrow) => `(${type.params.map(serializeResolvedType).join(', ')}) => ${serializeResolvedType(type.result)}`

const serializeResolvedPromise = (type: ResolvedPromise) => `Promise<${serializeResolvedType(type.inner)}>`

const serializeResolvedUnion = (type: ResolvedUnion) => type.members.map(serializeResolvedType).sort((x, y) => x.localeCompare(y)).join(' | ')

const serializeResolvedIntersection = (type: ResolvedIntersection) => type.members.map(serializeResolvedType).sort((x, y) => x.localeCompare(y)).join(' & ')

const serializeResolvedBoolean = (_type: ResolvedBoolean) => 'boolean'

const serializeResolvedUnknown = (_type: ResolvedUnknown) => 'unknown'

const serializeResolvedNever = (_type: ResolvedNever) => 'never'

const serializeResolvedVoid = (_type: ResolvedVoid) => 'void'

const _serializeResolvedType = (type: ResolvedType): string => {
  switch (type.kind) {
    case 'arrow': {
      return serializeResolvedArrow(type)
    }

    case 'boolean': {
      return serializeResolvedBoolean(type)
    }

    case 'generic': {
      return serializeResolvedGeneric(type)
    }

    case 'intersection': {
      return serializeResolvedIntersection(type)
    }

    case 'never': {
      return serializeResolvedNever(type)
    }

    case 'promise': {
      return serializeResolvedPromise(type)
    }

    case 'union': {
      return serializeResolvedUnion(type)
    }

    case 'unknown': {
      return serializeResolvedUnknown(type)
    }

    case 'void': {
      return serializeResolvedVoid(type)
    }

    default: {
      return type satisfies never
    }
  }
}

const serializeResolvedType = memoizeW(_serializeResolvedType)

// SECTION Library

export const uniqueResolvedTypes = <T extends ResolvedType>(types: ReadonlyArray<T>) => {
  const added = new Set<string>()

  return types.filter((type) => {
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

const genericsOfResolvedPromise = (type: ResolvedPromise) => getResolvedTypeGenerics(type.inner)

const genericsOfResolvedBoolean = (_type: ResolvedBoolean) => []

const genericsOfResolvedUnknown = (_type: ResolvedUnknown) => []

const genericsOfResolvedNever = (_type: ResolvedNever) => []

const genericsOfResolvedVoid = (_type: ResolvedVoid) => []

export const getResolvedTypeGenerics = (type: ResolvedType): ReadonlyArray<ResolvedGeneric> => {
  switch (type.kind) {
    case 'arrow': {
      return genericsOfResolvedArrow(type)
    }

    case 'boolean': {
      return genericsOfResolvedBoolean(type)
    }

    case 'generic': {
      return genericsOfResolvedGeneric(type)
    }

    case 'intersection': {
      return genericOfResolvedIntersection(type)
    }

    case 'never': {
      return genericsOfResolvedNever(type)
    }

    case 'promise': {
      return genericsOfResolvedPromise(type)
    }

    case 'union': {
      return genericsOfResolvedUnion(type)
    }

    case 'unknown': {
      return genericsOfResolvedUnknown(type)
    }

    case 'void': {
      return genericsOfResolvedVoid(type)
    }

    default: {
      return type satisfies never
    }
  }
}

export const getUniqueResolvedTypeGenerics = (type: ResolvedType) => uniqueResolvedTypes(getResolvedTypeGenerics(type))
