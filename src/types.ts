import * as F from '@awerlogus/data-types/lib/function.js'
import { memoizeW } from './utils.ts'

// MODULE Type variables

// SECTION Types

export type TypeVar = {
  readonly id: number
  readonly kind: 'var'
  readonly depth: number
  lowerBounds: Array<Type>
  upperBounds: Array<Type>
  readonly materialized: boolean
}

export type ArrowType = {
  readonly result: Type
  readonly kind: 'arrow'
  readonly params: ReadonlyArray<Type>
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

export type Type = TypeVar | ArrowType | PromiseType | VoidType | BooleanType

// SECTION Constructors

export const typeVar = (id: number, depth: number, materialized: boolean): TypeVar => ({
  lowerBounds: [],
  upperBounds: [],
  materialized,
  kind: 'var',
  depth,
  id,
})

export const arrowType = (params: ReadonlyArray<Type>, result: Type) => <const>({ kind: 'arrow', params, result })

export const promiseType = (inner: Type) => isPromiseType(inner) ? inner : _promiseType(inner)

const _promiseType = (inner: Type) => <const>({ kind: 'promise', inner })

export const booleanType = <const>{ kind: 'boolean' }

export const voidType = <const>{ kind: 'void' }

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
    case 'boolean': return serializeBooleanType(type)
    case 'var': return serializeTypeVar(type)
    case 'arrow': return serializeArrowType(type)
    case 'promise': return serializePromiseType(type)
    case 'void': return serializeVoidType(type)
    default: F.absurd(type)
  }
}

export const serializeType = memoizeW(_serializeType)

// SECTION Library

export const uniqueTypes = <T extends Type>(types: ReadonlyArray<T>) => {
  const added = new Set<string>()

  return types.filter(type => {
    const serialized = serializeType(type)

    if (added.has(serialized)) {
      return false
    }

    added.add(serialized)

    return true
  })
}
