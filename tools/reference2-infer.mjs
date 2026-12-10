// Модуль 2 reference2: граф из исходника. `node tools/reference2-infer.mjs 'код'` — дамп графа; `--smoke [N]` — корпус и N сгенерированных программ без падений (после `node tools/dev.mjs snapshot tmp`)
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import { generate, illTyped, makeRandom, optionsOf, render } from './gen.mjs'

const load = async (path) => import(pathToFileURL(`/tmp/holyscript-build/src/${path}`).href)
const { getTokensFromSourceCode } = await load('lexer.js')
const { parseCst } = await load('cst-parser.js')
const { parseRootCstNode } = await load('parser.js')
const { inferRootConst } = await load('reference2/infer.js')
const { showType } = await load('reference2/graph.js')
const either = await import(pathToFileURL('/home/claude/holyscript/node_modules/@awerlogus/data-types/lib/either.js').href)

const parse = (source) => {
  const tokens = getTokensFromSourceCode(source)

  if (tokens.errors.length > 0) {
    return undefined
  }

  const cst = parseCst(tokens.tokens)

  return either.isLeft(cst) ? undefined : parseRootCstNode(either.get(cst))
}

const collect = (type, seen) => {
  if (type.kind === 'var') {
    if (seen.has(type)) {
      return
    }

    seen.add(type)
    type.lower.forEach((bound) => collect(bound, seen))
    type.upper.forEach((bound) => collect(bound, seen))
  } else if (type.kind === 'arrow') {
    type.params.forEach((param) => collect(param, seen))
    collect(type.result, seen)
  } else if (type.kind === 'await-sink') {
    collect(type.target, seen)
  } else if ('inner' in type) {
    collect(type.inner, seen)
  }
}

const dump = (inferred) => {
  const vars = new Set()

  collect(inferred.type, vars)
  inferred.globals.forEach((variable) => collect(variable, vars))

  const lines = [`type: ${showType(inferred.type)}`]

  for (const variable of [...vars].sort((a, b) => a.id - b.id)) {
    const global = [...inferred.globals].find(([, value]) => value === variable)

    lines.push(`  ${showType(variable)}${global === undefined ? '' : ` (глобал ${global[0]})`}: ${variable.lower.map(showType).join(' | ') || '⊥'} ≤ · ≤ ${variable.upper.map(showType).join(' & ') || '⊤'}`)
  }

  return lines.join('\n')
}

const args = process.argv.slice(2)

if (args[0] !== '--smoke') {
  const root = parse(args[0])

  root.statements.forEach((rootConst) => console.log(dump(inferRootConst(rootConst))))
} else {
  const count = Number(args[1] ?? 0)
  const corpus = readFileSync('/home/claude/holyscript/src/compiler.test.ts', 'utf8').split(/\n(?=Deno\.test\('Case)/).slice(1).filter((block) => !block.includes('assertThrows')).map((block) => [`case ${/Case (\d+)/.exec(block)[1]}`, /const sourceCode = `([\s\S]*?)`/.exec(block)[1]])
  const options = optionsOf(['--let', '--cb', '--join', '--shapes', '--ctl', '--ret', '--async'])
  const random = makeRandom(7)
  const generated = []

  while (generated.length < count) {
    const program = generate(random, options)

    if (!illTyped(program)) {
      generated.push([`gen ${generated.length}`, render(program)])
    }
  }

  const failures = new Map()
  let ok = 0, skipped = 0

  for (const [name, source] of [...corpus, ...generated]) {
    const root = parse(source)

    if (root === undefined) {
      skipped += 1

      continue
    }

    try {
      root.statements.forEach((rootConst) => inferRootConst(rootConst))
      ok += 1
    } catch (error) {
      const key = String(error.message).replace(/\$\d+@\d+/g, '$_').slice(0, 120)

      failures.set(key, [...(failures.get(key) ?? []), name])
    }
  }

  console.log(`ok ${ok}, не разобрано ${skipped}, упало ${[...failures.values()].flat().length}`)

  for (const [key, names] of failures) {
    console.log(`${names.length}× ${key}  (${names.slice(0, 3).join(', ')})`)
  }
}
