// Проверка минимальности печати эталона (журнал 1.69): для каждой программы, где печать верна (0 расхождений модели с tsc на строках выгрузки), перебираются одиночные ходы
// без потери информации, уменьшающие вес (обёртка `NoInfer`, слияние членов); ход, оставляющий 0 расхождений, — избыточность: печать не наименьшая (§1б теории).
// Использование: node tools/minimal.mjs выгрузка.jsonl [...] [--show N] [--compiler]   (выгрузка `JUDGE_ROWS`)
import { readFileSync } from 'node:fs'
import { parsedOf } from './tsmodel.mjs'
import { loss, neighbours, score, lossy } from './synth-core.mjs'

const argv = process.argv.slice(2)
const shown = argv.includes('--show') ? Number(argv[argv.indexOf('--show') + 1]) : 5
const useCompiler = argv.includes('--compiler')
const rowLimit = argv.includes('--rows') ? Number(argv[argv.indexOf('--rows') + 1]) : Infinity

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
    const raw = JSON.parse(line)
    const row = useCompiler ? { ...raw, declaration: raw.compilerDeclaration, accepts: raw.compilerAccepts } : raw
    const id = `${row.source}\n${row.declaration}`

    groups.set(id, [...(groups.get(id) ?? []), row])
  }
}

let correct = 0
let withTruth = 0
let redundant = 0
const byOp = new Map()
const examples = []

for (const all of groups.values()) {
  const rows = all.slice(0, rowLimit)

  if (!rows.some((row) => row.truth)) {
    continue
  }

  withTruth++

  let parsed

  try {
    parsed = parsedOf(rows[0])
  } catch {
    continue
  }

  if (score(rows, parsed, 1) !== 0) {
    continue
  }

  correct++

  const base = weightOf(parsed)
  const found = neighbours(parsed).filter((entry) => !lossy(entry.move) && loss(entry.parsed, parsed) === 0 && weightOf(entry.parsed) < base && score(rows, entry.parsed, 1) === 0)

  if (found.length > 0) {
    redundant++
    found.forEach((entry) => byOp.set(entry.move.op, (byOp.get(entry.move.op) ?? 0) + 1))

    if (examples.length < shown) {
      examples.push(`${rows[0].source.replace(/\n/g, ' ')}\n    ${rows[0].declaration.split('\n').pop()}\n    ходы: ${found.map((entry) => `${entry.move.op}@${entry.move.target}`).join(', ')}; строк ${rows.length}, с истиной ${rows.filter((row) => row.truth).length}`)
    }
  }
}

console.log(`сигнатур: ${groups.size}; с истинными входами: ${withTruth}; верных: ${correct}; с избыточностью: ${redundant} (${correct === 0 ? 0 : (100 * redundant / correct).toFixed(1)} %)`)
console.log(`ходы-избыточности (число сигнатур × ходов): ${Array.from(byOp, ([op, count]) => `${op} ${count}`).join(', ') || '—'}`)
examples.forEach((text) => console.log(`  ${text}`))
