// Различающие входы для проверки минимальности (журнал 1.69): для каждой верной печати эталона и каждого упрощающего хода, не меняющего вердикты на выборках судьи,
// модель ищет вход, на котором печать и упрощение расходятся; такие входы проверяются по tsc (`judge` с `forced`).
// Исходы по ходу: «нужен» — истина совпала с печатью (упрощение ошибается: ход вынужден); «упрощение верно» — истина совпала с упрощением (печать избыточна или неверна);
// «оба неверны»; «не найден» — вход, различающий их по модели, не найден (эквивалентны по модели и пулу).
// Использование: node tools/discriminate.mjs выгрузка.jsonl [...] [--tries N] [--per M] [--limit K]
import { readFileSync, existsSync, unlinkSync } from 'node:fs'
import { parsedOf, modelWith } from './tsmodel.mjs'
import { loss, neighbours, score, lossy } from './synth-core.mjs'
import { judge } from './judge.mjs'

const argv = process.argv.slice(2)
const option = (flag, fallback) => argv.includes(flag) ? Number(argv[argv.indexOf(flag) + 1]) : fallback
const tries = option('--tries', 4000)
const perMove = option('--per', 3)
const limit = option('--limit', 1000)
const control = argv.includes('--control') // контроль конвейера: ходы, которые строки судьи уже различают (счёт > 0); поиск обязан находить входы, tsc — подтверждать «нужен»

const weightOf = (parsed) => {
  let weight = 0
  const walk = (type) => {
    weight++

    switch (type.k) {
      case 'noinfer': walk(type.t); break
      case 'union': case 'inter': type.ts.forEach(walk); break
      case 'ref': type.args.forEach(walk); break
      case 'obj': type.props.forEach(walk); break
      case 'arrow': type.params.forEach(walk); walk(type.ret); break
      case 'cond': walk(type.a); walk(type.b); break
      default:
    }
  }

  parsed.levels.forEach((level) => level.params.forEach((param) => walk(param.type)))
  parsed.levels.forEach((level) => { weight += level.generics.length })

  if (parsed.alias !== undefined) {
    walk(parsed.alias)
  }

  return weight
}

const groups = new Map()

for (const file of argv.filter((arg) => arg.endsWith('.jsonl'))) {
  for (const line of readFileSync(file, 'utf8').trim().split('\n')) {
    const row = JSON.parse(line)
    const id = `${row.source}\n${row.declaration}`

    groups.set(id, [...(groups.get(id) ?? []), row])
  }
}

const verdict = (row, parsed, types) => {
  try {
    return modelWith({ ...row, types }, parsed).accepts
  } catch {
    return undefined
  }
}

let seed = 12345
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296

  return seed / 4294967296
}

const totals = { programs: 0, moves: 0, needed: 0, simplerRight: 0, defects: 0, modelErrors: 0, notFound: 0 }
const byOp = new Map()
const interesting = []
let done = 0

for (const rows of groups.values()) {
  if (done >= limit || !rows.some((row) => row.truth)) {
    continue
  }

  let parsed

  try {
    parsed = parsedOf(rows[0])
  } catch {
    continue
  }

  if (score(rows, parsed, 1) !== 0) {
    continue
  }

  const base = weightOf(parsed)
  const candidates = neighbours(parsed).filter((entry) => !lossy(entry.move) && loss(entry.parsed, parsed) === 0 && weightOf(entry.parsed) < base && (score(rows, entry.parsed, 1) === 0) !== control)

  if (candidates.length === 0) {
    continue
  }

  done++
  totals.programs++

  const names = Object.keys(rows[0].types)
  // пул: типы, которые судья выдавал этому имени, типы других имён и небольшой словарь (простые типы и функции от них)
  const simple = ['number', 'string', 'boolean', '{ a: number }', '{ a: number, b: string }', 'unknown', 'void', 'number | string', 'Function', 'null']
  const functions = simple.slice(0, 7).flatMap((from) => simple.slice(0, 8).flatMap((to) => [`((p0: ${from}) => ${to})`, `((p0: ${from}, p1: ${from}) => ${to})`]))
  const curried = simple.slice(0, 5).flatMap((from) => ['number', 'string', 'unknown'].map((to) => `((p0: ${from}) => ((p0: ${to}) => unknown))`))
  const own = (name) => Array.from(new Set(rows.map((row) => row.types[name])))
  const shared = Array.from(new Set(names.flatMap(own)))
  const pool = new Map(names.map((name) => [name, [...own(name), ...shared, ...simple, ...functions, ...curried]]))
  const found = candidates.map((entry) => ({ entry, inputs: [] }))
  const seen = new Set()

  // входы: сначала судейский генератор (согласованные с программой типы, много сидов), затем случайные сочетания из пула
  const generated = []

  for (let round = 0; round < Math.ceil(tries / 400) && generated.length < tries; round++) {
    try {
      generated.push(...judge(rows[0].source, 400, 100 + round, undefined, true, false, undefined, true))
    } catch {
      break
    }
  }

  for (let attempt = 0; attempt < tries + generated.length && found.some((item) => item.inputs.length < perMove); attempt++) {
    const types = attempt < generated.length ? generated[attempt] : Object.fromEntries(names.map((name) => [name, pool.get(name)[Math.floor(random() * pool.get(name).length)]]))
    const key = JSON.stringify(types)

    if (seen.has(key)) {
      continue
    }

    seen.add(key)

    const reference = verdict(rows[0], parsed, types)

    for (const item of found) {
      if (item.inputs.length < perMove && reference !== undefined && verdict(rows[0], item.entry.parsed, types) !== reference) {
        item.inputs.push({ types, reference })
      }
    }
  }

  const all = Array.from(new Map(found.flatMap((item) => item.inputs).map((input) => [JSON.stringify(input.types), input])).values())
  const outcomes = new Map()

  if (all.length > 0) {
    const dump = `/tmp/claude-0/discriminate-${process.pid}.jsonl`

    if (existsSync(dump)) {
      unlinkSync(dump)
    }

    process.env.JUDGE_ROWS = dump
    judge(rows[0].source, 0, 1, undefined, true, false, all.map((input) => input.types))
    delete process.env.JUDGE_ROWS

    const truth = new Map(readFileSync(dump, 'utf8').trim().split('\n').map((line) => JSON.parse(line)).map((row) => [JSON.stringify(row.types), row]))

    unlinkSync(dump)
    all.forEach((input) => outcomes.set(JSON.stringify(input.types), truth.get(JSON.stringify(input.types))))
  }

  for (const item of found) {
    totals.moves++

    const results = item.inputs.map((input) => {
      const row = outcomes.get(JSON.stringify(input.types))

      if (row === undefined) {
        return 'нет'
      }

      if (row.accepts !== row.truth) {
        return 'дефект эталона'
      }

      if (row.accepts !== input.reference) {
        return 'ошибка модели'
      }

      return row.truth === verdict(rows[0], item.entry.parsed, input.types) ? 'упрощение верно' : 'нужен'
    })

    const status = item.inputs.length === 0 ? 'не найден' : ['дефект эталона', 'ошибка модели', 'нужен', 'упрощение верно'].find((kind) => results.includes(kind)) ?? 'не найден'

    totals[{ 'не найден': 'notFound', нужен: 'needed', 'упрощение верно': 'simplerRight', 'дефект эталона': 'defects', 'ошибка модели': 'modelErrors' }[status]]++
    byOp.set(`${item.entry.move.op} → ${status}`, (byOp.get(`${item.entry.move.op} → ${status}`) ?? 0) + 1)

    if (status === 'упрощение верно' || status === 'дефект эталона' || status === 'ошибка модели') {
      interesting.push(`${status}: ${rows[0].source.replace(/\n/g, ' ')}\n    ${rows[0].declaration.split('\n').filter(Boolean).join(' ⏎ ')}\n    ход ${item.entry.move.op}@${item.entry.move.target}; вход ${JSON.stringify(item.inputs[results.findIndex((r) => r === status)].types)}`)
    }
  }
}

console.log(JSON.stringify(totals))
console.log(Array.from(byOp, ([key, count]) => `${key}: ${count}`).sort().join('\n'))
interesting.slice(0, 6).forEach((text) => console.log(text))
