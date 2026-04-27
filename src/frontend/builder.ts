import { ArrowExpression, Expression, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as M from '@awerlogus/data-types/lib/map.js'
import { zipArrays } from '../utils.ts'
import assert from 'node:assert'

// MODULE Types

// SECTION Types

export type TypeVar = {
  readonly id: number
  readonly kind: 'var'
  readonly depth: number
  readonly materialized: boolean
  readonly lowerBounds: Array<Type>
  readonly upperBounds: Array<Type>
}

type ArrowType = {
  readonly result: Type
  readonly kind: 'arrow'
  readonly params: ReadonlyArray<Type>
}

type PromiseType = {
  readonly inner: Type
  readonly kind: 'promise'
}

type VoidType = {
  readonly kind: 'void'
}

type BooleanType = {
  readonly kind: 'boolean'
}

export type Type = TypeVar | ArrowType | PromiseType | VoidType | BooleanType

// SECTION Constructors

const typeVar = (id: number, depth: number, materialized: boolean): TypeVar => ({
  lowerBounds: [],
  upperBounds: [],
  materialized,
  kind: 'var',
  depth,
  id,
})

export const arrowType = (params: ReadonlyArray<Type>, result: Type): ArrowType => ({ kind: 'arrow', params, result })

const promiseType = (inner: Type): PromiseType => ({ kind: 'promise', inner })

const booleanType: BooleanType = { kind: 'boolean' }

export const voidType: VoidType = { kind: 'void' }

// SECTION Predicates

const isTypeVar = (type: Type): type is TypeVar => type.kind === 'var'

const isArrowType = (type: Type): type is ArrowType => type.kind === 'arrow'

const isPromiseType = (type: Type): type is PromiseType => type.kind === 'promise'

const isBooleanType = (type: Type): type is BooleanType => type.kind === 'boolean'

const isVoidType = (type: Type): type is VoidType => type.kind === 'void'

const isPrimitiveType = (type: Type) => isBooleanType(type) || isVoidType(type)

const isMaterialized = (type: TypeVar) => type.materialized

const typesEqual = (type1: Type, type2: Type): boolean => {
  switch (type1.kind) {
    case 'var': return isTypeVar(type2) && type1.id === type2.id
    case 'arrow': return isArrowType(type2)
      && typesEqual(type1.result, type2.result)
      && type1.params.length === type2.params.length
      && type1.params.every((type1Param, i) => typesEqual(type1Param, type2.params[i]))
    case 'promise': return isPromiseType(type2) && typesEqual(type1.inner, type2.inner)
    case 'boolean': return isBooleanType(type2)
    case 'void': return isVoidType(type2)
    default: F.absurd(type1)
  }
}

// MODULE Traverser

// SECTION Types

type TraverseState = {
  nextTypeId: number
  arrowsToHandle: Set<ArrowExpression>
  readonly globalsTypes: Map<string, TypeVar>
  readonly termsTypes: Map<TraversableTerm, TypeVar>
  arrowsTotalities: ReadonlyMap<ArrowExpression, boolean>
  readonly termsDepths: ReadonlyMap<TraversableTerm, number>
  arrowsReturnedExpressions: ReadonlyMap<ArrowExpression, Array<Expression>>
  refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>
}

export type PosPolarity = '+' | '-'

// SECTION Library

export const positivePolarity = '+'

export const negativePolarity = '-'

const isPositivePolarity = (polarity: PosPolarity) => polarity === positivePolarity

const isNegativePolarity = (polarity: PosPolarity) => polarity === negativePolarity

const flipPolarity = (polarity: PosPolarity) => polarity === positivePolarity ? negativePolarity : positivePolarity

// SECTION Utils

const newTypeVar = (state: TraverseState, depth: number, materialized: boolean) => typeVar(state.nextTypeId++, depth, materialized)

const setGlobalNewType = (state: TraverseState, name: string) => {
  assert(!state.globalsTypes.has(name))

  state.globalsTypes.set(name, newTypeVar(state, 0, true))
}

const setTermNewType = (state: TraverseState, term: TraversableTerm, materialized: boolean) => {
  assert(!state.termsTypes.has(term))

  const depth = M.getUnsafe(state.termsDepths, term)

  state.termsTypes.set(term, newTypeVar(state, depth, materialized))
}

const getGlobalTypeU = (state: TraverseState, name: string) => M.getUnsafe(state.globalsTypes, name)

const getTermTypeU = (state: TraverseState, term: TraversableTerm) => M.getUnsafe(state.termsTypes, term)

const getTermTypeUC = (state: TraverseState) => (term: TraversableTerm) => getTermTypeU(state, term)

const isFunctionTotal = (state: TraverseState, term: ArrowExpression) => M.getUnsafe(state.arrowsTotalities, term)

const getArrowReturnedExpressions = (state: TraverseState, term: ArrowExpression) => M.getUnsafe(state.arrowsReturnedExpressions, term)

// SECTION Methods

const extrudeBound = (state: TraverseState, type: Type, targetDepth: number, polarity: PosPolarity): Type => {
  if (isTypeVar(type)) {
    if (type.depth <= targetDepth) {
      return type
    }

    const fresh = newTypeVar(state, targetDepth, type.materialized)

    if (isPositivePolarity(polarity)) {
      addUpperBound(state, type, fresh)
    } else {
      addLowerBound(state, type, fresh)
    }

    return fresh
  }

  if (isArrowType(type)) {
    const flipped = flipPolarity(polarity)

    const newParams = type.params.map(p => extrudeBound(state, p, targetDepth, flipped))
    const newResult = extrudeBound(state, type.result, targetDepth, polarity)

    if (newParams.every((p, i) => p === type.params[i]) && newResult === type.result) {
      return type
    }

    return arrowType(newParams, newResult)
  }

  if (isPromiseType(type)) {
    const newInner = extrudeBound(state, type.inner, targetDepth, polarity)

    return newInner === type.inner ? type : promiseType(newInner)
  }

  if (isPrimitiveType(type)) {
    return type
  }

  F.absurd(type)
}

const addUpperBound = (state: TraverseState, typeVar: TypeVar, bound: Type) => {
  const extruded = extrudeBound(state, bound, typeVar.depth, negativePolarity)

  if (typeVar.upperBounds.some(b => typesEqual(b, extruded))) {
    return
  }

  typeVar.upperBounds.push(extruded)

  for (const lower of typeVar.lowerBounds) {
    constrain(state, lower, extruded)
  }
}

const addLowerBound = (state: TraverseState, typeVar: TypeVar, bound: Type) => {
  if (typeVar.lowerBounds.some(b => typesEqual(b, bound))) {
    return
  }

  typeVar.lowerBounds.push(bound)

  for (const upper of typeVar.upperBounds) {
    constrain(state, bound, upper)
  }
}

const constrain = (state: TraverseState, lhs: Type, rhs: Type) => {
  if (typesEqual(lhs, rhs)) {
    return
  }

  if (isTypeVar(lhs) && isTypeVar(rhs)) {
    addUpperBound(state, lhs, rhs)
    addLowerBound(state, rhs, lhs)

    return
  }

  if (isTypeVar(lhs)) {
    addUpperBound(state, lhs, rhs)

    if (isPrimitiveType(rhs)) {
      addLowerBound(state, lhs, rhs)
    }

    return
  }

  if (isTypeVar(rhs)) {
    addLowerBound(state, rhs, lhs)

    if (isPrimitiveType(lhs)) {
      addUpperBound(state, rhs, lhs)
    }

    return
  }

  if (isArrowType(lhs) && isArrowType(rhs)) {
    if (lhs.params.length !== rhs.params.length) {
      throw new Error('Arrow cardinality error')
    }

    zipArrays(lhs.params, rhs.params,
      (lParam, rParam) => constrain(state, rParam, lParam)
    )

    constrain(state, lhs.result, rhs.result)

    return
  }

  if (isPromiseType(lhs) && isPromiseType(rhs)) {
    constrain(state, lhs.inner, rhs.inner)

    return
  }

  if (isPrimitiveType(lhs) && typesEqual(lhs, rhs)) {
    return
  }

  throw new Error(`Incompatible types: ${lhs.kind} <: ${rhs.kind}`)
}

export const buildTermsTypes = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, termsDepths: ReadonlyMap<TraversableTerm, number>, arrowsTotalities: ReadonlyMap<ArrowExpression, boolean>, arrowsReturnedExpressions: ReadonlyMap<ArrowExpression, Array<Expression>>, term: RootConstStatement) => {
  const termsTypes = new Map<TraversableTerm, TypeVar>()
  const arrowsToHandle = new Set<ArrowExpression>()
  const globalsTypes = new Map<string, TypeVar>()

  const state: TraverseState = {
    arrowsReturnedExpressions,
    arrowsTotalities,
    refsDeclarations,
    arrowsToHandle,
    nextTypeId: 1,
    globalsTypes,
    termsDepths,
    termsTypes,
  }

  traverseTerm(state, term)

  while (arrowsToHandle.size !== 0) {
    const [arrow] = arrowsToHandle.values()

    arrowsToHandle.delete(arrow)

    for (const param of arrow.params) {
      traverseTerm(state, param)
    }

    traverseTerm(state, arrow.body)

    const type = getTermTypeU(state, arrow)
    const paramTypes = arrow.params.map(getTermTypeUC(state))
    const returnType = newTypeVar(state, type.depth, false)
    const resultType = arrow.async ? promiseType(returnType) : returnType

    constrain(state, arrowType(paramTypes, resultType), type)

    if (isFunctionTotal(state, arrow)) {
      const returnedExpressions = getArrowReturnedExpressions(state, arrow)
      const returnedTypes = returnedExpressions.map(getTermTypeUC(state))

      for (const returnedType of returnedTypes) {
        constrain(state, returnedType, returnType)
      }
    } else {
      const resultType = arrow.async ? promiseType(voidType) : voidType

      constrain(state, returnType, resultType)
    }
  }

  return { termsTypes, globalsTypes, nextTypeId: state.nextTypeId }
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'regular-parameter-declaration': {
      setTermNewType(state, term, true)

      break
    }

    case 'function-call-expression': {
      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      traverseTerm(state, term.func)

      setTermNewType(state, term, true)

      const argsTypes = term.args.map(getTermTypeUC(state))
      const funcType = getTermTypeU(state, term.func)
      const resultType = getTermTypeU(state, term)

      constrain(state, funcType, arrowType(argsTypes, resultType))

      break
    }

    case 'empty-return-statement': {
      break
    }

    case 'expression-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'assignment-statement': {
      traverseTerm(state, term.target)
      traverseTerm(state, term.value)

      const targetType = getTermTypeU(state, term.target)
      const valueType = getTermTypeU(state, term.value)

      if (valueType.depth > targetType.depth) {
        addUpperBound(state, valueType, targetType)

        for (const lowerBound of targetType.lowerBounds) {
          addUpperBound(state, valueType, lowerBound)
        }
      } else {
        constrain(state, valueType, targetType)
      }

      break
    }

    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'negation-expression': {
      traverseTerm(state, term.expression)
      setTermNewType(state, term, true)

      const exprType = getTermTypeU(state, term.expression)
      const type = getTermTypeU(state, term)

      constrain(state, exprType, booleanType)
      constrain(state, type, booleanType)

      break
    }

    case 'basic-for-statement': {
      if (O.isSome(term.init)) {
        traverseTerm(state, term.init)
      }

      if (O.isSome(term.condition)) {
        traverseTerm(state, term.condition)

        const conditionType = getTermTypeU(state, term.condition)

        constrain(state, conditionType, booleanType)
      }

      if (O.isSome(term.update)) {
        traverseTerm(state, term.update)
      }

      traverseTerm(state, term.body)

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      const conditionType = getTermTypeU(state, term.condition)

      constrain(state, conditionType, booleanType)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)
      setTermNewType(state, term, true)

      const exprType = getTermTypeU(state, term.expression)
      const type = getTermTypeU(state, term)

      constrain(state, exprType, promiseType(type))

      break
    }

    case 'arrow-expression': {
      setTermNewType(state, term, true)

      state.arrowsToHandle.add(term)

      break
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'const-statement': {
      traverseTerm(state, term.value)

      const valueType = getTermTypeU(state, term.value)

      state.termsTypes.set(term, valueType)

      break
    }

    case 'block-statement': {
      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      break
    }

    case 'while-statement': {
      traverseTerm(state, term.condition)

      const conditionType = getTermTypeU(state, term.condition)

      constrain(state, conditionType, booleanType)

      traverseTerm(state, term.body)

      break
    }

    case 'for-of-statement': {
      // TODO: Implement
      break
    }

    case 'ref-expression': {
      const declaration = state.refsDeclarations.get(term)

      assert(O.isSome(declaration))

      if (N.isNull(declaration)) {
        const { name } = term

        if (!state.globalsTypes.has(name)) {
          setGlobalNewType(state, name)
        }

        const type = getGlobalTypeU(state, name)

        state.termsTypes.set(term, type)

        break
      }

      const declarationType = getTermTypeU(state, declaration)

      state.termsTypes.set(term, declarationType)

      break
    }

    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)
      setTermNewType(state, term, true)

      const leftType = getTermTypeU(state, term.left)
      const rightType = getTermTypeU(state, term.right)
      const type = getTermTypeU(state, term)

      constrain(state, leftType, booleanType)
      constrain(state, rightType, booleanType)
      constrain(state, type, booleanType)

      break
    }

    case 'let-statement': {
      traverseTerm(state, term.value)
      setTermNewType(state, term, false)

      const valueType = getTermTypeU(state, term.value)
      const termType = getTermTypeU(state, term)

      constrain(state, valueType, termType)

      break
    }

    case 'or-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)
      setTermNewType(state, term, true)

      const leftType = getTermTypeU(state, term.left)
      const rightType = getTermTypeU(state, term.right)
      const type = getTermTypeU(state, term)

      constrain(state, leftType, booleanType)
      constrain(state, rightType, booleanType)
      constrain(state, type, booleanType)

      break
    }

    case 'if-statement': {
      traverseTerm(state, term.condition)

      const conditionRef = getTermTypeU(state, term.condition)

      constrain(state, conditionRef, booleanType)

      traverseTerm(state, term.thenStatement)

      if (O.isSome(term.elseStatement)) {
        traverseTerm(state, term.elseStatement)
      }

      break
    }

    default: {
      F.absurd(term)
    }
  }
}

// MODULE Polarity

// SECTION Types

export type VarPolarity = 'positive' | 'negative' | 'bipolar'

// SECTION predicates

const isPositive = (varPolarity: VarPolarity) => varPolarity === 'positive'

const isNegative = (varPolarity: VarPolarity) => varPolarity === 'negative'

const isBipolar = (varPolarity: VarPolarity) => varPolarity === 'bipolar'

// SECTION Constants

const polarityOf = (polarity: PosPolarity): VarPolarity => isPositivePolarity(polarity) ? 'positive' : 'negative'

const merge = (existing: Option<VarPolarity>, incoming: PosPolarity): VarPolarity => {
  const incomingPolarity = polarityOf(incoming)

  if (O.isNone(existing)) {
    return incomingPolarity
  }

  if (existing === incomingPolarity) {
    return incomingPolarity
  }

  return 'bipolar'
}

const walkType = (polarities: Map<number, VarPolarity>, type: Type, polarity: PosPolarity) => {
  if (isTypeVar(type)) {
    walkTypeVar(polarities, type, polarity)

    return
  }

  if (isArrowType(type)) {
    for (const param of type.params) {
      walkType(polarities, param, flipPolarity(polarity))
    }

    walkType(polarities, type.result, polarity)

    return
  }

  if (isPromiseType(type)) {
    walkType(polarities, type.inner, polarity)

    return
  }

  if (isPrimitiveType(type)) {
    return
  }

  F.absurd(type)
}

const walkTypeVar = (polarities: Map<number, VarPolarity>, type: TypeVar, polarity: PosPolarity) => {
  const current = polarities.get(type.id)

  const merged = merge(current, polarity)

  if (merged === current) {
    return
  }

  polarities.set(type.id, merged)

  const bounds = isPositivePolarity(polarity)
    ? type.lowerBounds
    : type.upperBounds

  for (const upper of bounds) {
    walkType(polarities, upper, polarity)
  }
}

export const computePolarities = (types: ReadonlyArray<Type>): Map<number, VarPolarity> => {
  const polarities = new Map<number, VarPolarity>()

  for (const type of types) {
    walkType(polarities, type, positivePolarity)
  }

  return polarities
}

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

const resolvedTypesEqual = (type1: ResolvedType, type2: ResolvedType): boolean => {
  if (type1.kind !== type2.kind) {
    return false
  }

  if (isResolvedGeneric(type1)) {
    return isResolvedGeneric(type2) && type1.id === type2.id
  }

  if (isResolvedArrow(type1)) {
    return isResolvedArrow(type2)
      && type1.params.length === type2.params.length
      && type1.params.every((type1Param, i) => resolvedTypesEqual(type1Param, type2.params[i]))
      && resolvedTypesEqual(type1.result, type2.result)
  }

  if (isResolvedPromise(type1)) {
    return isResolvedPromise(type2) && resolvedTypesEqual(type1.inner, type2.inner)
  }

  if ((isResolvedUnion(type1) || isResolvedIntersection(type1))) {
    if (!isResolvedUnion(type2) && !isResolvedIntersection(type2)) {
      return false
    }

    if (type1.members.length !== type2.members.length) {
      return false
    }

    const all = [...type1.members, ...type2.members]

    return uniqueResolvedTypes(all).length === type1.members.length
  }

  // It's already checked that type1.kind === type2.kind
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

// MODULE Type emit

// SECTION Utils

const emitBounds = (bounds: Array<Type>, polarities: ReadonlyMap<number, VarPolarity>) => bounds
  .filter(type => !isTypeVar(type) || isMaterialized(type))
  .map(type => emitType(type, polarities))

// SECTION Methods

export const emitType = (type: Type, polarities: ReadonlyMap<number, VarPolarity>): ResolvedType => {
  if (isTypeVar(type)) {
    return emitTypeVar(type, polarities)
  }

  if (isArrowType(type)) {
    return emitArrow(type, polarities)
  }

  if (isPromiseType(type)) {
    return emitPromise(type, polarities)
  }

  if (isBooleanType(type)) {
    return resolvedBoolean
  }

  if (isVoidType(type)) {
    return resolvedVoid
  }

  F.absurd(type)
}

const emitTypeVar = (type: TypeVar, polarities: ReadonlyMap<number, VarPolarity>): ResolvedType => {
  const varPolarity = polarities.get(type.id)

  assert(O.isSome(varPolarity))

  if (isPositive(varPolarity) || !type.materialized) {
    return resolvedUnion(emitBounds(type.lowerBounds, polarities))
  }

  if (isBipolar(varPolarity)) {
    return resolvedGeneric(type.id, resolvedIntersection(emitBounds(type.upperBounds, polarities)))
  }

  if (isNegative(varPolarity)) {
    return resolvedIntersection(emitBounds(type.upperBounds, polarities))
  }

  F.absurd(varPolarity)
}

const emitArrow = (arrow: ArrowType, polarities: ReadonlyMap<number, VarPolarity>): ResolvedType => {
  const params = arrow.params.map(param => emitType(param, polarities))
  const result = emitType(arrow.result, polarities)

  return resolvedArrow(params, result)
}

const emitPromise = (promise: PromiseType, polarities: ReadonlyMap<number, VarPolarity>) => emitType(promise.inner, polarities)
