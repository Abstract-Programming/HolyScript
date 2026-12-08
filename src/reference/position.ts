// MODULE Reference signature positions

/**
 * Позиция типа в абстрактной сигнатуре (слой A теории, docs/signature-theory.md §1а) и её печать под TypeScript (слой B).
 * Слой A строит дерево позиций, слой B — `show` — решает, как выразить его в TS: `NoInfer`, пересечения, скобки.
 */
export type Pos =
  | { items: ReadonlyArray<Pos>, kind: 'inter' }
  | { items: ReadonlyArray<Pos>, kind: 'union' }
  | { key: string, kind: 'var' }
  | { kind: 'arrow', params: ReadonlyArray<{ name: string, type: Pos }>, result: Pos }
  | { kind: 'atom', text: string }
  // ковариантный конструктор с одной позицией: `Promise<T>`, `Iterable<T>`
  | { kind: 'ctor', of: Pos, tag: string }
  // вхождение, которое только проверяет значение и кандидата не вносит
  | { kind: 'noInfer', of: Pos }
  // значение, принимаемое местом с результатом колбэка: при `void` у переменной места оно может быть любым (`$1 extends void ? unknown : $1`)
  | { kind: 'voidFree', of: Pos }

export const atom = (text: string): Pos => ({ kind: 'atom', text })
export const variable = (key: string): Pos => ({ key, kind: 'var' })
// нормальная форма (теория v2, E9): `NoInfer` стоит только на переменной; объединения, пересечения, формы и конструкторы выносят его на вхождения внутри
// (`NoInfer<A | B>` ≡ `NoInfer<A> | NoInfer<B>`, `NoInfer<(p: A) => B>` ≡ `(p: NoInfer<A>) => NoInfer<B>`; проверено на tsc), закрытый тип — без обёртки
export const noInfer = (of: Pos): Pos => {
  if (of.kind === 'noInfer') {
    return of
  }

  if (of.kind === 'union' || of.kind === 'inter') {
    return { items: of.items.map(noInfer), kind: of.kind }
  }

  if (of.kind === 'arrow') {
    return { kind: 'arrow', params: of.params.map((param) => ({ name: param.name, type: noInfer(param.type) })), result: noInfer(of.result) }
  }

  if (of.kind === 'ctor') {
    return { kind: 'ctor', of: noInfer(of.of), tag: of.tag }
  }

  return of.kind === 'var' || of.kind === 'voidFree' ? { kind: 'noInfer', of } : of
}
export const voidFree = (of: Pos): Pos => ({ kind: 'voidFree', of })
export const arrow = (params: ReadonlyArray<{ name: string, type: Pos }>, result: Pos): Pos => ({ kind: 'arrow', params, result })
export const ctor = (tag: string, of: Pos): Pos => ({ kind: 'ctor', of, tag })

const flatten = (kind: 'inter' | 'union', items: ReadonlyArray<Pos>): Array<Pos> => items.flatMap((item) => item.kind === kind ? flatten(kind, item.items) : [item])

// пусто — нет позиции; один член — он сам
const join = (kind: 'inter' | 'union', items: ReadonlyArray<Pos>): Pos | undefined => {
  const members = flatten(kind, items)

  return members.length === 0 ? undefined : members.length === 1 ? members[0] : { items: members, kind }
}

export const union = (items: ReadonlyArray<Pos>): Pos | undefined => join('union', items)
export const inter = (items: ReadonlyArray<Pos>): Pos | undefined => join('inter', items)

/** Печать позиции; `name` даёт имя переменной по ключу */
export const show = (pos: Pos, name: (key: string) => string): string => {
  if (pos.kind === 'atom') {
    return pos.text
  }

  if (pos.kind === 'var') {
    return name(pos.key)
  }

  if (pos.kind === 'union') {
    return pos.items.map((item) => show(item, name)).join(' | ')
  }

  if (pos.kind === 'inter') {
    return pos.items.map((item) => item.kind === 'union' ? `(${show(item, name)})` : show(item, name)).join(' & ')
  }

  if (pos.kind === 'noInfer') {
    return `NoInfer<${show(pos.of, name)}>`
  }

  if (pos.kind === 'voidFree') {
    // объединение: `void` одного члена снимает требование только с него, поэтому условный тип — на каждом члене (дыра 48: `$1 | $3 extends void`, `$3` = `void`, большего от `$2` не требует)
    if (pos.of.kind === 'union' && pos.of.items.length > 1) {
      return `(${pos.of.items.map((item) => show(voidFree(item), name)).join(' | ')})`
    }

    const text = show(pos.of, name)

    return `(${text} extends void ? unknown : NoInfer<${text}>)`
  }

  if (pos.kind === 'ctor') {
    return `${pos.tag}<${show(pos.of, name)}>`
  }

  return `((${pos.params.map((param) => `${param.name}: ${show(param.type, name)}`).join(', ')}) => ${show(pos.result, name)})`
}

/** Ключи переменных в порядке печати (с повторами) */
export const variablesOf = (pos: Pos): Array<string> => {
  if (pos.kind === 'atom') {
    return []
  }

  if (pos.kind === 'var') {
    return [pos.key]
  }

  if (pos.kind === 'union' || pos.kind === 'inter') {
    return pos.items.flatMap(variablesOf)
  }

  if (pos.kind === 'arrow') {
    return [...pos.params.flatMap((param) => variablesOf(param.type)), ...variablesOf(pos.result)]
  }

  return variablesOf(pos.of)
}

export const isClosed = (pos: Pos): boolean => variablesOf(pos).length === 0

/** Каноничный текст для сравнения и дедупликации (ключи вместо имён) */
export const canon = (pos: Pos): string => show(pos, (key) => `<${key}>`)

export const unique = (items: ReadonlyArray<Pos>): Array<Pos> => {
  const seen = new Set<string>()

  return items.filter((item) => {
    const text = canon(item)

    if (seen.has(text)) {
      return false
    }

    seen.add(text)

    return true
  })
}

/** Однократная подстановка переменных (без рекурсии в подставленное); объединения после подстановки разворачиваются и уникализируются */
export const substitute = (pos: Pos, map: ReadonlyMap<string, Pos>): Pos => {
  if (pos.kind === 'var') {
    return map.get(pos.key) ?? pos
  }

  if (pos.kind === 'union') {
    return union(unique(pos.items.map((item) => substitute(item, map)).flatMap((item) => item.kind === 'union' ? item.items : [item]))) as Pos
  }

  if (pos.kind === 'inter') {
    return inter(pos.items.map((item) => substitute(item, map))) as Pos
  }

  if (pos.kind === 'arrow') {
    return arrow(pos.params.map((param) => ({ name: param.name, type: substitute(param.type, map) })), substitute(pos.result, map))
  }

  if (pos.kind === 'noInfer' || pos.kind === 'voidFree') {
    return { ...pos, of: substitute(pos.of, map) }
  }

  if (pos.kind === 'ctor') {
    return ctor(pos.tag, substitute(pos.of, map))
  }

  return pos
}

/** Объединения с ровно одной переменной среди членов (и другими членами): переменная → всё объединение */
export const singleVarUnions = (pos: Pos, found: Map<string, Pos>): void => {
  if (pos.kind === 'union') {
    const vars = pos.items.filter((item) => item.kind === 'var')

    if (vars.length === 1 && pos.items.length > 1 && pos.items.every((item) => item.kind === 'var' || item.kind === 'ctor' || item.kind === 'arrow') && !found.has(vars[0].key)) {
      found.set(vars[0].key, pos)
    }

    pos.items.forEach((item) => singleVarUnions(item, found))
  } else if (pos.kind === 'inter') {
    pos.items.forEach((item) => singleVarUnions(item, found))
  } else if (pos.kind === 'arrow') {
    pos.params.forEach((param) => singleVarUnions(param.type, found))
    singleVarUnions(pos.result, found)
  } else if (pos.kind === 'noInfer' || pos.kind === 'voidFree') {
    singleVarUnions(pos.of, found)
  } else if (pos.kind === 'ctor') {
    singleVarUnions(pos.of, found)
  }
}

/** Подстановка только в положениях результата функций: значение, возвращённое в слот, обязано быть не больше всего объединения слота, а не его члена-переменной */
export const substituteResults = (pos: Pos, map: ReadonlyMap<string, Pos>, inResult = false): Pos => {
  if (pos.kind === 'var') {
    return inResult ? map.get(pos.key) ?? pos : pos
  }

  if (pos.kind === 'union') {
    return union(unique(pos.items.map((item) => substituteResults(item, map, inResult)).flatMap((item) => item.kind === 'union' ? item.items : [item]))) as Pos
  }

  if (pos.kind === 'inter') {
    return inter(pos.items.map((item) => substituteResults(item, map, inResult))) as Pos
  }

  if (pos.kind === 'arrow') {
    return arrow(pos.params.map((param) => ({ name: param.name, type: substituteResults(param.type, map, false) })), substituteResults(pos.result, map, true))
  }

  if (pos.kind === 'noInfer' || pos.kind === 'voidFree') {
    return { ...pos, of: substituteResults(pos.of, map, inResult) }
  }

  if (pos.kind === 'ctor') {
    return ctor(pos.tag, substituteResults(pos.of, map, inResult))
  }

  return pos
}

/** Дыра 49: параметр стрелки на уровне входа, чья переменная больше нигде не встречается (положительная позиция без нижней границы), сворачивается в `never` (simple-sub); вложенные стрелки не затрагиваются */
export const neverParameters = (pos: Pos, keys: ReadonlySet<string>): Pos => {
  if (pos.kind === 'arrow') {
    return arrow(pos.params.map((param) => ({ name: param.name, type: param.type.kind === 'var' && keys.has(param.type.key) ? atom('never') : param.type })), pos.result)
  }

  if (pos.kind === 'inter') {
    return inter(pos.items.map((item) => neverParameters(item, keys))) as Pos
  }

  if (pos.kind === 'noInfer') {
    return noInfer(neverParameters(pos.of, keys))
  }

  return pos
}
