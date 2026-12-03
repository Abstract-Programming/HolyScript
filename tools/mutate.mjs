// Мутации корпуса: берём кейс compiler.test.ts из фрагмента, применяем 1–2 случайные правки операторов тела и проверяем судьёй (ошибки эталона)
// Реалистичнее случайной генерации: структура взята из программ, которые реально писали.
//   node tools/dev.mjs snapshot tmp
//   node tools/mutate.mjs [мутантов, 300] [seed, 1] [--samples N]
// Правки: дубль, удаление, обмен соседних операторов, замена аргумента или головы вызова, добавление вызова, чтение аргумента через `let`, `x = имя` после `let`
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeRandom } from './gen.mjs'
import { judge } from './judge.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
const flag = (name, fallback) => argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback
const [countArg = '300', seedArg = '1'] = argv.filter((arg, index) => !arg.startsWith('--') && argv[index - 1] !== '--samples')
const samples = Number(flag('--samples', '120'))
const { random: rng } = makeRandom(Number(seedArg))
const pick = (list) => list[Math.floor(rng() * list.length)]

const verdict = (code) => {
  try {
    const { examples, ...counts } = judge(code, samples, 1)

    return counts.unsupported === true ? undefined : counts
  } catch {
    return undefined
  }
}

const defect = (counts) => counts.truth === 0 ? undefined : counts.referenceUnsound > 0 ? 'unsound' : counts.referenceIncomplete > 0 ? 'incomplete' : undefined

// текст кейса в тесте набран с отступом: убираем общий
const dedent = (text) => {
  const lines = text.split('\n').filter((line) => line.trim() !== '')
  const indent = Math.min(...lines.map((line) => /^ */.exec(line)[0].length))

  return lines.map((line) => line.slice(indent)).join('\n')
}

// корпус: кейсы из фрагмента, на которых у эталона нет ошибок
const cases = Array.from(readFileSync(join(root, 'src/compiler.test.ts'), 'utf8').matchAll(/Deno\.test\('Case (\d+) test'[\s\S]*?const sourceCode = `([\s\S]*?)`/g), (match) => [match[1], dedent(match[2])])
  .filter(([, source]) => /^const a = /.test(source))

// заголовок и операторы тела (закрывающие строки с отступом 2 принадлежат предыдущему оператору)
const split = (source) => {
  const lines = source.split('\n')
  const last = lines.lastIndexOf('}')
  const head = lines.findIndex((line) => /=> \{$/.test(line))

  if (head === -1 || last <= head) {
    return undefined
  }

  const statements = []

  lines.slice(head + 1, last).forEach((line) => {
    if (/^ {2}[^ )}]/.test(line) || statements.length === 0) {
      statements.push([line])
    } else {
      statements[statements.length - 1].push(line)
    }
  })

  return { head: lines.slice(0, head + 1), tail: lines.slice(last), statements: statements.map((statement) => statement.join('\n')) }
}

const join_ = (parts) => [...parts.head, ...parts.statements, ...parts.tail].join('\n')
const isLet = (statement) => /^ {2}let /.test(statement)
const simpleCall = /^ {2}([a-z])\(([a-z](?:, [a-z])*)\)$/

const mutations = [
  ['dup', (parts, names) => {
    const at = parts.statements.findIndex((statement) => !isLet(statement))

    return at === -1 ? undefined : { ...parts, statements: [...parts.statements.slice(0, at + 1), parts.statements[at], ...parts.statements.slice(at + 1)] }
  }],
  ['del', (parts) => {
    const choices = parts.statements.map((statement, index) => index).filter((index) => !isLet(parts.statements[index]))

    return choices.length < 2 ? undefined : { ...parts, statements: parts.statements.filter((_, index) => index !== pick(choices)) }
  }],
  ['swap', (parts) => {
    const at = Math.floor(rng() * (parts.statements.length - 1))

    return parts.statements.length < 2 || isLet(parts.statements[at]) || isLet(parts.statements[at + 1]) ? undefined : { ...parts, statements: parts.statements.map((statement, index) => index === at ? parts.statements[at + 1] : index === at + 1 ? parts.statements[at] : statement) }
  }],
  ['arg', (parts, names) => {
    const choices = parts.statements.map((statement, index) => index).filter((index) => simpleCall.test(parts.statements[index]))

    if (choices.length === 0) {
      return undefined
    }

    const index = pick(choices)
    const [, head, args] = simpleCall.exec(parts.statements[index])
    const list = args.split(', ')

    list[Math.floor(rng() * list.length)] = pick(names)

    return { ...parts, statements: parts.statements.map((statement, other) => other === index ? `  ${head}(${list.join(', ')})` : statement) }
  }],
  ['head', (parts, names) => {
    const choices = parts.statements.map((statement, index) => index).filter((index) => simpleCall.test(parts.statements[index]))

    if (choices.length === 0) {
      return undefined
    }

    const index = pick(choices)
    const [, , args] = simpleCall.exec(parts.statements[index])

    return { ...parts, statements: parts.statements.map((statement, other) => other === index ? `  ${pick(names)}(${args})` : statement) }
  }],
  ['add', (parts, names) => {
    const args = Array.from({ length: 1 + Math.floor(rng() * 2) }, () => pick(names)).join(', ')
    const at = Math.floor(rng() * (parts.statements.length + 1))

    return { ...parts, statements: [...parts.statements.slice(0, at), `  ${pick(names)}(${args})`, ...parts.statements.slice(at)] }
  }],
  ['viaLet', (parts, names) => {
    const index = parts.statements.findIndex((statement) => simpleCall.test(statement))
    const free = 'pqrstuvwxyz'.split('').find((letter) => !join_(parts).includes(letter))

    if (index === -1 || free === undefined) {
      return undefined
    }

    const [, head, args] = simpleCall.exec(parts.statements[index])
    const list = args.split(', ')
    const at = Math.floor(rng() * list.length)
    const original = list[at]

    list[at] = free

    return { ...parts, statements: [...parts.statements.slice(0, index), `  let ${free} = ${original}`, `  ${head}(${list.join(', ')})`, ...parts.statements.slice(index + 1)] }
  }],
  ['assign', (parts, names) => {
    const index = parts.statements.findIndex(isLet)

    if (index === -1) {
      return undefined
    }

    const name = /^ {2}let ([a-z])/.exec(parts.statements[index])[1]

    return { ...parts, statements: [...parts.statements.slice(0, index + 1), `  ${name} = ${pick(names)}`, ...parts.statements.slice(index + 1)] }
  }],
]

const shrink = (parts, kind) => {
  let current = parts

  for (let changed = true; changed;) {
    changed = false

    for (let index = 0; index < current.statements.length && current.statements.length > 1; index++) {
      const smaller = { ...current, statements: current.statements.filter((_, other) => other !== index) }
      const counts = verdict(join_(smaller))

      if (counts !== undefined && defect(counts) === kind) {
        current = smaller
        changed = true
        break
      }
    }
  }

  return current
}

const found = new Map()
const stats = { mutants: 0, judged: 0, silent: 0, bad: 0 }
const byMutation = new Map()

for (let index = 0; index < Number(countArg); index++) {
  const [, source] = pick(cases)
  const base = split(source)

  if (base === undefined) {
    continue
  }

  const names = Array.from(new Set(source.match(/\b[a-z]\b/g) ?? []))
  let parts = base
  const applied = []

  for (let step = 0; step < 1 + Math.floor(rng() * 2); step++) {
    const [name, mutate] = pick(mutations)
    const next = mutate(parts, names)

    if (next !== undefined) {
      parts = next
      applied.push(name)
    }
  }

  if (applied.length === 0) {
    continue
  }

  stats.mutants++

  const code = join_(parts)
  const counts = verdict(code)

  if (counts === undefined) {
    continue
  }

  stats.judged++
  stats.silent += counts.truth === 0 ? 1 : 0

  const kind = defect(counts)

  if (kind !== undefined) {
    stats.bad++
    applied.forEach((name) => byMutation.set(name, (byMutation.get(name) ?? 0) + 1))

    const small = shrink(parts, kind)
    const text = join_(small)

    if (!found.has(text)) {
      found.set(text, { counts: verdict(text), kind, applied })
    }
  }
}

found.forEach(({ counts, kind, applied }, code) => console.log(`--- эталон: ${kind} (${applied.join('+')})\n${code}\nистина ${counts.truth}/${counts.total}; эталон: ложных принятий ${counts.referenceUnsound}, отказов ${counts.referenceIncomplete}; компилятор: ${counts.compilerUnsound}/${counts.compilerIncomplete}\n`))
console.log(`кейсов в корпусе: ${cases.length}; мутантов: ${stats.mutants}, проверено: ${stats.judged} (без истинных входов: ${stats.silent})`)
console.log(`ошибки у эталона: ${stats.bad}; уникальных минимальных программ: ${found.size}; по правкам: ${Array.from(byMutation, ([name, count]) => `${name} ${count}`).join(', ')}`)
