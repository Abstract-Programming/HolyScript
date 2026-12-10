// Диагностика модуля 2 reference2: достижимость между переменными термов в графе эталона и в графе компилятора (`onRawGraph`); критерий качества — tsc, это лишь сверка независимых построений слоя D
// node tools/reference2-compare.mjs 'код'          — разбор одной программы
// node tools/reference2-compare.mjs --run N [seed] — корпус и N сгенерированных программ
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import { generate, illTyped, makeRandom, optionsOf, render } from './gen.mjs'

const load = async (path) => import(pathToFileURL(`/tmp/holyscript-build/src/${path}`).href)
const { getTokensFromSourceCode } = await load('lexer.js')
const { parseCst } = await load('cst-parser.js')
const { parseRootCstNode } = await load('parser.js')
const { compileSourceCode } = await load('compiler.js')
const { inferRootConst } = await load('reference2/infer.js')
const either = await import(pathToFileURL('/home/claude/holyscript/node_modules/@awerlogus/data-types/lib/either.js').href)

const parse = (source) => {
  const tokens = getTokensFromSourceCode(source)

  if (tokens.errors.length > 0) {
    return undefined
  }

  const cst = parseCst(tokens.tokens)

  return either.isLeft(cst) ? undefined : parseRootCstNode(either.get(cst))
}

const preorder = (node, result = []) => {
  if (node === null || typeof node !== 'object') {
    return result
  }

  if (Array.isArray(node)) {
    node.forEach((item) => preorder(item, result))

    return result
  }

  if (typeof node.type === 'string') {
    result.push(node)
  }

  Object.values(node).forEach((value) => preorder(value, result))

  return result
}

const rawGraphs = (source) => {
  const graphs = []
  const log = console.log

  console.log = () => {}

  try {
    compileSourceCode(source, { debug: false, onRawGraph: (graph) => graphs.push(graph) })
  } finally {
    console.log = log
  }

  return graphs
}

const closure = (edges, start) => {
  const reached = new Set([start])
  const stack = [start]

  while (stack.length > 0) {
    for (const next of edges.get(stack.pop()) ?? []) {
      if (!reached.has(next)) {
        reached.add(next)
        stack.push(next)
      }
    }
  }

  return reached
}

const head = (bound) => bound.kind === 'arrow' ? `arrow/${bound.params.length}` : bound.kind

const compilerLower = (variable) => variable.lowerBounds
const compilerUpper = (variable) => variable.upperBounds
const referenceLower = (variable) => variable.lower
const referenceUpper = (variable) => variable.upper

// Головы нижних (вниз по обратным рёбрам) и верхних границ в замыкании: `awaited` и `await-sink` — внутренние приёмы каждого графа, не сравниваются
const heads = (edges, reverse, start, lowerOf, upperOf) => {
  const lower = new Set(), upper = new Set()

  for (const variable of closure(reverse, start)) {
    lowerOf(variable).filter((bound) => bound.kind !== 'var' && bound.kind !== 'awaited' && bound.kind !== 'await-sink').forEach((bound) => lower.add(head(bound)))
  }

  for (const variable of closure(edges, start)) {
    upperOf(variable).filter((bound) => bound.kind !== 'var' && bound.kind !== 'awaited' && bound.kind !== 'await-sink').forEach((bound) => upper.add(head(bound)))
  }

  return `⊥:${[...lower].sort().join(',')} ⊤:${[...upper].sort().join(',')}`
}

const reverseOf = (edges) => {
  const reverse = new Map()

  for (const [from, targets] of edges) {
    for (const to of targets) {
      addEdge(reverse, to, from)
    }
  }

  return reverse
}

const addEdge = (edges, from, to) => {
  edges.set(from, (edges.get(from) ?? new Set()).add(to))
}

const compilerEdges = (vars) => {
  const edges = new Map()
  const seen = new Set()
  const stack = [...vars]

  while (stack.length > 0) {
    const variable = stack.pop()

    if (seen.has(variable)) {
      continue
    }

    seen.add(variable)

    for (const bound of variable.upperBounds) {
      if (bound.kind === 'var') {
        addEdge(edges, variable, bound)
        stack.push(bound)
      }
    }

    for (const bound of variable.lowerBounds) {
      if (bound.kind === 'var') {
        addEdge(edges, bound, variable)
        stack.push(bound)
      }
    }

    for (const deeper of variable.deeperInputs) {
      addEdge(edges, deeper, variable)
      stack.push(deeper)
    }
  }

  return edges
}

const referenceEdges = (vars) => {
  const edges = new Map()
  const seen = new Set()
  const stack = [...vars]

  while (stack.length > 0) {
    const variable = stack.pop()

    if (seen.has(variable)) {
      continue
    }

    seen.add(variable)

    for (const bound of variable.upper) {
      if (bound.kind === 'var') {
        addEdge(edges, variable, bound)
        stack.push(bound)
      }
    }

    for (const bound of variable.lower) {
      if (bound.kind === 'var') {
        addEdge(edges, bound, variable)
        stack.push(bound)
      }
    }
  }

  return edges
}

// Возвращает { pairs, mismatches: [{ from, to, compiler, reference }] } для одного корневого `const`
const compareRootConst = (rootConst, raw) => {
  const reference = inferRootConst(rootConst)
  const nodes = preorder(rootConst.value)
  const index = new Map(nodes.map((node, position) => [node, position]))
  const [rootArrow] = raw.termsTypes.keys()
  const rawNodes = preorder(rootArrow)
  const rawIndex = new Map(rawNodes.map((node, position) => [node, position]))
  const pairs = []

  for (const [term, variable] of raw.termsTypes) {
    const position = rawIndex.get(term)
    const mine = reference.termsTypes.get(nodes[position])

    if (position !== undefined && mine !== undefined && mine.kind === 'var') {
      pairs.push({ compiler: variable, label: `${term.type}${term.name === undefined ? '' : ` ${term.name}`}#${position}`, reference: mine })
    }
  }

  const compilerGraph = compilerEdges(pairs.map((pair) => pair.compiler))
  const referenceGraph = referenceEdges(pairs.map((pair) => pair.reference))
  const mismatches = []
  const compilerReverse = reverseOf(compilerGraph)
  const referenceReverse = reverseOf(referenceGraph)
  let compared = 0

  for (const pair of pairs) {
    const inCompiler = heads(compilerGraph, compilerReverse, pair.compiler, compilerLower, compilerUpper)
    const inReference = heads(referenceGraph, referenceReverse, pair.reference, referenceLower, referenceUpper)

    compared += 1

    if (inCompiler !== inReference) {
      mismatches.push({ compiler: inCompiler, from: pair.label, reference: inReference, to: 'головы' })
    }
  }

  for (const from of pairs) {
    const compilerReach = closure(compilerGraph, from.compiler)
    const referenceReach = closure(referenceGraph, from.reference)

    for (const to of pairs) {
      if (from.compiler === to.compiler || from.reference === to.reference) {
        continue
      }

      compared += 1

      const inCompiler = compilerReach.has(to.compiler)
      const inReference = referenceReach.has(to.reference)

      if (inCompiler !== inReference) {
        mismatches.push({ compiler: inCompiler ? 'да' : 'нет', from: from.label, reference: inReference ? 'да' : 'нет', to: to.label })
      }
    }
  }

  return { compared, mismatches }
}

const compareSource = (source) => {
  const root = parse(source)
  const graphs = rawGraphs(source)
  const results = root.statements.map((rootConst, position) => compareRootConst(rootConst, graphs[position]))

  return { compared: results.reduce((sum, item) => sum + item.compared, 0), mismatches: results.flatMap((item) => item.mismatches) }
}

const args = process.argv.slice(2)

if (args[0] !== '--run') {
  const result = compareSource(args[0])

  console.log(`сравнено ${result.compared}, расхождений ${result.mismatches.length}`)
  result.mismatches.forEach((item) => console.log(`  ${item.from} → ${item.to}: компилятор ${item.compiler}, эталон ${item.reference}`))
} else {
  const count = Number(args[1] ?? 0)
  const corpus = readFileSync('/home/claude/holyscript/src/compiler.test.ts', 'utf8').split(/\n(?=Deno\.test\('Case)/).slice(1).filter((block) => !block.includes('assertThrows')).map((block) => [`case ${/Case (\d+)/.exec(block)[1]}`, /const sourceCode = `([\s\S]*?)`/.exec(block)[1]])
  const options = optionsOf(['--let', '--cb', '--join', '--shapes', '--ctl', '--ret', '--async'])
  const random = makeRandom(Number(args[2] ?? 7))
  const generated = []

  while (generated.length < count) {
    const program = generate(random, options)

    if (!illTyped(program)) {
      generated.push([`gen ${generated.length}`, render(program)])
    }
  }

  let compared = 0, mismatched = 0, programs = 0
  const shown = []
  const kinds = new Map()

  for (const [name, source] of [...corpus, ...generated]) {
    try {
      const result = compareSource(source)

      compared += result.compared
      programs += 1

      if (result.mismatches.length > 0) {
        mismatched += 1

        for (const item of result.mismatches) {
          const key = item.to === 'головы' ? `головы: компилятор ${item.compiler}, эталон ${item.reference}` : `рёбра: компилятор ${item.compiler}, эталон ${item.reference}`

          kinds.set(key, (kinds.get(key) ?? 0) + 1)
        }

        if (shown.length < 5) {
          shown.push([name, source, result.mismatches.slice(0, 4)])
        }
      }
    } catch (error) {
      console.log(`${name}: ${String(error.message).slice(0, 100)}`)
    }
  }

  console.log(`программ ${programs}, пар ${compared}, программ с расхождением ${mismatched}`)
  ;[...kinds].sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([key, count]) => console.log(`${count}× ${key}`))

  for (const [name, source, items] of shown) {
    console.log(`--- ${name}\n${source}`)
    items.forEach((item) => console.log(`  ${item.from} → ${item.to}: компилятор ${item.compiler}, эталон ${item.reference}`))
  }
}
