import { memoizeW } from './utils.ts'

// MODULE Type variables

// SECTION Types

export type TypeVar = {
  readonly depth: number
  readonly id: number
  readonly kind: 'var'
  lowerBounds: Array<Type>
  readonly materialized: boolean
  upperBounds: Array<Type>
}

export type ArrowType = {
  readonly kind: 'arrow'
  readonly params: ReadonlyArray<Type>
  readonly result: Type
}

export type PromiseType = {
  readonly inner: Type
  readonly kind: 'promise'
}

export type VoidType = {
  readonly kind: 'void'
}

export type BooleanType = {
  readonly kind: 'boolean'
}

export type Type = ArrowType | BooleanType | PromiseType | TypeVar | VoidType

// SECTION Constructors

export const typeVar = (id: number, depth: number, materialized: boolean): TypeVar => ({
  depth,
  id,
  kind: 'var',
  lowerBounds: [],
  materialized,
  upperBounds: [],
})

export const arrowType = (params: ReadonlyArray<Type>, result: Type): ArrowType => ({ kind: 'arrow', params, result })

export const promiseType = (inner: Type) => isPromiseType(inner) ? inner : _promiseType(inner)

const _promiseType = (inner: Type): PromiseType => ({ inner, kind: 'promise' })

export const booleanType: BooleanType = { kind: 'boolean' }

export const voidType: VoidType = { kind: 'void' }

// SECTION Predicates

export const isTypeVar = (type: Type) => type.kind === 'var'

export const isArrowType = (type: Type) => type.kind === 'arrow'

export const isPromiseType = (type: Type) => type.kind === 'promise'

export const isBooleanType = (type: Type) => type.kind === 'boolean'

export const isVoidType = (type: Type) => type.kind === 'void'

export const isPrimitiveType = (type: Type) => isBooleanType(type) || isVoidType(type)

export const isMaterialized = (type: TypeVar) => type.materialized

export const typesEqual = (type1: Type, type2: Type) => serializeType(type1) === serializeType(type2)

// SECTION Serialization

const serializeTypeVar = (type: TypeVar) => `$${type.id}`

const serializeArrowType = (type: ArrowType) => `(${type.params.map(serializeType).join(', ')}) => ${serializeType(type.result)}`

const serializePromiseType = (type: PromiseType) => `Promise<${serializeType(type.inner)}>`

const serializeBooleanType = (_type: BooleanType) => 'boolean'

const serializeVoidType = (_type: VoidType) => 'void'

const _serializeType = (type: Type): string => {
  switch (type.kind) {
    case 'arrow': {
      return serializeArrowType(type)
    }

    case 'boolean': {
      return serializeBooleanType(type)
    }

    case 'promise': {
      return serializePromiseType(type)
    }

    case 'var': {
      return serializeTypeVar(type)
    }

    case 'void': {
      return serializeVoidType(type)
    }

    default: {
      return type satisfies never
    }
  }
}

export const serializeType = memoizeW(_serializeType)

// SECTION Library

export const uniqueTypes = <T extends Type>(types: ReadonlyArray<T>): Array<T> => {
  const added = new Set<string>()

  return types.filter((type) => {
    const serialized = serializeType(type)

    if (added.has(serialized)) {
      return false
    }

    added.add(serialized)

    return true
  })
}
