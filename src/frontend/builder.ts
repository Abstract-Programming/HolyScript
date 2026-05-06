import { ArrowType, arrowType, booleanType, isArrowType, isBooleanType, isMaterialized, isPrimitiveType, isPromiseType, isTypeVar, isUnionType, isVoidType, PromiseType, promiseType, Type, typesEqual, typeVar, TypeVar, UnionType, unionType, voidType } from '../types.ts'
import { flipPolarity, isBipolar, isNegative, isPositive, isPositivePolarity, mergePolarities, negativePolarity, positivePolarity, PosPolarity, VarPolarity } from '../polarity.ts'
import { resolvedArrow, resolvedBoolean, resolvedGeneric, resolvedIntersection, ResolvedType, resolvedUnion, resolvedUnknown, resolvedVoid } from '../resolved-types.ts'
import { ArrowExpression, Expression, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as M from '@awerlogus/data-types/lib/map.js'
import { zipArrays } from '../utils.ts'
import assert from 'node:assert'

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

    const fresh = newTypeVar(state, targetDepth, isMaterialized(type))

    if (isPositivePolarity(polarity)) {
      addUpperBound(state, type, fresh)
    } else {
      addLowerBound(state, type, fresh)
    }

    return fresh
  }

  if (isArrowType(type)) {
    const flipped = flipPolarity(polarity)

    const newParams = type.params.map(param => extrudeBound(state, param, targetDepth, flipped))
    const newResult = extrudeBound(state, type.result, targetDepth, polarity)

    if (newParams.every((param, i) => param === type.params[i]) && newResult === type.result) {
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

  if (isUnionType(type)) {
    const members = type.members.map(member => extrudeBound(state, member, targetDepth, polarity))

    if (members.every((member, i) => member === type.members[i])) {
      return type
    }

    return unionType(members)
  }

  F.absurd(type)
}

const addUpperBound = (state: TraverseState, typeVar: TypeVar, bound: Type) => {
  const extruded = extrudeBound(state, bound, typeVar.depth, negativePolarity)

  if (typeVar.upperBounds.some(b => typesEqual(b, extruded))) {
    return
  }

  const newBound = isUnionType(extruded)
    ? unionType(extruded.members.filter(member => !typesEqual(typeVar, member)))
    : extruded

  typeVar.upperBounds.push(newBound)

  for (const lower of typeVar.lowerBounds) {
    constrain(state, lower, extruded)
  }
}

const addLowerBound = (state: TraverseState, typeVar: TypeVar, bound: Type) => {
  if (typeVar.lowerBounds.some(b => typesEqual(b, bound))) {
    return
  }

  const newBound = isUnionType(bound)
    ? unionType(bound.members.filter(member => !typesEqual(typeVar, member)))
    : bound

  typeVar.lowerBounds.push(newBound)

  for (const upper of typeVar.upperBounds) {
    constrain(state, bound, upper)
  }
}

const constrain = (state: TraverseState, lhs: Type, rhs: Type) => {
  if (typesEqual(lhs, rhs)) {
    return
  }

  if (isUnionType(lhs)) {
    for (const member of lhs.members) {
      constrain(state, member, rhs)
    }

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
    const returnType = newTypeVar(state, 0, false)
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

      const paramTypes = argsTypes.map(argType => {
        const paramType = newTypeVar(state, funcType.depth, true)

        if (argType.depth >= paramType.depth) {
          addUpperBound(state, argType, paramType)
        } else

        if (argType.depth <= paramType.depth) {
          addLowerBound(state, paramType, argType)
        }

        return paramType
      })

      constrain(state, funcType, arrowType(paramTypes, resultType))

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
        addUpperBound(state, valueType, unionType(targetType.lowerBounds))
        addUpperBound(state, valueType, targetType)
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

  if (isUnionType(type)) {
    for (const member of type.members) {
      walkType(polarities, member, polarity)
    }

    return
  }

  F.absurd(type)
}

const walkTypeVar = (polarities: Map<number, VarPolarity>, type: TypeVar, polarity: PosPolarity) => {
  const current = polarities.get(type.id)

  const merged = mergePolarities(current, polarity)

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

  if (isUnionType(type)) {
    return emitUnion(type, polarities)
  }

  F.absurd(type)
}

const emitTypeVar = (type: TypeVar, polarities: ReadonlyMap<number, VarPolarity>): ResolvedType => {
  const varPolarity = polarities.get(type.id)

  assert(O.isSome(varPolarity))

  if (isPositive(varPolarity) || !isMaterialized(type)) {
    return resolvedUnion(emitBounds(type.lowerBounds, polarities))
  }

  if (isBipolar(varPolarity)) {
    return resolvedGeneric(type.id, resolvedIntersection(emitBounds(type.upperBounds, polarities)))
  }

  if (isNegative(varPolarity)) {
    if (type.upperBounds.length === 0) {
      return resolvedGeneric(type.id, resolvedUnknown)
    }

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

const emitUnion = (type: UnionType, polarities: ReadonlyMap<number, VarPolarity>) => resolvedUnion(type.members.map(member => emitType(member, polarities)))
