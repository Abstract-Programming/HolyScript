// Покрытие подобранных условий эталона: сколько программ задевает каждую ветку (корпус и случайные программы)
//   node tools/dev.mjs snapshot tmp
//   node tools/coverage.mjs [программ на набор флагов, 300] [seed, 1]
// Условие с нулём срабатываний в одном из исходов — не проверено ничем; `alone` — причина в одиночку решает исход
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { generate, illTyped, makeRandom, optionsOf, render } from './gen.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const build = join(tmpdir(), 'holyscript-build')
const { compileSourceCode } = await import(pathToFileURL(join(build, 'src/compiler.js')).href)
const { referenceSignature, ruleHits } = await import(pathToFileURL(join(build, 'src/reference/reference.js')).href)
const [, , countArg = '300', seedArg = '1'] = process.argv

// программы, задевшие условие (не число срабатываний): ключ → число программ
const programs = new Map()
const examples = new Map()

const measure = (code, origin) => {
  ruleHits.clear()

  try {
    compileSourceCode(code, { debug: false, onRawGraph: (raw) => { referenceSignature(raw) } })
  } catch {
    return
  }

  ruleHits.forEach((_, key) => {
    programs.set(key, (programs.get(key) ?? 0) + 1)

    if (!examples.has(key) || code.length < examples.get(key).code.length) {
      examples.set(key, { code, origin })
    }
  })
}

const corpus = Array.from(readFileSync(join(root, 'src/compiler.test.ts'), 'utf8').matchAll(/Deno\.test\('Case (\d+) test'[\s\S]*?const sourceCode = `([\s\S]*?)`/g), (match) => [match[1], match[2]])
const corpusPrograms = new Map()

corpus.forEach(([name, code]) => measure(code, `Case ${name}`))
programs.forEach((count, key) => corpusPrograms.set(key, count))
programs.clear()
examples.clear()

const sets = [[], ['--let'], ['--cb', '--let'], ['--cb', '--let', '--async', '--shapes'], ['--shapes', '--let'], ['--async', '--cb']]

sets.forEach((flags, index) => {
  const options = optionsOf(flags)
  const random = makeRandom(Number(seedArg) * 100 + index)

  for (let at = 0; at < Number(countArg); at++) {
    let program = generate(random, options)

    while (options.async && illTyped(program)) {
      program = generate(random, options)
    }

    measure(render(program), `gen ${flags.join(' ')}`)
  }
})

const rules = Array.from(new Set([...corpusPrograms.keys(), ...programs.keys()].map((key) => key.replace(/:(true|false)$/, '')))).toSorted()
const total = Number(countArg) * sets.length

console.log(`${'правило'.padEnd(36)} ${'исход'.padEnd(6)} ${'корпус'.padStart(7)} ${'фаззер'.padStart(8)}`)

rules.forEach((rule) => {
  ;['true', 'false'].forEach((outcome) => {
    const key = `${rule}:${outcome}`
    console.log(`${rule.padEnd(36)} ${outcome.padEnd(6)} ${String(corpusPrograms.get(key) ?? 0).padStart(7)} ${String(programs.get(key) ?? 0).padStart(8)}`)
  })
})

console.log(`\nпрограмм: корпус ${corpus.length}, фаззер ${total}`)

if (process.argv.includes('--examples')) {
  examples.forEach((value, key) => console.log(`\n#### ${key} (${value.origin})\n${value.code}`))
}
