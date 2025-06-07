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
    'multipleParamAssignabilityRule',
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
    'exprArrowsEqualityRule',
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
    'exprArrowEqualityRule',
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
    'exprArrowEqualityRule',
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
    'exprArrowsEqualityRule',
    'multipleParamAssignabilityRule'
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
    'exprArrowEqualityRule',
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
    'exprArrowsEqualityRule',
    'exprArrowToExprAssignabilityRule',
    'exprArrowEqualityRule',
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
    'exprArrowEqualityRule',
    'exprArrowsAssignabilityRule',
    'exprArrowToExprAssignabilityRule',
    'exprArrowEqualityRule',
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
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], paramRef(7))], resultRef(5))),
    exprTypeRule('b', arrowRef([exprRef(3)], paramRef(7))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(9))),
    assignabilityRule(paramRef(7), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(3)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowExprAssignabilityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprArrowAssignabilityRule',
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
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], paramRef(9))], resultRef(5))),
    exprTypeRule('b', arrowRef([exprRef(3)], paramRef(9))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(7))),
    assignabilityRule(paramRef(9), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(3)),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowExprAssignabilityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprArrowAssignabilityRule',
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
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(6))], paramRef(8))], resultRef(4))),
    exprTypeRule('b', arrowRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(6))], paramRef(8))),
    exprTypeRule('c', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(6))),
    assignabilityRule(paramRef(8), exprRef(101)),
    assignabilityRule(exprRef(100), arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(6))),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowExprAssignabilityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprArrowAssignabilityRule',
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
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(8))], paramRef(6))], resultRef(4))),
    exprTypeRule('b', arrowRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(8))], paramRef(6))),
    exprTypeRule('c', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(8))),
    assignabilityRule(paramRef(6), exprRef(101)),
    assignabilityRule(exprRef(100), arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(8))),
  ]

  const appliedRules = [
    'paramExprArrowEqualityRule',
    'paramParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'paramArrowExprAssignabilityRule',
    'exprArrowEqualityRule',
    'paramArrowToExprArrowAssignabilityRule',
    'exprLikeToParamAssignabilityRule',
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})
