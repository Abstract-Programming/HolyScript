import { memoizeW } from './utils.ts'

// MODULE Type variables

// SECTION Types

export type TypeVar = {
  readonly id: number
  readonly kind: 'var'
  readonly depth: number
  readonly materialized: boolean
  readonly lowerBounds: Array<Type>
  readonly upperBounds: Array<Type>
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

export type UnionType = {
  readonly kind: 'union'
  readonly members: ReadonlyArray<Type>
}

export type Type = TypeVar | ArrowType | PromiseType | VoidType | BooleanType | UnionType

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

export const promiseType = (inner: Type) => <const>({ kind: 'promise', inner })

export const booleanType = <const>{ kind: 'boolean' }

export const voidType = <const>{ kind: 'void' }

export const unionType = (members: ReadonlyArray<Type>) => _unionType(members.flatMap(member => isUnionType(member) ? member.members : [member]))

const _unionType = (members: ReadonlyArray<Type>) => __unionType(uniqueTypes(members).filter(type => !isVoidType(type)))

const __unionType = (members: ReadonlyArray<Type>) => members.length === 0 ? voidType : members.length === 1 ? members[0] : ___unionType(members)

const ___unionType = (members: ReadonlyArray<Type>) => <const>({ kind: 'union', members })

// SECTION Predicates

export const isTypeVar = (type: Type) => type.kind === 'var'

export const isArrowType = (type: Type) => type.kind === 'arrow'

export const isPromiseType = (type: Type) => type.kind === 'promise'

export const isBooleanType = (type: Type) => type.kind === 'boolean'

export const isVoidType = (type: Type) => type.kind === 'void'

export const isUnionType = (type: Type) => type.kind === 'union'

export const isPrimitiveType = (type: Type) => isBooleanType(type) || isVoidType(type)

export const isMaterialized = (type: TypeVar) => type.materialized

export const typesEqual = (type1: Type, type2: Type) => serializeType(type1) === serializeType(type2)

// SECTION Serialization

const serializeTypeVar = (type: TypeVar) => `$${type.id}`

const serializeArrowType = (type: ArrowType) => `(${type.params.map(serializeType).join(' ,')}) => ${serializeType(type.result)}`

const serializePromiseType = (type: PromiseType) => `Promise<${serializeType(type.inner)}>`

const serializeBooleanType = (_type: BooleanType) => 'boolean'

const serializeVoidType = (_type: VoidType) => 'void'

const serializeUnionType = (type: UnionType) => type.members.map(serializeType).toSorted().join(' | ')

const _serializeType = (type: Type): string => {
  switch(type.kind) {
    case 'boolean': return serializeBooleanType(type)
    case 'var': return serializeTypeVar(type)
    case 'arrow': return serializeArrowType(type)
    case 'promise': return serializePromiseType(type)
    case 'void': return serializeVoidType(type)
    case 'union': return serializeUnionType(type)
  }
}

const serializeType = memoizeW(_serializeType)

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
