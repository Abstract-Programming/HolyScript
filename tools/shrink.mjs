// Минимизация и кластеризация находок (шаг 7) — общий модуль для hunt.mjs и mutate.mjs.
//   shrinkText(code, keeps)  — сводит программу к минимальной, где `keeps(code)` ещё истинно (ошибка того же вида);
//   canonical(code)          — программа с переименованием по классам и порядку появления (дубликаты с другими именами совпадают);
//   features(code)           — набор конструкций программы; кластер = набор;
//   clusters(items)          — группы находок по набору конструкций: размер, представитель (самый короткий), виды ошибок.

const matching = (text, open) => {
  const close = { '(': ')', '{': '}' }[text[open]]

  for (let index = open, depth = 0; index < text.length; index++) {
    depth += text[index] === text[open] ? 1 : text[index] === close ? -1 : 0

    if (depth === 0) {
      return index
    }
  }

  return -1
}

// части списка на нулевой глубине скобок: `a; b` → [a, b] (разделитель `;`), `a, b` → [a, b] (`,`)
const splitAt = (text, separator) => {
  const parts = []
  let depth = 0
  let from = 0

  for (let index = 0; index < text.length; index++) {
    depth += '({'.includes(text[index]) ? 1 : ')}'.includes(text[index]) ? -1 : 0

    if (depth === 0 && text[index] === separator) {
      parts.push([from, index])
      from = index + 1
    }
  }

  parts.push([from, text.length])

  return parts
}

// все правки «убрать кусок»: от крупных к мелким; каждая — новая строка программы
export const candidates = (code) => {
  const result = []
  const lines = code.split('\n')
  const names = Array.from(new Set(code.match(/\b[a-z]\b/g) ?? []))

  // 1. строка-оператор верхнего уровня тела (вместе с продолжением, пока скобки не сойдутся)
  for (let start = 1; start < lines.length - 1; start++) {
    for (let end = start; end < lines.length - 1; end++) {
      const chunk = lines.slice(start, end + 1).join('\n')
      const balanced = (chunk.match(/[({]/g) ?? []).length === (chunk.match(/[)}]/g) ?? []).length

      if (balanced) {
        result.push([...lines.slice(0, start), ...lines.slice(end + 1)].join('\n'))

        break
      }
    }
  }

  // 2. оператор внутри блока `{ a; b }` (тела лямбд)
  for (let open = code.indexOf('{', code.indexOf('{') + 1); open !== -1; open = code.indexOf('{', open + 1)) {
    const close = matching(code, open)

    if (close === -1) {
      continue
    }

    const inner = code.slice(open + 1, close)
    const parts = splitAt(inner, ';')

    if (parts.length > 1) {
      parts.forEach(([from, to], index) => {
        const rest = parts.filter((_, other) => other !== index).map(([a, b]) => inner.slice(a, b).trim()).join('; ')

        result.push(`${code.slice(0, open + 1)} ${rest} ${code.slice(close)}`)
      })
    }
  }

  // 3. лямбда-аргумент заменяется именем: `f((e) => { … })` → `f(g)`
  for (const match of code.matchAll(/\((?:[a-z](?:, [a-z])*)\) => \{/g)) {
    const open = match.index + match[0].length - 1
    const close = matching(code, open)

    if (close !== -1 && match.index > 0 && '(, '.includes(code[match.index - 1])) {
      names.forEach((name) => result.push(`${code.slice(0, match.index)}${name}${code.slice(close + 1)}`))
    }
  }

  // 4. применение результата: `f(a)(b)` → `f(a)`
  for (const match of code.matchAll(/\)(\([a-z]\))/g)) {
    result.push(code.slice(0, match.index + 1) + code.slice(match.index + 1 + match[1].length))
  }

  // 5. вложенный вызов-аргумент заменяется своим первым аргументом: `f(g(a))` → `f(a)`
  for (const match of code.matchAll(/(?<=[(,] ?)([a-z])\(([a-z])(?:, [a-z])*\)(?=[,)])/g)) {
    result.push(code.slice(0, match.index) + match[2] + code.slice(match.index + match[0].length))
  }

  // 6. `return f(a)` → `return a`; `return a` → без возврата
  for (const match of code.matchAll(/return ([a-z])\(([a-z])(?:, [a-z])*\)/g)) {
    result.push(code.slice(0, match.index) + `return ${match[2]}` + code.slice(match.index + match[0].length))
  }

  for (const match of code.matchAll(/\{ return [a-z] \}/g)) {
    result.push(code.slice(0, match.index) + '{ }' + code.slice(match.index + match[0].length))
  }

  // 7. меньше аргументов: `f(a, b)` → `f(a)`
  for (const match of code.matchAll(/([a-z])\(([a-z]), ([a-z])\)/g)) {
    result.push(code.slice(0, match.index) + `${match[1]}(${match[2]})` + code.slice(match.index + match[0].length))
  }

  // 8. меньше параметров уровня: `(b, c) =>` → `(b) =>`
  for (const match of code.matchAll(/\(([a-z]), ([a-z])\) =>/g)) {
    result.push(code.slice(0, match.index) + `(${match[1]}) =>` + code.slice(match.index + match[0].length))
  }

  return Array.from(new Set(result)).filter((text) => text !== code && text.length < code.length)
}

export const shrinkText = (code, keeps, limit = 400) => {
  const seen = new Set([code])
  let current = code
  let spent = 0

  for (let changed = true; changed && spent < limit;) {
    changed = false

    for (const next of candidates(current)) {
      if (seen.has(next)) {
        continue
      }

      seen.add(next)
      spent++

      if (keeps(next)) {
        current = next
        changed = true

        break
      }
    }
  }

  return current
}

// имена по классам: параметры уровней, объявленные (`let`/`const`), параметры лямбд, глобальные; внутри класса — по порядку появления
export const canonical = (source) => {
  const code = source.replace(/^const a =/, 'const @ =')
  const header = Array.from(code.split('\n')[0].matchAll(/\(([a-z, ]*)\) =>/g)).flatMap((match) => match[1].split(', ')).filter(Boolean)
  const declared = new Set(Array.from(code.split('\n').slice(1).join('\n').matchAll(/\b(?:let|const) ([a-z])\b/g), (match) => match[1]))
  const lambda = new Set(Array.from(code.split('\n').slice(1).join('\n').matchAll(/\(([a-z](?:, [a-z])*)\) =>/g)).flatMap((match) => match[1].split(', ')))
  const classOf = (name) => header.includes(name) ? 'p' : declared.has(name) ? 'l' : lambda.has(name) ? 'q' : 'g'
  const counters = new Map()
  const renamed = new Map()

  for (const name of code.match(/\b[a-z]\b/g) ?? []) {
    if (!renamed.has(name)) {
      const kind = classOf(name)

      counters.set(kind, (counters.get(kind) ?? 0) + 1)
      renamed.set(name, `${kind}${counters.get(kind)}`)
    }
  }

  return code.replace(/\b[a-z]\b/g, (name) => renamed.get(name) ?? name).replace('const @ =', 'const a =')
}

export const features = (code) => {
  const body = code.split('\n').slice(1).join('\n')
  const levels = (code.split('\n')[0].match(/=> /g) ?? []).length - 1
  const calls = Array.from(body.matchAll(/\b[a-z]\(/g)).length
  const callbacks = Array.from(body.matchAll(/\([a-z, ]*\) => \{/g)).length
  let depth = 0
  let nest = 0

  for (const char of body.replace(/\([a-z, ]*\) => \{/g, '«')) {
    depth += char === '«' ? 1 : char === '}' ? -1 : 0
    nest = Math.max(nest, depth)
  }

  return [
    levels > 0 ? `уровней ${levels + 1}` : undefined,
    /\blet\b/.test(body) ? 'let' : undefined,
    /^\s+[a-z] = /m.test(body) ? 'присваивание' : undefined,
    /\bconst [a-z] = \(/.test(body) ? 'локальная лямбда' : undefined,
    callbacks > 0 ? `колбэков ${Math.min(callbacks, 3)}` : undefined,
    nest > 1 ? 'вложенный колбэк' : undefined,
    /\)\([a-z]\)/.test(body) ? 'результат-функция' : undefined,
    /\b[a-z]\([a-z], [a-z]\)/.test(body) ? 'арность 2' : undefined,
    /\b[a-z]\([a-z]\([a-z]/.test(body) ? 'вложенный вызов' : undefined,
    /\bawait\b/.test(body) ? 'await' : undefined,
    `вызовов ${Math.min(calls, 6)}`,
  ].filter(Boolean)
}

// items: [{ code, kind, ... }]; уникальность — по canonical; кластер — по features (без числа вызовов — оно только упорядочивает)
export const clusters = (items) => {
  const unique = new Map()

  items.forEach((item) => {
    const key = canonical(item.code)

    if (!unique.has(key)) {
      unique.set(key, item)
    }
  })

  const groups = new Map()

  Array.from(unique.values()).forEach((item) => {
    const key = features(item.code).filter((feature) => !/^(вызовов|уровней|вложенный вызов)/.test(feature)).map((feature) => feature.replace(/^колбэков \d/, 'колбэк')).join(', ') || 'простая'
    const group = groups.get(key) ?? { key, items: [], kinds: new Map() }

    group.items.push(item)
    group.kinds.set(item.kind, (group.kinds.get(item.kind) ?? 0) + 1)
    groups.set(key, group)
  })

  return Array.from(groups.values())
    .map((group) => ({ ...group, items: group.items.sort((x, y) => x.code.length - y.code.length) }))
    .sort((x, y) => y.items.length - x.items.length || x.items[0].code.length - y.items[0].code.length)
}
