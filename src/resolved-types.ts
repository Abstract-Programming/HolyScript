import { memoizeW } from './utils.ts'

// MODULE Resolved type

// SECTION Basic types

export type ResolvedGeneric = Readonly<{
  id: number
  kind: 'generic'
}>

export type ResolvedArrow = Readonly<{
  kind: 'arrow'
  params: ReadonlyArray<ResolvedType>
  result: ResolvedType
}>

export type ResolvedPromise = Readonly<{
  inner: ResolvedType
  kind: 'promise'
}>

export type ResolvedAwaited = Readonly<{
  inner: ResolvedType
  kind: 'awaited'
}>

export type ResolvedAsyncIterable = Readonly<{
  inner: ResolvedType
  kind: 'async-iterable'
}>

export type ResolvedIterable = Readonly<{
  inner: ResolvedType
  kind: 'iterable'
}>

export type ResolvedUnion = Readonly<{
  kind: 'union'
  members: ReadonlyArray<ResolvedType>
}>

export type ResolvedIntersection = Readonly<{
  kind: 'intersection'
  members: ReadonlyArray<ResolvedType>
}>

export type ResolvedBoolean = Readonly<{ kind: 'boolean' }>

export type ResolvedUnknown = Readonly<{ kind: 'unknown' }>

export type ResolvedNever = Readonly<{ kind: 'never' }>

export type ResolvedVoid = Readonly<{ kind: 'void' }>

// SECTION Composite types

export type ResolvedType =
  | ResolvedArrow
  | ResolvedAsyncIterable
  | ResolvedBoolean
  | ResolvedGeneric
  | ResolvedIntersection
  | ResolvedIterable
  | ResolvedNever
  | ResolvedPromise
  | ResolvedAwaited
  | ResolvedUnion
  | ResolvedUnknown
  | ResolvedVoid

export type ResolvedPrimitive =
  | ResolvedBoolean
  | ResolvedNever
  | ResolvedUnknown
  | ResolvedVoid

// SECTION Utils

const depromisify = (type: ResolvedIntersection | ResolvedUnion): ResolvedType => {
  const nonPromises: Array<ResolvedType> = []
  const promises: Array<ResolvedPromise> = []

  for (const member of type.members) {
    if (isResolvedPromise(member)) {
      promises.push(member)
    } else {
      nonPromises.push(member)
    }
  }

  if (promises.length === 0) {
    return type
  }

  const members: Array<ResolvedType> = []

  for (const nonPromise of nonPromises) {
    members.push(isResolvedUnion(nonPromise) ||
      isResolvedIntersection(nonPromise)
      ? depromisify(nonPromise)
      : nonPromise)
  }

  for (const promise of promises) {
    members.push(promise.inner)
  }

  return isResolvedIntersection(type)
    ? resolvedIntersection(members)
    : resolvedUnion(members)
}

// SECTION Constructors

export const resolvedGeneric = (id: number): ResolvedGeneric => ({ id, kind: 'generic' })

export const resolvedArrow = (params: ReadonlyArray<ResolvedType>, result: ResolvedType): ResolvedArrow => ({ kind: 'arrow', params, result })

export const resolvedPromise = (inner: ResolvedType): ResolvedPromise => {
  if (isResolvedPromise(inner)) {
    return inner
  }

  return {
    inner: isResolvedIntersection(inner) || isResolvedUnion(inner) ? depromisify(inner) : inner,
    kind: 'promise',
  }
}

export const resolvedAwaited = (inner: ResolvedType): ResolvedAwaited => ({ inner, kind: 'awaited' })

export const resolvedAsyncIterable = (inner: ResolvedType): ResolvedAsyncIterable => ({ inner, kind: 'async-iterable' })

export const resolvedIterable = (inner: ResolvedType): ResolvedIterable => ({ inner, kind: 'iterable' })

export const resolvedUnion = (members: ReadonlyArray<ResolvedType>): ResolvedType => {
  const innerMembers = members.flatMap((member) => isResolvedUnion(member) ? member.members : [member])
  const uniqueMembers = uniqueResolvedTypes(innerMembers).filter((type) => !isResolvedNever(type))

  if (uniqueMembers.length === 0) {
    return resolvedNever
  }

  if (uniqueMembers.length === 1) {
    return uniqueMembers[0]
  }

  return ({ kind: 'union', members: uniqueMembers })
}

export const resolvedIntersection = (members: ReadonlyArray<ResolvedType>): ResolvedType => {
  const innerMembers = members.flatMap((member) => isResolvedIntersection(member) ? member.members : [member])
  const uniqueMembers = uniqueResolvedTypes(innerMembers).filter((type) => !isResolvedUnknown(type))

  if (uniqueMembers.length === 0) {
    return resolvedUnknown
  }

  if (uniqueMembers.length === 1) {
    return uniqueMembers[0]
  }

  return ({ kind: 'intersection', members: uniqueMembers })
}

export const resolvedBoolean: ResolvedBoolean = { kind: 'boolean' }

export const resolvedUnknown: ResolvedUnknown = { kind: 'unknown' }

export const resolvedNever: ResolvedNever = { kind: 'never' }

export const resolvedVoid: ResolvedVoid = { kind: 'void' }

// SECTION Predicates

export const isResolvedGeneric = (type: ResolvedType) => type.kind === 'generic'

export const isResolvedArrow = (type: ResolvedType) => type.kind === 'arrow'

export const isResolvedAwaited = (type: ResolvedType) => type.kind === 'awaited'

export const isResolvedPromise = (type: ResolvedType) => type.kind === 'promise'

export const isResolvedAsyncIterable = (type: ResolvedType) => type.kind === 'async-iterable'

export const isResolvedIterable = (type: ResolvedType) => type.kind === 'iterable'

export const isResolvedUnion = (type: ResolvedType) => type.kind === 'union'

export const isResolvedIntersection = (type: ResolvedType) => type.kind === 'intersection'

export const isResolvedBoolean = (type: ResolvedType) => type.kind === 'boolean'

export const isResolvedNever = (type: ResolvedType) => type.kind === 'never'

export const isResolvedUnknown = (type: ResolvedType) => type.kind === 'unknown'

export const isResolvedPrimitive = (type: ResolvedType) => isResolvedBoolean(type) || isResolvedNever(type) || isResolvedUnknown(type) || isResolvedNever(type)

export const resolvedTypesEqual = (type1: ResolvedType, type2: ResolvedType) => serializeResolvedType(type1) === serializeResolvedType(type2)

// SECTION Serialization

const serializeResolvedGeneric = (type: ResolvedGeneric): string => `$${type.id}`

const serializeResolvedArrow = (type: ResolvedArrow): string => `(${type.params.map(serializeResolvedType).join(', ')}) => ${serializeResolvedType(type.result)}`

const serializeResolvedAsyncIterable = (type: ResolvedAsyncIterable): string => `AsyncIterable<${serializeResolvedType(type.inner)}>`

const serializeResolvedIterable = (type: ResolvedIterable): string => `Iterable<${serializeResolvedType(type.inner)}>`

const serializeResolvedAwaited = (type: ResolvedAwaited): string => `Awaited<${serializeResolvedType(type.inner)}>`

const serializeResolvedPromise = (type: ResolvedPromise): string => `Promise<${serializeResolvedType(type.inner)}>`

const serializeResolvedUnion = (type: ResolvedUnion): string => type.members.map(serializeResolvedType).sort((x, y) => x.localeCompare(y)).join(' | ')

const serializeResolvedIntersection = (type: ResolvedIntersection): string => type.members.map(serializeResolvedType).sort((x, y) => x.localeCompare(y)).join(' & ')

const serializedResolvedBoolean = 'boolean'

const serializedResolvedUnknown = 'unknown'

const serializedResolvedNever = 'never'

const serializedResolvedVoid = 'void'

const _serializeResolvedType = (type: ResolvedType): string => {
  switch (type.kind) {
    case 'arrow': {
      return serializeResolvedArrow(type)
    }

    case 'async-iterable': {
      return serializeResolvedAsyncIterable(type)
    }

    case 'awaited': {
      return serializeResolvedAwaited(type)
    }

    case 'boolean': {
      return serializedResolvedBoolean
    }

    case 'generic': {
      return serializeResolvedGeneric(type)
    }

    case 'intersection': {
      return serializeResolvedIntersection(type)
    }

    case 'iterable': {
      return serializeResolvedIterable(type)
    }

    case 'never': {
      return serializedResolvedNever
    }

    case 'promise': {
      return serializeResolvedPromise(type)
    }

    case 'union': {
      return serializeResolvedUnion(type)
    }

    case 'unknown': {
      return serializedResolvedUnknown
    }

    case 'void': {
      return serializedResolvedVoid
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

export const primitiveKindToResoledType = (kind: ResolvedPrimitive['kind']): ResolvedPrimitive => {
  switch (kind) {
    case 'boolean': {
      return resolvedBoolean
    }

    case 'never': {
      return resolvedNever
    }

    case 'unknown': {
      return resolvedUnknown
    }

    case 'void': {
      return resolvedVoid
    }

    default: {
      return kind satisfies never
    }
  }
}

// SECTION Generic extraction

const genericsOfResolvedGeneric = (type: ResolvedGeneric): Array<ResolvedGeneric> => [type]

const genericsOfResolvedArrow = (type: ResolvedArrow): Array<ResolvedGeneric> => [...type.params, type.result].flatMap(getResolvedTypeGenerics)

const genericsOfResolvedUnion = (type: ResolvedUnion): Array<ResolvedGeneric> => type.members.flatMap(getResolvedTypeGenerics)

const genericOfResolvedIntersection = (type: ResolvedIntersection): Array<ResolvedGeneric> => type.members.flatMap(getResolvedTypeGenerics)

const genericsOfResolvedAsyncIterable = (type: ResolvedAsyncIterable): Array<ResolvedGeneric> => getResolvedTypeGenerics(type.inner)

const genericsOfResolvedIterable = (type: ResolvedIterable): Array<ResolvedGeneric> => getResolvedTypeGenerics(type.inner)

const genericsOfResolvedAwaited = (type: ResolvedAwaited): Array<ResolvedGeneric> => getResolvedTypeGenerics(type.inner)

const genericsOfResolvedPromise = (type: ResolvedPromise): Array<ResolvedGeneric> => getResolvedTypeGenerics(type.inner)

const genericsOfResolvedBoolean: Array<ResolvedGeneric> = []

const genericsOfResolvedUnknown: Array<ResolvedGeneric> = []

const genericsOfResolvedNever: Array<ResolvedGeneric> = []

const genericsOfResolvedVoid: Array<ResolvedGeneric> = []

export const getResolvedTypeGenerics = (type: ResolvedType): Array<ResolvedGeneric> => {
  switch (type.kind) {
    case 'arrow': {
      return genericsOfResolvedArrow(type)
    }

    case 'async-iterable': {
      return genericsOfResolvedAsyncIterable(type)
    }

    case 'awaited': {
      return genericsOfResolvedAwaited(type)
    }

    case 'boolean': {
      return genericsOfResolvedBoolean
    }

    case 'generic': {
      return genericsOfResolvedGeneric(type)
    }

    case 'intersection': {
      return genericOfResolvedIntersection(type)
    }

    case 'iterable': {
      return genericsOfResolvedIterable(type)
    }

    case 'never': {
      return genericsOfResolvedNever
    }

    case 'promise': {
      return genericsOfResolvedPromise(type)
    }

    case 'union': {
      return genericsOfResolvedUnion(type)
    }

    case 'unknown': {
      return genericsOfResolvedUnknown
    }

    case 'void': {
      return genericsOfResolvedVoid
    }

    default: {
      return type satisfies never
    }
  }
}

export const getUniqueResolvedTypeGenerics = (type: ResolvedType): Array<ResolvedGeneric> => uniqueResolvedTypes(getResolvedTypeGenerics(type))
