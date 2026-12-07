// Модель вывода типов TS на нашем фрагменте (эксперимент «теория кандидатов», журнал 1.53).
// Вход — тот же текст, что видит tsc: объявление эталона + типы входов. Выход — вердикт «принимает / отвергает».
// Модель повторяет `inferTypes` из tsc: кандидаты (тип, вариантность, приоритет), разбор объединений и пересечений
// (`inferToMultipleTypes`), сопоставление идентичных/«близких» членов, `NoInfer`, границы `extends`, выбор ко-/контравариантного кандидата.

// ---------- представление типов ----------
const atom = (name) => ({ k: 'atom', n: name })
const UNKNOWN = atom('unknown')
const NEVER = atom('never')
const VOID = atom('void')
const TRUE = atom('true')
const FALSE = atom('false')
const PRIMITIVES = new Set(['number', 'string', 'true', 'false', 'void'])

const key = (type) => {
  switch (type.k) {
    case 'atom': return type.n
    case 'var': return type.n
    case 'noinfer': return `NoInfer<${key(type.t)}>`
    case 'union': return `(${type.ts.map(key).sort().join('|')})`
    case 'inter': return `(${type.ts.map(key).sort().join('&')})`
    case 'ref': return `${type.n}<${type.args.map(key).join(',')}>`
    case 'obj': return `{${Array.from(type.props, ([name, prop]) => `${name}:${key(prop)}`).sort().join(';')}}`
    case 'arrow': return `(${type.params.map((param) => key(param)).join(',')})=>${key(type.ret)}`
    case 'cond': return `(${key(type.check)} extends ${key(type.ext)}?${key(type.a)}:${key(type.b)})`
    default: throw new Error(`key ${type.k}`)
  }
}

const unite = (types) => {
  const flat = types.flatMap((type) => type.k === 'union' ? type.ts : [type]).filter((type) => !(type.k === 'atom' && type.n === 'never'))
  const unique = Array.from(new Map(flat.map((type) => [key(type), type])).values())

  if (unique.some((type) => type.k === 'atom' && type.n === 'unknown')) {
    return UNKNOWN
  }

  return unique.length === 0 ? NEVER : unique.length === 1 ? unique[0] : { k: 'union', ts: unique }
}

const intersect = (types) => {
  const flat = types.flatMap((type) => type.k === 'inter' ? type.ts : [type]).filter((type) => !(type.k === 'atom' && type.n === 'unknown'))
  const unique = Array.from(new Map(flat.map((type) => [key(type), type])).values())

  if (unique.some((type) => type.k === 'atom' && type.n === 'never')) {
    return NEVER
  }

  const primitives = unique.filter((type) => type.k === 'atom' && PRIMITIVES.has(type.n))

  // разные примитивы несовместимы; `void` с любым не-void типом — never (форма & void = never)
  if (new Set(primitives.map((type) => type.n)).size > 1 || (primitives.some((type) => type.n === 'void') && unique.length > primitives.length)) {
    return NEVER
  }

  if (primitives.length > 0 && unique.some((type) => type.k === 'arrow')) {
    return NEVER
  }

  return unique.length === 0 ? UNKNOWN : unique.length === 1 ? unique[0] : { k: 'inter', ts: unique }
}

// ---------- разбор текста ----------
const tokenize = (text) => Array.from(text.matchAll(/=>|[A-Za-z_$][A-Za-z_$0-9]*|[(){}<>,:;|&?=]/g), (match) => match[0])

const parser = (text) => {
  const tokens = tokenize(text)
  let at = 0
  const peek = (offset = 0) => tokens[at + offset]
  const next = () => tokens[at++]
  const expect = (token) => {
    if (next() !== token) {
      throw new Error(`ожидалось ${token}, а в позиции ${at - 1} «${tokens[at - 1]}» (${text.slice(0, 80)})`)
    }
  }

  const parseGenerics = () => {
    const generics = []

    if (peek() !== '<') {
      return generics
    }

    next()

    while (peek() !== '>') {
      const name = next()
      let bound

      if (peek() === 'extends') {
        next()
        bound = parseType()
      }

      generics.push({ name, bound })

      if (peek() === ',') {
        next()
      }
    }

    next()

    return generics
  }

  const parseObject = () => {
    expect('{')
    const props = new Map()

    while (peek() !== '}') {
      const name = next()

      expect(':')
      props.set(name, parseType())

      if (peek() === ',' || peek() === ';') {
        next()
      }
    }

    next()

    return { k: 'obj', props }
  }

  const parseParams = () => {
    expect('(')
    const params = []

    while (peek() !== ')') {
      next()
      expect(':')
      params.push(parseType())

      if (peek() === ',') {
        next()
      }
    }

    next()

    return params
  }

  const parsePrimary = () => {
    const token = peek()

    if (token === '(') {
      // стрелка: `(` `)` или `(` имя `:`
      if (peek(1) === ')' || peek(2) === ':') {
        const params = parseParams()

        expect('=>')

        return { k: 'arrow', params, ret: parseType() }
      }

      next()
      const inner = parseType()

      if (peek() === 'extends') {
        next()
        const ext = parseType()

        expect('?')
        const a = parseType()

        expect(':')
        const b = parseType()

        expect(')')

        return { k: 'cond', check: inner, ext, a, b }
      }

      expect(')')

      return inner
    }

    if (token === '{') {
      return parseObject()
    }

    next()

    if (token === 'NoInfer') {
      expect('<')
      const inner = parseType()

      expect('>')

      return { k: 'noinfer', t: inner }
    }

    if (peek() === '<' && /^[A-Z$]/.test(token)) {
      next()
      const args = []

      while (peek() !== '>') {
        args.push(parseType())

        if (peek() === ',') {
          next()
        }
      }

      next()

      return { k: 'ref', n: token, args }
    }

    if (/^\$\d+$/.test(token)) {
      return { k: 'var', n: token }
    }

    if (token === 'boolean') {
      return unite([TRUE, FALSE])
    }

    return atom(token)
  }

  const parseIntersection = () => {
    const members = [parsePrimary()]

    while (peek() === '&') {
      next()
      members.push(parsePrimary())
    }

    return members.length === 1 ? members[0] : { k: 'inter', ts: members }
  }

  const parseType = () => {
    const members = [parseIntersection()]

    while (peek() === '|') {
      next()
      members.push(parseIntersection())
    }

    return members.length === 1 ? members[0] : { k: 'union', ts: members }
  }

  return { parseType, parseGenerics, peek, next, expect, parseParams, done: () => at >= tokens.length, parseObject }
}

export const showType = (type) => showT(type)
export const parseType = (text) => parser(text).parseType()

// объявление: `export type $RA<…> = {…}` (необязательно) и `declare const $Ra: [<…>]($: $RA<…>) => … => …`
export const parseDeclaration = (declaration, count) => {
  const aliasText = declaration.includes('export type $RA') ? declaration.slice(declaration.indexOf('export type $RA'), declaration.indexOf('declare const $Ra')) : undefined
  const parts = declaration.split('declare const $Ra: ')[1]
  const levels = []
  const p = parser(parts)

  while (!p.done()) {
    const generics = p.parseGenerics()

    if (p.peek() !== '(') {
      break
    }

    p.next()
    const params = []

    while (p.peek() !== ')') {
      const name = p.next()

      p.expect(':')
      params.push({ name, type: p.parseType() })

      if (p.peek() === ',') {
        p.next()
      }
    }

    p.next()

    if (p.peek() !== '=>') {
      break
    }

    p.next()
    levels.push({ generics, params })

    if (levels.length === count) {
      break
    }
  }

  // тип результата после последней стрелки (у печати без результата — `void`)
  const ret = p.done() ? undefined : p.parseType()

  let object
  let aliasGenerics = []

  if (aliasText !== undefined) {
    const ap = parser(aliasText)

    ap.next()
    ap.next()
    ap.next()
    aliasGenerics = ap.parseGenerics()
    ap.expect('=')
    object = ap.parseObject()
  }

  return { levels, alias: object, aliasGenerics, ret }
}

// ---------- подстановка ----------
const subst = (type, map) => {
  switch (type.k) {
    case 'var': return map.has(type.n) ? map.get(type.n) : type
    case 'atom': return type
    case 'noinfer': return { k: 'noinfer', t: subst(type.t, map) }
    case 'union': return unite(type.ts.map((member) => subst(member, map)))
    case 'inter': return intersect(type.ts.map((member) => subst(member, map)))
    case 'ref': return { k: 'ref', n: type.n, args: type.args.map((arg) => subst(arg, map)) }
    case 'obj': return { k: 'obj', props: new Map(Array.from(type.props, ([name, prop]) => [name, subst(prop, map)])) }
    case 'arrow': return { k: 'arrow', params: type.params.map((param) => subst(param, map)), ret: subst(type.ret, map) }
    case 'cond': {
      // `$n extends E ? A : B` распределяется по объединению подставленного типа
      if (type.check.k === 'var' && map.has(type.check.n)) {
        const value = map.get(type.check.n)
        const members = value.k === 'union' ? value.ts : [value]

        return unite(members.map((member) => {
          const inner = new Map([...map, [type.check.n, member]])

          return assignable(member, subst(type.ext, map)) ? subst(type.a, inner) : subst(type.b, inner)
        }))
      }

      return { k: 'cond', check: subst(type.check, map), ext: subst(type.ext, map), a: subst(type.a, map), b: subst(type.b, map) }
    }
    default: throw new Error(`subst ${type.k}`)
  }
}

const containsVar = (type, names) => {
  switch (type.k) {
    case 'var': return names.has(type.n)
    case 'atom': return false
    case 'noinfer': return containsVar(type.t, names)
    case 'union': case 'inter': return type.ts.some((member) => containsVar(member, names))
    case 'ref': return type.args.some((arg) => containsVar(arg, names))
    case 'obj': return Array.from(type.props.values()).some((prop) => containsVar(prop, names))
    case 'arrow': return type.params.some((param) => containsVar(param, names)) || containsVar(type.ret, names)
    case 'cond': return [type.check, type.ext, type.a, type.b].some((part) => containsVar(part, names))
    default: return false
  }
}

// вычисление условных типов и снятие NoInfer (после подстановки)
const evaluate = (type) => {
  switch (type.k) {
    case 'noinfer': return evaluate(type.t)
    case 'union': return unite(type.ts.map(evaluate))
    case 'inter': return intersect(type.ts.map(evaluate))
    case 'ref': return { k: 'ref', n: type.n, args: type.args.map(evaluate) }
    case 'obj': return { k: 'obj', props: new Map(Array.from(type.props, ([name, prop]) => [name, evaluate(prop)])) }
    case 'arrow': return { k: 'arrow', params: type.params.map(evaluate), ret: evaluate(type.ret) }
    case 'cond': return assignable(type.check, type.ext) ? evaluate(type.a) : evaluate(type.b)
    default: return type
  }
}

// ---------- совместимость ----------
const isAtom = (type, name) => type.k === 'atom' && type.n === name

export const assignable = (source, target) => {
  source = evaluate(source)
  target = evaluate(target)

  if (isAtom(target, 'unknown') || isAtom(source, 'never')) {
    return true
  }

  if (isAtom(source, 'unknown')) {
    return false
  }

  if (source.k === 'union') {
    return source.ts.every((member) => assignable(member, target))
  }

  if (target.k === 'union') {
    return target.ts.some((member) => assignable(source, member))
  }

  if (target.k === 'inter') {
    return target.ts.every((member) => assignable(source, member))
  }

  if (source.k === 'inter') {
    return source.ts.some((member) => assignable(member, target))
  }

  if (target.k === 'atom') {
    if (target.n === 'Function') {
      return source.k === 'arrow' || isAtom(source, 'Function')
    }

    if (target.n === 'object') {
      return source.k === 'arrow' || source.k === 'obj' || source.k === 'ref' || isAtom(source, 'Function') || isAtom(source, 'object')
    }

    return source.k === 'atom' && source.n === target.n
  }

  if (target.k === 'obj') {
    if (source.k !== 'obj') {
      return false
    }

    return Array.from(target.props).every(([name, prop]) => source.props.has(name) && assignable(source.props.get(name), prop))
  }

  if (target.k === 'ref') {
    return source.k === 'ref' && source.n === target.n && source.args.length === target.args.length && source.args.every((arg, i) => assignable(arg, target.args[i]))
  }

  if (target.k === 'arrow') {
    if (source.k !== 'arrow') {
      return false
    }

    if (source.params.length > target.params.length) {
      return false
    }

    return source.params.every((param, i) => assignable(target.params[i], param)) && (isAtom(target.ret, 'void') || assignable(source.ret, target.ret))
  }

  return false
}

const identical = (a, b) => key(evaluate(a)) === key(evaluate(b))

// ---------- вывод ----------
const MAX = Number.MAX_SAFE_INTEGER
const NAKED = 1

class Inference {
  constructor(generics) {
    this.names = new Set(generics.map((generic) => generic.name))
    this.state = new Map(generics.map((generic) => [generic.name, { co: [], contra: [], priority: MAX, topLevel: true }]))
    this.priority = 0
    this.inferencePriority = MAX
    this.contravariant = false
  }

  isVar(type) {
    return type.k === 'var' && this.names.has(type.n)
  }

  candidate(variable, source, original) {
    const info = this.state.get(variable.n)

    if (!(this.priority & NAKED) && info.topLevel && !topLevelIn(original, variable)) {
      info.topLevel = false
    }

    if (this.priority < info.priority) {
      info.co = []
      info.contra = []
      info.priority = this.priority
    }

    if (this.priority === info.priority) {
      const list = this.contravariant ? info.contra : info.co

      if (!list.some((existing) => identical(existing, source))) {
        list.push(source)
      }
    }

    this.inferencePriority = Math.min(this.inferencePriority, this.priority)
  }

  withPriority(source, target, priority) {
    const saved = this.priority

    this.priority |= priority
    this.from(source, target)
    this.priority = saved
  }

  // inferFromMatchingTypes
  matching(sources, targets, matches) {
    const matchedSources = []
    const matchedTargets = []

    for (const t of targets) {
      for (const s of sources) {
        if (matches(s, t)) {
          this.from(s, t)

          if (!matchedSources.includes(s)) {
            matchedSources.push(s)
          }

          if (!matchedTargets.includes(t)) {
            matchedTargets.push(t)
          }
        }
      }
    }

    return [sources.filter((s) => !matchedSources.includes(s)), targets.filter((t) => !matchedTargets.includes(t))]
  }

  multiple(source, targets, isUnion) {
    let naked
    let count = 0
    const [ownOriginal] = [this.original]

    if (isUnion) {
      const sources = source.k === 'union' ? source.ts : [source]
      const matched = sources.map(() => false)

      for (const t of targets) {
        if (this.isVar(t)) {
          naked = t
          count++
        } else {
          sources.forEach((s, i) => {
            const saved = this.inferencePriority

            this.inferencePriority = MAX
            this.from(s, t)

            if (this.inferencePriority === this.priority) {
              matched[i] = true
            }

            this.inferencePriority = Math.min(this.inferencePriority, saved)
          })
        }
      }

      if (count === 0) {
        const single = singleVarOfIntersections(targets, this)

        if (single !== undefined) {
          this.withPriority(source, single, NAKED)
        }

        return
      }

      if (count === 1) {
        const unmatched = sources.filter((_, i) => !matched[i])

        if (unmatched.length > 0) {
          this.from(unite(unmatched), naked)

          return
        }
      }
    } else {
      for (const t of targets) {
        if (this.isVar(t)) {
          count++
        } else {
          this.from(source, t)
        }
      }
    }

    void ownOriginal

    if (isUnion ? count > 0 : count === 1) {
      for (const t of targets) {
        if (this.isVar(t)) {
          this.withPriority(source, t, NAKED)
        }
      }
    }
  }

  from(source, target) {
    if (!containsVar(target, this.names)) {
      return
    }

    if (target.k === 'union') {
      const [tempSources, tempTargets] = this.matching(source.k === 'union' ? source.ts : [source], target.ts, (s, t) => identical(s, t))
      const [sources, targets] = this.matching(tempSources, tempTargets, closelyMatched)

      if (targets.length === 0) {
        return
      }

      target = unite(targets)

      if (sources.length === 0) {
        this.withPriority(source, target, NAKED)

        return
      }

      source = unite(sources)
    } else if (target.k === 'inter' && !target.ts.every(nonGenericObject)) {
      if (source.k !== 'union') {
        const [sources, targets] = this.matching(source.k === 'inter' ? source.ts : [source], target.ts, (s, t) => identical(s, t))

        if (sources.length === 0 || targets.length === 0) {
          return
        }

        source = intersect(sources)
        target = intersect(targets)
      }
    }

    if (target.k === 'noinfer') {
      return
    }

    if (this.isVar(target)) {
      this.candidate(target, source, this.original)
      // ниже `candidate` уже учёл приоритет
      return
    }

    if (target.k === 'cond') {
      // условный тип: вывод в обе ветки как в объединение; `NoInfer` ничего не даёт
      this.multiple(source, [target.a, target.b], false)

      return
    }

    if (target.k === 'union' || target.k === 'inter') {
      this.multiple(source, target.ts, target.k === 'union')

      return
    }

    if (source.k === 'union') {
      source.ts.forEach((member) => this.from(member, target))

      return
    }

    if (source.k === 'inter' && target.k !== 'inter') {
      // источник — пересечение: ищем вывод по каждому члену (грубо: tsc берёт его структуру; в нашем фрагменте не встречается без форм)
      source.ts.forEach((member) => this.from(member, target))

      return
    }

    if (target.k === 'ref' && source.k === 'ref' && source.n === target.n && source.args.length === target.args.length) {
      source.args.forEach((arg, i) => this.from(arg, target.args[i]))

      return
    }

    if (target.k === 'arrow' && source.k === 'arrow') {
      const count = Math.min(source.params.length, target.params.length)

      for (let i = 0; i < count; i++) {
        this.contravariant = !this.contravariant
        this.from(source.params[i], target.params[i])
        this.contravariant = !this.contravariant
      }

      this.from(source.ret, target.ret)

      return
    }

    if (target.k === 'obj' && source.k === 'obj') {
      target.props.forEach((prop, name) => {
        if (source.props.has(name)) {
          this.from(source.props.get(name), prop)
        }
      })
    }
  }

  // верхний вызов: аргумент → параметр
  infer(argument, parameter) {
    this.original = parameter
    this.from(argument, parameter)
  }

  resolve(generics) {
    const result = new Map()

    for (const generic of generics) {
      const info = this.state.get(generic.name)
      const co = info.co.length > 0 ? covariant(info, this, generic.bound) : undefined
      const contra = info.contra.length > 0 ? contravariant(info) : undefined
      let inferred

      if (co !== undefined || contra !== undefined) {
        const preferCo = co !== undefined && (contra === undefined || (!isAtom(co, 'never') && info.contra.some((t) => assignable(co, t))))

        inferred = preferCo ? co : contra
      } else {
        inferred = UNKNOWN
      }

      result.set(generic.name, inferred)
    }

    // границы: вывод вне границы заменяется границей
    for (const generic of generics) {
      if (generic.bound !== undefined) {
        const bound = subst(generic.bound, result)

        if (!assignable(result.get(generic.name), bound)) {
          result.set(generic.name, bound)
        }
      }
    }

    return result
  }
}

const nonGenericObject = (type) => type.k === 'obj' || type.k === 'arrow' || type.k === 'ref' || (type.k === 'atom' && type.n === 'Function')
const closelyMatched = (s, t) => s.k === 'ref' && t.k === 'ref' && s.n === t.n

const topLevelIn = (original, variable) => original.k === 'var' ? original.n === variable.n
  : original.k === 'union' || original.k === 'inter' ? original.ts.some((member) => topLevelIn(member, variable))
    : original.k === 'cond' ? topLevelIn(original.a, variable) || topLevelIn(original.b, variable) : false

const singleVarOfIntersections = (targets, inference) => {
  let found

  for (const t of targets) {
    if (t.k === 'inter') {
      const vars = t.ts.filter((member) => inference.isVar(member))

      if (vars.length === 1 && found === undefined) {
        found = vars[0]
      } else if (vars.length > 0) {
        return undefined
      }
    } else if (inference.isVar(t)) {
      return undefined
    }
  }

  return found
}

const primitiveBound = (bound) => bound !== undefined && (bound.k === 'atom' ? PRIMITIVES.has(bound.n) : bound.k === 'union' && bound.ts.every((member) => member.k === 'atom' && PRIMITIVES.has(member.n)))
const widen = (type) => isAtom(type, 'true') || isAtom(type, 'false') ? unite([TRUE, FALSE]) : type

const covariant = (info, inference, bound) => {
  const candidates = info.topLevel && !primitiveBound(bound) ? info.co.map(widen) : info.co

  if (candidates.length === 1) {
    return candidates[0]
  }

  if (candidates.every((type) => isAtom(type, 'true') || isAtom(type, 'false'))) {
    return unite(candidates)
  }

  // самый левый тип, для которого справа нет надтипа
  return candidates.reduce((s, t) => assignable(s, t) ? t : s)
}

const contravariant = (info) => info.contra.reduce((s, t) => assignable(t, s) ? t : s)

// ---------- вердикт ----------
export const parsedOf = (row) => parseDeclaration(row.declaration, row.levels.length + (row.globals.length > 0 ? 1 : 0))

export const model = (row) => modelWith(row, parsedOf(row))

// то же по готовому разбору (поиск мутирует разбор, не печатая текст)
// имя без объявления (сломанная печать компилятора): tsc даёт тип ошибки, он совместим со всем — целиком заменяем содержащий его тип на `unknown`
const undeclaredFree = (parsed) => {
  const declared = new Set([...parsed.levels.flatMap((level) => level.generics.map((generic) => generic.name)), ...(parsed.aliasGenerics ?? []).map((generic) => generic.name ?? generic)])
  const has = (type) => {
    switch (type.k) {
      case 'var': return !declared.has(type.n)
      case 'noinfer': return has(type.t)
      case 'union': case 'inter': return type.ts.some(has)
      case 'ref': return type.args.some(has)
      case 'obj': return Array.from(type.props.values()).some(has)
      case 'arrow': return type.params.some(has) || has(type.ret)
      case 'cond': return has(type.a) || has(type.b)
      default: return false
    }
  }
  const clean = (type) => has(type) ? { k: 'atom', n: 'unknown' } : type

  return {
    ...parsed,
    levels: parsed.levels.map((level) => ({ ...level, params: level.params.map((param) => ({ ...param, type: clean(param.type) })) })),
    alias: parsed.alias === undefined ? undefined : parsed.alias.k === 'obj' ? { ...parsed.alias, props: new Map(Array.from(parsed.alias.props, ([name, prop]) => [name, clean(prop)])) } : parsed.alias,
  }
}

export const modelWith = (row, original) => {
  const parsed = undeclaredFree(original)
  const { levels, alias, aliasGenerics } = parsed
  const types = Object.fromEntries(Object.entries(row.types).map(([name, text]) => [name, parseType(text)]))
  let fixed = new Map()
  let index = 0
  let calls = row.levels.map((names) => names.map((name) => ({ name, type: types[name] })))

  if (row.globals.length > 0) {
    calls = [[{ name: '$', type: { k: 'obj', props: new Map(row.globals.map((name) => [name, types[name]])) } }], ...calls]
  }

  for (const call of calls) {
    const level = levels[index++]

    if (level === undefined) {
      return { accepts: false, why: 'уровней меньше, чем вызовов' }
    }

    // псевдоним глобалов: параметр `$` — объект с полями эталона, переменные — обобщённые параметры первого уровня
    const generics = level.generics
    const parameters = level.params.map((param) => param.name === '$' && alias !== undefined ? alias : param.type)
    const inference = new Inference(generics)
    const instantiated = parameters.map((parameter) => subst(parameter, fixed))

    call.forEach((argument, i) => inference.infer(argument.type, instantiated[i]))

    const resolved = inference.resolve(generics.map((generic) => ({ ...generic, bound: generic.bound === undefined ? undefined : subst(generic.bound, fixed) })))
    const mapping = new Map([...fixed, ...resolved])

    for (const [i, argument] of call.entries()) {
      if (!assignable(argument.type, subst(instantiated[i], resolved))) {
        return { accepts: false, why: `${argument.name}: ${key(argument.type)} ⊄ ${key(evaluate(subst(instantiated[i], resolved)))}` }
      }
    }

    fixed = mapping
  }

  void aliasGenerics

  return { accepts: true, result: parsed.ret === undefined ? undefined : evaluate(subst(parsed.ret, fixed)) }
}

const showT = (type) => {
  switch (type.k) {
    case 'atom': return type.n
    case 'var': return type.n
    case 'noinfer': return `NoInfer<${showT(type.t)}>`
    case 'union': return type.ts.every((member) => member.k === 'atom' && (member.n === 'true' || member.n === 'false')) && type.ts.length === 2 ? 'boolean' : type.ts.map((member) => member.k === 'arrow' || member.k === 'cond' ? `(${showT(member)})` : showT(member)).join(' | ')
    case 'inter': return type.ts.map((member) => member.k === 'union' || member.k === 'arrow' || member.k === 'cond' ? `(${showT(member)})` : showT(member)).join(' & ')
    case 'ref': return `${type.n}<${type.args.map(showT).join(', ')}>`
    case 'obj': return `{ ${Array.from(type.props, ([name, prop]) => `${name}: ${showT(prop)}`).join('; ')} }`
    case 'arrow': return `(${type.params.map((param, i) => `p${i}: ${showT(param)}`).join(', ')}) => ${showT(type.ret)}`
    case 'cond': return `${showT(type.check)} extends ${showT(type.ext)} ? ${showT(type.a)} : ${showT(type.b)}`
    default: return '?'
  }
}

// Печать разобранной сигнатуры обратно в объявление TS (журнал 1.70): параметры, уровни, псевдоним глобальных; `prefix` — буква имён (`R` → `$Ra`, `$RA`).
export const showDeclaration = (parsed, prefix = 'R') => {
  const generics = (list) => list.length === 0 ? '' : `<${list.map((generic) => generic.bound === undefined ? generic.name : `${generic.name} extends ${showType(generic.bound)}`).join(', ')}>`
  const aliasName = `$${prefix}A`
  const constName = `$${prefix}a`
  const aliasLines = parsed.alias === undefined ? '' : `export type ${aliasName}${generics(parsed.aliasGenerics ?? [])} = {\n${Array.from(parsed.alias.props, ([name, type]) => `  ${name}: ${showType(type)}`).join('\n')}\n}\n\n`
  const levels = parsed.levels.map((level) => `${generics(level.generics)}(${level.params.map((param) => `${param.name}: ${param.name === '$' && parsed.alias !== undefined ? `${aliasName}${parsed.aliasGenerics.length === 0 ? '' : `<${parsed.aliasGenerics.map((generic) => generic.name).join(', ')}>`}` : showType(param.type)}`).join(', ')}) => `).join('')

  return `${aliasLines}declare const ${constName}: ${levels}${showType(parsed.ret ?? { k: 'atom', n: 'void' })}`
}
