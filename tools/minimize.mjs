// Жадная минимизация печати эталона и проверка по tsc (журнал 1.70): к верной печати применяются одиночные ходы без потери информации, уменьшающие вес и оставляющие 0 расхождений
// модели на строках выгрузки, до неподвижной точки; результат печатается обратно в TS (`showDeclaration`) и сравнивается с эталоном судьёй на свежих входах (`extra` как готовое объявление).
// Использование: node tools/minimize.mjs выгрузка.jsonl [...] [--count N] [--seed S] [--limit K]
import { readFileSync } from 'node:fs'
import { parsedOf, showDeclaration, modelWith, assignable, parseType } from './tsmodel.mjs'
import { loss, neighbours, score, lossy } from './synth-core.mjs'
import { judge } from './judge.mjs'

const argv = process.argv.slice(2)
const option = (flag, fallback) => argv.includes(flag) ? Number(argv[argv.indexOf(flag) + 1]) : fallback
const count = option('--count', 300)
const seed = option('--seed', 21)
const limit = option('--limit', 1000)
const withResults = argv.includes('--results') // печать с результатом: ход допустим, только если тип результата на строках остаётся равным истине (модель, без проверки судьёй)
const poolSize = option('--pool', 3000) // входов судейского генератора, на которых вердикты модели у хода должны совпасть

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
  const lines = readFileSync(file, 'utf8').trim().split('\n')
  const resultOf = new Map(lines.map((text) => JSON.parse(text)).filter((raw) => raw.resultDeclaration !== undefined).map((raw) => [raw.source, raw.resultDeclaration]))

  for (const line of lines) {
    const raw = JSON.parse(line)

    if (withResults && !resultOf.has(raw.source)) {
      continue
    }

    const row = withResults ? { ...raw, declaration: resultOf.get(raw.source) } : raw
    const id = `${row.source}\n${row.declaration}`

    groups.set(id, [...(groups.get(id) ?? []), row])
  }
}

const scoreOf = (rows, parsed, stop) => {
  if (!withResults) {
    return score(rows, parsed, stop)
  }

  let sum = 0

  for (const row of rows) {
    try {
      const verdict = modelWith(row, parsed)

      if (verdict.accepts !== row.truth) {
        sum++
      } else if (row.truth && verdict.result !== undefined && row.truthResult !== undefined) {
        const truthType = parseType(row.truthResult.replace(/;\s*}/g, ' }').replace(/; /g, ', '))

        sum += assignable(verdict.result, truthType) && assignable(truthType, verdict.result) ? 0 : 1
      }
    } catch {
      sum++
    }

    if (sum >= stop) {
      return sum
    }
  }

  return sum
}

const totals = { programs: 0, minimized: 0, removed: 0, weightBefore: 0, weightAfter: 0, worse: 0, same: 0, unsound: 0, incomplete: 0, refUnsound: 0, refIncomplete: 0 }
const byOp = new Map()
const worse = []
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

  if (scoreOf(rows, parsed, 1) !== 0) {
    continue
  }

  done++
  totals.programs++

  // пул входов: ход принимается, только если вердикты модели на каждом входе пула не меняются (различающие входы отсекают вынужденные обёртки)
  const pool = []

  for (let round = 0; round < Math.ceil(poolSize / 400); round++) {
    try {
      pool.push(...judge(rows[0].source, 400, 100 + round, undefined, true, false, undefined, true))
    } catch {
      break
    }
  }

  const verdict = (candidate, types) => {
    try {
      return modelWith({ ...rows[0], types }, candidate).accepts
    } catch {
      return undefined
    }
  }

  const sameOnPool = (before, after) => pool.every((types) => verdict(before, types) === verdict(after, types))

  let current = parsed
  const moves = []

  for (let changed = true; changed;) {
    changed = false

    const base = weightOf(current)
    const entry = neighbours(current).find((candidate) => !lossy(candidate.move) && loss(candidate.parsed, current) === 0 && weightOf(candidate.parsed) < base && scoreOf(rows, candidate.parsed, 1) === 0 && sameOnPool(current, candidate.parsed))

    if (entry !== undefined) {
      current = entry.parsed
      moves.push(entry.move.op)
      changed = true
    }
  }

  totals.weightBefore += weightOf(parsed)
  totals.weightAfter += weightOf(current)
  moves.forEach((op) => byOp.set(op, (byOp.get(op) ?? 0) + 1))

  if (moves.length === 0) {
    continue
  }

  totals.minimized++
  totals.removed += moves.length

  const result = withResults ? { extraUnsound: 0, extraIncomplete: 0, referenceUnsound: 0, referenceIncomplete: 0 } : judge(rows[0].source, count, seed, { declaration: showDeclaration(current, 'X') })

  totals.unsound += result.extraUnsound
  totals.incomplete += result.extraIncomplete
  totals.refUnsound += result.referenceUnsound
  totals.refIncomplete += result.referenceIncomplete

  if (result.extraUnsound > result.referenceUnsound || result.extraIncomplete > result.referenceIncomplete) {
    totals.worse++
    worse.push(`${rows[0].source.replace(/\n/g, ' ')}\n    ходы ${moves.join(',')}; без упрощения ${result.referenceUnsound}/${result.referenceIncomplete}, с ним ${result.extraUnsound}/${result.extraIncomplete}\n    ${showDeclaration(current, 'X').split('\n').filter(Boolean).join(' ⏎ ').slice(0, 500)}`)
  } else {
    totals.same++
  }
}

console.log(JSON.stringify(totals))
console.log(`ходы: ${Array.from(byOp, ([op, n]) => `${op} ${n}`).join(', ')}`)
worse.slice(0, 6).forEach((text) => console.log(`хуже: ${text}`))
