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
const sameKey = (a, b) => showType(a) === showType(b)
const unique = (types) => types.filter((type, i) => types.findIndex((other) => sameKey(other, type)) === i)

// слияние двух стрелок одной арности из пересечения в одну: параметры объединяются по позициям, результат — общий или объединение
const mergePair = (type) => {
  const arrows = type.ts.map((member, index) => ({ member, index })).filter((entry) => entry.member.k === 'arrow')

  for (let a = 0; a < arrows.length; a++) {
    for (let b = a + 1; b < arrows.length; b++) {
      const x = arrows[a].member
      const y = arrows[b].member

      if (x.params.length === y.params.length) {
        const merged = {
          k: 'arrow',
          params: x.params.map((param, i) => {
            const members = unique([param, y.params[i]].flatMap((member) => member.k === 'union' ? member.ts : [member]))

            return members.length === 1 ? members[0] : { k: 'union', ts: members }
          }),
          ret: sameKey(x.ret, y.ret) ? x.ret : { k: 'union', ts: unique([x.ret, y.ret]) },
        }
        const rest = type.ts.filter((_, index) => index !== arrows[a].index && index !== arrows[b].index)
        const ts = [...rest, merged]

        return ts.length === 1 ? ts[0] : { ...type, ts }
      }
    }
  }

  return undefined
}

// обход одного семейства ходов: `state.family` ∈ var | drop | merge; `state.target` — номер места внутри семейства; `state.n` считает места
const rewrite = (type, state) => {
  if (state.family === 'var' && (type.k === 'var' || type.k === 'noinfer')) {
    const index = state.n++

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
    case 'union': case 'inter': {
      if (state.family === 'merge' && type.k === 'inter') {
        const index = state.n++

        if (index === state.target) {
          const merged = mergePair(type)

          if (merged !== undefined) {
            state.applied = true

            return merged
          }
        }
      }

      const members = []

      type.ts.forEach((member) => {
        if (state.family === 'drop') {
          const index = state.n++

          if (index === state.target && type.ts.length > 1) {
            state.applied = true

            return
          }
        }

        members.push(rewrite(member, state))
      })

      return members.length === 1 ? members[0] : { ...type, ts: members }
    }

    case 'ref': return { ...type, args: type.args.map((arg) => rewrite(arg, state)) }
    case 'obj': return { ...type, props: new Map(Array.from(type.props, ([name, prop]) => [name, rewrite(prop, state)])) }
    case 'arrow': return { ...type, params: type.params.map((param) => rewrite(param, state)), ret: rewrite(type.ret, state) }
    case 'noinfer': return { k: 'noinfer', t: rewrite(type.t, state) }
    case 'cond': return { ...type, a: rewrite(type.a, state), b: rewrite(type.b, state) }
    default: return type
  }
}

// объединения с ровно одной переменной и остальными членами-формами: переменная → всё объединение (ход `expand`)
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

const apply = (parsed, state) => {
  const levels = parsed.levels.map((level) => ({ ...level, params: level.params.map((param) => ({ ...param, type: rewrite(param.type, state) })) }))
  const alias = parsed.alias === undefined ? undefined : rewrite(parsed.alias, state)

  return { ...parsed, levels, alias }
}

// число мест семейства и вид места (для var)
const sites = (parsed, family) => {
  const kinds = []
  const walkKinds = (type) => {
    if (type.k === 'var') {
      kinds.push('var')
    } else if (type.k === 'noinfer') {
      kinds.push('noinfer')
      walkKinds(type.t)
    } else if (type.k === 'union' || type.k === 'inter') {
      type.ts.forEach(walkKinds)
    } else if (type.k === 'ref') {
      type.args.forEach(walkKinds)
    } else if (type.k === 'obj') {
      type.props.forEach(walkKinds)
    } else if (type.k === 'arrow') {
      type.params.forEach(walkKinds)
      walkKinds(type.ret)
    } else if (type.k === 'cond') {
      walkKinds(type.a)
      walkKinds(type.b)
    }
  }

  if (family === 'var') {
    parsed.levels.forEach((level) => level.params.forEach((param) => walkKinds(param.type)))

    if (parsed.alias !== undefined) {
      walkKinds(parsed.alias)
    }

    return kinds
  }

  const state = { family, target: -1, n: 0, applied: false, unions: new Map() }

  apply(parsed, state)

  return Array.from({ length: state.n }, () => family)
}

const lossy = (move) => move.op === 'unknown' || move.op === 'drop'

const neighbours = (parsed) => {
  const result = []
  const unions = unionsOf(parsed)

  sites(parsed, 'var').forEach((kind, target) => (kind === 'var' ? ['noinfer', 'unknown', 'expand'] : ['unwrap', 'unknown']).forEach((op) => {
    const state = { family: 'var', target, op, n: 0, applied: false, unions }
    const mutated = apply(parsed, state)

    if (state.applied) {
      result.push({ move: { op, target }, parsed: mutated })
    }
  }))

  for (const family of ['drop', 'merge']) {
    sites(parsed, family).forEach((_, target) => {
      const state = { family, target, op: family, n: 0, applied: false, unions }
      const mutated = apply(parsed, state)

      if (state.applied) {
        result.push({ move: { op: family, target }, parsed: mutated })
      }
    })
  }

  // перенос обобщённого параметра на соседний уровень (место объявления)
  parsed.levels.forEach((level, l) => level.generics.forEach((generic, g) => [-1, 1].forEach((direction) => {
    const to = l + direction

    if (to >= 0 && to < parsed.levels.length) {
      const levels = parsed.levels.map((entry, index) => index === l ? { ...entry, generics: entry.generics.filter((_, i) => i !== g) } : index === to ? { ...entry, generics: [...entry.generics, generic] } : entry)

      result.push({ move: { op: direction < 0 ? 'up' : 'down', target: `${l}:${generic.name}` }, parsed: { ...parsed, levels } })
    }
  })))

  // ходы без потерь (обёртка, развёртка, объединение, слияние, перенос) раньше снимающих информацию (`unknown`, `drop`)
  return result.sort((a, b) => Number(lossy(a.move)) - Number(lossy(b.move)))
}

// число расхождений модели с истиной; считает не дальше `limit` (досрочный выход)
const score = (rows, parsed, limit = Infinity) => {
  let sum = 0

  for (const row of rows) {
    try {
      sum += modelWith(row, parsed).accepts === row.truth ? 0 : 1
    } catch {
      sum += 1
    }

    if (sum >= limit) {
      return sum
    }
  }

  return sum
}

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

// потеря информации: `unknown` и выброшенные члены считаются дорого, обёртки `NoInfer` — как усложнение; чем меньше, тем точнее и проще печать
const shape = (parsed) => {
  const found = { unknown: 0, members: 0, noinfer: 0 }
  const walk = (type) => {
    if (type.k === 'atom' && type.n === 'unknown') {
      found.unknown++
    } else if (type.k === 'union' || type.k === 'inter') {
      found.members += type.ts.length
      type.ts.forEach(walk)
    } else if (type.k === 'noinfer') {
      found.noinfer++
      walk(type.t)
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

const loss = (parsed, origin) => {
  const now = shape(parsed)
  const was = shape(origin)

  return 4 * Math.max(0, now.unknown - was.unknown) + 4 * Math.max(0, was.members - now.members) + Math.max(0, now.noinfer - was.noinfer)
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
