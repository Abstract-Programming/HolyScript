import * as F from '@awerlogus/data-types/lib/function.js'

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

// SECTION Equality

const typeVarsEqual = (type1: TypeVar, type2: TypeVar) => type1.id === type2.id

const arrowTypesEqual = (type1: ArrowType, type2: ArrowType) =>
  type1.params.length === type2.params.length &&
  typesEqual(type1.result, type2.result) &&
  type1.params.every((type1Param, i) => typesEqual(type1Param, type2.params[i]))

const promiseTypesEqual = (type1: PromiseType, type2: PromiseType) => typesEqual(type1.inner, type2.inner)

const unionTypesEqual = (type1: UnionType, type2: UnionType) => {
  if (type1.members.length !== type2.members.length) {
    return false
  }

  const all = [...type1.members, ...type2.members]

  return uniqueTypes(all).length === type1.members.length
}

export const typesEqual = (type1: Type, type2: Type): boolean => {
  if (type1.kind !== type2.kind) {
    return false
  }

  if (isTypeVar(type1)) {
    return typeVarsEqual(type1, type2 as TypeVar)
  }

  if (isArrowType(type1)) {
    return arrowTypesEqual(type1, type2 as ArrowType)
  }

  if (isPromiseType(type1)) {
    return promiseTypesEqual(type1, type2 as PromiseType)
  }


  if (isPrimitiveType(type1)) {
    return true
  }

  if (isUnionType(type1)) {
    return unionTypesEqual(type1, type2 as UnionType)
  }

  F.absurd(type1)
}

// SECTION Library

export const uniqueTypes = <T extends Type>(types: ReadonlyArray<T>) => {
  const result: Array<T> = []

  for (const type1 of types) {
    if (!result.some(type2 => typesEqual(type1, type2))) {
      result.push(type1)
    }
  }

  return result
}
