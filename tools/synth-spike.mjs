// Эксперимент «синтез по модели» (журнал 1.54): можно ли починить дефектную печать эталона перебором записей вхождений переменных,
// зная только модель вывода TS (`tsmodel.mjs`) и истину по выборкам, но не само исправление?
// Мутации вхождения: переменная → `NoInfer<переменная>` / `unknown`; `NoInfer<…>` → без обёртки / `unknown`.
// Использование: node tools/synth-spike.mjs файл.jsonl [файл.jsonl …] [--depth N] [--show K]
//   `--compiler` — сигнатуры компилятора вместо эталона;
//   `--validate файлы…` — другие выборки тех же сигнатур: починка проверяется на них (против переобучения под выборки поиска);
//   файлы — выгрузки судьи (`JUDGE_ROWS=…`) со старыми дефектными печатями; группа = одна сигнатура; цель — ноль расхождений модели с истиной.
import { readFileSync } from 'node:fs'
import { parsedOf, showType } from './tsmodel.mjs'
import { lossy, loss, neighbours, score, shape, sameKey, unique } from './synth-core.mjs'

const argv = process.argv.slice(2)
const validateAt = argv.indexOf('--validate')
const files = argv.filter((arg, i) => arg.endsWith('.jsonl') && (validateAt === -1 || i < validateAt))
const validationFiles = validateAt === -1 ? [] : argv.slice(validateAt + 1).filter((arg) => arg.endsWith('.jsonl'))
const depth = Number(argv.includes('--depth') ? argv[argv.indexOf('--depth') + 1] : 3)
const shown = Number(argv.includes('--show') ? argv[argv.indexOf('--show') + 1] : 3)
const budgetArgument = argv.indexOf('--budget')
const budget = budgetArgument === -1 ? 60000 : Number(argv[budgetArgument + 1])

const search = (rows, parsed) => {
  let best = { parsed, score: score(rows, parsed), moves: [] }
  const start = best.score
  let spent = 0
  const improve = (candidate, moves) => {
    spent += rows.length

    const value = score(rows, candidate, best.score)

    if (value < best.score) {
      best = { parsed: candidate, score: value, moves }

      return true
    }

    return false
  }

  // жадный спуск; когда одиночные ходы не помогают — пары ходов в пределах бюджета
  for (let step = 0; step < depth && best.score > 0; step++) {
    let improved = false
    const firsts = neighbours(best.parsed)

    for (const first of firsts) {
      if (improve(first.parsed, [...best.moves, first.move])) {
        improved = true

        break
      }
    }

    for (let a = 0; !improved && a < firsts.length && spent < budget; a++) {
      for (const second of neighbours(firsts[a].parsed)) {
        if (improve(second.parsed, [...best.moves, firsts[a].move, second.move])) {
          improved = true

          break
        }

        if (spent >= budget) {
          break
        }
      }
    }

    if (!improved) {
      break
    }
  }

  return { ...best, start }
}

// отполировать починку: (1) выкинуть лишние ходы повторным проигрыванием подмножеств; (2) спуск по одиночным ходам, пока цена падает при нуле расхождений
const polish = (rows, origin, found) => {
  let best = { parsed: found.parsed, moves: found.moves, loss: loss(found.parsed, origin) }
  const replay = (moves) => {
    let current = origin

    for (const move of moves) {
      const hit = neighbours(current).find((entry) => entry.move.op === move.op && String(entry.move.target) === String(move.target))

      if (hit === undefined) {
        return undefined
      }

      current = hit.parsed
    }

    return current
  }

  const count = found.moves.length

  for (let mask = 0; mask < (1 << count) - 1; mask++) {
    const moves = found.moves.filter((_, i) => (mask >> i) & 1)
    const candidate = replay(moves)

    if (candidate !== undefined && score(rows, candidate, 1) === 0) {
      const cost = loss(candidate, origin)

      if (cost < best.loss || (cost === best.loss && moves.length < best.moves.length)) {
        best = { parsed: candidate, moves, loss: cost }
      }
    }
  }

  let changed = true
  let descents = 0

  while (changed) {
    changed = false

    for (const entry of neighbours(best.parsed)) {
      const cost = loss(entry.parsed, origin)

      if (cost < best.loss && score(rows, entry.parsed, 1) === 0) {
        best = { parsed: entry.parsed, moves: [...best.moves, entry.move], loss: cost }
        changed = true
        descents++

        break
      }
    }
  }

  // неподвижная точка: ни один одиночный ход не уменьшает цену при нуле расхождений
  const fixed = neighbours(best.parsed).every((entry) => loss(entry.parsed, origin) >= best.loss || score(rows, entry.parsed, 1) > 0)

  return { ...best, score: 0, start: found.start, before: loss(found.parsed, origin), movesBefore: found.moves.length, descents, fixed }
}

const load = (list) => {
  const result = new Map()

  for (const file of list) {
    for (const line of readFileSync(file, 'utf8').trim().split('\n')) {
      const raw = JSON.parse(line)
      const row = argv.includes('--compiler') ? { ...raw, declaration: raw.compilerDeclaration, accepts: raw.compilerAccepts } : raw
      const id = `${row.source}\n${row.declaration}`

      if (!result.has(id)) {
        result.set(id, [])
      }

      result.get(id).push(row)
    }
  }

  return result
}

const validation = load(validationFiles)
const groups = load(files)

const defective = Array.from(groups.values()).filter((rows) => rows.some((row) => row.accepts !== row.truth))
let repaired = 0
let partial = 0
let stuck = 0
let printed = 0
const sizes = []
const validated = []
const operations = new Map()
let lossless = 0
let polished = 0
let fixedPoints = 0
let lossBefore = 0
let lossAfter = 0

for (const rows of defective) {
  const parsed = parsedOf(rows[0])
  let result = search(rows, parsed)

  if (result.score === 0) {
    result = polish(rows, parsed, result)
    polished += result.loss < result.before || result.moves.length < result.movesBefore ? 1 : 0
    fixedPoints += result.fixed ? 1 : 0
    lossBefore += result.before
    lossAfter += result.loss
  }

  if (result.score === 0) {
    repaired++
    sizes.push(result.moves.length)
    result.moves.forEach((move) => operations.set(move.op, (operations.get(move.op) ?? 0) + 1))
    lossless += result.moves.some(lossy) ? 0 : 1

    const heldOut = validation.get(`${rows[0].source}\n${rows[0].declaration}`)

    if (heldOut !== undefined) {
      const wrong = score(heldOut, result.parsed)

      validated.push([wrong, heldOut.length, score(heldOut, parsed)])
    }
  } else if (result.score < result.start) {
    partial++
  } else {
    stuck++
  }

  if (argv.includes('--stuck') && result.score > 0) {
    console.log(`\n--- не починено (${result.start} → ${result.score}): ${rows[0].source.replace(/\n/g, ' ')}\n${rows[0].declaration.split('\n').filter((line) => line.trim() !== '').join('\n')}`)
    console.log(JSON.stringify(rows.find((row) => modelWith(row, result.parsed).accepts !== row.truth)?.types))
  }

  if (printed < shown && result.score === 0) {
    printed++
    console.log(`\n--- ${rows[0].source.replace(/\n/g, ' ')}\nрасхождений ${result.start} → 0, ходов ${result.moves.length}: ${result.moves.map((move) => `${move.op}@${move.target}`).join(', ')}`)
    result.parsed.levels.forEach((level, i) => console.log(`  уровень ${i}: ${level.params.map((param) => `${param.name}: ${showType(param.type)}`).join(', ')}`))
  }
}

console.log(`\nходы починенных: ${Array.from(operations, ([op, count]) => `${op} ${count}`).join(', ')}`)
console.log(`сигнатур с дефектом: ${defective.length}; починено до нуля: ${repaired} (без снятия информации: ${lossless}); улучшено: ${partial}; без улучшения: ${stuck}; ходов у починенных: ${sizes.join(',') || '—'}`)

console.log(`полировка: цена потерь ${lossBefore} → ${lossAfter} (улучшено сигнатур: ${polished}); неподвижных точек: ${fixedPoints} из ${repaired}`)

if (validated.length > 0) {
  console.log(`на новых выборках (расхождений после починки / до неё, из выборок): ${validated.map(([wrong, total, before]) => `${wrong}/${before} из ${total}`).join('; ')}`)
}
