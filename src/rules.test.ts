import { arrowRef, exprRef, intersectionRef, paramRef, resultRef, unionRef, voidRef } from './references.ts'
import { assignabilityRule, equalityRule, subtypeRule } from './rules.ts'
import { assertEquals, assertThrows } from 'jsr:@std/assert'
import { unifyState } from './unification.ts'
import { refExpression } from './terms.ts'

Deno.test('Case 1 test', () => {
  // const a = (b) => {
  //   c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(5, 0)], exprRef(6, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(5, 0))
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(5, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([exprRef(5, 0)], exprRef(6, 0))]
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), arrowRef([exprRef(5, 0)], exprRef(6, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 2 test', () => {
  // const a = (b) => {
  //   c(b)
  //   d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(8, 0))
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), intersectionRef([exprRef(6, 0), exprRef(8, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([exprRef(6, 0)], exprRef(7, 0))],
    ['d', arrowRef([exprRef(8, 0)], exprRef(9, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), arrowRef([exprRef(6, 0)], exprRef(7, 0))],
    [refExpression('d'), arrowRef([exprRef(8, 0)], exprRef(9, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 3 test', () => {
  // const a = (b, c) => {
  //   d(c, b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(6, 0), exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(3, 1), exprRef(6, 0)),
    assignabilityRule(exprRef(2, 1), exprRef(7, 0))
  ]

  const globalRefs = new Map([
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(3, 1), exprRef(6, 0)),
    assignabilityRule(exprRef(2, 1), exprRef(7, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(6, 0), exprRef(7, 0)], exprRef(8, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2), paramRef(3)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), arrowRef([exprRef(6, 0), exprRef(7, 0)], exprRef(8, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 4 test', () => {
  // const a = (b) => {
  //   d(c(b))
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(7, 0), exprRef(8, 0))
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    assignabilityRule(exprRef(7, 0), exprRef(8, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([exprRef(6, 0)], exprRef(7, 0))],
    ['d', arrowRef([exprRef(8, 0)], exprRef(9, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), arrowRef([exprRef(6, 0)], exprRef(7, 0))],
    [refExpression('d'), arrowRef([exprRef(8, 0)], exprRef(9, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 5 test', () => {
  // const a = (b) => {
  //   const d = c(b)
  //
  //   e(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(7, 0)),
    equalityRule(exprRef(4, 0), exprRef(8, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(4, 0), exprRef(9, 0))
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(7, 0)),
    assignabilityRule(exprRef(8, 0), exprRef(9, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([exprRef(7, 0)], exprRef(8, 0))],
    ['d', exprRef(8, 0)],
    ['e', arrowRef([exprRef(9, 0)], exprRef(10, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), arrowRef([exprRef(7, 0)], exprRef(8, 0))],
    [refExpression('d'), exprRef(8, 0)],
    [refExpression('e'), arrowRef([exprRef(9, 0)], exprRef(10, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 6 test', () => {
  // const a = (b, c) => {
  //   d(b)
  //   d(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(3, 1), exprRef(8, 0))
  ]

  const globalRefs = new Map([
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(8, 0)),
    assignabilityRule(exprRef(3, 1), exprRef(8, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(8, 0)], exprRef(9, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2), paramRef(3)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), arrowRef([exprRef(8, 0)], exprRef(9, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 7 test', () => {
  // const a = (b, c) => {
  //   d(b)(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    equalityRule(exprRef(7, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(3, 1), exprRef(8, 0))
  ]

  const globalRefs = new Map([
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    assignabilityRule(exprRef(3, 1), exprRef(8, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(6, 0)], arrowRef([exprRef(8, 0)], exprRef(9, 0)))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2), paramRef(3)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), arrowRef([exprRef(6, 0)], arrowRef([exprRef(8, 0)], exprRef(9, 0)))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 8 test', () => {
  // const a = (b) => {
  //   c(b)
  //   d(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(8, 0))
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    assignabilityRule(exprRef(7, 0), exprRef(101, 0)),
    assignabilityRule(exprRef(100, 0), exprRef(6, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([exprRef(6, 0)], exprRef(7, 0))],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(9, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), arrowRef([exprRef(6, 0)], exprRef(7, 0))],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(9, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 9 test', () => {
  // const a = (b) => {
  //   d(c)
  //   c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(6, 0)),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(8, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(8, 0)),
    assignabilityRule(exprRef(9, 0), exprRef(101, 0)),
    assignabilityRule(exprRef(100, 0), exprRef(8, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([exprRef(8, 0)], exprRef(9, 0))],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(7, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), arrowRef([exprRef(8, 0)], exprRef(9, 0))],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(7, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 10 test', () => {
  // const a = (b) => {
  //   c(b)
  //   c(b, b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(5, 0)], exprRef(6, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(5, 0)),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(7, 0), exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(7, 0)),
    assignabilityRule(exprRef(2, 1), exprRef(8, 0)),
  ]
  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
  ])

  assertThrows(() => unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() }), 'Arrow cardinality error')
})

Deno.test('Case 11 test', () => {
  // const a = (b, c) => {
  //   d(d(b, c), c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(6, 0), exprRef(7, 0)], exprRef(8, 0))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(9, 0), exprRef(10, 0)], exprRef(11, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(9, 0)),
    assignabilityRule(exprRef(3, 1), exprRef(10, 0)),
    assignabilityRule(exprRef(11, 0), exprRef(6, 0)),
    assignabilityRule(exprRef(3, 1), exprRef(7, 0)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(9, 0)),
    assignabilityRule(exprRef(11, 0), exprRef(9, 0)),
    assignabilityRule(exprRef(3, 1), exprRef(10, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(9, 0), exprRef(10, 0)], exprRef(11, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2), paramRef(3)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), arrowRef([exprRef(9, 0), exprRef(10, 0)], exprRef(11, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 12 test', () => {
  // const a = (b) => {
  //   c(c, b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(5, 0), exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(5, 0)),
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    assignabilityRule(exprRef(7, 0), exprRef(102, 0)),
    assignabilityRule(exprRef(100, 0), arrowRef([exprRef(100, 0), exprRef(101, 0)], exprRef(102, 0))),
    assignabilityRule(exprRef(101, 0), exprRef(6, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([arrowRef([exprRef(100, 0), exprRef(101, 0)], exprRef(102, 0)), exprRef(6, 0)], exprRef(7, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 0), exprRef(101, 0)], exprRef(102, 0)), exprRef(6, 0)], exprRef(7, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 13 test', () => {
  // const a = (b) => {
  //   c(b)
  //   d(c)
  //   d(e)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(20))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(8, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(10, 0)], exprRef(11, 0))),
    assignabilityRule(exprRef(5, 0), exprRef(8, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    assignabilityRule(exprRef(5, 0), arrowRef([exprRef(100, 0)], exprRef(101, 0))),
    assignabilityRule(exprRef(7, 0), exprRef(101, 0)),
    assignabilityRule(exprRef(100, 0), exprRef(6, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([exprRef(6, 0)], exprRef(7, 0))],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(11, 0))],
    ['e', exprRef(5, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), arrowRef([exprRef(6, 0)], exprRef(7, 0))],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(11, 0))],
    [refExpression('e'), exprRef(5, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 14 test', () => {
  // const a = (b) => {
  //   b(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(5, 1)], exprRef(6, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(5, 1))
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([exprRef(3, 0)], paramRef(6))], voidRef)],
    [refExpression('b'), arrowRef([exprRef(3, 0)], exprRef(6, 1))],
    [refExpression('c'), exprRef(3, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 15 test', () => {
  // const a = (b) => {
  //   d(b)(c)
  //   e(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(7, 0)),
    equalityRule(exprRef(8, 0), arrowRef([exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(9, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(11, 0)], exprRef(12, 0))),
    assignabilityRule(exprRef(4, 0), exprRef(11, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(7, 0)),
    assignabilityRule(exprRef(3, 0), exprRef(9, 0)),
    assignabilityRule(exprRef(100, 0), exprRef(7, 0)),
    assignabilityRule(exprRef(10, 0), exprRef(103, 0)),
    assignabilityRule(exprRef(102, 0), exprRef(9, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([exprRef(7, 0)], arrowRef([exprRef(9, 0)], exprRef(10, 0)))],
    ['e', arrowRef([arrowRef([exprRef(100, 0)], arrowRef([exprRef(102, 0)], exprRef(103, 0)))], exprRef(12, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], voidRef)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([exprRef(7, 0)], arrowRef([exprRef(9, 0)], exprRef(10, 0)))],
    [refExpression('e'), arrowRef([arrowRef([exprRef(100, 0)], arrowRef([exprRef(102, 0)], exprRef(103, 0)))], exprRef(12, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 16 test', () => {
  // const a = (b) => {
  //   b(c)(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(6, 1)], exprRef(7, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(6, 1)),
    equalityRule(exprRef(7, 1), arrowRef([exprRef(8, 1)], exprRef(9, 1))),
    assignabilityRule(exprRef(4, 0), exprRef(8, 1)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([exprRef(3, 0)], arrowRef([exprRef(4, 0)], paramRef(9)))], voidRef)],
    [refExpression('b'), arrowRef([exprRef(3, 0)], arrowRef([exprRef(4, 0)], exprRef(9, 1)))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 17 test', () => {
  // const a = (b) => {
  //  b(c)
  //  d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(6, 1)], exprRef(7, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(6, 1)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(8, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(7, 1), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(9, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([unionRef([exprRef(3, 0), exprRef(100, 0)])], paramRef(7))], voidRef)],
    [refExpression('b'), arrowRef([unionRef([exprRef(3, 0), exprRef(100, 0)])], exprRef(7, 1))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(9, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 18 test', () => {
  // const a = (b) => {
  //  d(b)
  //  b(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(8, 1)], exprRef(9, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(8, 1)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(9, 1), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(7, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([unionRef([exprRef(3, 0), exprRef(100, 0)])], paramRef(9))], voidRef)],
    [refExpression('b'), arrowRef([unionRef([exprRef(3, 0), exprRef(100, 0)])], exprRef(9, 1))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(7, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 19 test', () => {
  // const a = () => {
  //   b(c, d)
  //   e(c)
  //   f(b)
  //   f(e)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([], resultRef(7))),
    equalityRule(exprRef(2, 0), arrowRef([exprRef(8, 0), exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(8, 0)),
    assignabilityRule(exprRef(4, 0), exprRef(9, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(11, 0)], exprRef(12, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(11, 0)),
    equalityRule(exprRef(6, 0), arrowRef([exprRef(13, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(2, 0), exprRef(13, 0)),
    equalityRule(exprRef(6, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(5, 0), exprRef(15, 0)),
  ]

  const globalRefs = new Map([
    ['b', exprRef(2, 0)],
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
    ['f', exprRef(6, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 0)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
    [refExpression('f'), exprRef(6, 0)],
  ])

  assertThrows(() => unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() }), 'Arrow cardinality error')
})

Deno.test('Case 20 test', () => {
  // const a = (b) => {
  //   c(b)
  //   b(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(5, 0)], exprRef(6, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(5, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(7, 1)], exprRef(8, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(7, 1)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(8, 1), exprRef(101, 0)),
    assignabilityRule(exprRef(105, 0), exprRef(6, 0)),
    assignabilityRule(exprRef(102, 1), intersectionRef([arrowRef([arrowRef([exprRef(104, 0)], exprRef(105, 0))], exprRef(101, 0)), exprRef(104, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([arrowRef([arrowRef([exprRef(104, 0)], exprRef(105, 0))], exprRef(101, 0))], exprRef(6, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(102)], exprRef(6, 0))], paramRef(8))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(102, 1)], exprRef(6, 0))], exprRef(8, 1))],
    [refExpression('c'), arrowRef([arrowRef([arrowRef([exprRef(104, 0)], exprRef(105, 0))], exprRef(101, 0))], exprRef(6, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 21 test', () => {
  // const a = (b) => {
  //   b(c)
  //   c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(5, 1)], exprRef(6, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(5, 1)),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(7, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 1), exprRef(103, 0)),
    assignabilityRule(exprRef(105, 0), exprRef(8, 0)),
    assignabilityRule(exprRef(100, 1), intersectionRef([arrowRef([arrowRef([exprRef(104, 0)], exprRef(105, 0))], exprRef(103, 0)), exprRef(104, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([arrowRef([arrowRef([exprRef(104, 0)], exprRef(105, 0))], exprRef(103, 0))], exprRef(8, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100)], exprRef(8, 0))], paramRef(6))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(100, 1)], exprRef(8, 0))], exprRef(6, 1))],
    [refExpression('c'), arrowRef([arrowRef([arrowRef([exprRef(104, 0)], exprRef(105, 0))], exprRef(103, 0))], exprRef(8, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 22 test', () => {
  // const a = (b) => {
  //   c(b(c))
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(5, 1)], exprRef(6, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(5, 1)),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(6, 1), exprRef(7, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 1), exprRef(7, 0)),
    assignabilityRule(exprRef(100, 1), exprRef(7, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([exprRef(7, 0)], exprRef(8, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100)], exprRef(8, 0))], paramRef(6))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(100, 1)], exprRef(8, 0))], exprRef(6, 1))],
    [refExpression('c'), arrowRef([exprRef(7, 0)], exprRef(8, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 23 test', () => {
  // const a = (b) => {
  //   b(c(b))
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(5, 0)], exprRef(6, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(5, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(7, 1)], exprRef(8, 1))),
    assignabilityRule(exprRef(6, 0), exprRef(7, 1)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(8, 1), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(6, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([unionRef([exprRef(6, 0), exprRef(100, 0)])], paramRef(8))], voidRef)],
    [refExpression('b'), arrowRef([unionRef([exprRef(6, 0), exprRef(100, 0)])], exprRef(8, 1))],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(6, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 24 test', () => {
  // const a = (b) => {
  //   b(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(5, 1)], exprRef(6, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(5, 1)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 1), exprRef(101, 1)),
    assignabilityRule(exprRef(100, 1), arrowRef([exprRef(100, 1)], exprRef(101, 1))),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100)], paramRef(101))], paramRef(6))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(100, 1)], exprRef(101, 1))], exprRef(6, 1))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 25 test', () => {
  // const a = (b) => {
  //   d(c)
  //   e(c)
  //   d(b)
  //   e(b)
  //   b(d)
  //   b(e)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(7, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(9, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(11, 0)], exprRef(12, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(11, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(13, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(13, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(15, 1)], exprRef(16, 1))),
    assignabilityRule(exprRef(4, 0), exprRef(15, 1)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(17, 1)], exprRef(18, 1))),
    assignabilityRule(exprRef(5, 0), exprRef(17, 1)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(100, 0), unionRef([arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0)), arrowRef([arrowRef([exprRef(102, 0)], exprRef(103, 0))], exprRef(14, 0))])),
    assignabilityRule(exprRef(102, 0), unionRef([arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0)), arrowRef([arrowRef([exprRef(102, 0)], exprRef(103, 0))], exprRef(14, 0))])),
    assignabilityRule(exprRef(3, 0), intersectionRef([arrowRef([exprRef(100, 0)], exprRef(101, 0)), arrowRef([exprRef(102, 0)], exprRef(103, 0))])),
    assignabilityRule(exprRef(18, 1), intersectionRef([exprRef(101, 0), exprRef(103, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0))],
    ['e', arrowRef([arrowRef([exprRef(102, 0)], exprRef(103, 0))], exprRef(14, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([unionRef([arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0)), arrowRef([arrowRef([exprRef(102, 0)], exprRef(103, 0))], exprRef(14, 0))])], paramRef(18))], voidRef)],
    [refExpression('b'), arrowRef([unionRef([arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0)), arrowRef([arrowRef([exprRef(102, 0)], exprRef(103, 0))], exprRef(14, 0))])], exprRef(18, 1))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0))],
    [refExpression('e'), arrowRef([arrowRef([exprRef(102, 0)], exprRef(103, 0))], exprRef(14, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'unionEliminationRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 26 test', () => {
  // const a = () => {
  //   b(c)
  //   d(c, e)
  //   f(b)
  //   f(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([], resultRef(7))),
    equalityRule(exprRef(2, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(8, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(10, 0), exprRef(11, 0)], exprRef(12, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(10, 0)),
    assignabilityRule(exprRef(5, 0), exprRef(11, 0)),
    equalityRule(exprRef(6, 0), arrowRef([exprRef(13, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(2, 0), exprRef(13, 0)),
    equalityRule(exprRef(6, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(4, 0), exprRef(15, 0)),
  ]

  const globalRefs = new Map([
    ['b', exprRef(2, 0)],
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
    ['f', exprRef(6, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 0)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
    [refExpression('f'), exprRef(6, 0)],
  ])

  assertThrows(() => unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() }), 'Arrow cardinality error')
})

Deno.test('Case 27 test', () => {
  // const a = (b, c, d) => {
  //   b(b, c)
  //   b(c, d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3), paramRef(4)], resultRef(5))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(6, 1), exprRef(7, 1)], exprRef(8, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 1)),
    assignabilityRule(exprRef(3, 1), exprRef(7, 1)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(9, 1), exprRef(10, 1)], exprRef(11, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(9, 1)),
    assignabilityRule(exprRef(4, 1), exprRef(10, 1)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 1)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(4, 1), exprRef(10, 1)),
    assignabilityRule(exprRef(11, 1), exprRef(102, 1)),
    assignabilityRule(exprRef(100, 1), arrowRef([exprRef(100, 1), exprRef(101, 1)], exprRef(102, 1))),
    assignabilityRule(exprRef(101, 1), exprRef(10, 1)),
    assignabilityRule(exprRef(3, 1), intersectionRef([exprRef(10, 1), arrowRef([exprRef(100, 1), exprRef(101, 1)], exprRef(102, 1))])),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100), paramRef(101)], paramRef(102)), paramRef(10)], paramRef(11)), paramRef(3), paramRef(4)], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(100, 1), exprRef(101, 1)], exprRef(102, 1)), exprRef(10, 1)], exprRef(11, 1))],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 1)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 28 test', () => {
  // const a = (b) => {
  //   d(c)
  //   b(c)
  //   d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(6, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(8, 1)], exprRef(9, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(8, 1)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(10, 0)], exprRef(11, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(10, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(3, 0), arrowRef([exprRef(100, 0)], exprRef(101, 0))),
    assignabilityRule(exprRef(9, 1), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(11, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([unionRef([exprRef(3, 0), exprRef(100, 0)])], paramRef(9))], voidRef)],
    [refExpression('b'), arrowRef([unionRef([exprRef(3, 0), exprRef(100, 0)])], exprRef(9, 1))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(11, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 29 test', () => {
  // const a = (b) => {
  //   d(c)
  //   b(e)
  //   d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(7, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(9, 1)], exprRef(10, 1))),
    assignabilityRule(exprRef(5, 0), exprRef(9, 1)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(11, 0)], exprRef(12, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(11, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(3, 0), arrowRef([exprRef(100, 0)], exprRef(101, 0))),
    assignabilityRule(exprRef(10, 1), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0))],
    ['e', exprRef(5, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([unionRef([exprRef(5, 0), exprRef(100, 0)])], paramRef(10))], voidRef)],
    [refExpression('b'), arrowRef([unionRef([exprRef(5, 0), exprRef(100, 0)])], exprRef(10, 1))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0))],
    [refExpression('e'), exprRef(5, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 30 test', () => {
  // const a = (b) => {
  //  d(b)
  //  с(e)
  //  b(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(7, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(9, 1)], exprRef(10, 1))),
    assignabilityRule(exprRef(5, 0), exprRef(9, 1)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(11, 0)], exprRef(12, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(11, 0)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(3, 0), arrowRef([exprRef(100, 0)], exprRef(101, 0))),
    assignabilityRule(exprRef(10, 1), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0))],
    ['e', exprRef(5, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([unionRef([exprRef(5, 0), exprRef(100, 0)])], paramRef(10))], voidRef)],
    [refExpression('b'), arrowRef([unionRef([exprRef(5, 0), exprRef(100, 0)])], exprRef(10, 1))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0))],
    [refExpression('e'), exprRef(5, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 31 test', () => {
  // const a = (b) => {
  //   const d = b(c)
  //
  //   e(d)
  //   d(f)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(7))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(8, 1)], exprRef(9, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(8, 1)),
    equalityRule(exprRef(4, 1), exprRef(9, 1)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(10, 0)], exprRef(11, 0))),
    assignabilityRule(exprRef(4, 1), exprRef(10, 0)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(12, 1)], exprRef(13, 1))),
    assignabilityRule(exprRef(6, 0), exprRef(12, 1)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['e', exprRef(5, 0)],
    ['f', exprRef(6, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 1)],
    [refExpression('e'), exprRef(5, 0)],
    [refExpression('f'), exprRef(6, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(13, 1), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['e', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(11, 0))],
    ['f', exprRef(6, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([exprRef(3, 0)], arrowRef([unionRef([exprRef(6, 0), exprRef(100, 0)])], paramRef(13)))], voidRef)],
    [refExpression('b'), arrowRef([exprRef(3, 0)], arrowRef([unionRef([exprRef(6, 0), exprRef(100, 0)])], exprRef(13, 1)))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([unionRef([exprRef(6, 0), exprRef(100, 0)])], exprRef(13, 1))],
    [refExpression('e'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(11, 0))],
    [refExpression('f'), exprRef(6, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 32 test', () => {
  // const a = (b) => {
  //   const d = b(c)
  //
  //   d(e(d))
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(7, 1)], exprRef(8, 1))),
    assignabilityRule(exprRef(3, 0), exprRef(7, 1)),
    equalityRule(exprRef(4, 1), exprRef(8, 1)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(4, 1), exprRef(9, 0)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(10, 0), exprRef(11, 1)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(12, 1), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([unionRef([exprRef(10, 0), exprRef(100, 0)])], exprRef(12, 1))],
    ['e', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(10, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([exprRef(3, 0)], arrowRef([unionRef([exprRef(10, 0), exprRef(100, 0)])], paramRef(12)))], voidRef)],
    [refExpression('b'), arrowRef([exprRef(3, 0)], arrowRef([unionRef([exprRef(10, 0), exprRef(100, 0)])], exprRef(12, 1)))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([unionRef([exprRef(10, 0), exprRef(100, 0)])], exprRef(12, 1))],
    [refExpression('e'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(10, 0))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 33 test', () => {
  // const a = (b) => {
  //   d(b)(c)
  //   b(e)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(7, 0)),
    equalityRule(exprRef(8, 0), arrowRef([exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(9, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(5, 0), exprRef(11, 1)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(3, 0), exprRef(9, 0)),
    assignabilityRule(exprRef(12, 1), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], arrowRef([exprRef(9, 0)], exprRef(10, 0)))],
    ['e', exprRef(5, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([unionRef([exprRef(5, 0), exprRef(100, 0)])], paramRef(12))], voidRef)],
    [refExpression('b'), arrowRef([unionRef([exprRef(5, 0), exprRef(100, 0)])], exprRef(12, 1))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], arrowRef([exprRef(9, 0)], exprRef(10, 0)))],
    [refExpression('e'), exprRef(5, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 34 test', () => {
  // const a = (b) => {
  //   d(b)(c)
  //   b(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(6, 0)], exprRef(7, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 0)),
    equalityRule(exprRef(7, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(8, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(10, 1)], exprRef(11, 1))),
    assignabilityRule(exprRef(4, 0), exprRef(10, 1)),
  ]

  const globalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(3, 0), exprRef(8, 0)),
    assignabilityRule(exprRef(11, 1), exprRef(101, 0)),
    assignabilityRule(exprRef(109, 0), exprRef(9, 0)),
    assignabilityRule(exprRef(102, 1), intersectionRef([arrowRef([arrowRef([exprRef(106, 0)], arrowRef([exprRef(108, 0)], exprRef(109, 0)))], exprRef(101, 0)), exprRef(106, 0)])),
    assignabilityRule(exprRef(104, 1), intersectionRef([exprRef(8, 0), exprRef(108, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['c', exprRef(3, 0)],
    ['d', arrowRef([arrowRef([arrowRef([exprRef(106, 0)], arrowRef([exprRef(108, 0)], exprRef(109, 0)))], exprRef(101, 0))], arrowRef([exprRef(8, 0)], exprRef(9, 0)))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(104)], exprRef(9, 0)))], paramRef(11))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(104, 1)], exprRef(9, 0)))], exprRef(11, 1))],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), arrowRef([arrowRef([arrowRef([exprRef(106, 0)], arrowRef([exprRef(108, 0)], exprRef(109, 0)))], exprRef(101, 0))], arrowRef([exprRef(8, 0)], exprRef(9, 0)))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 35 test', () => {
  // const a = (b) => {
  //   b(b)(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(3))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(4, 1)], exprRef(5, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(4, 1)),
    equalityRule(exprRef(5, 1), arrowRef([exprRef(6, 1)], exprRef(7, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(6, 1)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(100, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(104, 1)], exprRef(105, 1)))),
    assignabilityRule(exprRef(102, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(104, 1)], exprRef(105, 1)))),
    assignabilityRule(exprRef(104, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(106, 1)], exprRef(107, 1)))),
    assignabilityRule(exprRef(106, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(106, 1)], exprRef(107, 1)))),
    assignabilityRule(exprRef(7, 1), intersectionRef([exprRef(105, 1), exprRef(107, 1)])),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(104)], paramRef(105)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(106)], paramRef(107)))], paramRef(7)))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(104, 1)], exprRef(105, 1)))], arrowRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(106, 1)], exprRef(107, 1)))], exprRef(7, 1)))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 36 test', () => {
  // const a = (b) => {
  //   b(b(b))
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(3))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(4, 1)], exprRef(5, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(4, 1)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(6, 1)], exprRef(7, 1))),
    assignabilityRule(exprRef(5, 1), exprRef(6, 1)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(100, 1), arrowRef([exprRef(100, 1)], exprRef(101, 1))),
    assignabilityRule(exprRef(7, 1), intersectionRef([arrowRef([exprRef(100, 1)], exprRef(101, 1)), exprRef(101, 1)])),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100)], paramRef(101))], paramRef(7))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(100, 1)], exprRef(101, 1))], exprRef(7, 1))],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 37 test', () => {
  // const a = (b, c) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   d(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([exprRef(7, 1)], exprRef(8, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(7, 1)),
    equalityRule(exprRef(8, 1), arrowRef([exprRef(9, 1)], exprRef(10, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(9, 1)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(11, 1)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(13, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(5, 0), exprRef(13, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(3, 1), exprRef(15, 0)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(5, 0), arrowRef([arrowRef([exprRef(116, 0)], arrowRef([exprRef(120, 0)], exprRef(121, 0)))], arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(122, 0)], exprRef(123, 0)))], exprRef(115, 0)))),
    assignabilityRule(exprRef(104, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(121, 0)))),
    assignabilityRule(exprRef(112, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(123, 0)))),
    assignabilityRule(exprRef(100, 1), intersectionRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(121, 0))), exprRef(116, 0)])),
    assignabilityRule(exprRef(102, 1), intersectionRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(121, 0))), exprRef(118, 0)])),
    assignabilityRule(exprRef(10, 1), intersectionRef([exprRef(121, 0), exprRef(123, 0), exprRef(113, 1), exprRef(115, 0)])),
    assignabilityRule(exprRef(108, 1), intersectionRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(123, 0))), exprRef(120, 0)])),
    assignabilityRule(exprRef(110, 1), intersectionRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(123, 0))), exprRef(122, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([arrowRef([arrowRef([exprRef(116, 0)], arrowRef([exprRef(120, 0)], exprRef(121, 0)))], arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(122, 0)], exprRef(123, 0)))], exprRef(115, 0)))], exprRef(16, 0))],
    ['e', exprRef(5, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(104)], arrowRef([paramRef(112)], paramRef(113)))], paramRef(12)), arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(108)], exprRef(121, 0)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(110)], exprRef(123, 0)))], paramRef(10)))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(104, 1)], arrowRef([exprRef(112, 1)], exprRef(113, 1)))], exprRef(12, 1))],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(121, 0)))], arrowRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(123, 0)))], exprRef(10, 1)))],
    [refExpression('d'), arrowRef([arrowRef([arrowRef([exprRef(116, 0)], arrowRef([exprRef(120, 0)], exprRef(121, 0)))], arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(122, 0)], exprRef(123, 0)))], exprRef(115, 0)))], exprRef(16, 0))],
    [refExpression('e'), exprRef(5, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 38 test', () => {
  // const a = (b, c) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([exprRef(7, 1)], exprRef(8, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(7, 1)),
    equalityRule(exprRef(8, 1), arrowRef([exprRef(9, 1)], exprRef(10, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(9, 1)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(11, 1)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(13, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(5, 0), exprRef(13, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(15, 0)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(5, 0), arrowRef([arrowRef([exprRef(114, 0)], arrowRef([exprRef(116, 0)], exprRef(117, 0)))], exprRef(107, 0))),
    assignabilityRule(exprRef(100, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1)))),
    assignabilityRule(exprRef(102, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1)))),
    assignabilityRule(exprRef(12, 1), exprRef(107, 0)),
    assignabilityRule(exprRef(108, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(111, 1)))),
    assignabilityRule(exprRef(110, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(111, 1)))),
    assignabilityRule(exprRef(104, 1), intersectionRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1))), exprRef(114, 0)])),
    assignabilityRule(exprRef(10, 1), intersectionRef([exprRef(109, 1), exprRef(111, 1), exprRef(117, 0)])),
    assignabilityRule(exprRef(112, 1), intersectionRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(111, 1))), exprRef(116, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([arrowRef([arrowRef([exprRef(114, 0)], arrowRef([exprRef(116, 0)], exprRef(117, 0)))], exprRef(107, 0))], exprRef(16, 0))],
    ['e', exprRef(5, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(104)], arrowRef([paramRef(112)], exprRef(117, 0)))], paramRef(12)), arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(108)], paramRef(109)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(110)], paramRef(111)))], paramRef(10)))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(104, 1)], arrowRef([exprRef(112, 1)], exprRef(117, 0)))], exprRef(12, 1))],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1)))], arrowRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(111, 1)))], exprRef(10, 1)))],
    [refExpression('d'), arrowRef([arrowRef([arrowRef([exprRef(114, 0)], arrowRef([exprRef(116, 0)], exprRef(117, 0)))], exprRef(107, 0))], exprRef(16, 0))],
    [refExpression('e'), exprRef(5, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 39 test', () => {
  // const a = (b, c) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   c(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([exprRef(7, 1)], exprRef(8, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(7, 1)),
    equalityRule(exprRef(8, 1), arrowRef([exprRef(9, 1)], exprRef(10, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(9, 1)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(11, 1)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(13, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(5, 0), exprRef(13, 0)),
    equalityRule(exprRef(3, 1), arrowRef([exprRef(15, 1)], exprRef(16, 1))),
    assignabilityRule(exprRef(4, 0), exprRef(15, 1)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(5, 0), exprRef(13, 0)),
    assignabilityRule(exprRef(102, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(106, 1)], exprRef(113, 0)))),
    assignabilityRule(exprRef(104, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(106, 1)], exprRef(113, 0)))),
    assignabilityRule(exprRef(108, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1)))),
    assignabilityRule(exprRef(110, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1)))),
    assignabilityRule(exprRef(100, 1), intersectionRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(106, 1)], exprRef(113, 0))), exprRef(13, 0)])),
    assignabilityRule(exprRef(10, 1), intersectionRef([exprRef(113, 0), exprRef(109, 1), exprRef(111, 1)])),
    assignabilityRule(exprRef(106, 1), intersectionRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1))), exprRef(112, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(13, 0)], arrowRef([exprRef(112, 0)], exprRef(113, 0)))],
    ['e', exprRef(5, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(104)], arrowRef([paramRef(110)], paramRef(111)))], paramRef(12)), arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(106)], exprRef(113, 0)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(108)], paramRef(109)))], paramRef(10)))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(104, 1)], arrowRef([exprRef(110, 1)], exprRef(111, 1)))], exprRef(12, 1))],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(106, 1)], exprRef(113, 0)))], arrowRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1)))], exprRef(10, 1)))],
    [refExpression('d'), arrowRef([exprRef(13, 0)], arrowRef([exprRef(112, 0)], exprRef(113, 0)))],
    [refExpression('e'), exprRef(5, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 40 test', () => {
  // const a = () => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   c(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([], resultRef(6))),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(7, 0)], exprRef(8, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(7, 0)),
    equalityRule(exprRef(8, 0), arrowRef([exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(9, 0)),
    equalityRule(exprRef(2, 0), arrowRef([exprRef(11, 0)], exprRef(12, 0))),
    assignabilityRule(exprRef(3, 0), exprRef(11, 0)),
    equalityRule(exprRef(4, 0), arrowRef([exprRef(13, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(5, 0), exprRef(13, 0)),
    equalityRule(exprRef(3, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(4, 0), exprRef(15, 0)),
  ]

  const globalRefs = new Map([
    ['b', exprRef(2, 0)],
    ['c', exprRef(3, 0)],
    ['d', exprRef(4, 0)],
    ['e', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 0)],
    [refExpression('c'), exprRef(3, 0)],
    [refExpression('d'), exprRef(4, 0)],
    [refExpression('e'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(5, 0), exprRef(13, 0)),
    assignabilityRule(exprRef(102, 0), arrowRef([exprRef(100, 0)], arrowRef([exprRef(106, 0)], exprRef(107, 0)))),
    assignabilityRule(exprRef(104, 0), arrowRef([exprRef(100, 0)], arrowRef([exprRef(106, 0)], exprRef(107, 0)))),
    assignabilityRule(exprRef(14, 0), arrowRef([exprRef(106, 0)], exprRef(107, 0))),
    assignabilityRule(exprRef(106, 0), arrowRef([exprRef(102, 0)], arrowRef([exprRef(108, 0)], exprRef(109, 0)))),
    assignabilityRule(exprRef(108, 0), arrowRef([exprRef(102, 0)], arrowRef([exprRef(108, 0)], exprRef(109, 0)))),
    assignabilityRule(exprRef(110, 0), arrowRef([exprRef(102, 0)], arrowRef([exprRef(108, 0)], exprRef(109, 0)))),
    assignabilityRule(exprRef(100, 0), intersectionRef([arrowRef([exprRef(100, 0)], arrowRef([exprRef(106, 0)], exprRef(107, 0))), exprRef(13, 0)])),
    assignabilityRule(exprRef(10, 0), intersectionRef([exprRef(107, 0), exprRef(109, 0), exprRef(111, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['b', arrowRef([arrowRef([exprRef(104, 0)], arrowRef([exprRef(110, 0)], exprRef(111, 0)))], exprRef(12, 0))],
    ['c', arrowRef([arrowRef([exprRef(100, 0)], arrowRef([exprRef(106, 0)], exprRef(107, 0)))], arrowRef([arrowRef([exprRef(102, 0)], arrowRef([exprRef(108, 0)], exprRef(109, 0)))], exprRef(10, 0)))],
    ['d', arrowRef([exprRef(13, 0)], exprRef(14, 0))],
    ['e', exprRef(5, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(104, 0)], arrowRef([exprRef(110, 0)], exprRef(111, 0)))], exprRef(12, 0))],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 0)], arrowRef([exprRef(106, 0)], exprRef(107, 0)))], arrowRef([arrowRef([exprRef(102, 0)], arrowRef([exprRef(108, 0)], exprRef(109, 0)))], exprRef(10, 0)))],
    [refExpression('d'), arrowRef([exprRef(13, 0)], exprRef(14, 0))],
    [refExpression('e'), exprRef(5, 0)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 41 test', () => {
  // const a = (b) => (c) => {
  //   d(c, b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(7))),
    subtypeRule(exprRef(3, 1), resultRef(6)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(8, 0), exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(4, 2), exprRef(8, 0)),
    assignabilityRule(exprRef(2, 1), exprRef(9, 0))
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(4, 2), exprRef(8, 0)),
    assignabilityRule(exprRef(2, 1), exprRef(9, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(8, 0), exprRef(9, 0)], exprRef(10, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([paramRef(4)], voidRef))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), arrowRef([paramRef(4)], voidRef)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), arrowRef([exprRef(8, 0), exprRef(9, 0)], exprRef(10, 0))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 42 test', () => {
  // const a = (b) => (c) => {
  //   d(b)
  //   d(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(7))),
    subtypeRule(exprRef(3, 1), resultRef(6)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(8, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(10, 0)], exprRef(11, 0))),
    assignabilityRule(exprRef(4, 2), exprRef(10, 0))
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(10, 0)),
    assignabilityRule(exprRef(4, 2), exprRef(10, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(10, 0)], exprRef(11, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([paramRef(4)], voidRef))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), arrowRef([paramRef(4)], voidRef)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), arrowRef([exprRef(10, 0)], exprRef(11, 0))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 43 test', () => {
  // const a = (b) => (c) => {
  //   d(c)
  //   d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(7))),
    subtypeRule(exprRef(3, 1), resultRef(6)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(4, 2), exprRef(8, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(10, 0)], exprRef(11, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(10, 0))
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(4, 2), exprRef(10, 0)),
    assignabilityRule(exprRef(2, 1), exprRef(10, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(10, 0)], exprRef(11, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([paramRef(4)], voidRef))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), arrowRef([paramRef(4)], voidRef)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), arrowRef([exprRef(10, 0)], exprRef(11, 0))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 44 test', () => {
  // const a = (b) => (c) => {
  //   d(b)(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(7))),
    subtypeRule(exprRef(3, 1), resultRef(6)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(8, 0)),
    equalityRule(exprRef(9, 0), arrowRef([exprRef(10, 0)], exprRef(11, 0))),
    assignabilityRule(exprRef(4, 2), exprRef(10, 0))
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(8, 0)),
    assignabilityRule(exprRef(4, 2), exprRef(10, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(8, 0)], arrowRef([exprRef(10, 0)], exprRef(11, 0)))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([paramRef(4)], voidRef))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), arrowRef([paramRef(4)], voidRef)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), arrowRef([exprRef(8, 0)], arrowRef([exprRef(10, 0)], exprRef(11, 0)))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 45 test', () => {
  // const a = (b) => (c) => {
  //   d(c)(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(7))),
    subtypeRule(exprRef(3, 1), resultRef(6)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(8, 0)], exprRef(9, 0))),
    assignabilityRule(exprRef(4, 2), exprRef(8, 0)),
    equalityRule(exprRef(9, 0), arrowRef([exprRef(10, 0)], exprRef(11, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(10, 0))
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(4, 2), exprRef(8, 0)),
    assignabilityRule(exprRef(2, 1), exprRef(10, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(8, 0)], arrowRef([exprRef(10, 0)], exprRef(11, 0)))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([paramRef(4)], voidRef))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), arrowRef([paramRef(4)], voidRef)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), arrowRef([exprRef(8, 0)], arrowRef([exprRef(10, 0)], exprRef(11, 0)))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 46 test', () => {
  // const a = (b, c) => {
  //   d(d(b, c), c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(7))),
    subtypeRule(exprRef(3, 1), resultRef(6)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(8, 0), exprRef(9, 0)], exprRef(10, 0))),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(11, 0), exprRef(12, 0)], exprRef(13, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(11, 0)),
    assignabilityRule(exprRef(4, 2), exprRef(12, 0)),
    assignabilityRule(exprRef(13, 0), exprRef(8, 0)),
    assignabilityRule(exprRef(4, 2), exprRef(9, 0)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(2, 1), exprRef(11, 0)),
    assignabilityRule(exprRef(13, 0), exprRef(11, 0)),
    assignabilityRule(exprRef(4, 2), exprRef(12, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(11, 0), exprRef(12, 0)], exprRef(13, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([paramRef(4)], voidRef))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), arrowRef([paramRef(4)], voidRef)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), arrowRef([exprRef(11, 0), exprRef(12, 0)], exprRef(13, 0))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 47 test', () => {
  // const a = (b) => (c, d) => {
  //   b(b, c)
  //   b(c, d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4), paramRef(5)], resultRef(7))),
    subtypeRule(exprRef(3, 1), resultRef(6)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(8, 1), exprRef(9, 1)], exprRef(10, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(8, 1)),
    assignabilityRule(exprRef(4, 2), exprRef(9, 1)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(11, 1), exprRef(12, 1)], exprRef(13, 1))),
    assignabilityRule(exprRef(4, 2), exprRef(11, 1)),
    assignabilityRule(exprRef(5, 2), exprRef(12, 1)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 2)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(5, 2), exprRef(12, 1)),
    assignabilityRule(exprRef(13, 1), exprRef(102, 1)),
    assignabilityRule(exprRef(100, 1), arrowRef([exprRef(100, 1), exprRef(101, 1)], exprRef(102, 1))),
    assignabilityRule(exprRef(101, 1), exprRef(12, 1)),
    assignabilityRule(exprRef(4, 2), intersectionRef([exprRef(12, 1), arrowRef([exprRef(100, 1), exprRef(101, 1)], exprRef(102, 1))])),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100), paramRef(101)], paramRef(102)), paramRef(12)], paramRef(13))], arrowRef([paramRef(4), paramRef(5)], voidRef))],
    [refExpression('b'), arrowRef([arrowRef([exprRef(100, 1), exprRef(101, 1)], exprRef(102, 1)), exprRef(12, 1)], exprRef(13, 1))],
    [refExpression('$2'), arrowRef([paramRef(4), paramRef(5)], voidRef)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 2)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 48 test', () => {
  // const a = (b) => (c, d) => {
  //   c(b, c)
  //   c(d, b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4), paramRef(5)], resultRef(7))),
    subtypeRule(exprRef(3, 1), resultRef(6)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(8, 2), exprRef(9, 2)], exprRef(10, 2))),
    assignabilityRule(exprRef(2, 1), exprRef(8, 2)),
    assignabilityRule(exprRef(4, 2), exprRef(9, 2)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(11, 2), exprRef(12, 2)], exprRef(13, 2))),
    assignabilityRule(exprRef(5, 2), exprRef(11, 2)),
    assignabilityRule(exprRef(2, 1), exprRef(12, 2)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 2)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(5, 2), arrowRef([exprRef(103, 1), exprRef(104, 1)], exprRef(105, 1))),
    assignabilityRule(exprRef(13, 2), exprRef(105, 1)),
    assignabilityRule(exprRef(100, 2), intersectionRef([arrowRef([exprRef(103, 1), exprRef(104, 1)], exprRef(105, 1)), exprRef(103, 1)])),
    assignabilityRule(exprRef(101, 2), intersectionRef([arrowRef([exprRef(100, 2), exprRef(101, 2)], exprRef(105, 1)), exprRef(104, 1)])),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([paramRef(103), paramRef(104)], paramRef(105))], arrowRef([arrowRef([arrowRef([exprRef(103, 1), exprRef(104, 1)], exprRef(105, 1)), arrowRef([paramRef(100), paramRef(101)], exprRef(105, 1))], paramRef(13)), paramRef(5)], voidRef))],
    [refExpression('b'), arrowRef([exprRef(103, 1), exprRef(104, 1)], exprRef(105, 1))],
    [refExpression('$2'), arrowRef([arrowRef([arrowRef([exprRef(103, 1), exprRef(104, 1)], exprRef(105, 1)), arrowRef([paramRef(100), paramRef(101)], exprRef(105, 1))], paramRef(13)), paramRef(5)], voidRef)],
    [refExpression('c'), arrowRef([arrowRef([exprRef(103, 1), exprRef(104, 1)], exprRef(105, 1)), arrowRef([exprRef(100, 2), exprRef(101, 2)], exprRef(105, 1))], exprRef(13, 2))],
    [refExpression('d'), exprRef(5, 2)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 49 test', () => {
  // const a = (b) => (c) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   d(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(7))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(8))),
    subtypeRule(exprRef(3, 1), resultRef(7)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(9, 2)], exprRef(10, 2))),
    assignabilityRule(exprRef(4, 2), exprRef(9, 2)),
    equalityRule(exprRef(10, 2), arrowRef([exprRef(11, 2)], exprRef(12, 2))),
    assignabilityRule(exprRef(4, 2), exprRef(11, 2)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(13, 1)], exprRef(14, 1))),
    assignabilityRule(exprRef(4, 2), exprRef(13, 1)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(6, 0), exprRef(15, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(17, 0)], exprRef(18, 0))),
    assignabilityRule(exprRef(4, 2), exprRef(17, 0)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
    ['e', exprRef(6, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
    [refExpression('e'), exprRef(6, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 0), arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(126, 0)], exprRef(127, 0)))], arrowRef([arrowRef([exprRef(122, 0)], arrowRef([exprRef(130, 0)], exprRef(131, 0)))], exprRef(115, 0)))),
    assignabilityRule(exprRef(100, 2), intersectionRef([arrowRef([exprRef(100, 2)], arrowRef([exprRef(108, 2)], exprRef(127, 0))), exprRef(116, 1), exprRef(118, 0)])),
    assignabilityRule(exprRef(102, 2), intersectionRef([arrowRef([exprRef(100, 2)], arrowRef([exprRef(108, 2)], exprRef(127, 0))), exprRef(120, 1), exprRef(122, 0)])),
    assignabilityRule(exprRef(12, 2), intersectionRef([exprRef(127, 0), exprRef(131, 0), exprRef(113, 1), exprRef(115, 0)])),
    assignabilityRule(exprRef(108, 2), intersectionRef([arrowRef([exprRef(102, 2)], arrowRef([exprRef(110, 2)], exprRef(131, 0))), exprRef(124, 1), exprRef(126, 0)])),
    assignabilityRule(exprRef(110, 2), intersectionRef([arrowRef([exprRef(102, 2)], arrowRef([exprRef(110, 2)], exprRef(131, 0))), exprRef(128, 1), exprRef(130, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(126, 0)], exprRef(127, 0)))], arrowRef([arrowRef([exprRef(122, 0)], arrowRef([exprRef(130, 0)], exprRef(131, 0)))], exprRef(115, 0)))], exprRef(18, 0))],
    ['e', exprRef(6, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([arrowRef([paramRef(116)], arrowRef([paramRef(124)], exprRef(127, 0)))], arrowRef([arrowRef([paramRef(120)], arrowRef([paramRef(128)], exprRef(131, 0)))], paramRef(113)))], paramRef(14))], arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(108)], exprRef(127, 0)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(110)], exprRef(131, 0)))], paramRef(12)))], voidRef))],
    [refExpression('b'), arrowRef([arrowRef([arrowRef([exprRef(116, 1)], arrowRef([exprRef(124, 1)], exprRef(127, 0)))], arrowRef([arrowRef([exprRef(120, 1)], arrowRef([exprRef(128, 1)], exprRef(131, 0)))], exprRef(113, 1)))], exprRef(14, 1))],
    [refExpression('$2'), arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(108)], exprRef(127, 0)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(110)], exprRef(131, 0)))], paramRef(12)))], voidRef)],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 2)], arrowRef([exprRef(108, 2)], exprRef(127, 0)))], arrowRef([arrowRef([exprRef(102, 2)], arrowRef([exprRef(110, 2)], exprRef(131, 0)))], exprRef(12, 2)))],
    [refExpression('d'), arrowRef([arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(126, 0)], exprRef(127, 0)))], arrowRef([arrowRef([exprRef(122, 0)], arrowRef([exprRef(130, 0)], exprRef(131, 0)))], exprRef(115, 0)))], exprRef(18, 0))],
    [refExpression('e'), exprRef(6, 0)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 50 test', () => {
  // const a = (с) => (b) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   d(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(7))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(8))),
    subtypeRule(exprRef(3, 1), resultRef(7)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(9, 1)], exprRef(10, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(9, 1)),
    equalityRule(exprRef(10, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(11, 1)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(13, 2)], exprRef(14, 2))),
    assignabilityRule(exprRef(2, 1), exprRef(13, 2)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(6, 0), exprRef(15, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(17, 0)], exprRef(18, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(17, 0)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
    ['e', exprRef(6, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('c'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('b'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
    [refExpression('e'), exprRef(6, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 0), arrowRef([arrowRef([exprRef(116, 0)], arrowRef([exprRef(120, 0)], exprRef(121, 0)))], arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(122, 0)], exprRef(123, 0)))], exprRef(115, 0)))),
    assignabilityRule(exprRef(104, 2), arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(121, 0)))),
    assignabilityRule(exprRef(112, 2), arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(123, 0)))),
    assignabilityRule(exprRef(100, 1), intersectionRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(121, 0))), exprRef(116, 0)])),
    assignabilityRule(exprRef(102, 1), intersectionRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(121, 0))), exprRef(118, 0)])),
    assignabilityRule(exprRef(12, 1), intersectionRef([exprRef(121, 0), exprRef(123, 0), exprRef(115, 0)])),
    assignabilityRule(exprRef(108, 1), intersectionRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(123, 0))), exprRef(120, 0)])),
    assignabilityRule(exprRef(110, 1), intersectionRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(123, 0))), exprRef(122, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([arrowRef([arrowRef([exprRef(116, 0)], arrowRef([exprRef(120, 0)], exprRef(121, 0)))], arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(122, 0)], exprRef(123, 0)))], exprRef(115, 0)))], exprRef(18, 0))],
    ['e', exprRef(6, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(108)], exprRef(121, 0)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(110)], exprRef(123, 0)))], paramRef(12)))], arrowRef([arrowRef([arrowRef([paramRef(104)], arrowRef([paramRef(112)], exprRef(12, 1)))], paramRef(14))], voidRef))],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(121, 0)))], arrowRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(123, 0)))], exprRef(12, 1)))],
    [refExpression('$2'), arrowRef([arrowRef([arrowRef([paramRef(104)], arrowRef([paramRef(112)], exprRef(12, 1)))], paramRef(14))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(104, 2)], arrowRef([exprRef(112, 2)], exprRef(12, 1)))], exprRef(14, 2))],
    [refExpression('d'), arrowRef([arrowRef([arrowRef([exprRef(116, 0)], arrowRef([exprRef(120, 0)], exprRef(121, 0)))], arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(122, 0)], exprRef(123, 0)))], exprRef(115, 0)))], exprRef(18, 0))],
    [refExpression('e'), exprRef(6, 0)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 51 test', () => {
  // const a = (b) => (c) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(7))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(8))),
    subtypeRule(exprRef(3, 1), resultRef(7)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(9, 2)], exprRef(10, 2))),
    assignabilityRule(exprRef(4, 2), exprRef(9, 2)),
    equalityRule(exprRef(10, 2), arrowRef([exprRef(11, 2)], exprRef(12, 2))),
    assignabilityRule(exprRef(4, 2), exprRef(11, 2)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(13, 1)], exprRef(14, 1))),
    assignabilityRule(exprRef(4, 2), exprRef(13, 1)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(6, 0), exprRef(15, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(17, 0)], exprRef(18, 0))),
    assignabilityRule(exprRef(2, 1), exprRef(17, 0)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
    ['e', exprRef(6, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
    [refExpression('e'), exprRef(6, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 0), arrowRef([arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(124, 0)], exprRef(125, 0)))], arrowRef([arrowRef([exprRef(128, 0)], arrowRef([exprRef(132, 0)], exprRef(133, 0)))], exprRef(127, 0)))], exprRef(107, 0))),
    assignabilityRule(exprRef(14, 1), exprRef(107, 0)),
    assignabilityRule(exprRef(123, 1), exprRef(125, 0)),
    assignabilityRule(exprRef(131, 1), exprRef(133, 0)),
    assignabilityRule(exprRef(100, 2), intersectionRef([arrowRef([exprRef(100, 2)], arrowRef([exprRef(108, 2)], exprRef(123, 1))), exprRef(118, 0)])),
    assignabilityRule(exprRef(102, 2), intersectionRef([arrowRef([exprRef(100, 2)], arrowRef([exprRef(108, 2)], exprRef(123, 1))), exprRef(128, 0)])),
    assignabilityRule(exprRef(12, 2), intersectionRef([exprRef(123, 1), exprRef(131, 1), exprRef(127, 0)])),
    assignabilityRule(exprRef(108, 2), intersectionRef([arrowRef([exprRef(102, 2)], arrowRef([exprRef(110, 2)], exprRef(131, 1))), exprRef(124, 0)])),
    assignabilityRule(exprRef(110, 2), intersectionRef([arrowRef([exprRef(102, 2)], arrowRef([exprRef(110, 2)], exprRef(131, 1))), exprRef(132, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([arrowRef([arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(124, 0)], exprRef(125, 0)))], arrowRef([arrowRef([exprRef(128, 0)], arrowRef([exprRef(132, 0)], exprRef(133, 0)))], exprRef(127, 0)))], exprRef(107, 0))], exprRef(18, 0))],
    ['e', exprRef(6, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(124, 0)], paramRef(123)))], arrowRef([arrowRef([exprRef(128, 0)], arrowRef([exprRef(132, 0)], paramRef(131)))], exprRef(127, 0)))], paramRef(14))], arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(108)], exprRef(123, 1)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(110)], exprRef(131, 1)))], paramRef(12)))], voidRef))],
    [refExpression('b'), arrowRef([arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(124, 0)], exprRef(123, 1)))], arrowRef([arrowRef([exprRef(128, 0)], arrowRef([exprRef(132, 0)], exprRef(131, 1)))], exprRef(127, 0)))], exprRef(14, 1))],
    [refExpression('$2'), arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(108)], exprRef(123, 1)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(110)], exprRef(131, 1)))], paramRef(12)))], voidRef)],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 2)], arrowRef([exprRef(108, 2)], exprRef(123, 1)))], arrowRef([arrowRef([exprRef(102, 2)], arrowRef([exprRef(110, 2)], exprRef(131, 1)))], exprRef(12, 2)))],
    [refExpression('d'), arrowRef([arrowRef([arrowRef([arrowRef([exprRef(118, 0)], arrowRef([exprRef(124, 0)], exprRef(125, 0)))], arrowRef([arrowRef([exprRef(128, 0)], arrowRef([exprRef(132, 0)], exprRef(133, 0)))], exprRef(127, 0)))], exprRef(107, 0))], exprRef(18, 0))],
    [refExpression('e'), exprRef(6, 0)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 52 test', () => {
  // const a = (с) => (b) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(7))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(8))),
    subtypeRule(exprRef(3, 1), resultRef(7)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(9, 1)], exprRef(10, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(9, 1)),
    equalityRule(exprRef(10, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(11, 1)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(13, 2)], exprRef(14, 2))),
    assignabilityRule(exprRef(2, 1), exprRef(13, 2)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(6, 0), exprRef(15, 0)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(17, 0)], exprRef(18, 0))),
    assignabilityRule(exprRef(4, 2), exprRef(17, 0)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
    ['e', exprRef(6, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('c'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('b'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
    [refExpression('e'), exprRef(6, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 0), arrowRef([arrowRef([exprRef(114, 0)], arrowRef([exprRef(116, 0)], exprRef(117, 0)))], exprRef(107, 0))),
    assignabilityRule(exprRef(100, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(117, 0)))),
    assignabilityRule(exprRef(102, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(117, 0)))),
    assignabilityRule(exprRef(14, 2), exprRef(107, 0)),
    assignabilityRule(exprRef(108, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(117, 0)))),
    assignabilityRule(exprRef(110, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(117, 0)))),
    assignabilityRule(exprRef(104, 2), intersectionRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(117, 0))), exprRef(114, 0)])),
    assignabilityRule(exprRef(112, 2), intersectionRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(117, 0))), exprRef(116, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([arrowRef([arrowRef([exprRef(114, 0)], arrowRef([exprRef(116, 0)], exprRef(117, 0)))], exprRef(107, 0))], exprRef(18, 0))],
    ['e', exprRef(6, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(108)], exprRef(117, 0)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(110)], exprRef(117, 0)))], exprRef(117, 0)))], arrowRef([arrowRef([arrowRef([paramRef(104)], arrowRef([paramRef(112)], exprRef(117, 0)))], paramRef(14))], voidRef))],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(108, 1)], exprRef(117, 0)))], arrowRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(110, 1)], exprRef(117, 0)))], exprRef(117, 0)))],
    [refExpression('$2'), arrowRef([arrowRef([arrowRef([paramRef(104)], arrowRef([paramRef(112)], exprRef(117, 0)))], paramRef(14))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(104, 2)], arrowRef([exprRef(112, 2)], exprRef(117, 0)))], exprRef(14, 2))],
    [refExpression('d'), arrowRef([arrowRef([arrowRef([exprRef(114, 0)], arrowRef([exprRef(116, 0)], exprRef(117, 0)))], exprRef(107, 0))], exprRef(18, 0))],
    [refExpression('e'), exprRef(6, 0)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 53 test', () => {
  // const a = (b) => (c) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   c(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(7))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(8))),
    subtypeRule(exprRef(3, 1), resultRef(7)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(9, 2)], exprRef(10, 2))),
    assignabilityRule(exprRef(4, 2), exprRef(9, 2)),
    equalityRule(exprRef(10, 2), arrowRef([exprRef(11, 2)], exprRef(12, 2))),
    assignabilityRule(exprRef(4, 2), exprRef(11, 2)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(13, 1)], exprRef(14, 1))),
    assignabilityRule(exprRef(4, 2), exprRef(13, 1)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(6, 0), exprRef(15, 0)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(17, 2)], exprRef(18, 2))),
    assignabilityRule(exprRef(5, 0), exprRef(17, 2)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
    ['e', exprRef(6, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
    [refExpression('e'), exprRef(6, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 0), exprRef(15, 0)),
    assignabilityRule(exprRef(119, 1), exprRef(115, 0)),
    assignabilityRule(exprRef(100, 2), intersectionRef([arrowRef([exprRef(100, 2)], arrowRef([exprRef(106, 2)], exprRef(115, 0))), exprRef(15, 0), exprRef(112, 1)])),
    assignabilityRule(exprRef(102, 2), intersectionRef([arrowRef([exprRef(100, 2)], arrowRef([exprRef(106, 2)], exprRef(115, 0))), exprRef(116, 1)])),
    assignabilityRule(exprRef(12, 2), intersectionRef([exprRef(115, 0), exprRef(121, 1), exprRef(111, 1)])),
    assignabilityRule(exprRef(106, 2), intersectionRef([arrowRef([exprRef(102, 2)], arrowRef([exprRef(108, 2)], exprRef(121, 1))), exprRef(114, 0), exprRef(118, 1)])),
    assignabilityRule(exprRef(108, 2), intersectionRef([arrowRef([exprRef(102, 2)], arrowRef([exprRef(108, 2)], exprRef(121, 1))), exprRef(120, 1)])),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(15, 0)], arrowRef([exprRef(114, 0)], exprRef(115, 0)))],
    ['e', exprRef(6, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([arrowRef([paramRef(112)], arrowRef([paramRef(118)], paramRef(119)))], arrowRef([arrowRef([paramRef(116)], arrowRef([paramRef(120)], paramRef(121)))], paramRef(111)))], paramRef(14))], arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(106)], exprRef(115, 0)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(108)], exprRef(121, 1)))], paramRef(12)))], voidRef))],
    [refExpression('b'), arrowRef([arrowRef([arrowRef([exprRef(112, 1)], arrowRef([exprRef(118, 1)], exprRef(119, 1)))], arrowRef([arrowRef([exprRef(116, 1)], arrowRef([exprRef(120, 1)], exprRef(121, 1)))], exprRef(111, 1)))], exprRef(14, 1))],
    [refExpression('$2'), arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(106)], exprRef(115, 0)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(108)], exprRef(121, 1)))], paramRef(12)))], voidRef)],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 2)], arrowRef([exprRef(106, 2)], exprRef(115, 0)))], arrowRef([arrowRef([exprRef(102, 2)], arrowRef([exprRef(108, 2)], exprRef(121, 1)))], exprRef(12, 2)))],
    [refExpression('d'), arrowRef([exprRef(15, 0)], arrowRef([exprRef(114, 0)], exprRef(115, 0)))],
    [refExpression('e'), exprRef(6, 0)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 54 test', () => {
  // const a = (с) => (b) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   c(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(7))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(8))),
    subtypeRule(exprRef(3, 1), resultRef(7)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(9, 1)], exprRef(10, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(9, 1)),
    equalityRule(exprRef(10, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(11, 1)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(13, 2)], exprRef(14, 2))),
    assignabilityRule(exprRef(2, 1), exprRef(13, 2)),
    equalityRule(exprRef(5, 0), arrowRef([exprRef(15, 0)], exprRef(16, 0))),
    assignabilityRule(exprRef(6, 0), exprRef(15, 0)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(17, 1)], exprRef(18, 1))),
    assignabilityRule(exprRef(5, 0), exprRef(17, 1)),
  ]

  const globalRefs = new Map([
    ['d', exprRef(5, 0)],
    ['e', exprRef(6, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('c'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('b'), exprRef(4, 2)],
    [refExpression('d'), exprRef(5, 0)],
    [refExpression('e'), exprRef(6, 0)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 0), exprRef(15, 0)),
    assignabilityRule(exprRef(102, 1), arrowRef([exprRef(100, 1)], arrowRef([exprRef(106, 1)], exprRef(113, 0)))),
    assignabilityRule(exprRef(104, 2), arrowRef([exprRef(100, 1)], arrowRef([exprRef(106, 1)], exprRef(113, 0)))),
    assignabilityRule(exprRef(108, 1), arrowRef([exprRef(102, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1)))),
    assignabilityRule(exprRef(110, 2), arrowRef([exprRef(102, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1)))),
    assignabilityRule(exprRef(100, 1), intersectionRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(106, 1)], exprRef(113, 0))), exprRef(15, 0)])),
    assignabilityRule(exprRef(12, 1), intersectionRef([exprRef(113, 0), exprRef(109, 1)])),
    assignabilityRule(exprRef(106, 1), intersectionRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1))), exprRef(112, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['d', arrowRef([exprRef(15, 0)], arrowRef([exprRef(112, 0)], exprRef(113, 0)))],
    ['e', exprRef(6, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([paramRef(100)], arrowRef([paramRef(106)], exprRef(113, 0)))], arrowRef([arrowRef([paramRef(102)], arrowRef([paramRef(108)], paramRef(109)))], paramRef(12)))], arrowRef([arrowRef([arrowRef([paramRef(104)], arrowRef([paramRef(110)], exprRef(12, 1)))], paramRef(14))], voidRef))],
    [refExpression('c'), arrowRef([arrowRef([exprRef(100, 1)], arrowRef([exprRef(106, 1)], exprRef(113, 0)))], arrowRef([arrowRef([exprRef(102, 1)], arrowRef([exprRef(108, 1)], exprRef(109, 1)))], exprRef(12, 1)))],
    [refExpression('$2'), arrowRef([arrowRef([arrowRef([paramRef(104)], arrowRef([paramRef(110)], exprRef(12, 1)))], paramRef(14))], voidRef)],
    [refExpression('b'), arrowRef([arrowRef([exprRef(104, 2)], arrowRef([exprRef(110, 2)], exprRef(12, 1)))], exprRef(14, 2))],
    [refExpression('d'), arrowRef([exprRef(15, 0)], arrowRef([exprRef(112, 0)], exprRef(113, 0)))],
    [refExpression('e'), exprRef(6, 0)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 55 test', () => {
  // const a = (b, c, d) => {
  //   b(c)
  //   b(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3), paramRef(4)], resultRef(5))),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(6, 1)], exprRef(7, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(6, 1)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(8, 1)], exprRef(9, 1))),
    assignabilityRule(exprRef(4, 1), exprRef(8, 1)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 1)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(3, 1), exprRef(8, 1)),
    assignabilityRule(exprRef(4, 1), exprRef(8, 1)),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([paramRef(8)], paramRef(9)), paramRef(3), paramRef(4)], voidRef)],
    [refExpression('b'), arrowRef([exprRef(8, 1)], exprRef(9, 1))],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 1)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 56 test', () => {
  // const a = (c, d) => (b) => {
  //   b(c)
  //   b(d)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(6))),
    equalityRule(exprRef(4, 1), arrowRef([paramRef(5)], resultRef(7))),
    subtypeRule(exprRef(4, 1), resultRef(6)),
    equalityRule(exprRef(5, 2), arrowRef([exprRef(8, 2)], exprRef(9, 2))),
    assignabilityRule(exprRef(2, 1), exprRef(8, 2)),
    equalityRule(exprRef(5, 2), arrowRef([exprRef(10, 2)], exprRef(11, 2))),
    assignabilityRule(exprRef(3, 1), exprRef(10, 2)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('c'), exprRef(2, 1)],
    [refExpression('d'), exprRef(3, 1)],
    [refExpression('$2'), exprRef(4, 1)],
    [refExpression('b'), exprRef(5, 2)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2), paramRef(3)], arrowRef([arrowRef([unionRef([exprRef(2, 1), exprRef(3, 1)])], paramRef(11))], voidRef))],
    [refExpression('c'), exprRef(2, 1)],
    [refExpression('d'), exprRef(3, 1)],
    [refExpression('$2'), arrowRef([arrowRef([unionRef([exprRef(2, 1), exprRef(3, 1)])], paramRef(11))], voidRef)],
    [refExpression('b'), arrowRef([unionRef([exprRef(2, 1), exprRef(3, 1)])], exprRef(11, 2))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 57 test', () => {
  // const a = (c, d) => (b) => (e) => {
  //   b(c)
  //   b(d)
  //   b(e)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(8))),
    equalityRule(exprRef(4, 1), arrowRef([paramRef(5)], resultRef(9))),
    subtypeRule(exprRef(4, 1), resultRef(8)),
    equalityRule(exprRef(6, 2), arrowRef([paramRef(7)], resultRef(10))),
    subtypeRule(exprRef(6, 2), resultRef(9)),
    equalityRule(exprRef(5, 2), arrowRef([exprRef(11, 2)], exprRef(12, 2))),
    assignabilityRule(exprRef(2, 1), exprRef(11, 2)),
    equalityRule(exprRef(5, 2), arrowRef([exprRef(13, 2)], exprRef(14, 2))),
    assignabilityRule(exprRef(3, 1), exprRef(13, 2)),
    equalityRule(exprRef(5, 2), arrowRef([exprRef(15, 2)], exprRef(16, 2))),
    assignabilityRule(exprRef(7, 3), exprRef(15, 2)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('c'), exprRef(2, 1)],
    [refExpression('d'), exprRef(3, 1)],
    [refExpression('$2'), exprRef(4, 1)],
    [refExpression('b'), exprRef(5, 2)],
    [refExpression('$3'), exprRef(6, 2)],
    [refExpression('e'), exprRef(7, 3)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(7, 3), unionRef([exprRef(2, 1), exprRef(3, 1)])),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2), paramRef(3)], arrowRef([arrowRef([unionRef([exprRef(2, 1), exprRef(3, 1)])], paramRef(16))], arrowRef([paramRef(7)], voidRef)))],
    [refExpression('c'), exprRef(2, 1)],
    [refExpression('d'), exprRef(3, 1)],
    [refExpression('$2'), arrowRef([arrowRef([unionRef([exprRef(2, 1), exprRef(3, 1)])], paramRef(16))], arrowRef([paramRef(7)], voidRef))],
    [refExpression('b'), arrowRef([unionRef([exprRef(2, 1), exprRef(3, 1)])], exprRef(16, 2))],
    [refExpression('$3'), arrowRef([paramRef(7)], voidRef)],
    [refExpression('e'), exprRef(7, 3)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'resultRefEliminationRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'multipleExprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 58 test', () => {
  // const a = (b) => b

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    subtypeRule(exprRef(2, 1), resultRef(4)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], exprRef(2, 1))],
    [refExpression('b'), exprRef(2, 1)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'exprToParamHavingArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 59 test', () => {
  // const a = (b) => {
  //   return () => {
  //     return b
  //   }
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3, 1), arrowRef([], resultRef(5))),
    subtypeRule(exprRef(3, 1), resultRef(4)),
    subtypeRule(exprRef(2, 1), resultRef(5)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([], exprRef(2, 1)))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), arrowRef([], exprRef(2, 1))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 60 test', () => {
  // const a = (b) => {
  //   return (c) => {
  //     return c
  //   }
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(6))),
    subtypeRule(exprRef(3, 1), resultRef(5)),
    subtypeRule(exprRef(4, 2), resultRef(6)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([paramRef(4)], exprRef(4, 2)))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), arrowRef([paramRef(4)], exprRef(4, 2))],
    [refExpression('c'), exprRef(4, 2)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 61 test', () => {
  // const a = (b) => {
  //   return (c) => {
  //     return b(c)
  //   }
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(6))),
    subtypeRule(exprRef(3, 1), resultRef(5)),
    equalityRule(exprRef(2, 1), arrowRef([exprRef(7, 1)], exprRef(8, 1))),
    assignabilityRule(exprRef(4, 2), exprRef(7, 1)),
    subtypeRule(exprRef(8, 1), resultRef(6)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(4, 2), exprRef(7, 1)),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([paramRef(7)], paramRef(8))], arrowRef([paramRef(4)], exprRef(8, 1)))],
    [refExpression('b'), arrowRef([exprRef(7, 1)], exprRef(8, 1))],
    [refExpression('$2'), arrowRef([paramRef(4)], exprRef(8, 1))],
    [refExpression('c'), exprRef(4, 2)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 62 test', () => {
  // const a = (b) => {
  //   return (c) => {
  //     return c(b)
  //   }
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(3, 1), arrowRef([paramRef(4)], resultRef(6))),
    subtypeRule(exprRef(3, 1), resultRef(5)),
    equalityRule(exprRef(4, 2), arrowRef([exprRef(7, 2)], exprRef(8, 2))),
    assignabilityRule(exprRef(2, 1), exprRef(7, 2)),
    subtypeRule(exprRef(8, 2), resultRef(6)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 2)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([arrowRef([exprRef(2, 1)], paramRef(8))], exprRef(8, 2)))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('$2'), arrowRef([arrowRef([exprRef(2, 1)], paramRef(8))], exprRef(8, 2))],
    [refExpression('c'), arrowRef([exprRef(2, 1)], exprRef(8, 2))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 63 test', () => {
  // const a = (b) => {
  //   const c = (d) => {
  //     return d
  //   }
  //
  //   return c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4, 1), arrowRef([paramRef(5)], resultRef(7))),
    subtypeRule(exprRef(5, 2), resultRef(7)),
    equalityRule(exprRef(3, 1), exprRef(4, 1)),
    equalityRule(exprRef(3, 1), arrowRef([exprRef(8, 2)], exprRef(9, 2))),
    assignabilityRule(exprRef(2, 1), exprRef(8, 2)),
    subtypeRule(exprRef(9, 2), resultRef(6)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('$2'), exprRef(4, 1)],
    [refExpression('d'), exprRef(5, 2)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], exprRef(2, 1))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), arrowRef([paramRef(5)], exprRef(5, 2))],
    [refExpression('$2'), arrowRef([paramRef(5)], exprRef(5, 2))],
    [refExpression('d'), exprRef(5, 2)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'exprToExprEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 64 test', () => {
  // const a = (b, c) => {
  //   const d = (e) => {
  //     return e
  //   }
  //
  //   d(b)
  //
  //   return d(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(7))),
    equalityRule(exprRef(5, 1), arrowRef([paramRef(6)], resultRef(8))),
    subtypeRule(exprRef(6, 2), resultRef(8)),
    equalityRule(exprRef(4, 1), exprRef(5, 1)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(9, 2)], exprRef(10, 2))),
    assignabilityRule(exprRef(2, 1), exprRef(9, 2)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(11, 2)], exprRef(12, 2))),
    assignabilityRule(exprRef(3, 1), exprRef(11, 2)),
    subtypeRule(exprRef(12, 2), resultRef(7)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 1)],
    [refExpression('$2'), exprRef(5, 1)],
    [refExpression('e'), exprRef(6, 2)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2), paramRef(3)], exprRef(3, 1))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), arrowRef([paramRef(6)], exprRef(6, 2))],
    [refExpression('$2'), arrowRef([paramRef(6)], exprRef(6, 2))],
    [refExpression('e'), exprRef(6, 2)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'exprToExprEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'exprToExprEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 65 test', () => {
  // const a = (b) => {
  //   const d = (e) => (f) => {
  //     return f(e)
  //   }
  //
  //   return d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(8))),
    equalityRule(exprRef(3, 1), exprRef(4, 1)),
    equalityRule(exprRef(4, 1), arrowRef([paramRef(5)], resultRef(9))),
    equalityRule(exprRef(6, 2), arrowRef([paramRef(7)], resultRef(10))),
    subtypeRule(exprRef(6, 2), resultRef(9)),
    equalityRule(exprRef(7, 3), arrowRef([exprRef(11, 3)], exprRef(12, 3))),
    assignabilityRule(exprRef(5, 2), exprRef(11, 3)),
    subtypeRule(exprRef(12, 3), resultRef(10)),
    equalityRule(exprRef(3, 1), arrowRef([exprRef(13, 1)], exprRef(14, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(13, 1)),
    subtypeRule(exprRef(14, 1), resultRef(8)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('d'), exprRef(3, 1)],
    [refExpression('$2'), exprRef(4, 1)],
    [refExpression('e'), exprRef(5, 2)],
    [refExpression('$3'), exprRef(6, 2)],
    [refExpression('f'), exprRef(7, 3)],
  ])

  // Result
  const resultRules: Array<never> = []

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(2)], arrowRef([arrowRef([exprRef(2, 1)], paramRef(102))], exprRef(102, 3)))],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('d'), arrowRef([paramRef(5)], arrowRef([arrowRef([exprRef(5, 2)], paramRef(12))], exprRef(12, 3)))],
    [refExpression('$2'), arrowRef([paramRef(5)], arrowRef([arrowRef([exprRef(5, 2)], paramRef(12))], exprRef(12, 3)))],
    [refExpression('e'), exprRef(5, 2)],
    [refExpression('$3'), arrowRef([arrowRef([exprRef(5, 2)], paramRef(12))], exprRef(12, 3))],
    [refExpression('f'), arrowRef([exprRef(5, 2)], exprRef(12, 3))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'arrowToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 66 test', () => {
  // const a = (b) => {
  //   const d = (e) => (f) => {
  //     return e(f)
  //   }
  //
  //   return d(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(8))),
    equalityRule(exprRef(3, 1), exprRef(4, 1)),
    equalityRule(exprRef(4, 1), arrowRef([paramRef(5)], resultRef(9))),
    equalityRule(exprRef(6, 2), arrowRef([paramRef(7)], resultRef(10))),
    subtypeRule(exprRef(6, 2), resultRef(9)),
    equalityRule(exprRef(5, 2), arrowRef([exprRef(11, 2)], exprRef(12, 2))),
    assignabilityRule(exprRef(7, 3), exprRef(11, 2)),
    subtypeRule(exprRef(12, 2), resultRef(10)),
    equalityRule(exprRef(3, 1), arrowRef([exprRef(13, 1)], exprRef(14, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(13, 1)),
    subtypeRule(exprRef(14, 1), resultRef(8)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('d'), exprRef(3, 1)],
    [refExpression('$2'), exprRef(4, 1)],
    [refExpression('e'), exprRef(5, 2)],
    [refExpression('$3'), exprRef(6, 2)],
    [refExpression('f'), exprRef(7, 3)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(7, 3), exprRef(11, 2)),
    assignabilityRule(exprRef(102, 3), exprRef(103, 1)),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([paramRef(103)], paramRef(104))], arrowRef([paramRef(102)], exprRef(104, 1)))],
    [refExpression('b'), arrowRef([exprRef(103, 1)], exprRef(104, 1))],
    [refExpression('d'), arrowRef([arrowRef([paramRef(11)], paramRef(12))], arrowRef([paramRef(7)], exprRef(12, 2)))],
    [refExpression('$2'), arrowRef([arrowRef([paramRef(11)], paramRef(12))], arrowRef([paramRef(7)], exprRef(12, 2)))],
    [refExpression('e'), arrowRef([exprRef(11, 2)], exprRef(12, 2))],
    [refExpression('$3'), arrowRef([paramRef(7)], exprRef(12, 2))],
    [refExpression('f'), exprRef(7, 3)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'arrowToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToParamAssignabilityRule',
    'paramToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 67 test', () => {
  // const a = (b, c) => {
  //   const d = (e) => (f) => {
  //     return e(f)
  //   }
  //
  //   return d(b)(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2), paramRef(3)], resultRef(9))),
    equalityRule(exprRef(4, 1), exprRef(5, 1)),
    equalityRule(exprRef(5, 1), arrowRef([paramRef(6)], resultRef(10))),
    equalityRule(exprRef(7, 2), arrowRef([paramRef(8)], resultRef(11))),
    subtypeRule(exprRef(7, 2), resultRef(10)),
    equalityRule(exprRef(6, 2), arrowRef([exprRef(12, 2)], exprRef(13, 2))),
    assignabilityRule(exprRef(8, 3), exprRef(12, 2)),
    subtypeRule(exprRef(13, 2), resultRef(11)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(14, 1)], exprRef(15, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(14, 1)),
    equalityRule(exprRef(15, 1), arrowRef([exprRef(16, 1)], exprRef(17, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(16, 1)),
    subtypeRule(exprRef(17, 1), resultRef(9)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), exprRef(4, 1)],
    [refExpression('$2'), exprRef(5, 1)],
    [refExpression('e'), exprRef(6, 2)],
    [refExpression('$3'), exprRef(7, 2)],
    [refExpression('f'), exprRef(8, 3)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(8, 3), exprRef(12, 2)),
    assignabilityRule(exprRef(102, 3), exprRef(3, 1)),
    assignabilityRule(exprRef(3, 1), exprRef(104, 1)),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([paramRef(104)], paramRef(105)), paramRef(3)], exprRef(105, 1))],
    [refExpression('b'), arrowRef([exprRef(104, 1)], exprRef(105, 1))],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('d'), arrowRef([arrowRef([paramRef(12)], paramRef(13))], arrowRef([paramRef(8)], exprRef(13, 2)))],
    [refExpression('$2'), arrowRef([arrowRef([paramRef(12)], paramRef(13))], arrowRef([paramRef(8)], exprRef(13, 2)))],
    [refExpression('e'), arrowRef([exprRef(12, 2)], exprRef(13, 2))],
    [refExpression('$3'), arrowRef([paramRef(8)], exprRef(13, 2))],
    [refExpression('f'), exprRef(8, 3)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'exprToExprEqualityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToParamAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 68 test', () => {
  // const a = (b) => {
  //   const c = (d) => (e) => {
  //     e(d)
  //     return d(e)
  //   }
  //
  //   return c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(8))),
    equalityRule(exprRef(3, 1), exprRef(4, 1)),
    equalityRule(exprRef(4, 1), arrowRef([paramRef(5)], resultRef(9))),
    equalityRule(exprRef(6, 2), arrowRef([paramRef(7)], resultRef(10))),
    subtypeRule(exprRef(6, 2), resultRef(9)),
    equalityRule(exprRef(7, 3), arrowRef([exprRef(11, 3)], exprRef(12, 3))),
    assignabilityRule(exprRef(5, 2), exprRef(11, 3)),
    equalityRule(exprRef(5, 2), arrowRef([exprRef(13, 2)], exprRef(14, 2))),
    assignabilityRule(exprRef(7, 3), exprRef(13, 2)),
    subtypeRule(exprRef(14, 2), resultRef(10)),
    equalityRule(exprRef(3, 1), arrowRef([exprRef(15, 1)], exprRef(16, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(15, 1)),
    subtypeRule(exprRef(16, 1), resultRef(8)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('$2'), exprRef(4, 1)],
    [refExpression('d'), exprRef(5, 2)],
    [refExpression('$3'), exprRef(6, 2)],
    [refExpression('e'), exprRef(7, 3)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(12, 3), exprRef(107, 2)),
    assignabilityRule(exprRef(103, 3), exprRef(115, 1)),
    assignabilityRule(exprRef(117, 2), exprRef(14, 2)),
    assignabilityRule(exprRef(119, 1), exprRef(113, 1)),
    assignabilityRule(exprRef(104, 3), intersectionRef([arrowRef([arrowRef([exprRef(116, 2)], exprRef(117, 2))], exprRef(107, 2)), exprRef(116, 2)])),
    assignabilityRule(exprRef(108, 3), intersectionRef([arrowRef([arrowRef([exprRef(118, 1)], exprRef(119, 1))], exprRef(115, 1)), exprRef(118, 1)])),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([arrowRef([paramRef(118)], paramRef(119))], paramRef(115))], paramRef(113))], arrowRef([arrowRef([arrowRef([paramRef(108)], exprRef(113, 1))], paramRef(103))], exprRef(113, 1)))],
    [refExpression('b'), arrowRef([arrowRef([arrowRef([exprRef(118, 1)], exprRef(119, 1))], exprRef(115, 1))], exprRef(113, 1))],
    [refExpression('c'), arrowRef([arrowRef([arrowRef([arrowRef([paramRef(116)], paramRef(117))], paramRef(107))], paramRef(14))], arrowRef([arrowRef([arrowRef([paramRef(104)], exprRef(14, 2))], paramRef(12))], exprRef(14, 2)))],
    [refExpression('$2'), arrowRef([arrowRef([arrowRef([arrowRef([paramRef(116)], paramRef(117))], paramRef(107))], paramRef(14))], arrowRef([arrowRef([arrowRef([paramRef(104)], exprRef(14, 2))], paramRef(12))], exprRef(14, 2)))],
    [refExpression('d'), arrowRef([arrowRef([arrowRef([exprRef(116, 2)], exprRef(117, 2))], exprRef(107, 2))], exprRef(14, 2))],
    [refExpression('$3'), arrowRef([arrowRef([arrowRef([paramRef(104)], exprRef(14, 2))], paramRef(12))], exprRef(14, 2))],
    [refExpression('e'), arrowRef([arrowRef([exprRef(104, 3)], exprRef(14, 2))], exprRef(12, 3))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'arrowToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToParamAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToParamAssignabilityRule',
    'paramToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 69 test', () => {
  // const a = (b) => {
  //   const c = (d) => (e) => {
  //     d(e)
  //     return e(d)
  //   }
  //
  //   return c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(2)], resultRef(8))),
    equalityRule(exprRef(3, 1), exprRef(4, 1)),
    equalityRule(exprRef(4, 1), arrowRef([paramRef(5)], resultRef(9))),
    equalityRule(exprRef(6, 2), arrowRef([paramRef(7)], resultRef(10))),
    subtypeRule(exprRef(6, 2), resultRef(9)),
    equalityRule(exprRef(5, 2), arrowRef([exprRef(11, 2)], exprRef(12, 2))),
    assignabilityRule(exprRef(7, 3), exprRef(11, 2)),
    equalityRule(exprRef(7, 3), arrowRef([exprRef(13, 3)], exprRef(14, 3))),
    assignabilityRule(exprRef(5, 2), exprRef(13, 3)),
    subtypeRule(exprRef(14, 3), resultRef(10)),
    equalityRule(exprRef(3, 1), arrowRef([exprRef(15, 1)], exprRef(16, 1))),
    assignabilityRule(exprRef(2, 1), exprRef(15, 1)),
    subtypeRule(exprRef(16, 1), resultRef(8)),
  ]

  const globalRefs = new Map<never, never>()

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('b'), exprRef(2, 1)],
    [refExpression('c'), exprRef(3, 1)],
    [refExpression('$2'), exprRef(4, 1)],
    [refExpression('d'), exprRef(5, 2)],
    [refExpression('$3'), exprRef(6, 2)],
    [refExpression('e'), exprRef(7, 3)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(14, 3), exprRef(105, 2)),
    assignabilityRule(exprRef(103, 3), exprRef(115, 1)),
    assignabilityRule(exprRef(117, 2), exprRef(12, 2)),
    assignabilityRule(exprRef(119, 1), exprRef(113, 1)),
    assignabilityRule(exprRef(106, 3), intersectionRef([arrowRef([arrowRef([exprRef(116, 2)], exprRef(117, 2))], exprRef(105, 2)), exprRef(116, 2)])),
    assignabilityRule(exprRef(110, 3), intersectionRef([arrowRef([arrowRef([exprRef(118, 1)], exprRef(119, 1))], exprRef(115, 1)), exprRef(118, 1)])),
  ]

  const resultGlobalRefs = new Map<never, never>()

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([arrowRef([arrowRef([paramRef(118)], paramRef(119))], paramRef(115))], paramRef(113))], arrowRef([arrowRef([arrowRef([paramRef(110)], exprRef(113, 1))], paramRef(103))], exprRef(103, 3)))],
    [refExpression('b'), arrowRef([arrowRef([arrowRef([exprRef(118, 1)], exprRef(119, 1))], exprRef(115, 1))], exprRef(113, 1))],
    [refExpression('c'), arrowRef([arrowRef([arrowRef([arrowRef([paramRef(116)], paramRef(117))], paramRef(105))], paramRef(12))], arrowRef([arrowRef([arrowRef([paramRef(106)], exprRef(12, 2))], paramRef(14))], exprRef(14, 3)))],
    [refExpression('$2'), arrowRef([arrowRef([arrowRef([arrowRef([paramRef(116)], paramRef(117))], paramRef(105))], paramRef(12))], arrowRef([arrowRef([arrowRef([paramRef(106)], exprRef(12, 2))], paramRef(14))], exprRef(14, 3)))],
    [refExpression('d'), arrowRef([arrowRef([arrowRef([exprRef(116, 2)], exprRef(117, 2))], exprRef(105, 2))], exprRef(12, 2))],
    [refExpression('$3'), arrowRef([arrowRef([arrowRef([paramRef(106)], exprRef(12, 2))], paramRef(14))], exprRef(14, 3))],
    [refExpression('e'), arrowRef([arrowRef([exprRef(106, 3)], exprRef(12, 2))], exprRef(14, 3))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'arrowToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToParamAssignabilityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToParamAssignabilityRule',
    'paramToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 70 test', () => {
  // const a = (b) => {
  //   const c = (d) => {
  //     return c(d(e))
  //   }
  //
  //   return c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(3)], resultRef(7))),
    equalityRule(exprRef(4, 1), exprRef(5, 1)),
    equalityRule(exprRef(5, 1), arrowRef([paramRef(6)], resultRef(8))),
    equalityRule(exprRef(6, 2), arrowRef([exprRef(9, 2)], exprRef(10, 2))),
    assignabilityRule(exprRef(2, 0), exprRef(9, 2)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(10, 2), exprRef(11, 1)),
    subtypeRule(exprRef(12, 1), resultRef(8)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(13, 1)], exprRef(14, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(13, 1)),
    subtypeRule(exprRef(14, 1), resultRef(7)),
  ]

  const globalRefs = new Map([
    ['e', exprRef(2, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('e'), exprRef(2, 0)],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 1)],
    [refExpression('$2'), exprRef(5, 1)],
    [refExpression('d'), exprRef(6, 2)],
  ])

  // Result
  const resultRules = [

    assignabilityRule(exprRef(109, 1), arrowRef([exprRef(2, 0)], exprRef(109, 1))),
  ]

  const resultGlobalRefs = new Map([
    ['e', exprRef(2, 0)],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([arrowRef([exprRef(2, 0)], arrowRef([exprRef(2, 0)], paramRef(109)))], exprRef(14, 1))],
    [refExpression('e'), exprRef(2, 0)],
    [refExpression('b'), arrowRef([exprRef(2, 0)], arrowRef([exprRef(2, 0)], exprRef(109, 1)))],
    [refExpression('c'), arrowRef([arrowRef([exprRef(2, 0)], arrowRef([exprRef(2, 0)], exprRef(109, 1)))], exprRef(14, 1))],
    [refExpression('$2'), arrowRef([arrowRef([exprRef(2, 0)], arrowRef([exprRef(2, 0)], exprRef(109, 1)))], exprRef(14, 1))],
    [refExpression('d'), arrowRef([exprRef(2, 0)], arrowRef([exprRef(2, 0)], exprRef(109, 1)))],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'arrowToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToParamAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToParamAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprToLowerDepthOrParamHavingArrowAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
    'exprLikeToExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 71 test', () => {
  // const a = (b) => {
  //   const c = (d) => {
  //     e(d)
  //   }
  //
  //   c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(3)], resultRef(7))),
    equalityRule(exprRef(4, 1), exprRef(5, 1)),
    equalityRule(exprRef(5, 1), arrowRef([paramRef(6)], resultRef(8))),
    equalityRule(exprRef(2, 0), arrowRef([exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(6, 2), exprRef(9, 0)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(11, 1)], exprRef(12, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(11, 1)),
  ]

  const globalRefs = new Map([
    ['e', exprRef(2, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('e'), exprRef(2, 0)],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 1)],
    [refExpression('$2'), exprRef(5, 1)],
    [refExpression('d'), exprRef(6, 2)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(6, 2), exprRef(9, 0)),
    assignabilityRule(exprRef(3, 1), exprRef(9, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['e', arrowRef([exprRef(9, 0)], exprRef(10, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(3)], voidRef)],
    [refExpression('e'), arrowRef([exprRef(9, 0)], exprRef(10, 0))],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), arrowRef([paramRef(6)], voidRef)],
    [refExpression('$2'), arrowRef([paramRef(6)], voidRef)],
    [refExpression('d'), exprRef(6, 2)],
  ])

  const appliedRules = [
    'resultRefEliminationRule',
    'resultRefEliminationRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'havingVoidEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 72 test', () => {
  // const a = (b) => {
  //   const c = (d) => {
  //     return e(d)
  //   }
  //
  //   return e(c)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(3)], resultRef(7))),
    equalityRule(exprRef(4, 1), exprRef(5, 1)),
    equalityRule(exprRef(5, 1), arrowRef([paramRef(6)], resultRef(8))),
    equalityRule(exprRef(2, 0), arrowRef([exprRef(9, 0)], exprRef(10, 0))),
    assignabilityRule(exprRef(6, 2), exprRef(9, 0)),
    subtypeRule(exprRef(10, 0), resultRef(8)),
    equalityRule(exprRef(2, 0), arrowRef([exprRef(11, 0)], exprRef(12, 0))),
    assignabilityRule(exprRef(4, 1), exprRef(11, 0)),
    subtypeRule(exprRef(12, 0), resultRef(7)),
  ]

  const globalRefs = new Map([
    ['e', exprRef(2, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('e'), exprRef(2, 0)],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 1)],
    [refExpression('$2'), exprRef(5, 1)],
    [refExpression('d'), exprRef(6, 2)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(100, 0), arrowRef([exprRef(100, 0)], exprRef(101, 0))),
    assignabilityRule(exprRef(12, 0), exprRef(101, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['e', arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(3)], exprRef(12, 0))],
    [refExpression('e'), arrowRef([arrowRef([exprRef(100, 0)], exprRef(101, 0))], exprRef(12, 0))],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), arrowRef([exprRef(100, 0)], exprRef(12, 0))],
    [refExpression('$2'), arrowRef([exprRef(100, 0)], exprRef(12, 0))],
    [refExpression('d'), exprRef(100, 0)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'arrowToExprAssignabilityRule',
    'arrowToArrowAssignabilityRule',
    'exprToParamAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 73 test', () => {
  // const a = (b) => {
  //   const c = (d) => (e) => f(e, d)
  //
  //   return c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(3)], resultRef(9))),
    equalityRule(exprRef(4, 1), exprRef(5, 1)),
    equalityRule(exprRef(5, 1), arrowRef([paramRef(6)], resultRef(10))),
    equalityRule(exprRef(7, 2), arrowRef([paramRef(8)], resultRef(11))),
    subtypeRule(exprRef(7, 2), resultRef(10)),
    equalityRule(exprRef(2, 0), arrowRef([exprRef(12, 0), exprRef(13, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(8, 3), exprRef(12, 0)),
    assignabilityRule(exprRef(6, 2), exprRef(13, 0)),
    subtypeRule(exprRef(14, 0), resultRef(11)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(15, 1)], exprRef(16, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(15, 1)),
    subtypeRule(exprRef(16, 1), resultRef(9)),
  ]

  const globalRefs = new Map([
    ['f', exprRef(2, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('f'), exprRef(2, 0)],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 1)],
    [refExpression('$2'), exprRef(5, 1)],
    [refExpression('d'), exprRef(6, 2)],
    [refExpression('$3'), exprRef(7, 2)],
    [refExpression('e'), exprRef(8, 3)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(8, 3), exprRef(12, 0)),
    assignabilityRule(exprRef(6, 2), exprRef(13, 0)),
    assignabilityRule(exprRef(101, 3), exprRef(12, 0)),
    assignabilityRule(exprRef(3, 1), exprRef(13, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['f', arrowRef([exprRef(12, 0), exprRef(13, 0)], exprRef(14, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(3)], arrowRef([paramRef(101)], exprRef(14, 0)))],
    [refExpression('f'), arrowRef([exprRef(12, 0), exprRef(13, 0)], exprRef(14, 0))],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), arrowRef([paramRef(6)], arrowRef([paramRef(8)], exprRef(14, 0)))],
    [refExpression('$2'), arrowRef([paramRef(6)], arrowRef([paramRef(8)], exprRef(14, 0)))],
    [refExpression('d'), exprRef(6, 2)],
    [refExpression('$3'), arrowRef([paramRef(8)], exprRef(14, 0))],
    [refExpression('e'), exprRef(8, 3)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'arrowToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 74 test', () => {
  // const a = (b) => {
  //   const c = (d) => {
  //     const e = (f) => g(f)
  //
  //     return e(d)
  //   }
  //
  //   return c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(3)], resultRef(10))),
    equalityRule(exprRef(4, 1), exprRef(5, 1)),
    equalityRule(exprRef(5, 1), arrowRef([paramRef(6)], resultRef(11))),
    equalityRule(exprRef(7, 2), exprRef(8, 2)),
    equalityRule(exprRef(8, 2), arrowRef([paramRef(9)], resultRef(12))),
    equalityRule(exprRef(2, 0), arrowRef([exprRef(13, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(9, 3), exprRef(13, 0)),
    subtypeRule(exprRef(14, 0), resultRef(12)),
    equalityRule(exprRef(7, 2), arrowRef([exprRef(15, 2)], exprRef(16, 2))),
    assignabilityRule(exprRef(6, 2), exprRef(15, 2)),
    subtypeRule(exprRef(16, 2), resultRef(11)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(17, 1)], exprRef(18, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(17, 1)),
    subtypeRule(exprRef(18, 1), resultRef(10)),
  ]

  const globalRefs = new Map([
    ['g', exprRef(2, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('g'), exprRef(2, 0)],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 1)],
    [refExpression('$2'), exprRef(5, 1)],
    [refExpression('d'), exprRef(6, 2)],
    [refExpression('e'), exprRef(7, 2)],
    [refExpression('$3'), exprRef(8, 2)],
    [refExpression('f'), exprRef(9, 3)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(9, 3), exprRef(13, 0)),
    assignabilityRule(exprRef(6, 2), exprRef(13, 0)),
    assignabilityRule(exprRef(3, 1), exprRef(13, 0)),
  ]

  const resultGlobalRefs = new Map([
    ['g', arrowRef([exprRef(13, 0)], exprRef(14, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(3)], exprRef(14, 0))],
    [refExpression('g'), arrowRef([exprRef(13, 0)], exprRef(14, 0))],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), arrowRef([paramRef(6)], exprRef(14, 0))],
    [refExpression('$2'), arrowRef([paramRef(6)], exprRef(14, 0))],
    [refExpression('d'), exprRef(6, 2)],
    [refExpression('e'), arrowRef([paramRef(9)], exprRef(14, 0))],
    [refExpression('$3'), arrowRef([paramRef(9)], exprRef(14, 0))],
    [refExpression('f'), exprRef(9, 3)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'exprToExprEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'exprToExprEqualityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})

Deno.test('Case 75 test', () => {
  // const a = (b) => {
  //   const c = (d) => {
  //     const e = (f) => g(f, d)
  //
  //     return e(d)
  //   }
  //
  //   return c(b)
  // }

  // Init
  const rules = [
    equalityRule(exprRef(1, 0), arrowRef([paramRef(3)], resultRef(10))),
    equalityRule(exprRef(4, 1), exprRef(5, 1)),
    equalityRule(exprRef(5, 1), arrowRef([paramRef(6)], resultRef(11))),
    equalityRule(exprRef(7, 2), exprRef(8, 2)),
    equalityRule(exprRef(8, 2), arrowRef([paramRef(9)], resultRef(12))),
    equalityRule(exprRef(2, 0), arrowRef([exprRef(13, 0), exprRef(19, 0)], exprRef(14, 0))),
    assignabilityRule(exprRef(9, 3), exprRef(13, 0)),
    assignabilityRule(exprRef(6, 2), exprRef(19, 0)),
    subtypeRule(exprRef(14, 0), resultRef(12)),
    equalityRule(exprRef(7, 2), arrowRef([exprRef(15, 2)], exprRef(16, 2))),
    assignabilityRule(exprRef(6, 2), exprRef(15, 2)),
    subtypeRule(exprRef(16, 2), resultRef(11)),
    equalityRule(exprRef(4, 1), arrowRef([exprRef(17, 1)], exprRef(18, 1))),
    assignabilityRule(exprRef(3, 1), exprRef(17, 1)),
    subtypeRule(exprRef(18, 1), resultRef(10)),
  ]

  const globalRefs = new Map([
    ['g', exprRef(2, 0)],
  ])

  const termsRefs = new Map([
    [refExpression('$1'), exprRef(1, 0)],
    [refExpression('g'), exprRef(2, 0)],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), exprRef(4, 1)],
    [refExpression('$2'), exprRef(5, 1)],
    [refExpression('d'), exprRef(6, 2)],
    [refExpression('e'), exprRef(7, 2)],
    [refExpression('$3'), exprRef(8, 2)],
    [refExpression('f'), exprRef(9, 3)],
  ])

  // Result
  const resultRules = [
    assignabilityRule(exprRef(9, 3), exprRef(13, 0)),
    assignabilityRule(exprRef(6, 2), intersectionRef([exprRef(19, 0), exprRef(13, 0)])),
    assignabilityRule(exprRef(3, 1), intersectionRef([exprRef(19, 0), exprRef(13, 0)])),
  ]

  const resultGlobalRefs = new Map([
    ['g', arrowRef([exprRef(13, 0), exprRef(19, 0)], exprRef(14, 0))],
  ])

  const resultTermsRefs = new Map([
    [refExpression('$1'), arrowRef([paramRef(3)], exprRef(14, 0))],
    [refExpression('g'), arrowRef([exprRef(13, 0), exprRef(19, 0)], exprRef(14, 0))],
    [refExpression('b'), exprRef(3, 1)],
    [refExpression('c'), arrowRef([paramRef(6)], exprRef(14, 0))],
    [refExpression('$2'), arrowRef([paramRef(6)], exprRef(14, 0))],
    [refExpression('d'), exprRef(6, 2)],
    [refExpression('e'), arrowRef([paramRef(9)], exprRef(14, 0))],
    [refExpression('$3'), arrowRef([paramRef(9)], exprRef(14, 0))],
    [refExpression('f'), exprRef(9, 3)],
  ])

  const appliedRules = [
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'subtypeReplacementRule',
    'exprToExprEqualityRule',
    'exprToExprEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToParamHavingArrowEqualityRule',
    'exprToArrowEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'exprToExprEqualityRule',
    'arrowToArrowEqualityRule',
    'paramToExprEqualityRule',
    'exprToParamAssignabilityRule',
    'exprToExprEqualityRule',
    'multipleExprAssignabilityRule',
    'multipleExprAssignabilityRule',
  ]

  // Check
  const result = unifyState({ errors: [], globalRefs, termsRefs, nextRefId: 100, rules, globalTerms: new Set() })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.appliedRules, appliedRules)
  assertEquals(result.state.termsRefs, resultTermsRefs)
  assertEquals(result.state.globalRefs, resultGlobalRefs)
})
