import { arrowRef, assignabilityRule, equalityRule, exprRef, exprTypeRule, getStepByStepLog, intersectionRef, paramRef, resultRef, rulesToConstructors, unifyState, unionRef } from './rules.ts'
import { assertEquals, assertThrows } from 'jsr:@std/assert'

Deno.test('Case 1 test', () => {
  // const a = (b) => {
  //   c(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(paramRef(2), exprRef(5))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2)], resultRef(4))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(paramRef(2), exprRef(5)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 2 test', () => {
  // const a = (b) => {
  //   c(b)
  //   d(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(3), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(paramRef(2), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2)], resultRef(5))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', arrowRef([exprRef(6)], exprRef(7))),
    exprTypeRule('d', arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(paramRef(2), intersectionRef([exprRef(6), exprRef(8)])),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'multipleExprOrParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 3 test', () => {
  // const a = (b, c) => {
  //   d(c, b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6), exprRef(7)], exprRef(8))),
    assignabilityRule(paramRef(3), exprRef(6)),
    assignabilityRule(paramRef(2), exprRef(7))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', arrowRef([exprRef(6), exprRef(7)], exprRef(8))),
    assignabilityRule(paramRef(3), exprRef(6)),
    assignabilityRule(paramRef(2), exprRef(7)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 4 test', () => {
  // const a = (b) => {
  //   d(c(b))
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(3), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(7), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2)], resultRef(5))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', arrowRef([exprRef(6)], exprRef(7))),
    exprTypeRule('d', arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(paramRef(2), exprRef(6)),
    assignabilityRule(exprRef(7), exprRef(8)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 5 test', () => {
  // const a = (b) => {
  //   const d = c(b)
  //
  //   e(d)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(paramRef(2), exprRef(7)),
    equalityRule(exprRef(4), exprRef(8)),
    equalityRule(exprRef(5), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(4), exprRef(9))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2)], resultRef(6))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', arrowRef([exprRef(7)], exprRef(8))),
    exprTypeRule('d', exprRef(8)),
    exprTypeRule('e', arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(paramRef(2), exprRef(7)),
    assignabilityRule(exprRef(8), exprRef(9)),
  ]

  const appliedRules = [
    'exprEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 6 test', () => {
  // const a = (b, c) => {
  //   d(b)
  //   d(c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(paramRef(3), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(paramRef(2), exprRef(8)),
    assignabilityRule(paramRef(3), exprRef(8)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprParamArrowsEqualityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 7 test', () => {
  // const a = (b, c) => {
  //   d(b)(c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(6)),
    equalityRule(exprRef(7), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(paramRef(3), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', arrowRef([exprRef(6)], arrowRef([exprRef(8)], exprRef(9)))),
    assignabilityRule(paramRef(2), exprRef(6)),
    assignabilityRule(paramRef(3), exprRef(8)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 8 test', () => {
  // const a = (b) => {
  //   c(b)
  //   d(c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(3), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2)], resultRef(5))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', arrowRef([exprRef(6)], exprRef(7))),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(9))),
    assignabilityRule(paramRef(2), exprRef(6)),
    assignabilityRule(exprRef(7), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(6)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowToExprAssignabilityRule',
    'exprArrowsAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 9 test', () => {
  // const a = (b) => {
  //   d(c)
  //   c(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(6)),
    equalityRule(exprRef(3), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(paramRef(2), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2)], resultRef(5))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', arrowRef([exprRef(8)], exprRef(9))),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(8)),
    assignabilityRule(exprRef(9), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(8)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowToExprAssignabilityRule',
    'exprArrowsAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 10 test', () => {
  // const a = (b) => {
  //   c(b)
  //   c(b, b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(paramRef(2), exprRef(5)),
    equalityRule(exprRef(3), arrowRef([exprRef(7), exprRef(8)], exprRef(9))),
    assignabilityRule(paramRef(2), exprRef(7)),
    assignabilityRule(paramRef(2), exprRef(8)),
  ]

  assertThrows(() => unifyState({ nextRefId: 100, rules }), 'Arrow cardinality error')
})

Deno.test('Case 11 test', () => {
  // const a = (b, c) => {
  //   d(d(b, c), c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6), exprRef(7)], exprRef(8))),
    equalityRule(exprRef(4), arrowRef([exprRef(9), exprRef(10)], exprRef(11))),
    assignabilityRule(paramRef(2), exprRef(9)),
    assignabilityRule(paramRef(3), exprRef(10)),
    assignabilityRule(exprRef(11), exprRef(6)),
    assignabilityRule(paramRef(3), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2), paramRef(3)], resultRef(5))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', arrowRef([exprRef(9), exprRef(10)], exprRef(11))),
    assignabilityRule(paramRef(2), exprRef(9)),
    assignabilityRule(exprRef(11), exprRef(9)),
    assignabilityRule(paramRef(3), exprRef(10)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprParamArrowsEqualityRule',
    'multipleExprOrParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 12 test', () => {
  // const a = (b) => {
  //   c(c, b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5), exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(5)),
    assignabilityRule(paramRef(2), exprRef(6)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2)], resultRef(4))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', arrowRef([arrowRef([exprRef(100), exprRef(101)], exprRef(102)), exprRef(6)], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(6)),
    assignabilityRule(exprRef(7), exprRef(102)),
    assignabilityRule(exprRef(100), arrowRef([exprRef(100), exprRef(101)], exprRef(102))),
    assignabilityRule(exprRef(101), exprRef(6)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowToExprAssignabilityRule',
    'exprArrowsAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 13 test', () => {
  // const a = (b) => {
  //   c(b)
  //   d(c)
  //   d(e)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(20))),
    equalityRule(exprRef(3), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
    equalityRule(exprRef(4), arrowRef([exprRef(10)], exprRef(11))),
    assignabilityRule(exprRef(5), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2)], resultRef(20))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', arrowRef([exprRef(6)], exprRef(7))),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(11))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(paramRef(2), exprRef(6)),
    assignabilityRule(exprRef(5), arrowRef([exprRef(100)], exprRef(101))),
    assignabilityRule(exprRef(7), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(6)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprParamArrowsEqualityRule',
    'exprArrowToExprAssignabilityRule',
    'exprArrowsAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 14 test', () => {
  // const a = (b) => {
  //   b(c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(paramRef(2), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(exprRef(3), exprRef(5))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], paramRef(6))], resultRef(4))),
    exprTypeRule('b', arrowRef([exprRef(3)], paramRef(6))),
    exprTypeRule('c', exprRef(3)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprLikeToParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 15 test', () => {
  // const a = (b) => {
  //   d(b)(c)
  //   e(d)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(paramRef(2), exprRef(7)),
    equalityRule(exprRef(8), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(3), exprRef(9)),
    equalityRule(exprRef(5), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(exprRef(4), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([paramRef(2)], resultRef(6))),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([exprRef(7)], arrowRef([exprRef(9)], exprRef(10)))),
    exprTypeRule('e', arrowRef([arrowRef([exprRef(100)], arrowRef([exprRef(102)], exprRef(103)))], exprRef(12))),
    assignabilityRule(paramRef(2), exprRef(7)),
    assignabilityRule(exprRef(3), exprRef(9)),
    assignabilityRule(exprRef(100), exprRef(7)),
    assignabilityRule(exprRef(10), exprRef(103)),
    assignabilityRule(exprRef(102), exprRef(9)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowToExprAssignabilityRule',
    'exprArrowsAssignabilityRule',
    'exprArrowToExprAssignabilityRule',
    'exprArrowsAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 16 test', () => {
  // const a = (b) => {
  //   b(c)(d)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(paramRef(2), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(6)),
    equalityRule(exprRef(7), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(4), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], arrowRef([exprRef(4)], paramRef(9)))], resultRef(5))),
    exprTypeRule('b', arrowRef([exprRef(3)], arrowRef([exprRef(4)], paramRef(9)))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprLikeToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 17 test', () => {
  // const a = (b) => {
  //  b(c)
  //  d(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(paramRef(2), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(paramRef(2), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([exprRef(3), exprRef(100)])], paramRef(7))], resultRef(5))),
    exprTypeRule('b', arrowRef([unionRef([exprRef(3), exprRef(100)])], paramRef(7))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(9))),
    assignabilityRule(paramRef(7), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 18 test', () => {
  // const a = (b) => {
  //  d(b)
  //  b(c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(6)),
    equalityRule(paramRef(2), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([exprRef(3), exprRef(100)])], paramRef(9))], resultRef(5))),
    exprTypeRule('b', arrowRef([unionRef([exprRef(3), exprRef(100)])], paramRef(9))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(7))),
    assignabilityRule(paramRef(9), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 19 test', () => {
  // const a = () => {
  //   b(c, d)
  //   e(c)
  //   f(b)
  //   f(e)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', exprRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    exprTypeRule('f', exprRef(6)),
    equalityRule(exprRef(2), arrowRef([exprRef(7), exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(7)),
    assignabilityRule(exprRef(4), exprRef(8)),
    equalityRule(exprRef(5), arrowRef([exprRef(10)], exprRef(11))),
    assignabilityRule(exprRef(3), exprRef(10)),
    equalityRule(exprRef(6), arrowRef([exprRef(12)], exprRef(13))),
    assignabilityRule(exprRef(2), exprRef(12)),
    equalityRule(exprRef(6), arrowRef([exprRef(14)], exprRef(15))),
    assignabilityRule(exprRef(5), exprRef(14)),
  ]

  assertThrows(() => unifyState({ nextRefId: 100, rules }), 'Arrow cardinality error')
})

Deno.test('Case 20 test', () => {
  // const a = (b) => {
  //   c(b)
  //   b(c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(paramRef(2), exprRef(5)),
    equalityRule(paramRef(2), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(6)), exprRef(100)])], paramRef(8))], resultRef(4))),
    exprTypeRule('b', arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(6)), exprRef(100)])], paramRef(8))),
    exprTypeRule('c', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(6))),
    assignabilityRule(paramRef(8), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 21 test', () => {
  // const a = (b) => {
  //   b(c)
  //   c(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(paramRef(2), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(exprRef(3), exprRef(5)),
    equalityRule(exprRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(paramRef(2), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(8)), exprRef(100)])], paramRef(6))], resultRef(4))),
    exprTypeRule('b', arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(8)), exprRef(100)])], paramRef(6))),
    exprTypeRule('c', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(8))),
    assignabilityRule(paramRef(6), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 22 test', () => {
  // const a = (b) => {
  //   c(b(c))
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(paramRef(2), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(exprRef(3), exprRef(5)),
    equalityRule(exprRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(6), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([exprRef(7)], exprRef(8))], paramRef(6))], resultRef(4))),
    exprTypeRule('b', arrowRef([arrowRef([exprRef(7)], exprRef(8))], paramRef(6))),
    exprTypeRule('c', arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(paramRef(6), exprRef(7)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprLikeToParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 23 test', () => {
  // const a = (b) => {
  //   b(c(b))
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(paramRef(2), exprRef(5)),
    equalityRule(paramRef(2), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(6), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([exprRef(6), exprRef(100)])], paramRef(8))], resultRef(4))),
    exprTypeRule('b', arrowRef([unionRef([exprRef(6), exprRef(100)])], paramRef(8))),
    exprTypeRule('c', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(6))),
    assignabilityRule(paramRef(8), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 24 test', () => {
  // const a = (b) => {
  //   b(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(4))),
    equalityRule(paramRef(2), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(paramRef(2), exprRef(5)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([paramRef(100)], paramRef(101))], paramRef(6))], resultRef(4))),
    exprTypeRule('b', arrowRef([arrowRef([paramRef(100)], paramRef(101))], paramRef(6))),
    assignabilityRule(paramRef(6), paramRef(101)),
    assignabilityRule(paramRef(100), arrowRef([paramRef(100)], paramRef(101))),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToParamAssignabilityRule',
    'paramArrowsAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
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
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
    equalityRule(exprRef(5), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(3), exprRef(9)),
    equalityRule(exprRef(4), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(paramRef(2), exprRef(11)),
    equalityRule(exprRef(5), arrowRef([exprRef(13)], exprRef(14))),
    assignabilityRule(paramRef(2), exprRef(13)),
    equalityRule(paramRef(2), arrowRef([exprRef(15)], exprRef(16))),
    assignabilityRule(exprRef(4), exprRef(15)),
    equalityRule(paramRef(2), arrowRef([exprRef(17)], exprRef(18))),
    assignabilityRule(exprRef(5), exprRef(17)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12)), arrowRef([arrowRef([exprRef(102)], exprRef(103))], exprRef(14)), exprRef(100), exprRef(102)])], paramRef(18))], resultRef(6))),
    exprTypeRule('b', arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12)), arrowRef([arrowRef([exprRef(102)], exprRef(103))], exprRef(14)), exprRef(100), exprRef(102)])], paramRef(18))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12))),
    exprTypeRule('e', arrowRef([arrowRef([exprRef(102)], exprRef(103))], exprRef(14))),
    assignabilityRule(exprRef(3), intersectionRef([arrowRef([exprRef(100)], exprRef(101)), arrowRef([exprRef(102)], exprRef(103))])),
    assignabilityRule(paramRef(18), intersectionRef([exprRef(101), exprRef(103)])),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprParamArrowsEqualityRule',
    'exprParamArrowsEqualityRule',
    'exprParamArrowsEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
    'multipleExprOrParamAssignabilityRule',
    'multipleExprOrParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 26 test', () => {
  // const a = () => {
  //   b(c)
  //   d(c, e)
  //   f(b)
  //   f(d)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', exprRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    exprTypeRule('f', exprRef(6)),
    equalityRule(exprRef(1), arrowRef([], resultRef(7))),
    equalityRule(exprRef(2), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
    equalityRule(exprRef(4), arrowRef([exprRef(10), exprRef(11)], exprRef(12))),
    assignabilityRule(exprRef(3), exprRef(10)),
    assignabilityRule(exprRef(5), exprRef(11)),
    equalityRule(exprRef(6), arrowRef([exprRef(13)], exprRef(14))),
    assignabilityRule(exprRef(2), exprRef(13)),
    equalityRule(exprRef(6), arrowRef([exprRef(15)], exprRef(16))),
    assignabilityRule(exprRef(4), exprRef(15)),
  ]

  assertThrows(() => unifyState({ nextRefId: 100, rules }), 'Arrow cardinality error')
})

Deno.test('Case 27 test', () => {
  // const a = (b, c, d) => {
  //   b(b, c)
  //   b(c, d)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', paramRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2), paramRef(3), paramRef(4)], resultRef(5))),
    equalityRule(paramRef(2), arrowRef([exprRef(6), exprRef(7)], exprRef(8))),
    assignabilityRule(paramRef(2), exprRef(6)),
    assignabilityRule(paramRef(3), exprRef(7)),
    equalityRule(paramRef(2), arrowRef([exprRef(9), exprRef(10)], exprRef(11))),
    assignabilityRule(paramRef(3), exprRef(9)),
    assignabilityRule(paramRef(4), exprRef(10)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([paramRef(100), paramRef(101)], paramRef(102)), paramRef(10)], paramRef(11)), paramRef(3), paramRef(4)], resultRef(5))),
    exprTypeRule('b', arrowRef([arrowRef([paramRef(100), paramRef(101)], paramRef(102)), paramRef(10)], paramRef(11))),
    exprTypeRule('c', paramRef(3)),
    exprTypeRule('d', paramRef(4)),
    assignabilityRule(paramRef(4), paramRef(10)),
    assignabilityRule(paramRef(11), paramRef(102)),
    assignabilityRule(paramRef(100), arrowRef([paramRef(100), paramRef(101)], paramRef(102))),
    assignabilityRule(paramRef(101), paramRef(10)),
    assignabilityRule(paramRef(3), intersectionRef([paramRef(10), arrowRef([paramRef(100), paramRef(101)], paramRef(102))])),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprParamArrowsEqualityRule',
    'paramArrowToParamAssignabilityRule',
    'paramArrowsAssignabilityRule',
    'multipleExprOrParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 28 test', () => {
  // const a = (b) => {
  //   d(c)
  //   b(c)
  //   d(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(6)),
    equalityRule(paramRef(2), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
    equalityRule(exprRef(4), arrowRef([exprRef(10)], exprRef(11))),
    assignabilityRule(paramRef(2), exprRef(10)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([exprRef(3), exprRef(100)])], paramRef(9))], resultRef(5))),
    exprTypeRule('b', arrowRef([unionRef([exprRef(3), exprRef(100)])], paramRef(9))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(11))),
    assignabilityRule(exprRef(3), arrowRef([exprRef(100)], exprRef(101))),
    assignabilityRule(paramRef(9), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprParamArrowsEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 29 test', () => {
  // const a = (b) => {
  //   d(c)
  //   b(e)
  //   d(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
    equalityRule(paramRef(2), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(5), exprRef(9)),
    equalityRule(exprRef(4), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(paramRef(2), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([exprRef(5), exprRef(100)])], paramRef(10))], resultRef(6))),
    exprTypeRule('b', arrowRef([unionRef([exprRef(5), exprRef(100)])], paramRef(10))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(3), arrowRef([exprRef(100)], exprRef(101))),
    assignabilityRule(paramRef(10), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprParamArrowsEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 30 test', () => {
  // const a = (b) => {
  //  d(b)
  //  с(e)
  //  b(c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
    equalityRule(paramRef(2), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(5), exprRef(9)),
    equalityRule(exprRef(4), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(paramRef(2), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([exprRef(5), exprRef(100)])], paramRef(10))], resultRef(6))),
    exprTypeRule('b', arrowRef([unionRef([exprRef(5), exprRef(100)])], paramRef(10))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(3), arrowRef([exprRef(100)], exprRef(101))),
    assignabilityRule(paramRef(10), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprParamArrowsEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 31 test', () => {
  // const a = (b) => {
  //   const d = b(c)
  //
  //   e(d)
  //   d(f)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    exprTypeRule('f', exprRef(6)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(7))),
    equalityRule(paramRef(2), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
    equalityRule(exprRef(4), exprRef(9)),
    equalityRule(exprRef(5), arrowRef([exprRef(10)], exprRef(11))),
    assignabilityRule(exprRef(4), exprRef(10)),
    equalityRule(exprRef(4), arrowRef([exprRef(12)], exprRef(13))),
    assignabilityRule(exprRef(6), exprRef(12)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], arrowRef([unionRef([exprRef(6), exprRef(100)])], paramRef(13)))], resultRef(7))),
    exprTypeRule('b', arrowRef([exprRef(3)], arrowRef([unionRef([exprRef(6), exprRef(100)])], paramRef(13)))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([unionRef([exprRef(6), exprRef(100)])], paramRef(13))),
    exprTypeRule('e', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(11))),
    exprTypeRule('f', exprRef(6)),
    assignabilityRule(paramRef(13), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprParamEqualityRule',
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 32 test', () => {
  // const a = (b) => {
  //   const d = b(c)
  //
  //   d(e(d))
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(paramRef(2), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
    equalityRule(exprRef(4), exprRef(8)),
    equalityRule(exprRef(5), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(4), exprRef(9)),
    equalityRule(exprRef(4), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(exprRef(10), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], arrowRef([unionRef([exprRef(10), exprRef(100)])], paramRef(12)))], resultRef(6))),
    exprTypeRule('b', arrowRef([exprRef(3)], arrowRef([unionRef([exprRef(10), exprRef(100)])], paramRef(12)))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([unionRef([exprRef(10), exprRef(100)])], paramRef(12))),
    exprTypeRule('e', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(10))),
    assignabilityRule(paramRef(12), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprParamEqualityRule',
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 33 test', () => {
  // const a = (b) => {
  //   d(b)(c)
  //   b(e)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(paramRef(2), exprRef(7)),
    equalityRule(exprRef(8), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(3), exprRef(9)),
    equalityRule(paramRef(2), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(exprRef(5), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([exprRef(5), exprRef(100)])], paramRef(12))], resultRef(6))),
    exprTypeRule('b', arrowRef([unionRef([exprRef(5), exprRef(100)])], paramRef(12))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], arrowRef([exprRef(9)], exprRef(10)))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(3), exprRef(9)),
    assignabilityRule(paramRef(12), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 34 test', () => {
  // const a = (b) => {
  //   d(b)(c)
  //   b(d)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', paramRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([paramRef(2)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(paramRef(2), exprRef(6)),
    equalityRule(exprRef(7), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
    equalityRule(paramRef(2), arrowRef([exprRef(10)], exprRef(11))),
    assignabilityRule(exprRef(4), exprRef(10)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], arrowRef([exprRef(8)], exprRef(9))), exprRef(100)])], paramRef(11))], resultRef(5))),
    exprTypeRule('b', arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], arrowRef([exprRef(8)], exprRef(9))), exprRef(100)])], paramRef(11))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], arrowRef([exprRef(8)], exprRef(9)))),
    assignabilityRule(exprRef(3), exprRef(8)),
    assignabilityRule(paramRef(11), exprRef(101)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprAssignabilityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'multipleExprToParamAssignabilityRule',
    'exprLikeToParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})
