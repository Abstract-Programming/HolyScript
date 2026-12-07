// Общее ядро синтеза и проверки минимальности (журнал 1.59, 1.69): ходы над разобранной сигнатурой (`neighbours`), число расхождений модели с истиной (`score`), цена потерь (`loss`, `shape`).
import { modelWith, showType } from './tsmodel.mjs'

const UNKNOWN = { k: 'atom', n: 'unknown' }
export const sameKey = (a, b) => showType(a) === showType(b)
export const unique = (types) => types.filter((type, i) => types.findIndex((other) => sameKey(other, type)) === i)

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

export const lossy = (move) => move.op === 'unknown' || move.op === 'drop'

export const neighbours = (parsed) => {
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
export const score = (rows, parsed, limit = Infinity) => {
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


// потеря информации: `unknown` и выброшенные члены считаются дорого, обёртки `NoInfer` — как усложнение; чем меньше, тем точнее и проще печать
export const shape = (parsed) => {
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

export const loss = (parsed, origin) => {
  const now = shape(parsed)
  const was = shape(origin)

  return 4 * Math.max(0, now.unknown - was.unknown) + 4 * Math.max(0, was.members - now.members) + Math.max(0, now.noinfer - was.noinfer)
}

