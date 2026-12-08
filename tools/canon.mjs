// Канонический вид заголовка: с точностью до порядка перегрузок и имён переменных

/** Порядок перегрузок не учитывается: сравнение с точностью до их перестановки и переименования переменных */
// для длинных пересечений полный перебор порядков взрывается: порядок задаётся ключом без имён переменных (при равных ключах — как есть)
const erased = (text) => text.replace(/\$\d+/g, '$')

const renameOnce = (text) => {
  const names = new Map()

  return text.replace(/\$\d+/g, (name) => names.get(name) ?? (names.set(name, `$${names.size + 1}`), names.get(name)))
}

// порядок членов объединения `$1 | $2` не важен: сортируем по номеру и переименовываем до неподвижной точки
const sortUnions = (text) => text.replace(/\$\d+(?: \| \$\d+)+/g, (union) => union.split(' | ').toSorted((x, y) => Number(x.slice(1)) - Number(y.slice(1))).join(' | '))

// границы выносятся списком `[…]`: после переименования порядок внутри списка — по тексту
const sortBounds = (text) => text.replace(/ \[([^\]\n]*)\]/g, (_, list) => ` [${splitComma(list).toSorted().join(', ')}]`)

const rename = (text) => {
  let current = renameOnce(text)

  for (let round = 0; round < 5; round++) {
    const next = renameOnce(sortUnions(current))

    if (next === current) {
      break
    }

    current = next
  }

  return sortBounds(current)
}

// список generic'ов — множество: порядок объявления и граница `$1 extends X` не влияют на вывод; границы выносятся в конец строки отсортированными,
// чтобы нумерация шла по порядку первого появления в теле
const declarations = (line) => {
  const bounds = []
  let result = ''

  for (let index = 0; index < line.length; index++) {
    const declared = line[index] === '<' && (/(?:=> |= |^export type \$\w+)$/.test(line.slice(0, index)) || /^export type \$\w+$/.test(line.slice(0, index)))

    if (!declared) { result += line[index]; continue }

    let depth = 0
    let close = index

    for (; close < line.length; close++) {
      if (line[close] === '<') { depth++ } else if (line[close] === '>' && line[close - 1] !== '=') { depth--; if (depth === 0) { break } }
    }

    splitComma(line.slice(index + 1, close)).forEach((item) => { const at = item.indexOf(' extends '); if (at !== -1) { bounds.push(item) } })
    result += '<>'
    index = close
  }

  return bounds.length === 0 ? result : `${result} [${bounds.toSorted((x, y) => erased(x) < erased(y) ? -1 : erased(x) > erased(y) ? 1 : 0).join(', ')}]`
}

// пересечение — множество: операнды `&` на всех уровнях стоят в порядке ключа (текст без имён переменных); результат стрелки — всё правее `=>`.
// Равные ключи переставляются полным перебором, но только внутри группы равных (число вариантов ограничено: при превышении сравнение консервативно)
const limit = 48

const byKey = (x, y) => erased(x) < erased(y) ? -1 : erased(x) > erased(y) ? 1 : 0

const product = (lists) => lists.reduce((all, list) => all.flatMap((prefix) => list.map((item) => [...prefix, item])).slice(0, limit), [[]])

const permute = (items) => items.length <= 1 ? [items] : items.flatMap((item, index) => permute([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest])).slice(0, limit)

const groupEnd = (text, open) => {
  let depth = 0

  for (let index = open; index < text.length; index++) {
    if ('(<'.includes(text[index])) { depth++ } else if (text[index] === ')' || (text[index] === '>' && text[index - 1] !== '=')) { depth--; if (depth === 0) { return index } }
  }

  return text.length - 1
}

const topArrow = (text) => {
  let depth = 0

  for (let index = 0; index < text.length; index++) {
    if ('(<'.includes(text[index])) { depth++ } else if (text[index] === ')' || (text[index] === '>' && text[index - 1] !== '=')) { depth-- } else if (depth === 0 && text.startsWith('=> ', index)) { return index }
  }

  return -1
}

// операнды — списки вариантов (ключ у всех вариантов один): сортировка по ключу, внутри групп равных ключей — все порядки
const intersections = (operands) => {
  const runs = []

  operands.toSorted((x, y) => byKey(x[0], y[0])).forEach((operand) => {
    const last = runs.at(-1)

    if (last !== undefined && erased(last[0][0]) === erased(operand[0])) {
      last.push(operand)
    } else {
      runs.push([operand])
    }
  })

  return product(runs.map((run) => permute(run).flatMap((order) => product(order)))).map((chosen) => chosen.flat().join(' & '))
}

const typeVariants = (text) => {
  const arrow = topArrow(text)

  if (arrow !== -1 && splitTop(text.slice(0, arrow)).length === 1) {
    return product([groupVariants(text.slice(0, arrow)), typeVariants(text.slice(arrow + 3))]).map(([head, tail]) => `${head}=> ${tail}`)
  }

  return intersections(splitTop(text).map(groupVariants))
}

const groupVariants = (text) => {
  const pieces = []
  let literal = ''

  for (let index = 0; index < text.length; index++) {
    if (!'(<'.includes(text[index])) {
      literal += text[index]
      continue
    }

    const close = groupEnd(text, index)

    const items = splitComma(text.slice(index + 1, close)).map((item) => {
      const head = /^(?:\$?\w+: |\$\d+ extends )/.exec(item)?.[0] ?? ''

      return typeVariants(item.slice(head.length)).map((variant) => head + variant)
    })

    pieces.push([literal], product(items).map((chosen) => text[index] + chosen.join(', ') + text[close]))
    literal = ''
    index = close
  }

  return product([...pieces, [literal]]).map((chosen) => chosen.join(''))
}

// строка → варианты порядка операндов; хвост `[границы]` не трогается (его сортирует `sortBounds` после переименования)
const lineVariants = (line) => {
  const tail = /( \[[^\]\n]*\])$/.exec(line)?.[1] ?? ''
  const body = line.slice(0, line.length - tail.length)
  const member = /^(\s+\w+: )(.*)$/.exec(body)

  if (member) {
    return typeVariants(member[2]).map((variant) => member[1] + variant + tail)
  }

  return body.startsWith('export const') ? typeVariants(body).map((variant) => variant + tail) : [line]
}

// нормальная форма `NoInfer` (теория v2, E9): на переменной; через объединение и пересечение выносится на члены (`NoInfer<$1 | $2>` → `NoInfer<$1> | NoInfer<$2>`)
export const normalizeNoInfer = (text) => {
  const at = text.indexOf('NoInfer<')

  if (at < 0) {
    return text
  }

  let depth = 0
  let end = at + 'NoInfer'.length

  for (; end < text.length; end++) {
    if (text[end] === '<') { depth++ } else if (text[end] === '>' && text[end - 1] !== '=') { depth--; if (depth === 0) { break } }
  }

  const inner = normalizeNoInfer(text.slice(at + 'NoInfer<'.length, end))
  const unions = splitOn(inner, ' | ')
  const inters = splitOn(inner, ' & ')
  const wrap = (member) => /^\$\d+$/.test(member.trim()) ? `NoInfer<${member.trim()}>` : member.trim().startsWith('NoInfer<') ? member.trim() : `NoInfer<${member.trim()}>`
  const replaced = unions.length > 1 ? unions.map(wrap).join(' | ') : inters.length > 1 ? inters.map(wrap).join(' & ') : `NoInfer<${inner}>`

  return text.slice(0, at) + replaced + normalizeNoInfer(text.slice(end + 1))
}

const splitOn = (text, separator) => {
  const parts = []
  let depth = 0
  let start = 0

  for (let index = 0; index < text.length; index++) {
    if ('(<'.includes(text[index])) { depth++ } else if (text[index] === ')' || (text[index] === '>' && text[index - 1] !== '=')) { depth-- } else if (depth === 0 && text.startsWith(separator, index)) { parts.push(text.slice(start, index)); start = index + separator.length; index += separator.length - 1 }
  }

  parts.push(text.slice(start))

  return parts
}

export const canonicals = (header) => {
  const variants = header.split('\n').map(normalizeNoInfer).map(declarations).map((line) => line.replace(/(\$A)<(\$\d+(, )?)+>/g, '$1')).map(lineVariants)

  // слишком много сочетаний порядков: берём один порядок на строку (сравнение приблизительное)
  const capped = variants.reduce((total, options) => total * options.length, 1) > 2000 ? variants.map((options) => [options[0]]) : variants

  return capped.reduce((all, options) => all.flatMap((prefix) => options.map((option) => [...prefix, option])), [[]]).map((chosen) => rename(chosen.join('\n')))
}

export const splitComma = (text) => {
  const parts = []
  let depth = 0
  let start = 0

  for (let index = 0; index < text.length; index++) {
    const char = text[index]

    if (char === '(' || char === '<') { depth++ } else if (char === ')' || (char === '>' && text[index - 1] !== '=')) { depth-- } else if (depth === 0 && text.startsWith(', ', index)) { parts.push(text.slice(start, index)); start = index + 2 }
  }

  parts.push(text.slice(start))

  return parts
}

export const splitTop = (text) => {
  const parts = []
  let depth = 0
  let start = 0

  for (let index = 0; index < text.length; index++) {
    if ('(<'.includes(text[index])) { depth++ } else if (text[index] === ')' || (text[index] === '>' && text[index - 1] !== '=')) { depth-- } else if (depth === 0 && text.startsWith(' & ', index)) { parts.push(text.slice(start, index)); start = index + 3 }
  }

  parts.push(text.slice(start))

  return parts
}

// заголовок до тела; имя функции не сравнивается (эталон печатает `$a`/`$A`), тело-выражение (`=> b`) заканчивает заголовок строкой
export const headerOf = (code) => {
  const start = code.indexOf('export const $')
  const block = code.indexOf('=> {', start)
  const line = code.indexOf('\n', start)
  const end = block !== -1 ? block + 4 : line === -1 ? code.length : line
  const header = code.slice(0, end)
  const name = /export const \$(\w+)/.exec(header)?.[1] ?? 'a'
  const type = `$${name[0].toUpperCase()}${name.slice(1)}`

  return header.replaceAll(type, '$A').replace(/export const \$\w+/, 'export const $a').replace(/=> [^{\n]*$/, '=> {')
}

export const sameHeader = (x, y) => x === y || canonicals(x).some((variant) => canonicals(y).includes(variant))
