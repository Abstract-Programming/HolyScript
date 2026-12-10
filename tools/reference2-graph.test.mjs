// Юнит-тесты модуля 1 reference2 (граф ограничений, D1–D3); запуск: node --test tools/reference2-graph.test.mjs (после `node tools/dev.mjs snapshot tmp`)
import { test } from 'node:test'
import assert from 'node:assert'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const g = await import(pathToFileURL(join(tmpdir(), 'holyscript-build', 'src', 'reference2', 'graph.js')).href)
const { arrow, awaitInto, booleanType, constrain, form, levelOf, newGraph, newVar, showType, voidType } = g

test('параметры стрелки контравариантны, результат ковариантен', () => {
  const graph = newGraph(), a = newVar(graph, 0), b = newVar(graph, 0)

  constrain(graph, arrow([booleanType], b), arrow([a], voidType))
  assert.deepStrictEqual(a.upper, [booleanType])
  assert.deepStrictEqual(b.upper, [voidType])
  assert.deepStrictEqual(a.lower, [])
})

test('границы текут по цепочке переменных', () => {
  const graph = newGraph(), a = newVar(graph, 0), b = newVar(graph, 0), c = newVar(graph, 0)

  constrain(graph, a, b)
  constrain(graph, b, c)
  constrain(graph, booleanType, a)
  assert.ok(b.lower.includes(booleanType))
  assert.ok(c.lower.includes(booleanType))
  constrain(graph, c, booleanType)
  assert.deepStrictEqual(c.upper, [booleanType])
  assert.deepStrictEqual(a.upper, [b])
  assert.deepStrictEqual(b.upper, [c])
})

test('цикл переменных завершается', () => {
  const graph = newGraph(), a = newVar(graph, 0), b = newVar(graph, 0)

  constrain(graph, a, b)
  constrain(graph, b, a)
  constrain(graph, booleanType, a)
  assert.ok(a.lower.includes(booleanType) && b.lower.includes(booleanType))
})

test('формы ковариантны, разные формы несовместимы', () => {
  const graph = newGraph(), a = newVar(graph, 0)

  constrain(graph, form('promise', a), form('promise', booleanType))
  assert.deepStrictEqual(a.upper, [booleanType])
  assert.throws(() => constrain(graph, form('promise', a), form('iterable', a)))
  assert.throws(() => constrain(graph, form('iterable', a), form('async-iterable', a)))
})

test('несовместимые типы и арность — ошибка', () => {
  const graph = newGraph()

  assert.throws(() => constrain(graph, booleanType, voidType))
  assert.throws(() => constrain(graph, arrow([booleanType], voidType), booleanType))
  assert.throws(() => constrain(graph, arrow([booleanType], voidType), arrow([], voidType)))
})

test('переменная глубже собеседника извлекается на его уровень', () => {
  const graph = newGraph(), shallow = newVar(graph, 0), deep = newVar(graph, 1)

  constrain(graph, shallow, arrow([deep], voidType))
  const [bound] = shallow.upper

  assert.strictEqual(bound.kind, 'arrow')
  assert.strictEqual(levelOf(bound), 0)
  assert.ok(deep.upper.includes(bound.params[0]), showType(bound))
})

test('извлечение сохраняет нижние границы глубокой переменной', () => {
  const graph = newGraph(), shallow = newVar(graph, 0), deep = newVar(graph, 1)

  constrain(graph, booleanType, deep)
  constrain(graph, form('iterable', deep), shallow)
  assert.strictEqual(shallow.lower.length, 1)
  assert.strictEqual(levelOf(shallow.lower[0]), 0)
  assert.ok(shallow.lower[0].inner.kind === 'var' && shallow.lower[0].inner.level === 0)
})

test('awaitInto: промис разворачивается рекурсивно, не-промис проходит как есть', () => {
  const graph = newGraph(), r = newVar(graph, 0), q = newVar(graph, 0)

  awaitInto(graph, form('promise', form('promise', booleanType)), r)
  assert.deepStrictEqual(r.lower, [booleanType])
  awaitInto(graph, voidType, q)
  assert.deepStrictEqual(q.lower, [voidType])
})

test('awaitInto: переменная откладывает развёртку, нижние границы после тоже разворачиваются', () => {
  const graph = newGraph(), a = newVar(graph, 0), r = newVar(graph, 0)

  awaitInto(graph, a, r)
  constrain(graph, form('promise', booleanType), a)
  constrain(graph, voidType, a)
  assert.deepStrictEqual(r.lower, [booleanType, voidType])
})

test('awaitInto: переменная внутри промиса тоже ждёт', () => {
  const graph = newGraph(), b = newVar(graph, 0), r = newVar(graph, 0)

  awaitInto(graph, form('promise', b), r)
  constrain(graph, form('promise', booleanType), b)
  assert.deepStrictEqual(r.lower, [booleanType])
})

test('awaitInto: цель на уровне глубже переменной извлекается', () => {
  const graph = newGraph(), shallow = newVar(graph, 0), deepTarget = newVar(graph, 1)

  awaitInto(graph, shallow, deepTarget)
  const [sink] = shallow.upper

  assert.strictEqual(sink.kind, 'await-sink')
  constrain(graph, booleanType, shallow)
  const [fresh] = deepTarget.lower

  assert.strictEqual(fresh.kind, 'var')
  assert.strictEqual(fresh.level, 0)
  assert.deepStrictEqual(fresh.lower, [booleanType])
})
