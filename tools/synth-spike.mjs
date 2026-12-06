// Эксперимент «синтез по модели» (журнал 1.54): можно ли починить дефектную печать эталона перебором записей вхождений переменных,
// зная только модель вывода TS (`tsmodel.mjs`) и истину по выборкам, но не само исправление?
// Мутации вхождения: переменная → `NoInfer<переменная>` / `unknown`; `NoInfer<…>` → без обёртки / `unknown`.
// Использование: node tools/synth-spike.mjs файл.jsonl [файл.jsonl …] [--depth N] [--show K]
//   `--compiler` — сигнатуры компилятора вместо эталона;
//   `--validate файлы…` — другие выборки тех же сигнатур: починка проверяется на них (против переобучения под выборки поиска);
//   файлы — выгрузки судьи (`JUDGE_ROWS=…`) со старыми дефектными печатями; группа = одна сигнатура; цель — ноль расхождений модели с истиной.
import { readFileSync } from 'node:fs'
import { modelWith, parsedOf, showType } from './tsmodel.mjs'

const argv = process.argv.slice(2)
const validateAt = argv.indexOf('--validate')
const files = argv.filter((arg, i) => arg.endsWith('.jsonl') && (validateAt === -1 || i < validateAt))
const validationFiles = validateAt === -1 ? [] : argv.slice(validateAt + 1).filter((arg) => arg.endsWith('.jsonl'))
const depth = Number(argv.includes('--depth') ? argv[argv.indexOf('--depth') + 1] : 3)
const shown = Number(argv.includes('--show') ? argv[argv.indexOf('--show') + 1] : 3)
const UNKNOWN = { k: 'atom', n: 'unknown' }

// обход вхождений (переменная или NoInfer) в порядке параметров уровней, затем полей псевдонима; применяет мутацию к вхождению с номером `target`
const rewrite = (type, state) => {
  if (type.k === 'var' || type.k === 'noinfer') {
    const index = state.index++

    if (index === state.target) {
      if (state.op === 'expand' && !state.unions.has(type.n)) {
        return type
      }

      state.applied = true

      return state.op === 'noinfer' ? { k: 'noinfer', t: type } : state.op === 'unwrap' ? type.t : state.op === 'expand' ? state.unions.get(type.n) : UNKNOWN
    }

    return type.k === 'noinfer' ? { k: 'noinfer', t: rewrite(type.t, state) } : type
  }

  switch (type.k) {
    case 'union': case 'inter': return { ...type, ts: type.ts.map((member) => rewrite(member, state)) }
    case 'ref': return { ...type, args: type.args.map((arg) => rewrite(arg, state)) }
    case 'obj': return { ...type, props: new Map(Array.from(type.props, ([name, prop]) => [name, rewrite(prop, state)])) }
    case 'arrow': return { ...type, params: type.params.map((param) => rewrite(param, state)), ret: rewrite(type.ret, state) }
    case 'cond': return { ...type, check: type.check, a: rewrite(type.a, state), b: rewrite(type.b, state) }
    default: return type
  }
}

const mutate = (parsed, target, op) => {
  const state = { index: 0, target, op, applied: false, unions: unionsOf(parsed) }
  const levels = parsed.levels.map((level) => ({ ...level, params: level.params.map((param) => ({ ...param, type: rewrite(param.type, state) })) }))
  const alias = parsed.alias === undefined ? undefined : rewrite(parsed.alias, state)

  return state.applied ? { ...parsed, levels, alias } : undefined
}

// объединения с ровно одной переменной и остальными членами-формами: переменная → всё объединение (операция `expand`)
const unionsOf = (parsed) => {
  const found = new Map()
  const walk = (type) => {
    if (type.k === 'union') {
      const vars = type.ts.filter((member) => member.k === 'var')

      if (vars.length === 1 && type.ts.every((member) => member.k === 'var' || member.k === 'ref' || member.k === 'arrow') && !found.has(vars[0].n)) {
        found.set(vars[0].n, type)
      }
    }

    if (type.k === 'union' || type.k === 'inter') {
      type.ts.forEach(walk)
    } else if (type.k === 'noinfer') {
      walk(type.t)
    } else if (type.k === 'ref') {
      type.args.forEach(walk)
    } else if (type.k === 'obj') {
      type.props.forEach(walk)
    } else if (type.k === 'arrow') {
      type.params.forEach(walk)
      walk(type.ret)
    }
  }

  parsed.levels.forEach((level) => level.params.forEach((param) => walk(param.type)))

  if (parsed.alias !== undefined) {
    walk(parsed.alias)
  }

  return found
}

// число вхождений и вид каждого (для выбора операций)
const kinds = (parsed) => {
  const found = []
  const walk = (type) => {
    if (type.k === 'var') {
      found.push('var')
    } else if (type.k === 'noinfer') {
      found.push('noinfer')
      walk(type.t)
    } else if (type.k === 'union' || type.k === 'inter') {
      type.ts.forEach(walk)
    } else if (type.k === 'ref') {
      type.args.forEach(walk)
    } else if (type.k === 'obj') {
      type.props.forEach(walk)
    } else if (type.k === 'arrow') {
      type.params.forEach(walk)
      walk(type.ret)
    } else if (type.k === 'cond') {
      walk(type.a)
      walk(type.b)
    }
  }

  parsed.levels.forEach((level) => level.params.forEach((param) => walk(param.type)))

  if (parsed.alias !== undefined) {
    walk(parsed.alias)
  }

  return found
}

const neighbours = (parsed) => kinds(parsed).flatMap((kind, target) => (kind === 'var' ? ['noinfer', 'unknown', 'expand'] : ['unwrap', 'unknown']).map((op) => ({ target, op })))
  .map((move) => ({ move, parsed: mutate(parsed, move.target, move.op) })).filter((entry) => entry.parsed !== undefined)

const score = (rows, parsed) => rows.reduce((sum, row) => {
  try {
    return sum + (modelWith(row, parsed).accepts === row.truth ? 0 : 1)
  } catch {
    return sum + 1
  }
}, 0)

const search = (rows, parsed) => {
  let best = { parsed, score: score(rows, parsed), moves: [] }
  const start = best.score

  // жадный спуск, затем пары из двух ходов, пока есть улучшение
  for (let step = 0; step < depth && best.score > 0; step++) {
    let improved = false

    for (const first of neighbours(best.parsed)) {
      const value = score(rows, first.parsed)

      if (value < best.score) {
        best = { parsed: first.parsed, score: value, moves: [...best.moves, first.move] }
        improved = true

        break
      }
    }

    if (!improved) {
      for (const first of neighbours(best.parsed)) {
        for (const second of neighbours(first.parsed)) {
          const value = score(rows, second.parsed)

          if (value < best.score) {
            best = { parsed: second.parsed, score: value, moves: [...best.moves, first.move, second.move] }
            improved = true

            break
          }
        }

        if (improved) {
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

for (const rows of defective) {
  const parsed = parsedOf(rows[0])
  const result = search(rows, parsed)

  if (result.score === 0) {
    repaired++
    sizes.push(result.moves.length)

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

console.log(`\nсигнатур с дефектом: ${defective.length}; починено до нуля: ${repaired}; улучшено: ${partial}; без улучшения: ${stuck}; ходов у починенных: ${sizes.join(',') || '—'}`)

if (validated.length > 0) {
  console.log(`на новых выборках (расхождений после починки / до неё, из выборок): ${validated.map(([wrong, total, before]) => `${wrong}/${before} из ${total}`).join('; ')}`)
}
