import { type ArrowType, arrowType, booleanType, isArrowType, isBooleanType, isPrimitiveType, isPromiseType, isTypeVar, isVoidType, type PromiseType, promiseType, serializeType, type Type, typesEqual, typeVar, type TypeVar, voidType } from '../types.ts'
import { getResolvedTypeGenerics, isResolvedUnknown, resolvedArrow, resolvedBoolean, resolvedGeneric, resolvedIntersection, resolvedPromise, resolvedTypesEqual, type ResolvedType, resolvedUnion, resolvedUnknown, resolvedVoid } from '../resolved-types.ts'
import type { ArrowExpression, Expression, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclarator } from '../terms.ts'
import { flipPolarity, isPositivePolarity, negativePolarity, type Polarity, positivePolarity } from '../polarity.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as M from '@awerlogus/data-types/lib/map.js'
import { isArray, zipArrays } from '../utils.ts'
import assert from 'node:assert'

// MODULE Traverser

// SECTION Types

type TraverseState = {
  readonly arrowsReturnedExpressions: ReadonlyMap<ArrowExpression, Array<Expression>>
  readonly arrowsToHandle: Set<ArrowExpression>
  readonly arrowsTotalities: ReadonlyMap<ArrowExpression, boolean>
  readonly globalsTypes: Map<string, TypeVar>
  nextTypeId: number
  readonly refsDeclarations: ReadonlyMap<RefExpression, Nullable<ParameterDeclaration | VarDeclarator>>
  readonly termsDepths: ReadonlyMap<TraversableTerm, number>
  readonly termsTypes: Map<TraversableTerm, TypeVar>
  readonly traversedPairs: Set<string>
}

// SECTION Utils

const newTypeVar = (state: TraverseState, depth: number) => typeVar(state.nextTypeId++, depth)

const setGlobalNewType = (state: TraverseState, name: string) => {
  assert(!state.globalsTypes.has(name))

  state.globalsTypes.set(name, newTypeVar(state, 0))
}

const setTermNewType = (state: TraverseState, term: TraversableTerm) => {
  assert(!state.termsTypes.has(term))

  const depth = M.getUnsafe(state.termsDepths, term)

  state.termsTypes.set(term, newTypeVar(state, depth))
}

const getGlobalTypeU = (state: TraverseState, name: string) => M.getUnsafe(state.globalsTypes, name)

const getTermTypeU = (state: TraverseState, term: TraversableTerm) => M.getUnsafe(state.termsTypes, term)

const getTermTypeUC = (state: TraverseState) => (term: TraversableTerm) => getTermTypeU(state, term)

const isFunctionTotal = (state: TraverseState, term: ArrowExpression) => M.getUnsafe(state.arrowsTotalities, term)

const getArrowReturnedExpressions = (state: TraverseState, term: ArrowExpression) => M.getUnsafe(state.arrowsReturnedExpressions, term)

const serializeTypePair = (type1: Type, type2: Type) => `${serializeType(type1)} <-> ${serializeType(type2)}`

// SECTION Methods

const extrudeBound = (state: TraverseState, type: Type, targetDepth: number, polarity: Polarity): Type => {
  if (isTypeVar(type)) {
    if (type.depth <= targetDepth) {
      return type
    }

    const fresh = newTypeVar(state, targetDepth)

    if (isPositivePolarity(polarity)) {
      addUpperBound(state, type, fresh)
    } else {
      addLowerBound(state, type, fresh)
    }

    return fresh
  }

  if (isArrowType(type)) {
    const flipped = flipPolarity(polarity)

    const newParams = type.params.map((param) => extrudeBound(state, param, targetDepth, flipped))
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

  return type satisfies never
}

const addUpperBound = (state: TraverseState, typeVariable: TypeVar, bound: Type) => {
  if (typeVariable.upperBounds.some((b) => typesEqual(b, bound))) {
    return
  }

  // значение не может быть одновременно функцией и промисом: такое пересечение нельзя получить ни из какого выражения
  if (typeVariable.upperBounds.some((b) => (isArrowType(b) && isPromiseType(bound)) || (isPromiseType(b) && isArrowType(bound)))) {
    throw new Error('Arrow to Promise equality')
  }

  typeVariable.upperBounds.push(bound)

  for (const lower of typeVariable.lowerBounds) {
    constrain(state, lower, bound)
  }
}

const addLowerBound = (state: TraverseState, typeVariable: TypeVar, bound: Type) => {
  if (typeVariable.lowerBounds.some((b) => typesEqual(b, bound))) {
    return
  }

  typeVariable.lowerBounds.push(bound)

  for (const upper of typeVariable.upperBounds) {
    constrain(state, bound, upper)
  }
}

const constrain = (state: TraverseState, lhs: Type, rhs: Type) => {
  if (typesEqual(lhs, rhs) || state.traversedPairs.has(serializeTypePair(lhs, rhs))) {
    return
  }

  if (isTypeVar(lhs) && isTypeVar(rhs)) {
    if (lhs.depth > rhs.depth) {
      addUpperBound(state, lhs, rhs)

      return
    }

    if (rhs.depth > lhs.depth) {
      const extrudedRhs = extrudeBound(state, rhs, lhs.depth, negativePolarity)

      addUpperBound(state, lhs, extrudedRhs)
      addLowerBound(state, rhs, lhs)

      return
    }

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

  if (isPrimitiveType(lhs) && typesEqual(lhs, rhs)) {
    return
  }

  throw new Error(`Incompatible types: ${lhs.kind} <: ${rhs.kind}`)
}

export const buildTermsTypes = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<ParameterDeclaration | VarDeclarator>>, termsDepths: ReadonlyMap<TraversableTerm, number>, arrowsTotalities: ReadonlyMap<ArrowExpression, boolean>, arrowsReturnedExpressions: ReadonlyMap<ArrowExpression, Array<Expression>>, term: RootConstStatement) => {
  const termsTypes = new Map<TraversableTerm, TypeVar>()
  const arrowsToHandle = new Set<ArrowExpression>()
  const globalsTypes = new Map<string, TypeVar>()
  const traversedPairs = new Set<string>()

  const state: TraverseState = {
    arrowsReturnedExpressions,
    arrowsToHandle,
    arrowsTotalities,
    globalsTypes,
    nextTypeId: 1,
    refsDeclarations,
    termsDepths,
    termsTypes,
    traversedPairs,
  }

  traverseTerm(state, term)

  while (arrowsToHandle.size > 0) {
    const [arrow] = arrowsToHandle.values()

    arrowsToHandle.delete(arrow)

    for (const param of arrow.params) {
      traverseTerm(state, param)
    }

    traverseTerm(state, arrow.body)

    const type = getTermTypeU(state, arrow)
    const paramTypes = arrow.params.map(getTermTypeUC(state))
    const returnType = newTypeVar(state, type.depth)
    const resultType = arrow.async ? promiseType(returnType) : returnType

    constrain(state, arrowType(paramTypes, resultType), type)

    if (isFunctionTotal(state, arrow)) {
      const returnedExpressions = getArrowReturnedExpressions(state, arrow)
      const returnedTypes = returnedExpressions.map(getTermTypeUC(state))

      for (const returnedType of returnedTypes) {
        constrain(state, returnedType, returnType)
      }
    } else {
      constrain(state, returnType, arrow.async ? promiseType(voidType) : voidType)
    }
  }

  return { globalsTypes, nextTypeId: state.nextTypeId, termsTypes }
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)
      setTermNewType(state, term)

      const leftType = getTermTypeU(state, term.left)
      const rightType = getTermTypeU(state, term.right)
      const type = getTermTypeU(state, term)

      constrain(state, leftType, booleanType)
      constrain(state, rightType, booleanType)
      constrain(state, type, booleanType)

      break
    }

    case 'arrow-expression': {
      setTermNewType(state, term)

      state.arrowsToHandle.add(term)

      break
    }

    case 'assignment-expression': {
      traverseTerm(state, term.target)
      traverseTerm(state, term.value)

      const targetType = getTermTypeU(state, term.target)
      const valueType = getTermTypeU(state, term.value)

      constrain(state, valueType, targetType)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)
      setTermNewType(state, term)

      const exprType = getTermTypeU(state, term.expression)
      const type = getTermTypeU(state, term)

      constrain(state, exprType, promiseType(type))

      break
    }

    case 'basic-for-statement': {
      if (O.isSome(term.init)) {
        if (isArray(term.init)) {
          for (const expression of term.init) {
            traverseTerm(state, expression)
          }
        } else {
          traverseTerm(state, term.init)
        }
      }

      if (O.isSome(term.condition)) {
        traverseTerm(state, term.condition)

        const conditionType = getTermTypeU(state, term.condition)

        constrain(state, conditionType, booleanType)
      }

      for (const expression of term.update) {
        traverseTerm(state, expression)
      }

      traverseTerm(state, term.body)

      break
    }

    case 'block-statement': {
      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      break
    }

    case 'const-declarator': {
      traverseTerm(state, term.value)

      const valueType = getTermTypeU(state, term.value)

      state.termsTypes.set(term, valueType)

      break
    }

    case 'const-statement': {
      for (const declarator of term.declarators) {
        traverseTerm(state, declarator)
      }

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      const conditionType = getTermTypeU(state, term.condition)

      constrain(state, conditionType, booleanType)

      break
    }

    case 'empty-return-statement': {
      break
    }

    case 'expression-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'for-of-statement': {
      // TODO: Implement
      break
    }

    case 'function-call-expression': {
      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      traverseTerm(state, term.func)

      setTermNewType(state, term)

      const argsTypes = term.args.map(getTermTypeUC(state))
      const funcType = getTermTypeU(state, term.func)
      const resultType = getTermTypeU(state, term)

      const paramTypes = argsTypes.map((argType) => {
        const paramType = newTypeVar(state, funcType.depth)

        constrain(state, argType, paramType)

        return paramType
      })

      constrain(state, funcType, arrowType(paramTypes, resultType))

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

    case 'let-declarator': {
      traverseTerm(state, term.value)

      const valueType = getTermTypeU(state, term.value)

      state.termsTypes.set(term, valueType)

      break
    }

    case 'let-statement': {
      for (const declarator of term.declarators) {
        traverseTerm(state, declarator)
      }

      break
    }

    case 'negation-expression': {
      traverseTerm(state, term.expression)
      setTermNewType(state, term)

      const exprType = getTermTypeU(state, term.expression)
      const type = getTermTypeU(state, term)

      constrain(state, exprType, booleanType)
      constrain(state, type, booleanType)

      break
    }

    case 'or-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)
      setTermNewType(state, term)

      const leftType = getTermTypeU(state, term.left)
      const rightType = getTermTypeU(state, term.right)
      const type = getTermTypeU(state, term)

      constrain(state, leftType, booleanType)
      constrain(state, rightType, booleanType)
      constrain(state, type, booleanType)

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

    case 'regular-parameter-declaration': {
      setTermNewType(state, term)

      break
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'while-statement': {
      traverseTerm(state, term.condition)

      const conditionType = getTermTypeU(state, term.condition)

      constrain(state, conditionType, booleanType)

      traverseTerm(state, term.body)

      break
    }

    default: {
      return term satisfies never
    }
  }
}

// MODULE Compaction

// SECTION Types

export type Prim = 'boolean' | 'void'

type Func = { params: Array<Compact>, result: Compact }

/** Одна группа: один ⊔ (positivePolarity) или один ⊓ (negativePolarity). */
export type Compact = {
  func?: Func
  prims: ReadonlySet<Prim>
  promise?: Compact
  vars: ReadonlySet<number>
}

// SECTION Library

const createCompact = (): Compact => ({ func: O.none, prims: new Set(), vars: new Set() })

const occurrenceKey = (id: number, polarity: Polarity) => `${id}${polarity}`

/**
 * Слияние двух групп одной полярности `pol`.
 * Атомы объединяются как множества (и для ⊔, и для ⊓).
 * (a→b) ⊔ (c→d) = (a⊓c)→(b⊔d);  (a→b) ⊓ (c→d) = (a⊔c)→(b⊓d):
 * параметры сливаются с противоположной полярностью.
 * Promise ковариантен: полярность сохраняется.
 */
const mergeCompacts = (a: Compact, b: Compact, polarity: Polarity): Compact => ({
  func: O.isSome(a.func) ? O.isSome(b.func) ? mergeFuncs(a.func, b.func, polarity) : a.func : b.func,
  prims: new Set([...a.prims, ...b.prims]),
  promise: O.isSome(a.promise) ? O.isSome(b.promise) ? mergeCompacts(a.promise, b.promise, polarity) : a.promise : b.promise,
  vars: new Set([...a.vars, ...b.vars]),
})

const mergeFuncs = (a: Func, b: Func, polarity: Polarity) => {
  if (a.params.length === b.params.length) {
    return mergeFuncsParams(a, b, polarity)
  }

  // Объединение значений: функция с меньшим числом параметров годится везде, где передаётся больше (лишние аргументы игнорируются),
  // поэтому её недостающие параметры — пустые группы. Пересечение — это вызовы одного значения с разным числом аргументов: ошибка.
  if (!isPositivePolarity(polarity)) {
    throw new Error('Arrow cardinality error')
  }

  const size = Math.max(a.params.length, b.params.length)
  const pad = (f: Func): Func => ({ params: [...f.params, ...Array.from({ length: size - f.params.length }, createCompact)], result: f.result })

  return mergeFuncsParams(pad(a), pad(b), polarity)
}

const mergeFuncsParams = (a: Func, b: Func, polarity: Polarity) => ({
  params: zipArrays(a.params, b.params, (x, y) => mergeCompacts(x, y, flipPolarity(polarity))),
  result: mergeCompacts(a.result, b.result, polarity),
})

// MODULE Type compact

// SECTION Types

type CompactState = {
  depth: number
  /** ключ (id, pol) → глубина по конструкторам (→, Promise), на которой переменная начала раскрываться */
  inProcess: Map<string, number>
}

// SECTION Library

const compactTypeVar = (state: CompactState, type: TypeVar, polarity: Polarity): Compact => {
  const key = occurrenceKey(type.id, polarity)
  const seenAt = state.inProcess.get(key)

  if (O.isSome(seenAt)) {
    // α ≤ β ≤ α без конструктора между ними: тривиальный цикл, информации не несёт
    if (seenAt === state.depth) {
      return createCompact()
    }

    // тот же (id, pol) через → / Promise: настоящий бесконечный тип
    throw new Error(`infinite type: ${type.id}`)
  }

  state.inProcess.set(key, state.depth)

  const bounds = (isPositivePolarity(polarity) ? type.lowerBounds : type.upperBounds).reduce(
    (a, b) => mergeCompacts(a, compactType(state, b, polarity), polarity),
    createCompact(),
  )

  state.inProcess.delete(key)

  return mergeCompacts({ ...createCompact(), vars: new Set([type.id]) }, bounds, polarity)
}

const compactFunc = (state: CompactState, type: ArrowType, polarity: Polarity): Compact => ({
  ...createCompact(),
  func: {
    params: type.params.map((param) => compactType(state, param, flipPolarity(polarity))),
    result: compactType(state, type.result, polarity),
  },
})

const compactPromise = (state: CompactState, type: PromiseType, polarity: Polarity): Compact => ({
  ...createCompact(),
  promise: compactType(state, type.inner, polarity),
})

const compactType = (state: CompactState, type: Type, polarity: Polarity): Compact => {
  if (isTypeVar(type)) {
    return compactTypeVar(state, type, polarity)
  }

  if (isArrowType(type)) {
    state.depth++

    const result = compactFunc(state, type, polarity)

    state.depth--

    return result
  }

  if (isPromiseType(type)) {
    state.depth++

    const result = compactPromise(state, type, polarity)

    state.depth--

    return result
  }

  if (isBooleanType(type)) {
    return { ...createCompact(), prims: new Set<Prim>(['boolean']) }
  }

  if (isVoidType(type)) {
    return { ...createCompact(), prims: new Set<Prim>(['void']) }
  }

  return F.absurd(type)
}

export const compact = (type: Type, polarity: Polarity) => compactType({ depth: 0, inProcess: new Map() }, type, polarity)

// // MODULE Co-occurrence analysis

// SECTION Types

/** (id, pol) → атомы, стоящие в одной группе при КАЖДОМ вхождении. Атом: `v${id}` | `p${prim}`. */
export type Cooccurrences = Map<string, Set<string>>

export type Root = {
  compact: Compact
  /** глубина арроу-терма из вашей Map; у глобалов 0 */
  depth: number
  polarity: Polarity
  type: Type
}

/** id переменной → корень (стрелка), который объявляет для неё generic */
export type Owners = ReadonlyMap<number, Root>

// SECTION Library

const collectVars = (c: Compact, into: Set<number>): Set<number> => {
  for (const v of c.vars) {
    into.add(v)
  }

  if (O.isSome(c.func)) {
    for (const param of c.func.params) {
      collectVars(param, into)
    }

    collectVars(c.func.result, into)
  }

  if (O.isSome(c.promise)) {
    collectVars(c.promise, into)
  }

  return into
}

const collectResultVars = (c: Compact, into: Set<number>) => {
  for (const v of c.vars) {
    into.add(v)
  }

  if (O.isSome(c.promise)) {
    collectResultVars(c.promise, into)
  }
}

const collectOwnVars = (root: Compact): Set<number> => {
  const own = new Set<number>(root.vars)

  if (O.isSome(root.func)) {
    for (const param of root.func.params) {
      collectVars(param, own)
    }

    collectResultVars(root.func.result, own)
  }

  return own
}

/**
 * Переменные, которые стоят позитивно в собственной сигнатуре стрелки-владельца (в параметрах колбэков, которые принимает стрелка).
 * Только по таким позициям TS выводит переменную контравариантно и собирает union из аргументов.
 */
const collectOwnPositiveVars = (root: Root): Set<number> => {
  const found = new Set<number>()

  const walk = (c: Compact, polarity: Polarity) => {
    if (isPositivePolarity(polarity)) {
      c.vars.forEach((id) => found.add(id))
    }

    if (O.isSome(c.func)) {
      c.func.params.forEach((param) => walk(param, flipPolarity(polarity)))
      walk(c.func.result, polarity)
    }

    O.map(c.promise, (promise) => walk(promise, polarity))
  }

  if (root.depth === 0) {
    walk(root.compact, root.polarity)
  } else if (O.isSome(root.compact.func)) {
    root.compact.func.params.forEach((param) => walk(param, flipPolarity(root.polarity)))

    // результат-стрелку эмитит собственный корень
    if (isPositivePolarity(root.polarity)) {
      root.compact.func.result.vars.forEach((id) => found.add(id))
    }
  }

  return found
}

export const computeOwners = (roots: ReadonlyArray<Root>): Owners => {
  const owners = new Map<number, Root>()

  for (const root of roots) {
    // Корни глубины 0 — глобалы окружения. Вложенных стрелок-корней у них нет, поэтому их сигнатура — весь тип целиком.
    const ownVars = root.depth === 0 ? collectVars(root.compact, new Set()) : collectOwnVars(root.compact)

    for (const id of ownVars) {
      const current = owners.get(id)

      if (O.isNone(current) || root.depth < current.depth) {
        owners.set(id, root)
      }
    }
  }

  return owners
}

const rankOf = (owners: Owners) => (id: number): number => owners.get(id)?.depth ?? -1

export const analyze = (roots: ReadonlyArray<Root>): Cooccurrences => {
  const cooccurrences: Cooccurrences = new Map()

  const visit = (c: Compact, polarity: Polarity) => {
    const atoms = [
      ...Array.from(c.vars, (v) => `v${v}`),
      ...Array.from(c.prims, (p) => `p${p}`),
    ]

    for (const v of c.vars) {
      const k = occurrenceKey(v, polarity)
      const prev = cooccurrences.get(k)

      cooccurrences.set(k, prev ? new Set(atoms.filter((a) => prev.has(a))) : new Set(atoms))
    }

    if (O.isSome(c.func)) {
      for (const param of c.func.params) {
        visit(param, flipPolarity(polarity))
      }

      visit(c.func.result, polarity)
    }

    if (O.isSome(c.promise)) {
      visit(c.promise, polarity)
    }
  }

  for (const root of roots) {
    visit(root.compact, root.polarity)
  }

  return cooccurrences
}

// MODULE Substitution decisions

// SECTION Types

export type Substitution =
  | { id: number, kind: 'var' }
  | { kind: 'prim', prim: Prim }
  // → ⊥ в ⊔ / ⊤ в ⊓, т.е. просто выкинуть из группы
  | { kind: 'remove' }

// SECTION Library

const decide = (cooccurrences: Cooccurrences, rank: (id: number) => number): Map<number, Substitution> => {
  const substitutions = new Map<number, Substitution>()
  const ids = Array.from(new Set(Array.from(cooccurrences.keys(), (k) => Number(k.slice(0, -1))))).sort((a, b) => a - b)

  for (const id of ids) {
    if (substitutions.has(id)) {
      continue
    }

    const positive = cooccurrences.get(occurrenceKey(id, positivePolarity))
    const negative = cooccurrences.get(occurrenceKey(id, negativePolarity))

    // 1. polar variable removal: встречается только в одной полярности
    if (O.isNone(positive) || O.isNone(negative)) {
      substitutions.set(id, { kind: 'remove' })

      continue
    }

    // 2. «сэндвич»: один и тот же примитив рядом и в +, и в −  →  сам примитив
    const prim = Array.from(positive).find((a) => a.startsWith('p') && negative.has(a))

    if (O.isSome(prim)) {
      substitutions.set(id, { kind: 'prim', prim: prim.slice(1) as Prim })

      continue
    }

    // 3. v всегда рядом с w и в +, и в −: нижние границы v и так ограничены w, поэтому v можно заменить на w.
    // Взаимные пары (w тоже всегда рядом с v) предпочитаем: это неразличимые переменные.
    const candidates = Array.from(positive)
      .filter((atom) => atom.startsWith('v') && negative.has(atom))
      .map((atom) => Number(atom.slice(1)))
      .filter((w) => w !== id && !substitutions.has(w) && rank(w) <= rank(id))

    const mutual = (w: number) => {
      const wPositive = cooccurrences.get(occurrenceKey(w, positivePolarity))
      const wNegative = cooccurrences.get(occurrenceKey(w, negativePolarity))
      const back = `v${id}`

      return (O.isNone(wPositive) || wPositive.has(back)) && (O.isNone(wNegative) || wNegative.has(back))
    }

    const [target] = candidates.toSorted((x, y) => Number(mutual(y)) - Number(mutual(x)) || rank(x) - rank(y) || x - y)

    if (O.isSome(target)) {
      substitutions.set(id, { id: target, kind: 'var' })
    }
  }

  return substitutions
}

const resolve = (id: number, substitutions: ReadonlyMap<number, Substitution>): Substitution => {
  const s = substitutions.get(id)

  if (O.isNone(s)) {
    return { id, kind: 'var' }
  }

  return s.kind === 'var' ? resolve(s.id, substitutions) : s
}

const applySubstitutions = (c: Compact, substitutions: ReadonlyMap<number, Substitution>): Compact => {
  const vars = new Set<number>()
  const prims = new Set<Prim>(c.prims)

  for (const oneOfVars of c.vars) {
    const s = resolve(oneOfVars, substitutions)

    if (s.kind === 'var') {
      vars.add(s.id)
    }

    if (s.kind === 'prim') {
      prims.add(s.prim)
    }
  }

  return {
    func: O.map(c.func, (f) => ({
      params: f.params.map((p) => applySubstitutions(p, substitutions)),
      result: applySubstitutions(f.result, substitutions),
    })),
    prims,
    promise: O.map(c.promise, (promise) => applySubstitutions(promise, substitutions)),
    vars,
  }
}

/** Один круг упрощения: анализ совпадений → подстановки → корни после подстановок (у последнего круга подстановок нет). */
export type SimplifyRound = {
  cooccurrences: Cooccurrences
  roots: ReadonlyArray<Root>
  substitutions: ReadonlyMap<number, Substitution>
}

/** Повторять, пока что-то упрощается: подстановка открывает новые совпадения. Каждый круг убирает ≥1 переменную. */
export const simplify = (roots: ReadonlyArray<Root>, rounds: Array<SimplifyRound> = []): ReadonlyArray<Root> => {
  let current = roots

  for (; ;) {
    const cooccurrences = analyze(current)
    const substitutions = decide(cooccurrences, rankOf(computeOwners(current)))

    if (substitutions.size === 0) {
      rounds.push({ cooccurrences, roots: current, substitutions })

      return current
    }

    current = current.map((root) => ({ ...root, compact: applySubstitutions(root.compact, substitutions) }))

    rounds.push({ cooccurrences, roots: current, substitutions })
  }
}

// MODULE Promise bound inlining

// SECTION Library

const cloneCompact = (c: Compact): Compact => ({
  func: O.map(c.func, (f) => ({ params: f.params.map(cloneCompact), result: cloneCompact(f.result) })),
  prims: new Set(c.prims),
  promise: O.map(c.promise, cloneCompact),
  vars: new Set(c.vars),
})

/**
 * Переменная v, которая негативно встречается ровно один раз рядом с промисом (`$2 & Promise<$1>`),
 * а позитивно только членом union'а параметра колбэка (`$1 | $2`), заменяется самим промисом: `$1 | Promise<$1>` и `Promise<$1>`.
 * Это проще, чем `$2 extends $1`; общность теряется только для результата, который строго уже промиса.
 * Только для корней глубины 0: внешняя переменная не должна оказаться в более глубокой области.
 */
export const inlinePromiseBounds = (roots: ReadonlyArray<Root>): ReadonlyArray<Root> => {
  type Occurrence = { demand: boolean, group: Compact, root: Root }

  const negative = new Map<number, Array<Occurrence>>()
  const positive = new Map<number, Array<Occurrence>>()

  const visit = (c: Compact, polarity: Polarity, root: Root, demand: boolean) => {
    const occurrences = isPositivePolarity(polarity) ? positive : negative

    for (const id of c.vars) {
      occurrences.set(id, [...(occurrences.get(id) ?? []), { demand, group: c, root }])
    }

    if (O.isSome(c.func)) {
      for (const param of c.func.params) {
        visit(param, flipPolarity(polarity), root, !isPositivePolarity(polarity))
      }

      visit(c.func.result, polarity, root, false)
    }

    if (O.isSome(c.promise)) {
      visit(c.promise, polarity, root, false)
    }
  }

  for (const root of roots) {
    visit(root.compact, root.polarity, root, false)
  }

  const dropped = new Set<number>()
  const additions = new Map<Compact, Compact>()

  for (const id of Array.from(negative.keys()).toSorted((x, y) => x - y)) {
    const [only, ...rest] = negative.get(id) ?? []
    const demanded = positive.get(id) ?? []

    if (O.isNone(only) || rest.length > 0 || O.isNone(only.group.promise) || only.root.depth !== 0 || demanded.length === 0) {
      continue
    }

    const shape = only.group.promise

    const fits = demanded.every(({ demand, group, root }) => demand && root.depth === 0 && group.vars.size + group.prims.size >= 2 && O.isNone(group.promise) && !additions.has(group))

    const shapeVars = collectVars(shape, new Set())

    if (!fits || shapeVars.has(id) || Array.from(shapeVars).some((w) => dropped.has(w))) {
      continue
    }

    dropped.add(id)

    for (const { group } of demanded) {
      additions.set(group, shape)
    }
  }

  if (dropped.size === 0) {
    return roots
  }

  const rewrite = (c: Compact): Compact => {
    const addition = additions.get(c)

    return {
      func: O.map(c.func, (f) => ({ params: f.params.map(rewrite), result: rewrite(f.result) })),
      prims: c.prims,
      promise: O.isSome(addition) ? cloneCompact(addition) : O.map(c.promise, rewrite),
      vars: new Set(Array.from(c.vars).filter((id) => !dropped.has(id))),
    }
  }

  return roots.map((root) => ({ ...root, compact: rewrite(root.compact) }))
}

// MODULE Union collapse

// SECTION Library

/**
 * Для каждой группы-параметра колбэка и каждого владельца с ≥2 переменными вводится новая переменная P ⊒ x (по одной на позицию).
 * В union группы участники заменяются на P, а в негативных вхождениях участника добавляется `& P`.
 * После упрощения участники исчезают (остаются только негативно), и остаются переменные по позициям: `c: $1 & $2`.
 */
export type UnionSplit = {
  /** новая переменная → участники union'а, которые она покрывает */
  introduced: ReadonlyMap<number, ReadonlyArray<number>>
  roots: ReadonlyArray<Root>
}

export const splitUnions = (roots: ReadonlyArray<Root>, owners: Owners): UnionSplit => {
  type Candidate = { group: Compact, ids: ReadonlyArray<number>, sameDepth: boolean }

  const candidates: Array<Candidate> = []
  const positiveGroups = new Map<number, Set<Compact>>()
  // группы с промисом: переменные группы и переменные внутри промиса
  const shapedGroups: Array<{ shape: ReadonlySet<number>, vars: ReadonlySet<number> }> = []

  // depth — глубина стрелки, в чьей собственной сигнатуре лежит группа; split нужен, только если владелец переменных — эта же стрелка
  const collect = (group: Compact, depth: number) => {
    const byOwner = new Map<Root, Array<number>>()

    for (const id of group.vars) {
      const owner = owners.get(id)

      if (O.isSome(owner)) {
        byOwner.set(owner, [...(byOwner.get(owner) ?? []), id])
      }
    }

    for (const [owner, ids] of byOwner) {
      if (ids.length >= 2) {
        candidates.push({ group, ids: ids.toSorted((x, y) => x - y), sameDepth: owner.depth === depth })
      }
    }
  }

  const visit = (c: Compact, polarity: Polarity, depth: number, spine: boolean) => {
    if (isPositivePolarity(polarity)) {
      for (const id of c.vars) {
        positiveGroups.set(id, (positiveGroups.get(id) ?? new Set()).add(c))
      }
    }

    if (O.isSome(c.promise)) {
      shapedGroups.push({ shape: collectVars(c.promise, new Set()), vars: c.vars })
    }

    if (O.isSome(c.func)) {
      for (const param of c.func.params) {
        if (!isPositivePolarity(polarity)) {
          collect(param, depth)
        }

        visit(param, flipPolarity(polarity), depth, false)
      }

      // результат-стрелка лежит на уровень глубже
      visit(c.func.result, polarity, spine && isPositivePolarity(polarity) ? depth + 1 : depth, spine)
    }

    if (O.isSome(c.promise)) {
      visit(c.promise, polarity, depth, spine)
    }
  }

  for (const root of roots) {
    visit(root.compact, root.polarity, root.depth, root.depth > 0)
  }

  // Участник исчезает только если все его позитивные вхождения — в разделяемых группах; иначе группа склеивается в одну переменную.
  // Участники, чья группа несёт промис со ссылкой на участника (`$2 & Promise<$1>` при union `$1 | $2`), не разделяются:
  // замена на общую переменную дала бы `$3 & Promise<$3>`, т.е. фактически never (для стрелок `$1 & (($1) => $1)` выполнимо).
  const interdependent = ({ ids }: Candidate) => shapedGroups.some(({ shape, vars }) => ids.some((id) => vars.has(id)) && ids.some((id) => shape.has(id)))

  let eligible = new Set(candidates.filter((candidate) => candidate.sameDepth && !interdependent(candidate)))

  for (let changed = true; changed;) {
    const next = new Set(Array.from(eligible).filter(({ ids }) => ids.every((id) => Array.from(positiveGroups.get(id) ?? []).every((group) => Array.from(eligible).some((candidate) => candidate.group === group && candidate.ids.includes(id))))))

    changed = next.size !== eligible.size
    eligible = next
  }

  const merges = new Map<number, number>()

  const representative = (id: number): number => {
    const target = merges.get(id)

    return O.isSome(target) ? representative(target) : id
  }

  // Склейка без потери общности возможна, только если участники неразличимы по негативным вхождениям (всегда в одном ⊓: приходят из одного аргумента).
  // Иначе (`c: $1, d: $2` и union `$1 | $2` глубже) переменные принимают разные типы, и union остаётся как есть.
  const cooccurrences = analyze(roots)

  const indistinguishable = (ids: ReadonlyArray<number>) => ids.every((id) => {
    const negative = cooccurrences.get(occurrenceKey(id, negativePolarity))

    return O.isNone(negative) || ids.every((other) => negative.has(`v${other}`))
  })

  for (const { ids } of candidates.filter((candidate) => !eligible.has(candidate) && indistinguishable(candidate.ids))) {
    const [head, ...tail] = ids

    for (const id of tail) {
      const from = representative(id)
      const to = representative(head ?? id)

      if (from !== to) {
        merges.set(from, to)
      }
    }
  }

  let nextId = Math.max(0, ...roots.flatMap((root) => Array.from(collectVars(root.compact, new Set())))) + 1

  const introduced = new Map<number, ReadonlyArray<number>>()
  const groupMembers = new Map<Compact, Map<number, number>>()
  const memberCovers = new Map<number, Set<number>>()

  // одна и та же позиция присутствует в компактах нескольких корней (вложенная стрелка), поэтому покрытие ключуется составом union'а
  const coverByMembers = new Map<string, number>()

  for (const { group, ids } of eligible) {
    const key = ids.join(',')
    const cover = coverByMembers.get(key) ?? nextId

    if (!coverByMembers.has(key)) {
      coverByMembers.set(key, cover)
      nextId += 1
      introduced.set(cover, ids)
    }

    const members = groupMembers.get(group) ?? new Map<number, number>()

    groupMembers.set(group, members)

    for (const id of ids) {
      members.set(id, cover)
      memberCovers.set(id, new Set([...(memberCovers.get(id) ?? []), cover]))
    }
  }

  if (introduced.size === 0 && merges.size === 0) {
    return { introduced, roots }
  }

  const rewrite = (c: Compact, polarity: Polarity): Compact => {
    const members = groupMembers.get(c)
    const vars = new Set<number>()

    for (const id of c.vars) {
      vars.add(members?.get(id) ?? representative(id))

      if (!isPositivePolarity(polarity)) {
        for (const cover of memberCovers.get(id) ?? []) {
          vars.add(cover)
        }
      }
    }

    return {
      func: O.map(c.func, (f) => ({
        params: f.params.map((param) => rewrite(param, flipPolarity(polarity))),
        result: rewrite(f.result, polarity),
      })),
      prims: c.prims,
      promise: O.map(c.promise, (promise) => rewrite(promise, polarity)),
      vars,
    }
  }

  return { introduced, roots: roots.map((root) => ({ ...root, compact: rewrite(root.compact, root.polarity) })) }
}

// MODULE Bounds

// SECTION Library

/** В позитивном union'е поглощённая переменная заменена слотом (у неё `extends` слот): убираем её оттуда, чтобы владелец считался по оставшимся вхождениям. */
export const dropAbsorbed = (c: Compact, polarity: Polarity, absorbed: ReadonlyMap<number, number>): Compact => ({
  func: O.map(c.func, (f) => ({
    params: f.params.map((param) => dropAbsorbed(param, flipPolarity(polarity), absorbed)),
    result: dropAbsorbed(f.result, polarity, absorbed),
  })),
  prims: c.prims,
  promise: O.map(c.promise, (promise) => dropAbsorbed(promise, polarity, absorbed)),
  vars: isPositivePolarity(polarity) ? new Set(Array.from(c.vars).filter((id) => !c.vars.has(absorbed.get(id) ?? -1))) : c.vars,
})

/**
 * Цвет переменной: класс структурной эквивалентности (уточнение цветов по окружению в корнях, как в Weisfeiler-Leman).
 * Переменные одного цвета взаимозаменяемы, поэтому поглощать одну другой нельзя: результат был бы асимметричным.
 */
const computeSymmetryColors = (roots: ReadonlyArray<Root>): Map<number, number> => {
  const ids = new Set<number>()

  const collect = (c: Compact) => {
    c.vars.forEach((id) => ids.add(id))
    O.map(c.func, (f) => {
      f.params.forEach(collect)
      collect(f.result)
    })
    O.map(c.promise, collect)
  }

  roots.forEach((root) => collect(root.compact))

  let colors = new Map<number, number>(Array.from(ids, (id) => [id, 0]))

  const serialize = (c: Compact, focus: number): string => {
    const parts = [
      ...Array.from(c.vars, (id) => id === focus ? 'X' : `c${colors.get(id) ?? -1}`),
      ...c.prims,
      ...Array.from(O.isSome(c.func) ? [c.func] : [], (f) => `(${f.params.map((param) => serialize(param, focus)).join(',')})=>${serialize(f.result, focus)}`),
      ...Array.from(O.isSome(c.promise) ? [c.promise] : [], (promise) => `P<${serialize(promise, focus)}>`),
    ]

    return `{${parts.toSorted().join('|')}}`
  }

  const occursIn = (c: Compact, id: number): boolean =>
    c.vars.has(id) || (O.isSome(c.func) && (c.func.params.some((param) => occursIn(param, id)) || occursIn(c.func.result, id))) || (O.isSome(c.promise) && occursIn(c.promise, id))

  for (let size = new Set(colors.values()).size, changed = true; changed;) {
    const interned = new Map<string, number>()
    const next = new Map<number, number>()

    for (const id of ids) {
      const signature = [`own${colors.get(id)}`, ...roots.filter((root) => occursIn(root.compact, id)).map((root) => `${root.depth}${root.polarity}${serialize(root.compact, id)}`).toSorted()].join(';')

      next.set(id, interned.get(signature) ?? interned.set(signature, interned.size).size - 1)
    }

    colors = next
    changed = interned.size > size
    size = interned.size
  }

  return colors
}

/**
 * Переменные, которые всегда встречаются позитивно только вместе (один union `α | β` в позиции параметра):
 * такой union — один «слот». Слотом остаётся самая внешняя переменная, остальные уходят из union'а и получают `extends` слота.
 * Без потерь: слот можно взять равным объединению.
 */
export const computeAbsorption = (cooccurrences: Cooccurrences, owners: Owners, roots: ReadonlyArray<Root>): Map<number, number> => {
  const rank = rankOf(owners)

  // слот должен выводиться контравариантно (из параметра колбэка), иначе `c: $1, d: $2 extends $1` не соберёт union из аргументов
  // все глобалы инстанцируются одним вызовом окружения, поэтому для них подходит положительное вхождение в любом глобале
  const ownPositive = new Set(roots.flatMap((root) => Array.from(collectOwnPositiveVars(root)).filter((id) => {
    const owner = owners.get(id)

    return O.isSome(owner) && (owner === root || (owner.depth === 0 && root.depth === 0))
  })))
  const colors = computeSymmetryColors(roots)

  const deepest = new Map<number, number>()

  for (const root of roots) {
    for (const id of collectVars(root.compact, new Set())) {
      deepest.set(id, Math.max(deepest.get(id) ?? 0, root.depth))
    }
  }
  const positive = (id: number) => cooccurrences.get(occurrenceKey(id, positivePolarity))
  const negative = (id: number) => cooccurrences.get(occurrenceKey(id, negativePolarity))
  const ids = Array.from(new Set(Array.from(cooccurrences.keys(), (k) => Number(k.slice(0, -1))))).toSorted((x, y) => x - y)
  const parent = new Map<number, number>(ids.map((id) => [id, id]))

  const find = (id: number): number => {
    const next = parent.get(id) ?? id

    return next === id ? id : find(next)
  }

  for (const a of ids) {
    for (const b of ids) {
      // слот можно взять равным объединению, только если обе переменные инстанцируются одновременно, то есть на одной глубине
      if (a < b && colors.get(a) !== colors.get(b) && rank(a) === rank(b) && positive(a)?.has(`v${b}`) === true && positive(b)?.has(`v${a}`) === true && O.isSome(negative(a)) && O.isSome(negative(b))) {
        parent.set(find(b), find(a))
      }
    }
  }

  const components = new Map<number, Array<number>>()

  for (const id of ids) {
    components.set(find(id), [...(components.get(find(id)) ?? []), id])
  }

  const absorbed = new Map<number, number>()

  for (const members of components.values()) {
    if (members.length < 2) {
      continue
    }

    const candidates = members.filter((id) => ownPositive.has(id))

    if (candidates.length === 0) {
      continue
    }

    // слот: самый внешний; при равенстве — тот, что встречается глубже (поглощённый остаётся на своей глубине и не отменяет поглощение),
    // затем — тот, на который приходит больше негативных вхождений
    const [slot] = candidates.toSorted((x, y) => rank(x) - rank(y) || (deepest.get(y) ?? 0) - (deepest.get(x) ?? 0) || (negative(y)?.size ?? 0) - (negative(x)?.size ?? 0) || x - y)

    for (const id of members) {
      if (O.isSome(slot) && id !== slot) {
        absorbed.set(id, slot)
      }
    }
  }

  return absorbed
}

export const computeBounds = (cooccurrences: Cooccurrences, owners: Owners, absorbed: ReadonlyMap<number, number> = new Map()): Map<number, ReadonlyArray<string>> => {
  const bounds = new Map<number, ReadonlyArray<string>>()
  const ids = Array.from(new Set(Array.from(cooccurrences.keys(), (k) => Number(k.slice(0, -1)))))

  for (const id of ids) {
    const negative = cooccurrences.get(occurrenceKey(id, negativePolarity))

    if (O.isNone(negative)) {
      continue
    }

    const atoms = Array.from(negative).filter((atom) => {
      if (atom === `v${id}`) {
        return false
      }

      if (atom.startsWith('p')) {
        return true
      }

      const w = Number(atom.slice(1))

      // extends возможен только на generic, объявленный строго выше; generic'и одного ранга (в том числе одного корня)
      // выводятся одновременно и независимы, их пересечение остаётся пересечением
      return rankOf(owners)(w) < rankOf(owners)(id)
    })

    const slot = absorbed.get(id)
    const all = O.isSome(slot) && !atoms.includes(`v${slot}`) ? [...atoms, `v${slot}`] : atoms

    if (all.length > 0) {
      bounds.set(id, all)
    }
  }

  // транзитивная редукция: `$a extends $b & $c`, если `$b extends $c`, достаточно `$a extends $b`
  const reach = (atom: string, seen: Set<string> = new Set()): Set<string> => {
    for (const next of atom.startsWith('v') ? bounds.get(Number(atom.slice(1))) ?? [] : []) {
      if (!seen.has(next)) {
        seen.add(next)
        reach(next, seen)
      }
    }

    return seen
  }

  const reduced = new Map<number, ReadonlyArray<string>>()

  for (const [id, atoms] of bounds) {
    reduced.set(id, atoms.filter((atom) => !atoms.some((other) => other !== atom && reach(other).has(atom))))
  }

  return reduced
}

/**
 * Границы-формы: если в негативной группе стрелки есть generic, объявленный снаружи (в env или во внешней стрелке),
 * и рядом с ним функция/промис, то форма становится `extends`-границей этого generic'а, а в группе не повторяется.
 * Тогда `d(b)` при `b: $2 & ((p0: $1) => unknown)` не даёт `never` у вызывающего: несовместимый `$2` отвергается при инстанцировании.
 */
export type ShapeBounds = {
  bounds: ReadonlyMap<number, ReadonlyArray<Compact>>
  /** Func / тело промиса, которые уже выражены через границу и не эмитятся в группе */
  implied: ReadonlySet<object>
  /** generic'и, не попадающие в результат ни одной стрелки: вместо `extends` подставляется сама форма */
  inlined: ReadonlySet<number>
}

export const computeShapeBounds = (roots: ReadonlyArray<Root>, owners: Owners): ShapeBounds => {
  const rank = rankOf(owners)
  const bounds = new Map<number, Array<Compact>>()
  const implied = new Set<object>()

  const isInScope = (id: number, w: number) => owners.get(w) === owners.get(id) || rank(w) < rank(id) || (rank(w) === 0 && rank(id) === 0)

  const tryBound = (id: number, key: object, shape: Compact) => {
    const used = collectVars(shape, new Set())

    if (used.has(id) || !Array.from(used).every((w) => isInScope(id, w))) {
      return
    }

    bounds.set(id, [...(bounds.get(id) ?? []), shape])
    implied.add(key)
  }

  const walk = (root: Root, c: Compact, polarity: Polarity) => {
    if (!isPositivePolarity(polarity)) {
      // форма повторяется на каждом внешнем generic'е группы: иначе оставшийся без границы `$x & F` снова даёт `never` у вызывающего
      for (const id of Array.from(c.vars).toSorted((x, y) => rank(x) - rank(y) || x - y)) {
        if (owners.get(id) === root) {
          continue
        }

        if (O.isSome(c.func)) {
          tryBound(id, c.func, { ...createCompact(), func: c.func })
        }

        if (O.isSome(c.promise)) {
          tryBound(id, c.promise, { ...createCompact(), promise: c.promise })
        }
      }
    }

    if (O.isSome(c.func)) {
      for (const param of c.func.params) {
        walk(root, param, flipPolarity(polarity))
      }

      walk(root, c.func.result, polarity)
    }

    if (O.isSome(c.promise)) {
      walk(root, c.promise, polarity)
    }
  }

  // собственная сигнатура корня: параметры целиком, у результата только цепочка промисов (результат-стрелку эмитит её корень)
  const walkResult = (root: Root, c: Compact, polarity: Polarity) => {
    if (O.isSome(c.promise)) {
      walkResult(root, c.promise, polarity)
    }
  }

  for (const root of roots) {
    if (root.depth === 0) {
      walk(root, root.compact, root.polarity)

      continue
    }

    const { func } = root.compact

    if (O.isSome(func)) {
      for (const param of func.params) {
        walk(root, param, flipPolarity(root.polarity))
      }

      walkResult(root, func.result, root.polarity)
    }
  }

  // generic, который не встречается позитивно ни в одной стрелке, никуда не «утекает»: сужать его незачем
  const flowsOut = new Set<number>()

  const collectPositive = (c: Compact, polarity: Polarity) => {
    if (isPositivePolarity(polarity)) {
      for (const v of c.vars) {
        flowsOut.add(v)
      }
    }

    if (O.isSome(c.func)) {
      for (const param of c.func.params) {
        collectPositive(param, flipPolarity(polarity))
      }

      collectPositive(c.func.result, polarity)
    }

    if (O.isSome(c.promise)) {
      collectPositive(c.promise, polarity)
    }
  }

  for (const root of roots) {
    if (root.depth > 0) {
      collectPositive(root.compact, root.polarity)
    }
  }

  const inlined = new Set<number>()

  const reaches = (from: Iterable<number>, target: number, seen: Set<number>): boolean => {
    for (const id of from) {
      if (id === target) {
        return true
      }

      if (inlined.has(id) && !seen.has(id)) {
        seen.add(id)

        if ((bounds.get(id) ?? []).some((shape) => reaches(collectVars(shape, new Set()), target, seen))) {
          return true
        }
      }
    }

    return false
  }

  for (const id of Array.from(bounds.keys()).toSorted((x, y) => x - y)) {
    if (!flowsOut.has(id) && !(bounds.get(id) ?? []).some((shape) => reaches(collectVars(shape, new Set()), id, new Set()))) {
      inlined.add(id)
    }
  }

  return { bounds, implied, inlined }
}

// MODULE Emit

// SECTION Types

export type Generic = { id: number, upperBound: ResolvedType }

export type EmittedSignature = {
  /** только generic'и этой стрелки; внешние (объявленные выше) сюда не попадают */
  generics: ReadonlyArray<Generic>
  type: ResolvedType
}

type EmitState = {
  bounds: ReadonlyMap<number, ReadonlyArray<string>>
  shapes: ShapeBounds
  generics: Map<number, ResolvedType>
  owners: Owners
  root: Root
}

// SECTION Library
const emitAtom = (state: EmitState, atom: string): ResolvedType => {
  if (atom.startsWith('p')) {
    return atom === 'pboolean' ? resolvedBoolean : resolvedVoid
  }

  return emitVar(state, Number(atom.slice(1)))
}

const emitVar = (state: EmitState, id: number): ResolvedType => {
  if (state.shapes.inlined.has(id) && !(state.bounds.get(id) ?? []).length) {
    return resolvedIntersection((state.shapes.bounds.get(id) ?? []).map((shape) => emitGroup(state, shape, negativePolarity, true)))
  }

  // объявляем только то, что принадлежит этой стрелке; иначе это ссылка на generic внешней стрелки
  if (state.owners.get(id) === state.root && !state.generics.has(id)) {
    state.generics.set(id, resolvedUnknown)

    // eslint-disable-next-line sonarjs/no-element-overwrite -- used in computation
    state.generics.set(id, resolvedIntersection([
      ...(state.bounds.get(id) ?? []).map((atom) => emitAtom(state, atom)),
      ...(state.shapes.bounds.get(id) ?? []).map((shape) => emitGroup(state, shape, negativePolarity, true)),
    ]))
  }

  return resolvedGeneric(id, resolvedUnknown)
}

/**
 * Параметр-union, где вместе стоят generic'и этой стрелки (выводятся из аргумента) и всё остальное (уже зафиксировано внешним вызовом),
 * TS при выводе сокращает на совпавших членах: `(p0: $1 | $3)` при `$1 = string` даёт `$3` только остаток аргумента.
 * Поэтому такой параметр разделяем на две части и пишем функцию пересечением стрелок: `(A | B) => R` ≡ `(A) => R & (B) => R`.
 */
const splitParam = (state: EmitState, param: Compact, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<ResolvedType> => {
  // глобалы окружения инстанцируются одним вызовом; переменная, стоящая в той же группе сама по себе (`$4 & (p0: $4 | ..)`), выводится из всего аргумента
  const isOwn = (id: number) => {
    const owner = state.owners.get(id)

    return O.isSome(owner) && (owner === state.root || (owner.depth === 0 && state.root.depth === 0))
  }

  const own = Array.from(param.vars).filter((id) => isOwn(id) && !naked.has(id) && !state.shapes.inlined.has(id))
  const rest = Array.from(param.vars).filter((id) => !own.includes(id))

  // `$1 | Promise<$1>`: TS сначала сопоставляет промис с `Promise<$1>`, остаток достаётся самой переменной, поэтому разделение не нужно.
  // Переменная, заменённая своей формой-промисом, в группе тоже выглядит как `Promise<$1>`.
  const inlinedRest = rest.filter((id) => state.shapes.inlined.has(id))
  const shapes = inlinedRest.flatMap((id) => state.shapes.bounds.get(id) ?? [])
  const promises = [...O.toArray(param.promise), ...shapes.flatMap((shape) => O.toArray(shape.promise))]

  const selfPromise = rest.length === inlinedRest.length
    && param.prims.size === 0
    && O.isNone(param.func)
    && shapes.every((shape) => O.isNone(shape.func))
    && own.every((id) => promises.some((promise) => collectVars(promise, new Set()).has(id)))

  if (!isPositivePolarity(polarity) || own.length === 0 || selfPromise || (rest.length === 0 && param.prims.size === 0 && O.isNone(param.func) && O.isNone(param.promise))) {
    return [emitGroup(state, param, polarity)]
  }

  return [
    emitGroup(state, { func: O.none, prims: new Set(), promise: O.none, vars: new Set(own) }, polarity),
    emitGroup(state, { func: param.func, prims: param.prims, promise: param.promise, vars: new Set(rest) }, polarity),
  ]
}

const emitArrows = (state: EmitState, f: Func, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<ResolvedType> => {
  const result = emitGroup(state, f.result, polarity)

  // в негативной группе функция — вход, её параметры позитивны: их union'ы и надо раскладывать
  const options = f.params.map((param) => isPositivePolarity(polarity) ? [emitGroup(state, param, flipPolarity(polarity))] : splitParam(state, param, flipPolarity(polarity), naked))

  const combinations = options.reduce<ReadonlyArray<ReadonlyArray<ResolvedType>>>((acc, choices) => acc.flatMap((prefix) => choices.map((choice) => [...prefix, choice])), [[]])

  return combinations.map((params) => resolvedArrow(params, result))
}

const emitGroup = (state: EmitState, c: Compact, polarity: Polarity, keepImplied = false): ResolvedType => {
  // `V extends X` уже влечёт `V & X`, поэтому X в негативной группе с V не повторяем
  const implied = new Set<string>()

  if (!isPositivePolarity(polarity)) {
    for (const id of c.vars) {
      for (const atom of state.bounds.get(id) ?? []) {
        implied.add(atom)
      }
    }
  }

  const vars = Array.from(c.vars).filter((id) => !implied.has(`v${id}`)).toSorted((x, y) => Number(state.shapes.inlined.has(x)) - Number(state.shapes.inlined.has(y))).map((id) => emitVar(state, id))

  const prims = Array.from(c.prims)
    .filter((p) => !implied.has(`p${p}`))
    .map((p) => (p === 'boolean' ? resolvedBoolean : resolvedVoid))

  const func = O.toArray(O.map(O.isSome(c.func) && !keepImplied && state.shapes.implied.has(c.func) ? O.none : c.func, (f) => emitArrows(state, f, polarity, c.vars))).flat()

  const promise = O.toArray(O.map(O.isSome(c.promise) && !keepImplied && state.shapes.implied.has(c.promise) ? O.none : c.promise, (p) => resolvedPromise(emitGroup(state, p, polarity))))

  // `V extends F` уже влечёт `V & F`: форму, равную границе-форме переменной этой группы, не повторяем
  const boundShapes = isPositivePolarity(polarity) || keepImplied
    ? []
    : Array.from(c.vars).filter((id) => !state.shapes.inlined.has(id)).flatMap((id) => state.shapes.bounds.get(id) ?? []).map((shape) => emitGroup(state, shape, negativePolarity, true))

  const notImplied = (type: ResolvedType) => !boundShapes.some((shape) => resolvedTypesEqual(shape, type))

  const members: Array<ResolvedType> = [...vars, ...prims, ...func.filter(notImplied), ...promise.filter(notImplied)]

  return isPositivePolarity(polarity) ? resolvedUnion(members) : resolvedIntersection(members)
}

const substituteGenerics = (type: ResolvedType, replacements: ReadonlyMap<number, number>): ResolvedType => {
  switch (type.kind) {
    case 'arrow': {
      return resolvedArrow(type.params.map((param) => substituteGenerics(param, replacements)), substituteGenerics(type.result, replacements))
    }

    case 'generic': {
      return resolvedGeneric(replacements.get(type.id) ?? type.id, type.upperBound)
    }

    case 'intersection': {
      return resolvedIntersection(type.members.map((member) => substituteGenerics(member, replacements)))
    }

    case 'promise': {
      return resolvedPromise(substituteGenerics(type.inner, replacements))
    }

    case 'union': {
      return resolvedUnion(type.members.map((member) => substituteGenerics(member, replacements)))
    }

    case 'boolean':
    case 'never':
    case 'unknown':
    case 'void': {
      return type
    }

    default: {
      return type satisfies never
    }
  }
}

/**
 * Лишние generic'и: α стрелки, который везде стоит только членом пересечений, где есть и β той же стрелки (`α & β`), и не ограничивает ничего сверх β
 * (границы нет или она равна границе β). Пересечение даёт каждому члену весь кандидат, поэтому `α & β` равно β, и α заменяем на β везде.
 */
const mergeTwins = (signatures: ReadonlyArray<EmittedSignature>, depths: ReadonlyArray<number>): ReadonlyArray<EmittedSignature> => {
  // id → номера пересечений, в которые generic входит напрямую; -1 — любое другое вхождение
  const places = new Map<number, Array<number>>()
  let nextNode = 0

  const nodeMembers = new Map<number, Set<number>>()

  const place = (id: number, node: number) => {
    places.set(id, [...(places.get(id) ?? []), node])
    nodeMembers.set(node, new Set([...(nodeMembers.get(node) ?? []), id]))
  }

  const walk = (t: ResolvedType): void => {
    switch (t.kind) {
      case 'arrow': {
        t.params.forEach(walk)
        walk(t.result)

        return
      }

      case 'generic': {
        place(t.id, -1)

        return
      }

      case 'intersection': {
        const node = nextNode++

        for (const member of t.members) {
          if (member.kind === 'generic') {
            place(member.id, node)
          } else {
            walk(member)
          }
        }

        return
      }

      case 'promise': {
        walk(t.inner)

        return
      }

      case 'union': {
        t.members.forEach(walk)

        return
      }

      case 'boolean':
      case 'never':
      case 'unknown':
      case 'void': {
        return
      }

      default: {
        return t satisfies never
      }
    }
  }

  // результат стрелки (глубина ≥ 1) не источник вывода: его считает TS по телу, поэтому там α безопасно заменяется на β
  signatures.forEach((signature, i) => {
    if ((depths[i] ?? 0) > 0 && signature.type.kind === 'arrow') {
      signature.type.params.forEach(walk)
    } else {
      walk(signature.type)
    }
  })

  const inBounds = new Set(signatures.flatMap((signature) => signature.generics.flatMap((generic) => getResolvedTypeGenerics(generic.upperBound).map((g) => g.id))))
  const replacements = new Map<number, number>()

  for (const signature of signatures) {
    const dropped = new Set<number>()

    for (const generic of signature.generics) {
      const mine = places.get(generic.id) ?? []

      if (mine.length === 0 || mine.includes(-1) || inBounds.has(generic.id)) {
        continue
      }

      const dominant = signature.generics.find((other) => other.id !== generic.id && !dropped.has(other.id) && mine.every((node) => nodeMembers.get(node)?.has(other.id) === true) && (isResolvedUnknown(generic.upperBound) || resolvedTypesEqual(generic.upperBound, other.upperBound)))

      if (O.isSome(dominant)) {
        replacements.set(generic.id, dominant.id)
        dropped.add(generic.id)
      }
    }
  }

  if (replacements.size === 0) {
    return signatures
  }

  // цепочки α → β → γ сворачиваем до конечного generic'а
  const final = (id: number): number => {
    const next = replacements.get(id)

    return O.isSome(next) ? final(next) : id
  }

  replacements.forEach((_, id) => replacements.set(id, final(id)))

  return signatures.map((signature) => ({
    generics: signature.generics.filter((generic) => !replacements.has(generic.id)).map((generic) => ({ id: generic.id, upperBound: substituteGenerics(generic.upperBound, replacements) })),
    type: substituteGenerics(signature.type, replacements),
  }))
}

/** Для стрелки, чьё тело — другая стрелка, читайте только params: result вложенной стрелки эмитит её собственный корень. */
export const emitRoot = (root: Root, owners: Owners, bounds: ReadonlyMap<number, ReadonlyArray<string>>, shapes: ShapeBounds): EmittedSignature => {
  const state: EmitState = { bounds, generics: new Map(), owners, root, shapes }

  const type = emitGroup(state, root.compact, root.polarity)

  const generics = Array.from(state.generics, ([id, upperBound]) => ({ id, upperBound })).sort((a, b) => a.id - b.id)

  return { generics, type }
}

/** Промежуточные результаты всех этапов `emitSignatures` — нужны для отладочного вывода. */
export type SignaturesTrace = {
  /** поглощённая переменная → слот union'а */
  absorbed: ReadonlyMap<number, number>
  /** границы `extends` для оставшихся переменных */
  bounds: ReadonlyMap<number, ReadonlyArray<string>>
  /** подстановки склейки union'ов */
  collapsed: ReadonlyMap<number, ReadonlyArray<number>>
  /** круги упрощения после склейки union'ов (пусто, если склеивать было нечего) */
  collapseRounds: ReadonlyArray<SimplifyRound>
  /** корни сразу после склейки bounds, до упрощения */
  compacted: ReadonlyArray<Root>
  /** совпадения, по которым посчитаны границы */
  finalCooccurrences: Cooccurrences
  /** корни, из которых выведены сигнатуры */
  finalRoots: ReadonlyArray<Root>
  owners: Owners
  /** круги первого упрощения */
  rounds: ReadonlyArray<SimplifyRound>
  /** формы-границы функций/промисов внешних generic'ов */
  shapes: ShapeBounds
}

export const traceSignatures = (types: ReadonlyMap<Type, { depth: number, polarity: Polarity }>) => {
  const compacted: ReadonlyArray<Root> = Array.from(types, ([type, { depth, polarity }]) => ({
    compact: compact(type, polarity),
    depth,
    polarity,
    type,
  }))

  const rounds: Array<SimplifyRound> = []
  const collapseRounds: Array<SimplifyRound> = []
  const simplified = simplify(compacted, rounds)
  const inlinedRoots = inlinePromiseBounds(simplified)
  const preSplit = inlinedRoots === simplified ? simplified : simplify(inlinedRoots, collapseRounds)
  const { introduced: collapsed, roots: splitRoots } = splitUnions(preSplit, computeOwners(preSplit))
  const finalRoots = splitRoots === preSplit ? preSplit : simplify(splitRoots, collapseRounds)

  const finalCooccurrences = analyze(finalRoots)
  // после выкидывания из union'а переменная может оказаться объявленной глубже слота (инстанцируется позже): тогда поглощение теряет общность
  let absorbed = computeAbsorption(finalCooccurrences, computeOwners(finalRoots), finalRoots)
  let emittedRoots: ReadonlyArray<Root> = finalRoots
  let owners = computeOwners(finalRoots)

  for (let stable = false; !stable;) {
    emittedRoots = finalRoots.map((root) => ({ ...root, compact: dropAbsorbed(root.compact, root.polarity, absorbed) }))
    owners = computeOwners(emittedRoots)

    const kept = new Map(Array.from(absorbed).filter(([id, slot]) => rankOf(owners)(id) === rankOf(owners)(slot)))

    stable = kept.size === absorbed.size
    absorbed = kept
  }

  const bounds = computeBounds(finalCooccurrences, owners, absorbed)
  const shapes = computeShapeBounds(emittedRoots, owners)
  const merged = mergeTwins(emittedRoots.map((root) => emitRoot(root, owners, bounds, shapes)), emittedRoots.map((root) => root.depth))
  const signatures = new Map<Type, EmittedSignature>(emittedRoots.map((root, i) => [root.type, merged[i]]))

  const trace: SignaturesTrace = { absorbed, bounds, collapsed, collapseRounds, compacted, finalCooccurrences, finalRoots, owners, rounds, shapes }

  return { signatures, trace }
}

export const emitSignatures = (types: ReadonlyMap<Type, { depth: number, polarity: Polarity }>): Map<Type, EmittedSignature> => traceSignatures(types).signatures
