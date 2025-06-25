import { arrowRef, assignabilityRule, equalityRule, exprRef, exprTypeRule, getStepByStepLog, intersectionRef, boundParamRef, resultRef, rulesToConstructors, unifyState, unionRef, freeParamRef } from './rules.ts'
import { assertEquals, assertThrows } from 'jsr:@std/assert'

Deno.test('Case 1 test', () => {
  // const a = (b) => {
  //   c(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(boundParamRef(2), exprRef(5))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2)], resultRef(4))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(boundParamRef(2), exprRef(5)),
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(5))),
    equalityRule(exprRef(3), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(boundParamRef(2), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2)], resultRef(5))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', arrowRef([exprRef(6)], exprRef(7))),
    exprTypeRule('d', arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(boundParamRef(2), intersectionRef([exprRef(6), exprRef(8)])),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'multipleExprOrBoundParamAssignabilityRule',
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6), exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(3), exprRef(6)),
    assignabilityRule(boundParamRef(2), exprRef(7))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(5))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', arrowRef([exprRef(6), exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(3), exprRef(6)),
    assignabilityRule(boundParamRef(2), exprRef(7)),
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(5))),
    equalityRule(exprRef(3), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(7), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2)], resultRef(5))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', arrowRef([exprRef(6)], exprRef(7))),
    exprTypeRule('d', arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(6))),
    equalityRule(exprRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(2), exprRef(7)),
    equalityRule(exprRef(4), exprRef(8)),
    equalityRule(exprRef(5), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(4), exprRef(9))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2)], resultRef(6))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', arrowRef([exprRef(7)], exprRef(8))),
    exprTypeRule('d', exprRef(8)),
    exprTypeRule('e', arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(boundParamRef(2), exprRef(7)),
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(boundParamRef(3), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(5))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(boundParamRef(2), exprRef(8)),
    assignabilityRule(boundParamRef(3), exprRef(8)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'arrowsEqualityRule',
    'exprEqualityRule',
    'exprEqualityRule'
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    equalityRule(exprRef(7), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(boundParamRef(3), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(5))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', arrowRef([exprRef(6)], arrowRef([exprRef(8)], exprRef(9)))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    assignabilityRule(boundParamRef(3), exprRef(8)),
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(5))),
    equalityRule(exprRef(3), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2)], resultRef(5))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', arrowRef([exprRef(6)], exprRef(7))),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(9))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    assignabilityRule(exprRef(7), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(6)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprBoundParamArrowToExprAssignabilityRule',
    'arrowsAssignabilityRule',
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(6)),
    equalityRule(exprRef(3), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(boundParamRef(2), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2)], resultRef(5))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', arrowRef([exprRef(8)], exprRef(9))),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(8)),
    assignabilityRule(exprRef(9), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(8)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprBoundParamArrowToExprAssignabilityRule',
    'arrowsAssignabilityRule',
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(boundParamRef(2), exprRef(5)),
    equalityRule(exprRef(3), arrowRef([exprRef(7), exprRef(8)], exprRef(9))),
    assignabilityRule(boundParamRef(2), exprRef(7)),
    assignabilityRule(boundParamRef(2), exprRef(8)),
  ]

  assertThrows(() => unifyState({ nextRefId: 100, rules }), 'Arrow cardinality error')
})

Deno.test('Case 11 test', () => {
  // const a = (b, c) => {
  //   d(d(b, c), c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6), exprRef(7)], exprRef(8))),
    equalityRule(exprRef(4), arrowRef([exprRef(9), exprRef(10)], exprRef(11))),
    assignabilityRule(boundParamRef(2), exprRef(9)),
    assignabilityRule(boundParamRef(3), exprRef(10)),
    assignabilityRule(exprRef(11), exprRef(6)),
    assignabilityRule(boundParamRef(3), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(5))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', arrowRef([exprRef(9), exprRef(10)], exprRef(11))),
    assignabilityRule(boundParamRef(2), exprRef(9)),
    assignabilityRule(exprRef(11), exprRef(9)),
    assignabilityRule(boundParamRef(3), exprRef(10)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'arrowsEqualityRule',
    'exprEqualityRule',
    'exprEqualityRule',
    'exprEqualityRule',
    'multipleExprOrBoundParamAssignabilityRule'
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5), exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(5)),
    assignabilityRule(boundParamRef(2), exprRef(6)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2)], resultRef(4))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', arrowRef([arrowRef([exprRef(100), exprRef(101)], exprRef(102)), exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    assignabilityRule(exprRef(7), exprRef(102)),
    assignabilityRule(exprRef(100), arrowRef([exprRef(100), exprRef(101)], exprRef(102))),
    assignabilityRule(exprRef(101), exprRef(6)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprBoundParamArrowToExprAssignabilityRule',
    'arrowsAssignabilityRule'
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(20))),
    equalityRule(exprRef(3), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
    equalityRule(exprRef(4), arrowRef([exprRef(10)], exprRef(11))),
    assignabilityRule(exprRef(5), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2)], resultRef(20))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', arrowRef([exprRef(6)], exprRef(7))),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(11))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    assignabilityRule(exprRef(5), arrowRef([exprRef(100)], exprRef(101))),
    assignabilityRule(exprRef(7), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(6)),
  ]

  const appliedRules = [
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'arrowsEqualityRule',
    'exprEqualityRule',
    'exprEqualityRule',
    'exprBoundParamArrowToExprAssignabilityRule',
    'arrowsAssignabilityRule'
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(4))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(exprRef(3), exprRef(5))
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], freeParamRef(6))], resultRef(4))),
    exprTypeRule('b', arrowRef([exprRef(3)], boundParamRef(6))),
    exprTypeRule('c', exprRef(3)),
  ]

  const appliedRules = [
    'boundParamExprArrowEqualityRule',
    'boundParamBoundParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprLikeToBoundParamAssignabilityRule',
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(2), exprRef(7)),
    equalityRule(exprRef(8), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(3), exprRef(9)),
    equalityRule(exprRef(5), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(exprRef(4), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([freeParamRef(2)], resultRef(6))),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([exprRef(7)], arrowRef([exprRef(9)], exprRef(10)))),
    exprTypeRule('e', arrowRef([arrowRef([exprRef(100)], arrowRef([exprRef(102)], exprRef(103)))], exprRef(12))),
    assignabilityRule(boundParamRef(2), exprRef(7)),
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
    'exprBoundParamArrowToExprAssignabilityRule',
    'arrowsAssignabilityRule',
    'exprBoundParamArrowToExprAssignabilityRule',
    'arrowsAssignabilityRule',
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(5))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(6)),
    equalityRule(exprRef(7), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(4), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], arrowRef([exprRef(4)], freeParamRef(9)))], resultRef(5))),
    exprTypeRule('b', arrowRef([exprRef(3)], arrowRef([exprRef(4)], boundParamRef(9)))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
  ]

  const appliedRules = [
    'boundParamExprArrowEqualityRule',
    'boundParamExprArrowEqualityRule',
    'boundParamBoundParamArrowEqualityRule',
    'boundParamBoundParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprLikeToBoundParamAssignabilityRule',
    'exprLikeToBoundParamAssignabilityRule',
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(5))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(6)),
    equalityRule(exprRef(4), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(boundParamRef(2), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], freeParamRef(7))], resultRef(5))),
    exprTypeRule('b', arrowRef([exprRef(3)], boundParamRef(7))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(9))),
    assignabilityRule(boundParamRef(7), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(3)),
  ]

  const appliedRules = [
    'boundParamExprArrowEqualityRule',
    'boundParamBoundParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprBoundParamArrowToExprAssignabilityRule',
    'exprLikeToBoundParamAssignabilityRule',
    'arrowsAssignabilityRule',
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], freeParamRef(9))], resultRef(5))),
    exprTypeRule('b', arrowRef([exprRef(3)], boundParamRef(9))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(7))),
    assignabilityRule(boundParamRef(9), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(3)),
  ]

  const appliedRules = [
    'boundParamExprArrowEqualityRule',
    'boundParamBoundParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprBoundParamArrowToExprAssignabilityRule',
    'exprLikeToBoundParamAssignabilityRule',
    'arrowsAssignabilityRule',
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
    equalityRule(exprRef(1), arrowRef([], resultRef(7))),
    equalityRule(exprRef(2), arrowRef([exprRef(8), exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(3), exprRef(8)),
    assignabilityRule(exprRef(4), exprRef(9)),
    equalityRule(exprRef(5), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(exprRef(3), exprRef(11)),
    equalityRule(exprRef(6), arrowRef([exprRef(13)], exprRef(14))),
    assignabilityRule(exprRef(2), exprRef(13)),
    equalityRule(exprRef(6), arrowRef([exprRef(15)], exprRef(16))),
    assignabilityRule(exprRef(5), exprRef(15)),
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(boundParamRef(2), exprRef(5)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(100)], exprRef(6))], freeParamRef(8))], resultRef(4))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(100)], exprRef(6))], boundParamRef(8))),
    exprTypeRule('c', arrowRef([arrowRef([arrowRef([exprRef(104)], exprRef(105))], exprRef(103))], exprRef(6))),
    assignabilityRule(boundParamRef(8), exprRef(103)),
    assignabilityRule(exprRef(105), exprRef(6)),
    assignabilityRule(boundParamRef(100), intersectionRef([arrowRef([arrowRef([exprRef(104)], exprRef(105))], exprRef(103)), exprRef(104)])),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(4))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(exprRef(3), exprRef(5)),
    equalityRule(exprRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(2), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(100)], exprRef(8))], freeParamRef(6))], resultRef(4))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(100)], exprRef(8))], boundParamRef(6))),
    exprTypeRule('c', arrowRef([arrowRef([arrowRef([exprRef(104)], exprRef(105))], exprRef(103))], exprRef(8))),
    assignabilityRule(boundParamRef(6), exprRef(103)),
    assignabilityRule(exprRef(105), exprRef(8)),
    assignabilityRule(boundParamRef(100), intersectionRef([arrowRef([arrowRef([exprRef(104)], exprRef(105))], exprRef(103)), exprRef(104)])),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(4))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(exprRef(3), exprRef(5)),
    equalityRule(exprRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(6), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(100)], exprRef(8))], freeParamRef(6))], resultRef(4))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(100)], exprRef(8))], boundParamRef(6))),
    exprTypeRule('c', arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(6), exprRef(7)),
    assignabilityRule(boundParamRef(100), exprRef(7)),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(4))),
    equalityRule(exprRef(3), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(boundParamRef(2), exprRef(5)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(6), exprRef(7)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(6)], freeParamRef(8))], resultRef(4))),
    exprTypeRule('b', arrowRef([exprRef(6)], boundParamRef(8))),
    exprTypeRule('c', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(6))),
    assignabilityRule(boundParamRef(8), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(6)),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(4))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(5)], exprRef(6))),
    assignabilityRule(boundParamRef(2), exprRef(5)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(100)], freeParamRef(101))], freeParamRef(6))], resultRef(4))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(100)], boundParamRef(101))], boundParamRef(6))),
    assignabilityRule(boundParamRef(6), boundParamRef(101)),
    assignabilityRule(boundParamRef(100), arrowRef([boundParamRef(100)], boundParamRef(101))),
  ]

  const appliedRules = [
    'boundParamExprArrowEqualityRule',
    'boundParamBoundParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprBoundParamArrowToBoundParamAssignabilityRule',
    'arrowsAssignabilityRule'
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
    equalityRule(exprRef(5), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(3), exprRef(9)),
    equalityRule(exprRef(4), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(boundParamRef(2), exprRef(11)),
    equalityRule(exprRef(5), arrowRef([exprRef(13)], exprRef(14))),
    assignabilityRule(boundParamRef(2), exprRef(13)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(15)], exprRef(16))),
    assignabilityRule(exprRef(4), exprRef(15)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(17)], exprRef(18))),
    assignabilityRule(exprRef(5), exprRef(17)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12)), arrowRef([arrowRef([exprRef(102)], exprRef(103))], exprRef(14))])], freeParamRef(18))], resultRef(6))),
    exprTypeRule('b', arrowRef([unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12)), arrowRef([arrowRef([exprRef(102)], exprRef(103))], exprRef(14))])], boundParamRef(18))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12))),
    exprTypeRule('e', arrowRef([arrowRef([exprRef(102)], exprRef(103))], exprRef(14))),
    assignabilityRule(exprRef(100), unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12)), arrowRef([arrowRef([exprRef(102)], exprRef(103))], exprRef(14))])),
    assignabilityRule(exprRef(102), unionRef([arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12)), arrowRef([arrowRef([exprRef(102)], exprRef(103))], exprRef(14))])),
    assignabilityRule(exprRef(3), intersectionRef([arrowRef([exprRef(100)], exprRef(101)), arrowRef([exprRef(102)], exprRef(103))])),
    assignabilityRule(boundParamRef(18), intersectionRef([exprRef(101), exprRef(103)])),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "arrowsEqualityRule",
    "exprEqualityRule",
    "exprEqualityRule",
    "arrowsEqualityRule",
    "exprEqualityRule",
    "exprEqualityRule",
    "arrowsEqualityRule",
    "boundParamsEqualityRule",
    "boundParamsEqualityRule",
    "multipleExprLikeToBoundParamAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', boundParamRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2), freeParamRef(3), freeParamRef(4)], resultRef(5))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(6), exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    assignabilityRule(boundParamRef(3), exprRef(7)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(9), exprRef(10)], exprRef(11))),
    assignabilityRule(boundParamRef(3), exprRef(9)),
    assignabilityRule(boundParamRef(4), exprRef(10)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(100), freeParamRef(101)], freeParamRef(102)), freeParamRef(10)], freeParamRef(11)), freeParamRef(3), freeParamRef(4)], resultRef(5))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(100), boundParamRef(101)], boundParamRef(102)), boundParamRef(10)], boundParamRef(11))),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', boundParamRef(4)),
    assignabilityRule(boundParamRef(4), boundParamRef(10)),
    assignabilityRule(boundParamRef(11), boundParamRef(102)),
    assignabilityRule(boundParamRef(100), arrowRef([boundParamRef(100), boundParamRef(101)], boundParamRef(102))),
    assignabilityRule(boundParamRef(101), boundParamRef(10)),
    assignabilityRule(boundParamRef(3), intersectionRef([boundParamRef(10), arrowRef([boundParamRef(100), boundParamRef(101)], boundParamRef(102))])),
  ]

  const appliedRules = [
    'boundParamExprArrowEqualityRule',
    'boundParamExprArrowEqualityRule',
    'boundParamBoundParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'arrowsEqualityRule',
    'boundParamsEqualityRule',
    'boundParamsEqualityRule',
    'boundParamsEqualityRule',
    'exprBoundParamArrowToBoundParamAssignabilityRule',
    'arrowsAssignabilityRule',
    'multipleExprOrBoundParamAssignabilityRule'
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(3), exprRef(6)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
    equalityRule(exprRef(4), arrowRef([exprRef(10)], exprRef(11))),
    assignabilityRule(boundParamRef(2), exprRef(10)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], freeParamRef(9))], resultRef(5))),
    exprTypeRule('b', arrowRef([exprRef(3)], boundParamRef(9))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(11))),
    assignabilityRule(exprRef(3), arrowRef([exprRef(100)], exprRef(101))),
    assignabilityRule(boundParamRef(9), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(3)),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "arrowsEqualityRule",
    "exprEqualityRule",
    "exprEqualityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(5), exprRef(9)),
    equalityRule(exprRef(4), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(boundParamRef(2), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(5)], freeParamRef(10))], resultRef(6))),
    exprTypeRule('b', arrowRef([exprRef(5)], boundParamRef(10))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(3), arrowRef([exprRef(100)], exprRef(101))),
    assignabilityRule(boundParamRef(10), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(5)),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "arrowsEqualityRule",
    "exprEqualityRule",
    "exprEqualityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(5), exprRef(9)),
    equalityRule(exprRef(4), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(boundParamRef(2), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(5)], freeParamRef(10))], resultRef(6))),
    exprTypeRule('b', arrowRef([exprRef(5)], boundParamRef(10))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(12))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(3), arrowRef([exprRef(100)], exprRef(101))),
    assignabilityRule(boundParamRef(10), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(5)),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "arrowsEqualityRule",
    "exprEqualityRule",
    "exprEqualityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    exprTypeRule('f', exprRef(6)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(7))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
    equalityRule(exprRef(4), exprRef(9)),
    equalityRule(exprRef(5), arrowRef([exprRef(10)], exprRef(11))),
    assignabilityRule(exprRef(4), exprRef(10)),
    equalityRule(exprRef(4), arrowRef([exprRef(12)], exprRef(13))),
    assignabilityRule(exprRef(6), exprRef(12)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], arrowRef([exprRef(6)], freeParamRef(13)))], resultRef(7))),
    exprTypeRule('b', arrowRef([exprRef(3)], arrowRef([exprRef(6)], boundParamRef(13)))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([exprRef(6)], boundParamRef(13))),
    exprTypeRule('e', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(11))),
    exprTypeRule('f', exprRef(6)),
    assignabilityRule(boundParamRef(13), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(6)),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprBoundParamEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(6))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
    equalityRule(exprRef(4), exprRef(8)),
    equalityRule(exprRef(5), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(4), exprRef(9)),
    equalityRule(exprRef(4), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(exprRef(10), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(3)], arrowRef([exprRef(10)], freeParamRef(12)))], resultRef(6))),
    exprTypeRule('b', arrowRef([exprRef(3)], arrowRef([exprRef(10)], boundParamRef(12)))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([exprRef(10)], boundParamRef(12))),
    exprTypeRule('e', arrowRef([arrowRef([exprRef(100)], exprRef(101))], exprRef(10))),
    assignabilityRule(boundParamRef(12), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(10)),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprBoundParamEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(6))),
    equalityRule(exprRef(4), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(2), exprRef(7)),
    equalityRule(exprRef(8), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(3), exprRef(9)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(exprRef(5), exprRef(11)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([exprRef(5)], freeParamRef(12))], resultRef(6))),
    exprTypeRule('b', arrowRef([exprRef(5)], boundParamRef(12))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([exprRef(100)], exprRef(101))], arrowRef([exprRef(9)], exprRef(10)))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(3), exprRef(9)),
    assignabilityRule(boundParamRef(12), exprRef(101)),
    assignabilityRule(exprRef(100), exprRef(5)),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule"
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
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(5))),
    equalityRule(exprRef(4), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
    equalityRule(exprRef(7), arrowRef([exprRef(8)], exprRef(9))),
    assignabilityRule(exprRef(3), exprRef(8)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(10)], exprRef(11))),
    assignabilityRule(exprRef(4), exprRef(10)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(100)], arrowRef([freeParamRef(104)], exprRef(9)))], freeParamRef(11))], resultRef(5))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(100)], arrowRef([boundParamRef(104)], exprRef(9)))], boundParamRef(11))),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', arrowRef([arrowRef([arrowRef([exprRef(106)], arrowRef([exprRef(108)], exprRef(109)))], exprRef(103))], arrowRef([exprRef(8)], exprRef(9)))),
    assignabilityRule(exprRef(3), exprRef(8)),
    assignabilityRule(boundParamRef(11), exprRef(103)),
    assignabilityRule(exprRef(109), exprRef(9)),
    assignabilityRule(boundParamRef(100), intersectionRef([arrowRef([arrowRef([exprRef(106)], arrowRef([exprRef(108)], exprRef(109)))], exprRef(103)), exprRef(106)])),
    assignabilityRule(boundParamRef(104), intersectionRef([exprRef(8), exprRef(108)])),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule"
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 35 test', () => {
  // const a = (b) => {
  //   b(b)(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', boundParamRef(2)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(3))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(4)], exprRef(5))),
    assignabilityRule(boundParamRef(2), exprRef(4)),
    equalityRule(exprRef(5), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(boundParamRef(2), exprRef(6)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(100)], arrowRef([freeParamRef(104)], freeParamRef(105)))], arrowRef([arrowRef([freeParamRef(102)], arrowRef([freeParamRef(106)], freeParamRef(107)))], freeParamRef(7)))], resultRef(3))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(100)], arrowRef([boundParamRef(104)], boundParamRef(105)))], arrowRef([arrowRef([boundParamRef(102)], arrowRef([boundParamRef(106)], boundParamRef(107)))], boundParamRef(7)))),
    assignabilityRule(boundParamRef(100), arrowRef([boundParamRef(100)], arrowRef([boundParamRef(104)], boundParamRef(105)))),
    assignabilityRule(boundParamRef(102), arrowRef([boundParamRef(100)], arrowRef([boundParamRef(104)], boundParamRef(105)))),
    assignabilityRule(boundParamRef(104), arrowRef([boundParamRef(102)], arrowRef([boundParamRef(106)], boundParamRef(107)))),
    assignabilityRule(boundParamRef(106), arrowRef([boundParamRef(102)], arrowRef([boundParamRef(106)], boundParamRef(107)))),
    assignabilityRule(boundParamRef(7), intersectionRef([boundParamRef(105), boundParamRef(107)])),
  ]

  const appliedRules = [
    'boundParamExprArrowEqualityRule',
    'boundParamExprArrowEqualityRule',
    'boundParamBoundParamArrowEqualityRule',
    'boundParamBoundParamArrowEqualityRule',
    'exprArrowEqualityRule',
    'exprBoundParamArrowToBoundParamAssignabilityRule',
    'exprBoundParamArrowToBoundParamAssignabilityRule',
    'arrowsAssignabilityRule',
    'exprBoundParamArrowToBoundParamAssignabilityRule',
    'arrowsAssignabilityRule',
    'exprBoundParamArrowToBoundParamAssignabilityRule',
    'arrowsAssignabilityRule',
    'arrowsAssignabilityRule',
    'multipleExprOrBoundParamAssignabilityRule'
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 36 test', () => {
  // const a = (b) => {
  //   b(b(b))
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', boundParamRef(2)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2)], resultRef(3))),
    equalityRule(boundParamRef(2), arrowRef([exprRef(4)], exprRef(5))),
    assignabilityRule(boundParamRef(2), exprRef(4)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(6)], exprRef(7))),
    assignabilityRule(exprRef(5), exprRef(6)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(100)], freeParamRef(101))], freeParamRef(7))], resultRef(3))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(100)], boundParamRef(101))], boundParamRef(7))),
    assignabilityRule(boundParamRef(100), arrowRef([boundParamRef(100)], boundParamRef(101))),
    assignabilityRule(boundParamRef(7), intersectionRef([arrowRef([boundParamRef(100)], boundParamRef(101)), boundParamRef(101)])),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "arrowsEqualityRule",
    "boundParamsEqualityRule",
    "boundParamsEqualityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule"
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 37 test', () => {
  // const a = (b, c) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   d(c)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(6))),
    equalityRule(boundParamRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(3), exprRef(7)),
    equalityRule(exprRef(8), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(boundParamRef(3), exprRef(9)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(boundParamRef(3), exprRef(11)),
    equalityRule(exprRef(4), arrowRef([exprRef(13)], exprRef(14))),
    assignabilityRule(exprRef(5), exprRef(13)),
    equalityRule(exprRef(4), arrowRef([exprRef(15)], exprRef(16))),
    assignabilityRule(boundParamRef(3), exprRef(15)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(104)], arrowRef([freeParamRef(112)], freeParamRef(113)))], freeParamRef(12)), arrowRef([arrowRef([freeParamRef(100)], arrowRef([freeParamRef(108)], exprRef(121)))], arrowRef([arrowRef([freeParamRef(102)], arrowRef([freeParamRef(110)], exprRef(123)))], freeParamRef(10)))], resultRef(6))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(104)], arrowRef([boundParamRef(112)], boundParamRef(113)))], boundParamRef(12))),
    exprTypeRule('c', arrowRef([arrowRef([boundParamRef(100)], arrowRef([boundParamRef(108)], exprRef(121)))], arrowRef([arrowRef([boundParamRef(102)], arrowRef([boundParamRef(110)], exprRef(123)))], boundParamRef(10)))),
    exprTypeRule('d', arrowRef([arrowRef([arrowRef([exprRef(116)], arrowRef([exprRef(120)], exprRef(121)))], arrowRef([arrowRef([exprRef(118)], arrowRef([exprRef(122)], exprRef(123)))], exprRef(115)))], exprRef(16))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(5), arrowRef([arrowRef([exprRef(116)], arrowRef([exprRef(120)], exprRef(121)))], arrowRef([arrowRef([exprRef(118)], arrowRef([exprRef(122)], exprRef(123)))], exprRef(115)))),
    assignabilityRule(boundParamRef(104), arrowRef([boundParamRef(100)], arrowRef([boundParamRef(108)], exprRef(121)))),
    assignabilityRule(boundParamRef(112), arrowRef([boundParamRef(102)], arrowRef([boundParamRef(110)], exprRef(123)))),
    assignabilityRule(boundParamRef(100), intersectionRef([arrowRef([boundParamRef(100)], arrowRef([boundParamRef(108)], exprRef(121))), exprRef(116)])),
    assignabilityRule(boundParamRef(102), intersectionRef([arrowRef([boundParamRef(100)], arrowRef([boundParamRef(108)], exprRef(121))), exprRef(118)])),
    assignabilityRule(boundParamRef(10), intersectionRef([exprRef(121), exprRef(123), boundParamRef(113), exprRef(115)])),
    assignabilityRule(boundParamRef(108), intersectionRef([arrowRef([boundParamRef(102)], arrowRef([boundParamRef(110)], exprRef(123))), exprRef(120)])),
    assignabilityRule(boundParamRef(110), intersectionRef([arrowRef([boundParamRef(102)], arrowRef([boundParamRef(110)], exprRef(123))), exprRef(122)])),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "arrowsEqualityRule",
    "exprEqualityRule",
    "exprEqualityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule"
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 38 test', () => {
  // const a = (b, c) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   d(b)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(6))),
    equalityRule(boundParamRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(3), exprRef(7)),
    equalityRule(exprRef(8), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(boundParamRef(3), exprRef(9)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(boundParamRef(3), exprRef(11)),
    equalityRule(exprRef(4), arrowRef([exprRef(13)], exprRef(14))),
    assignabilityRule(exprRef(5), exprRef(13)),
    equalityRule(exprRef(4), arrowRef([exprRef(15)], exprRef(16))),
    assignabilityRule(boundParamRef(2), exprRef(15)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(104)], arrowRef([freeParamRef(112)], exprRef(117)))], freeParamRef(12)), arrowRef([arrowRef([freeParamRef(100)], arrowRef([freeParamRef(108)], freeParamRef(109)))], arrowRef([arrowRef([freeParamRef(102)], arrowRef([freeParamRef(110)], freeParamRef(111)))], freeParamRef(10)))], resultRef(6))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(104)], arrowRef([boundParamRef(112)], exprRef(117)))], boundParamRef(12))),
    exprTypeRule('c', arrowRef([arrowRef([boundParamRef(100)], arrowRef([boundParamRef(108)], boundParamRef(109)))], arrowRef([arrowRef([boundParamRef(102)], arrowRef([boundParamRef(110)], boundParamRef(111)))], boundParamRef(10)))),
    exprTypeRule('d', arrowRef([arrowRef([arrowRef([exprRef(114)], arrowRef([exprRef(116)], exprRef(117)))], exprRef(107))], exprRef(16))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(5), arrowRef([arrowRef([exprRef(114)], arrowRef([exprRef(116)], exprRef(117)))], exprRef(107))),
    assignabilityRule(boundParamRef(100), arrowRef([boundParamRef(100)], arrowRef([boundParamRef(108)], boundParamRef(109)))),
    assignabilityRule(boundParamRef(102), arrowRef([boundParamRef(100)], arrowRef([boundParamRef(108)], boundParamRef(109)))),
    assignabilityRule(boundParamRef(12), exprRef(107)),
    assignabilityRule(boundParamRef(108), arrowRef([boundParamRef(102)], arrowRef([boundParamRef(110)], boundParamRef(111)))),
    assignabilityRule(boundParamRef(110), arrowRef([boundParamRef(102)], arrowRef([boundParamRef(110)], boundParamRef(111)))),
    assignabilityRule(boundParamRef(104), intersectionRef([arrowRef([boundParamRef(100)], arrowRef([boundParamRef(108)], boundParamRef(109))), exprRef(114)])),
    assignabilityRule(boundParamRef(10), intersectionRef([boundParamRef(109), boundParamRef(111), exprRef(117)])),
    assignabilityRule(boundParamRef(112), intersectionRef([arrowRef([boundParamRef(102)], arrowRef([boundParamRef(110)], boundParamRef(111))), exprRef(116)])),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "arrowsEqualityRule",
    "exprEqualityRule",
    "exprEqualityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule"
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 39 test', () => {
  // const a = (b, c) => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   c(d)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', boundParamRef(2)),
    exprTypeRule('c', boundParamRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([freeParamRef(2), freeParamRef(3)], resultRef(6))),
    equalityRule(boundParamRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(boundParamRef(3), exprRef(7)),
    equalityRule(exprRef(8), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(boundParamRef(3), exprRef(9)),
    equalityRule(boundParamRef(2), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(boundParamRef(3), exprRef(11)),
    equalityRule(exprRef(4), arrowRef([exprRef(13)], exprRef(14))),
    assignabilityRule(exprRef(5), exprRef(13)),
    equalityRule(boundParamRef(3), arrowRef([exprRef(15)], exprRef(16))),
    assignabilityRule(exprRef(4), exprRef(15)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([arrowRef([arrowRef([freeParamRef(104)], arrowRef([freeParamRef(110)], freeParamRef(111)))], freeParamRef(12)), arrowRef([arrowRef([freeParamRef(100)], arrowRef([freeParamRef(106)], exprRef(113)))], arrowRef([arrowRef([freeParamRef(102)], arrowRef([freeParamRef(108)], freeParamRef(109)))], freeParamRef(10)))], resultRef(6))),
    exprTypeRule('b', arrowRef([arrowRef([boundParamRef(104)], arrowRef([boundParamRef(110)], boundParamRef(111)))], boundParamRef(12))),
    exprTypeRule('c', arrowRef([arrowRef([boundParamRef(100)], arrowRef([boundParamRef(106)], exprRef(113)))], arrowRef([arrowRef([boundParamRef(102)], arrowRef([boundParamRef(108)], boundParamRef(109)))], boundParamRef(10)))),
    exprTypeRule('d', arrowRef([exprRef(13)], arrowRef([exprRef(112)], exprRef(113)))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(5), exprRef(13)),
    assignabilityRule(boundParamRef(102), arrowRef([boundParamRef(100)], arrowRef([boundParamRef(106)], exprRef(113)))),
    assignabilityRule(boundParamRef(104), arrowRef([boundParamRef(100)], arrowRef([boundParamRef(106)], exprRef(113)))),
    assignabilityRule(boundParamRef(108), arrowRef([boundParamRef(102)], arrowRef([boundParamRef(108)], boundParamRef(109)))),
    assignabilityRule(boundParamRef(110), arrowRef([boundParamRef(102)], arrowRef([boundParamRef(108)], boundParamRef(109)))),
    assignabilityRule(boundParamRef(100), intersectionRef([arrowRef([boundParamRef(100)], arrowRef([boundParamRef(106)], exprRef(113))), exprRef(13)])),
    assignabilityRule(boundParamRef(10), intersectionRef([exprRef(113), boundParamRef(109), boundParamRef(111)])),
    assignabilityRule(boundParamRef(106), intersectionRef([arrowRef([boundParamRef(102)], arrowRef([boundParamRef(108)], boundParamRef(109))), exprRef(112)])),
  ]

  const appliedRules = [
    "boundParamExprArrowEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamExprArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "arrowsEqualityRule",
    "arrowToAtomEqualityRule",
    "boundParamBoundParamArrowEqualityRule",
    "boundParamsEqualityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToBoundParamAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprToBoundParamHavingArrowAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprLikeToBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule"
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})

Deno.test('Case 40 test', () => {
  // const a = () => {
  //   c(c)(c)
  //   b(c)
  //   d(e)
  //   c(d)
  // }
  const rules = [
    exprTypeRule('$1', exprRef(1)),
    exprTypeRule('b', exprRef(2)),
    exprTypeRule('c', exprRef(3)),
    exprTypeRule('d', exprRef(4)),
    exprTypeRule('e', exprRef(5)),
    equalityRule(exprRef(1), arrowRef([], resultRef(6))),
    equalityRule(exprRef(3), arrowRef([exprRef(7)], exprRef(8))),
    assignabilityRule(exprRef(3), exprRef(7)),
    equalityRule(exprRef(8), arrowRef([exprRef(9)], exprRef(10))),
    assignabilityRule(exprRef(3), exprRef(9)),
    equalityRule(exprRef(2), arrowRef([exprRef(11)], exprRef(12))),
    assignabilityRule(exprRef(3), exprRef(11)),
    equalityRule(exprRef(4), arrowRef([exprRef(13)], exprRef(14))),
    assignabilityRule(exprRef(5), exprRef(13)),
    equalityRule(exprRef(3), arrowRef([exprRef(15)], exprRef(16))),
    assignabilityRule(exprRef(4), exprRef(15)),
  ]

  const resultRules = [
    exprTypeRule('$1', arrowRef([], resultRef(6))),
    exprTypeRule('b', arrowRef([arrowRef([exprRef(104)], arrowRef([exprRef(110)], exprRef(111)))], exprRef(12))),
    exprTypeRule('c', arrowRef([arrowRef([exprRef(100)], arrowRef([exprRef(106)], exprRef(107)))], arrowRef([arrowRef([exprRef(102)], arrowRef([exprRef(108)], exprRef(109)))], exprRef(10)))),
    exprTypeRule('d', arrowRef([exprRef(13)], exprRef(14))),
    exprTypeRule('e', exprRef(5)),
    assignabilityRule(exprRef(5), exprRef(13)),
    assignabilityRule(exprRef(102), arrowRef([exprRef(100)], arrowRef([exprRef(106)], exprRef(107)))),
    assignabilityRule(exprRef(104), arrowRef([exprRef(100)], arrowRef([exprRef(106)], exprRef(107)))),
    assignabilityRule(exprRef(14), arrowRef([exprRef(106)], exprRef(107))),
    assignabilityRule(exprRef(106), arrowRef([exprRef(102)], arrowRef([exprRef(108)], exprRef(109)))),
    assignabilityRule(exprRef(108), arrowRef([exprRef(102)], arrowRef([exprRef(108)], exprRef(109)))),
    assignabilityRule(exprRef(110), arrowRef([exprRef(102)], arrowRef([exprRef(108)], exprRef(109)))),
    assignabilityRule(exprRef(100), intersectionRef([arrowRef([exprRef(100)], arrowRef([exprRef(106)], exprRef(107))), exprRef(13)])),
    assignabilityRule(exprRef(10), intersectionRef([exprRef(107), exprRef(109), exprRef(111)])),
  ]

  const appliedRules = [
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "exprArrowEqualityRule",
    "arrowsEqualityRule",
    "arrowToAtomEqualityRule",
    "exprEqualityRule",
    "exprArrowEqualityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "exprBoundParamArrowToExprAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "arrowsAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule",
    "multipleExprOrBoundParamAssignabilityRule"
  ]

  const result = unifyState({ nextRefId: 100, rules })

  assertEquals(result.state.rules, resultRules)
  assertEquals(result.unifiers, appliedRules)
})
