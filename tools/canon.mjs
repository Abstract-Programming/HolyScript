// Канонический вид заголовка: с точностью до порядка перегрузок и имён переменных

/** Порядок перегрузок не учитывается: сравнение с точностью до их перестановки и переименования переменных */
// для длинных пересечений полный перебор порядков взрывается: порядок задаётся ключом без имён переменных (при равных ключах — как есть)
const erased = (text) => text.replace(/\$\d+/g, '$')

export const permutations = (items) => items.length > 4 ? [items.toSorted((x, y) => erased(x) < erased(y) ? -1 : erased(x) > erased(y) ? 1 : 0)] : items.length <= 1 ? [items] : items.flatMap((item, index) => permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]))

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

// пересечение — множество: операнды `&` сортируются на всех уровнях (по тексту без имён переменных); результат стрелки — всё, что правее `=>`.
// Как ещё один вариант строки: при равных ключах порядок остаётся исходным, полный перебор остаётся в `permutations`
const groupEnd = (text, open) => {
  let depth = 0

  for (let index = open; index < text.length; index++) {
    if ('(<'.includes(text[index])) { depth++ } else if (text[index] === ')' || (text[index] === '>' && text[index - 1] !== '=')) { depth--; if (depth === 0) { return index } }
  }

  return text.length - 1
}

const byKey = (x, y) => erased(x) < erased(y) ? -1 : erased(x) > erased(y) ? 1 : 0

const sortGroups = (text) => {
  let result = ''

  for (let index = 0; index < text.length; index++) {
    if (!'(<'.includes(text[index])) { result += text[index]; continue }

    const close = groupEnd(text, index)
    const items = splitComma(text.slice(index + 1, close)).map((item) => {
      const head = /^(?:\$?\w+: |\$\d+ extends )/.exec(item)?.[0] ?? ''

      return head + sortType(item.slice(head.length))
    })

    result += text[index] + items.join(', ') + text[close]
    index = close
  }

  return result
}

const topArrow = (text) => {
  let depth = 0

  for (let index = 0; index < text.length; index++) {
    if ('(<'.includes(text[index])) { depth++ } else if (text[index] === ')' || (text[index] === '>' && text[index - 1] !== '=')) { depth-- } else if (depth === 0 && text.startsWith('=> ', index)) { return index }
  }

  return -1
}

const sortType = (text) => {
  const arrow = topArrow(text)

  if (arrow !== -1 && splitTop(text.slice(0, arrow)).length === 1) {
    return sortGroups(text.slice(0, arrow)) + '=> ' + sortType(text.slice(arrow + 3))
  }

  return splitTop(text).map(sortGroups).toSorted(byKey).join(' & ')
}

const sortedLine = (line) => {
  const member = /^(\s+\w+: )(.*)$/.exec(line)

  return member ? member[1] + sortType(member[2]) : line.startsWith('export const') ? sortType(line) : line
}

export const canonicals = (header) => {
  const lines = header.split('\n').map(declarations).map((line) => line.replace(/<(\$\d+(, )?)+>/g, ''))

  const baseVariants = (line) => {
    const match = /^(\s+\w+: )(.*)$/.exec(line)

    if (line.startsWith('export const')) {
      return permuteConst(line)
    }

    const parts = match ? splitTop(match[2]) : []

    return match && parts.length > 1 ? permutations(parts).map((order) => match[1] + order.join(' & ')) : [line]
  }

  const variants = lines.map((line) => {
    const extra = sortedLine(line)
    const options = baseVariants(line)

    return extra === line || options.includes(extra) ? options : [extra, ...options]
  })

  // слишком много сочетаний порядков: берём один порядок на строку (сравнение приблизительное)
  const capped = variants.reduce((total, options) => total * options.length, 1) > 2000 ? variants.map((options) => [options[0]]) : variants

  return capped.reduce((all, options) => all.flatMap((prefix) => options.map((option) => [...prefix, option])), [[]]).map((chosen) => rename(chosen.join('\n')))
}


/** Перестановки перегрузок в параметрах стрелок: `(a: X & Y, d: Z) =>` */
const permuteConst = (line) => {
  const pieces = []
  let depth = 0
  let start = 0

  for (let index = 0; index < line.length; index++) {
    const char = line[index]

    if (char === '(' && depth === 0 || char === '<' && depth === 0) { depth++; start = index + 1 } else if (char === '(' || char === '<') { depth++ } else if (char === ')' || (char === '>' && line[index - 1] !== '=')) {
      depth--

      if (depth === 0 && char === ')') { pieces.push([start, index]) }
    }
  }

  let variants = [line]

  for (const [from, to] of pieces.toReversed()) {
    variants = variants.flatMap((variant) => {
      const inside = variant.slice(from, to)
      const params = splitComma(inside)
      const options = params.map((param) => { const colon = param.indexOf(': '); const head = param.slice(0, colon + 2); const parts = splitTop(param.slice(colon + 2)); return parts.length > 1 ? permutations(parts).map((order) => head + order.join(' & ')) : [param] })

      return options.reduce((all, option) => all.flatMap((prefix) => option.map((choice) => [...prefix, choice])), [[]]).map((chosen) => variant.slice(0, from) + chosen.join(', ') + variant.slice(to))
    })
  }

  return variants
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
