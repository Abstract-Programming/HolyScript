import { ArrowExpression, Expression, LetStatement, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import { arrowRef, booleanRef, ExprRef, exprRef, isExprRef, promiseRef, Ref, unionRef, voidRef } from '../references.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import { assignabilityRule, equalityRule, Rule } from '../rules.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as M from '@awerlogus/data-types/lib/map.js'
import { zipArrays } from '../utils.ts'
import assert from 'node:assert'

// SECTION Types

type TraverseState = {
  nextRefId: number
  readonly rules: Array<Rule>
  readonly globalsRefs: Map<string, Ref>
  readonly termsRefs: Map<TraversableTerm, Ref>
  readonly arrowsToHandle: Set<ArrowExpression>
  readonly termsDepths: ReadonlyMap<TraversableTerm, number>
  readonly arrowsTotalities: ReadonlyMap<ArrowExpression, boolean>
  readonly arrowsReturnedExpressions: ReadonlyMap<ArrowExpression, Array<Expression>>
  readonly refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>
}

// SECTION Utils

const newExprRef = (state: TraverseState, depth: number) => exprRef(state.nextRefId++, depth)

const newTermExprRef = (state: TraverseState, term: TraversableTerm) => {
  const depth = state.termsDepths.get(term)

  assert(O.isSome(depth))

  return newExprRef(state, depth)
}

const setGlobalNewExprRef = (state: TraverseState, name: string) => {
  const ref = newExprRef(state, 0)

  assert(!state.globalsRefs.has(name))

  state.globalsRefs.set(name, ref)
}

const setTermNewExprRef = (state: TraverseState, term: TraversableTerm) => {
  const ref = newTermExprRef(state, term)

  state.termsRefs.set(term, ref)
}

const addRule = (state: TraverseState, rule: Rule) => state.rules.push(rule)

const getTermRefUC = (state: TraverseState) => (term: TraversableTerm) => getTermRefU(state, term)

const getTermRefU = (state: TraverseState, term: TraversableTerm) => M.getUnsafe(state.termsRefs, term)

const isFunctionTotal = (state: TraverseState, term: ArrowExpression) => M.getUnsafe(state.arrowsTotalities, term)

const getArrowReturnedExpressions = (state: TraverseState, term: ArrowExpression) => M.getUnsafe(state.arrowsReturnedExpressions, term)

// SECTION Methods

export const buildTermsRules = (refsDeclarations: ReadonlyMap<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>, termsDepths: ReadonlyMap<TraversableTerm, number>, arrowsTotalities: ReadonlyMap<ArrowExpression, boolean>, arrowsReturnedExpressions: ReadonlyMap<ArrowExpression, Array<Expression>>, letVariablesAssignedValues: ReadonlyMap<LetStatement, Expression[]>, term: RootConstStatement) => {
  const termsRefs = new Map<TraversableTerm, Ref>()
  const arrowsToHandle = new Set<ArrowExpression>()
  const globalsRefs = new Map<string, Ref>()
  const rules: Array<Rule> = []

  const state: TraverseState = {
    arrowsReturnedExpressions,
    arrowsTotalities,
    refsDeclarations,
    arrowsToHandle,
    nextRefId: 1,
    globalsRefs,
    termsDepths,
    termsRefs,
    rules,
  }

  traverseTerm(state, term)

  while (arrowsToHandle.size !== 0) {
    const [arrow] = arrowsToHandle.values()

    arrowsToHandle.delete(arrow)

    for (const param of arrow.params) {
      traverseTerm(state, param)
    }

    traverseTerm(state, arrow.body)

    const ref = getTermRefU(state, arrow)
    const paramRefs = arrow.params.map(getTermRefUC(state))

    if (isFunctionTotal(state, arrow)) {
      const returnExpressions = getArrowReturnedExpressions(state, arrow)
      const returnRefs = returnExpressions.map(getTermRefUC(state))

      const result = arrow.async ? promiseRef(unionRef(returnRefs)) : unionRef(returnRefs)

      addRule(state, equalityRule(ref, arrowRef(paramRefs, result)))
    } else {
      const resultRef = newExprRef(state, Number.POSITIVE_INFINITY)
      const result = arrow.async ? promiseRef(resultRef) : resultRef

      addRule(state, equalityRule(ref, arrowRef(paramRefs, result)))
      addRule(state, equalityRule(resultRef, voidRef))
    }
  }

  for (const [term, assignedValues] of letVariablesAssignedValues) {
    const targetRef = getTermRefU(state, term)

    const subtypeRefs: Array<ExprRef> = []

    assert(isExprRef(targetRef))

    for (const value of assignedValues) {
      const valueRef = getTermRefU(state, value)

      assert(isExprRef(valueRef))

      if (targetRef.depth < valueRef.depth) {
        addRule(state, assignabilityRule(valueRef, targetRef))
      } else {
        subtypeRefs.push(valueRef)
      }
    }

    if (subtypeRefs.length !== 0) {
      addRule(state, equalityRule(targetRef, unionRef(subtypeRefs)))
    }
  }

  return { termsRefs, globalsRefs, rules, nextRefId: state.nextRefId }
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'regular-parameter-declaration': {
      setTermNewExprRef(state, term)

      break
    }

    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      const argsRefs = term.args.map(getTermRefUC(state))
      const funcRef = getTermRefU(state, term.func)

      assert(isExprRef(funcRef))

      const paramRefs = argsRefs.map(() => newExprRef(state, funcRef.depth))

      setTermNewExprRef(state, term)
      const resultRef = getTermRefU(state, term)

      for (const rule of zipArrays(argsRefs, paramRefs, (arg, param) => assignabilityRule(arg, param))) {
        addRule(state, rule)
      }

      addRule(state, equalityRule(funcRef, arrowRef(paramRefs, resultRef)))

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

      break
    }

    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'basic-for-statement': {
      if (O.isSome(term.init)) {
        traverseTerm(state, term.init)
      }

      if (O.isSome(term.condition)) {
        traverseTerm(state, term.condition)

        const conditionRef = getTermRefU(state, term.condition)

        addRule(state, equalityRule(booleanRef, conditionRef))
      }

      if (O.isSome(term.update)) {
        traverseTerm(state, term.update)
      }

      traverseTerm(state, term.body)

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)

      const conditionRef = getTermRefU(state, term.condition)

      addRule(state, equalityRule(booleanRef, conditionRef))

      traverseTerm(state, term.body)

      break
    }

    case 'arrow-expression': {
      setTermNewExprRef(state, term)

      state.arrowsToHandle.add(term)

      break
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'const-statement': {
      traverseTerm(state, term.value)

      const valueRef = getTermRefU(state, term.value)

      state.termsRefs.set(term, valueRef)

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

      const conditionRef = getTermRefU(state, term.condition)

      addRule(state, equalityRule(booleanRef, conditionRef))

      traverseTerm(state, term.body)

      break
    }

    case 'ref-expression': {
      const declaration = state.refsDeclarations.get(term)

      assert(O.isSome(declaration))

      if (N.isNull(declaration)) {
        const { name } = term

        if (!state.globalsRefs.has(name)) {
          setGlobalNewExprRef(state, name)
        }

        const ref = state.globalsRefs.get(name)

        assert(O.isSome(ref))

        state.termsRefs.set(term, ref)

        break
      }

      const declarationRef = getTermRefU(state, declaration)

      state.termsRefs.set(term, declarationRef)

      break
    }

    case 'let-statement': {
      traverseTerm(state, term.value)
      setTermNewExprRef(state, term)

      break
    }

    case 'if-statement': {
      traverseTerm(state, term.condition)

      const conditionRef = getTermRefU(state, term.condition)

      addRule(state, equalityRule(booleanRef, conditionRef))

      traverseTerm(state, term.thenStatement)

      if (O.isSome(term.elseStatement)) {
        traverseTerm(state, term.elseStatement)
      }

      break
    }


    case 'negation-expression': {
      traverseTerm(state, term.expression)
      setTermNewExprRef(state, term)

      const exprRef = getTermRefU(state, term.expression)
      const ref = getTermRefU(state, term)

      addRule(state, equalityRule(exprRef, booleanRef))
      addRule(state, equalityRule(ref, booleanRef))

      break
    }

    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)
      setTermNewExprRef(state, term)

      const leftRef = getTermRefU(state, term.left)
      const rightRef = getTermRefU(state, term.right)
      const ref = getTermRefU(state, term)

      addRule(state, equalityRule(leftRef, booleanRef))
      addRule(state, equalityRule(rightRef, booleanRef))
      addRule(state, equalityRule(ref, booleanRef))

      break
    }

    case 'or-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)
      setTermNewExprRef(state, term)

      const leftRef = getTermRefU(state, term.left)
      const rightRef = getTermRefU(state, term.right)
      const ref = getTermRefU(state, term)

      addRule(state, equalityRule(leftRef, booleanRef))
      addRule(state, equalityRule(rightRef, booleanRef))
      addRule(state, equalityRule(ref, booleanRef))

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)
      setTermNewExprRef(state, term)

      const exprRef = getTermRefU(state, term.expression)
      const ref = getTermRefU(state, term)

      addRule(state, equalityRule(exprRef, promiseRef(ref)))

      break
    }

    default: {
      F.absurd(term)
    }
  }
}
