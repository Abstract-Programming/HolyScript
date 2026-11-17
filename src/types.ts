import { memoizeW } from './utils.ts'

// MODULE Type variables

// SECTION Basic Types

export type TypeVar = Readonly<{
  depth: number
  /** Более глубокие переменные, ограниченные этой сверху: в её нижние границы они не попадают (`lowerBounds`), но связь с ней им нужна */
  deeperInputs: Array<TypeVar>
  id: number
  /** Переменная-соединение (результат стрелки, `let`): по определению равна объединению нижних границ, своих входов не имеет */
  join: boolean
  kind: 'var'
  lowerBounds: Array<Type>
  /** Для соединения `let`: глубина стрелки с самим `let`. Вход не глубже неё объявлен там, где виден `let`, и может быть членом объединения (а не ограничением) */
  scope: number
  /** Результат `await`: значение уже развёрнуто, `Awaited<$T> = $T` */
  settled: boolean
  upperBounds: Array<Type>
}>

export type ArrowType = Readonly<{
  kind: 'arrow'
  params: ReadonlyArray<Type>
  result: Type
}>

export type PromiseType = Readonly<{
  inner: Type
  kind: 'promise'
}>

/** `Awaited<T>` для переменной `T`, форма которой неизвестна: промис разворачивается, остальное остаётся как есть (async-возврат и `await`) */
export type AwaitedType = Readonly<{
  inner: Type
  kind: 'awaited'
}>

export type AsyncIterableType = Readonly<{
  inner: Type
  kind: 'async-iterable'
}>

export type IterableType = Readonly<{
  inner: Type
  kind: 'iterable'
}>

export type VoidType = Readonly<{
  kind: 'void'
}>

export type BooleanType = Readonly<{
  kind: 'boolean'
}>

// SECTION Composite types

export type Type = ArrowType | AsyncIterableType | AwaitedType | BooleanType | IterableType | PromiseType | TypeVar | VoidType

export type PrimitiveType = BooleanType | VoidType

export type ApplicableType = AsyncIterableType | AwaitedType | IterableType | PromiseType

// SECTION Constructors

export const typeVar = (id: number, depth: number, join = false, settled = false, scope = depth): TypeVar => ({
  deeperInputs: [],
  depth,
  id,
  join,
  kind: 'var',
  lowerBounds: [],
  scope,
  settled,
  upperBounds: [],
})

export const arrowType = (params: ReadonlyArray<Type>, result: Type): ArrowType => ({ kind: 'arrow', params, result })

export const promiseType = (inner: Type): PromiseType => isPromiseType(inner) ? inner : _promiseType(inner)

const _promiseType = (inner: Type): PromiseType => ({ inner, kind: 'promise' })

/**
 * Развёрнутый тип значения: `Awaited<Promise<U>> = U`, не промисы (стрелки, булевы, итерируемые) остаются собой.
 * Неизвестной остаётся только форма переменной: `Awaited<$T>` разрешается позже по границам переменной.
 */
export const awaitedType = (inner: Type): Type => {
  switch (inner.kind) {
    case 'awaited': {
      return inner
    }

    case 'var': {
      return _awaitedType(inner)
    }

    // `promiseType` не создаёт `Promise<Promise<…>>`, поэтому аргумент промиса уже развёрнут
    case 'promise': {
      return inner.inner
    }

    default: {
      return inner
    }
  }
}

const _awaitedType = (inner: Type): AwaitedType => ({ inner, kind: 'awaited' })

export const asyncIterableType = (inner: Type): AsyncIterableType => ({ inner, kind: 'async-iterable' })

export const iterableType = (inner: Type): IterableType => ({ inner, kind: 'iterable' })

export const booleanType: BooleanType = { kind: 'boolean' }

export const voidType: VoidType = { kind: 'void' }

// SECTION Predicates

export const isTypeVar = (type: Type) => type.kind === 'var'

export const isArrowType = (type: Type) => type.kind === 'arrow'

export const isPromiseType = (type: Type) => type.kind === 'promise'

export const isAsyncIterableType = (type: Type) => type.kind === 'async-iterable'

export const isAwaitedType = (type: Type) => type.kind === 'awaited'

export const isIterableType = (type: Type) => type.kind === 'iterable'

export const isBooleanType = (type: Type) => type.kind === 'boolean'

export const isVoidType = (type: Type) => type.kind === 'void'

export const isPrimitiveType = (type: Type) => isBooleanType(type) || isVoidType(type)

export const isApplicableType = (type: Type) => isPromiseType(type) || isAwaitedType(type) || isIterableType(type) || isAsyncIterableType(type)

export const typesEqual = (type1: Type, type2: Type) => serializeType(type1) === serializeType(type2)

// SECTION Serialization

const serializeTypeVar = (type: TypeVar): string => `$${type.id}`

const serializeArrowType = (type: ArrowType): string => `(${type.params.map(serializeType).join(', ')}) => ${serializeType(type.result)}`

const serializePromiseType = (type: PromiseType): string => `Promise<${serializeType(type.inner)}>`

const serializeAsyncIterableType = (type: AsyncIterableType): string => `AsyncIterable<${serializeType(type.inner)}>`

const serializeIterableType = (type: IterableType): string => `Iterable<${serializeType(type.inner)}>`

const serializeAwaitedType = (type: AwaitedType): string => `Awaited<${serializeType(type.inner)}>`

const serializeBooleanType = (_type: BooleanType): string => 'boolean'

const serializeVoidType = (_type: VoidType): string => 'void'

const _serializeType = (type: Type): string => {
  switch (type.kind) {
    case 'arrow': {
      return serializeArrowType(type)
    }

    case 'async-iterable': {
      return serializeAsyncIterableType(type)
    }

    case 'awaited': {
      return serializeAwaitedType(type)
    }

    case 'boolean': {
      return serializeBooleanType(type)
    }

    case 'iterable': {
      return serializeIterableType(type)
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
