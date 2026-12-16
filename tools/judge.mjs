// Судья: какой из двух выводов (компилятор / эталон) принимает ровно те входы, что допускает сама программа.
// Для случайных значений параметров и глобалов проверяются: сама программа с типизированными значениями (истина), вызов сигнатуры компилятора и вызов сигнатуры эталона.
// node tools/dev.mjs compile 'const a = 1' (сборка); node tools/judge.mjs 'программа' [число выборок] [seed]
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { errorsOf } from './tsc.mjs'
import { headerOf } from './canon.mjs'

const out = join(tmpdir(), 'holyscript-build')
const { compileSourceCode } = await import(pathToFileURL(join(out, 'src/compiler.js')).href)
const { referenceSignature } = await import(pathToFileURL(join(out, 'src/reference/reference.js')).href)

// для каждого имени — арности вызовов по звеньям цепочки (`d(b)(c)` → [1, 1])
export const callableArities = (body) => {
  const arities = new Map()

  for (const match of body.matchAll(/\b([a-z])\(/g)) {
    const chain = []
    let index = match.index + match[0].length - 1

    while (body[index] === '(') {
      let depth = 1
      let commas = 0
      let empty = true

      for (index++; depth > 0 && index < body.length; index++) {
        const char = body[index]

        if (char === '(') {
          depth++
        } else if (char === ')') {
          depth--
        } else if (char === ',' && depth === 1) {
          commas++
        } else if (char !== ' ' && depth >= 1) {
          empty = false
        }
      }

      chain.push(empty ? 0 : commas + 1)
    }

    const known = arities.get(match[1]) ?? []

    chain.forEach((arity, level) => { known[level] = Math.max(known[level] ?? 0, arity) })
    arities.set(match[1], known)
  }

  return arities
}

// программа вида `const a = (b) => (c, d) => {\n тело \n}`
export const parseProgram = (source) => {
  const match = /^const a = ((?:(?:async )?\([^)]*\) => )+)\{([\s\S]*)\}\s*$/.exec(source.trim())

  if (match === null) {
    throw new Error('неподдерживаемая форма программы')
  }

  const levels = Array.from(match[1].matchAll(/\(([^)]*)\)/g)).map((m) => m[1].split(',').map((s) => s.trim()).filter((s) => s !== ''))
  const body = match[2]
  const params = levels.flat()
  const locals = [...Array.from(body.matchAll(/\b(?:let|const) ([a-z])\b/g)).map((m) => m[1]), ...Array.from(body.matchAll(/\(((?:[a-z], )*[a-z])\) =>/g)).flatMap((m) => m[1].split(', '))]
  const names = Array.from(new Set(Array.from(body.matchAll(/\b[a-z]\b/g)).map((m) => m[0]))).filter((name) => !locals.includes(name))

  const arities = callableArities(body)

  // вызываемый `let`/`const` вызывает каждый присвоенный ему источник; до неподвижной точки (`let b = c; const e = b; e()` — вызов доходит до `c` через `b`)
  for (let changed = true; changed;) {
    changed = false

    for (const local of locals) {
      const chain = arities.get(local)

      if (chain !== undefined) {
        for (const assigned of body.matchAll(new RegExp(`\\b${local} = ([a-z])\\s*$`, 'gm'))) {
          const known = arities.get(assigned[1]) ?? []

          chain.forEach((arity, level) => {
            if (known[level] === undefined || known[level] < arity) {
              known[level] = arity
              changed = true
            }
          })
          arities.set(assigned[1], known)
        }
      }
    }
  }

  return { levels, body, params, globals: names.filter((name) => !params.includes(name)), arities, isAsync: match[1].includes('async ') }
}

// заголовок эталона с аннотацией результата (`): R => {`) — объявление с результатом; без аннотации — `undefined`
const asResultDeclaration = (header, rename) => {
  const match = /\): ([\s\S]+) => \{\s*$/.exec(header)

  if (match === null) {
    return undefined
  }

  const asyncLast = /\basync (?=[<(][^\n]*\): [^\n]* => \{\s*$)/.test(header)
  const result = asyncLast ? `Promise<${match[1]}>` : match[1]

  return header
    .replace('export const $a = ', 'declare const $a: ')
    .replace(/\basync (?=[<(])/g, '')
    .replace(/\): [\s\S]+ => \{\s*$/, `) => ${result}`)
    .replace(/\$A\b/g, `$${rename}A`)
    .replace(/\$a\b/g, `$${rename}a`)
}

const asDeclaration = (header, rename) => header
  .replace('export const $a = ', 'declare const $a: ')
  .replace(/\basync (?=[<(])/g, '')
  .replace(/ => \{\s*$/, ' => void')
  .replace(/\$A\b/g, `$${rename}A`)
  .replace(/\$a\b/g, `$${rename}a`)

// `let x = A; x = B` в истине: тип `let` — объединение типов всех присвоенных значений
const typeOfExpression = (expression) => {
  const call = /^([a-z])\(.*\)$/.exec(expression.trim())

  if (/^[a-z]$/.test(expression.trim())) {
    return `typeof ${expression.trim()}`
  }

  if (call !== null) {
    return `(typeof ${call[1]} extends (...a: any[]) => infer R ? R : never)`
  }

  throw new Error(`неподдерживаемое выражение let: ${expression}`)
}

// параметр локальной лямбды (`const f = (r) => { … }`) в истине получает тип по требованиям мест, куда течёт (дыра 14): `X(r)` — параметр X в этой позиции,
// `r(a)` — функция от типов аргументов; пересечение требований — самый общий тип, при котором тело проходит. Непонятное использование — оставить неявный `any` (как раньше)
const typeLocals = (body, known) => {
  const lines = body.split('\n')

  return lines.map((line, at) => {
    const head = /^(\s*)const ([a-z]) = ((?:async )?)\(([^)]*)\) => \{\s*$/.exec(line)

    if (head === null) {
      return line
    }

    let end = at + 1

    while (end < lines.length && lines[end] !== `${head[1]}}`) {
      end++
    }

    const inner = lines.slice(at + 1, end)
    const parameters = head[4].split(',').map((part) => part.trim()).filter((part) => part !== '')

    // члены соединения `let x = m; x = n`: известные имена (параметры лямбд — более глубокие входы — в тип `let` не входят)
    const isLet = (letName) => lines.some((text) => new RegExp(`^\\s*let ${letName} = `).test(text))

    const letMembers = (letName) => {
      if (!isLet(letName)) {
        return undefined
      }

      const members = lines.flatMap((text) => {
        const match = new RegExp(`^\\s*(?:let )?${letName} = ([a-z])\\s*$`).exec(text)

        return match === null || !known.has(match[1]) ? [] : [match[1]]
      })

      return members.length > 0 ? Array.from(new Set(members)) : undefined
    }

    // источники значения имени: известное имя — оно само, `let` — его члены
    const membersOf = (name) => known.has(name) ? [name] : letMembers(name)
    const unionOf = (members) => members.length === 1 ? `typeof ${members[0]}` : `(${members.map((member) => `typeof ${member}`).join(' | ')})`
    // тип чтения `let` — как у функции чтения (в него входят и типы параметров колбэков из выборки); остальное — известные имена
    const argType = (arg) => isLet(arg) ? `ReturnType<typeof get_${arg}>` : membersOf(arg) === undefined ? 'any' : unionOf(membersOf(arg))

    const typeOfParameter = (name) => {
      const requirements = []
      let recognized = 0
      let total = 0

      for (const text of inner) {
        total += Array.from(text.matchAll(new RegExp(`\\b${name}\\b`, 'g'))).length

        for (const call of text.matchAll(/\b([a-z])\(([^()]*)\)/g)) {
          const args = call[2].split(',').map((part) => part.trim()).filter((part) => part !== '')

          if (call[1] === name) {
            // `name(a, b)` вызывается: функция от типов аргументов; результат цепочкой не используется
            if (text.slice(call.index + call[0].length).startsWith('(')) {
              return undefined
            }

            // результат используется как аргумент другого вызова (`i(n(j))`): его тип свободен, а `unknown` ложно сузил бы место
            const before = text.slice(0, call.index)

            if ((before.match(/\(/g) ?? []).length > (before.match(/\)/g) ?? []).length) {
              return undefined
            }

            requirements.push(`((${args.map((arg, i) => `p${i}: ${argType(arg)}`).join(', ')}) => unknown)`)
            recognized++
          } else if (membersOf(call[1]) !== undefined && !text.slice(call.index + call[0].length).startsWith('(')) {
            // параметр передан в вызов известной функции или `let`: подходит параметру каждого её источника в этой позиции
            args.forEach((arg, k) => {
              if (arg === name) {
                requirements.push(isLet(call[1]) ? `ArgAll<ReturnType<typeof get_${call[1]}>, ${k}>` : `Arg<typeof ${call[1]}, ${k}>`)
                recognized++
              }
            })
          }
        }

        // `x = name`: параметр течёт в `let`, его тип — объединение известных членов
        const assigned = new RegExp(`^\\s*([a-z]) = ${name}\\s*$`).exec(text)

        if (assigned !== null && letMembers(assigned[1]) !== undefined) {
          requirements.push(`ReturnType<typeof get_${assigned[1]}>`)
          recognized++
        }

        if (new RegExp(`^\\s*return ${name}\\s*$`).test(text)) {
          recognized++
        }
      }

      return recognized === total ? (requirements.length === 0 ? 'unknown' : requirements.join(' & ')) : undefined
    }

    const typed = parameters.map((name) => {
      const type = typeOfParameter(name)

      return type === undefined ? name : `${name}: ${type}`
    })

    return `${head[1]}const ${head[2]} = ${head[3]}(${typed.join(', ')}) => {`
  }).join('\n')
}

// чтения `let` идут через функцию: TS сужает тип `let` по присваиваниям, а теория считает его объединением всех источников независимо от порядка
const annotateLets = (body, types = new Map()) => {
  const lines = body.split('\n')
  const names = lines.map((line) => /^\s*let ([a-z]) = /.exec(line)).filter((m) => m !== null).map((m) => m[1])
  const use = (text) => names.reduce((result, name) => result.replace(new RegExp(`\\b${name}\\b`, 'g'), `get_${name}()`), text)
  // параметры лямбд-колбэков: их тип в месте `let` берётся из выборки (сами они там не видны); лямбды одного получателя получают типы первой по позиции
  const lambdaParams = new Set()
  const firstOf = new Map()

  for (const match of body.matchAll(/\b([a-z])\((?:async )?\(([^)]*)\) =>/g)) {
    const names = match[2].split(',').map((part) => part.trim()).filter((part) => part !== '')

    if (!firstOf.has(match[1])) {
      firstOf.set(match[1], names)
    }

    names.forEach((name, i) => {
      lambdaParams.add(name)

      if (!types.has(name) && types.has(firstOf.get(match[1])[i])) {
        types.set(name, types.get(firstOf.get(match[1])[i]))
      }
    })
  }

  // вложенность лямбд в начале строки и то, что все открытые лямбды — колбэки (вызов с лямбдой-аргументом):
  // присваивание из колбэка получателя не глубже `let` — слагаемое union (порядок относителен); из локальной лямбды — только проверяется
  const stack = []
  const nesting = lines.map((line) => {
    const open = stack.filter((entry) => entry !== null)
    const info = { depth: open.length, callbacks: open.every(Boolean) }

    for (const _ of line.matchAll(/\}/g)) {
      stack.pop()
    }

    for (const _ of line.matchAll(/\{/g)) {
      stack.push(/=>\s*\{\s*$/.test(line) ? /\b[a-z]\((?:async )?\(.*=>\s*\{\s*$/.test(line) : null)
    }

    return info
  })

  // переменная цикла `for (const q of c)`: тип — элемент итерируемого, берётся из выборки (как у параметра колбэка), а не `typeof q`
  const loopVars = new Map(Array.from(body.matchAll(/for (?:await )?\(const ([a-z]) of ([a-z])\)/g), (match) => [match[1], match[2]]))
  const member = (index, at) => nesting[index].depth === nesting[at].depth || (nesting[index].depth > nesting[at].depth && nesting[index].callbacks)
  // тип параметра колбэка по ближайшей выше лямбде получателя, объявившей это имя (одно имя `e` у лямбд разных получателей — разные типы)
  const lambdaTypeAt = (name, at) => {
    for (let index = at; index >= 0; index--) {
      const head = /\b([a-z])\((?:async )?\(([^)]*)\) =>/.exec(lines[index])

      if (head !== null && head[2].split(',').map((part) => part.trim()).includes(name)) {
        return types.get(`${head[1]}:${name}`) ?? types.get(name)
      }
    }

    return types.get(name)
  }

  const expressionType = (expression, at) => {
    const name = expression.trim()
    const call = /^([a-z])\(.*\)$/.exec(name)

    if (loopVars.has(name)) {
      const source = loopVars.get(name)

      if (names.includes(source)) {
        throw new Error(`неподдерживаемый источник цикла: let ${source}`)
      }

      return `(typeof ${source} extends Iterable<infer T> ? T : typeof ${source} extends AsyncIterable<infer T> ? T : never)`
    }

    if (lambdaParams.has(name)) {
      return lambdaTypeAt(name, at)
    }

    return call !== null && lambdaParams.has(call[1]) ? `(${lambdaTypeAt(call[1], at)} extends (...a: any[]) => infer R ? R : never)` : typeOfExpression(expression)
  }

  return lines.map((line, at) => {
    const declaration = /^(\s*)let ([a-z]) = (.*)$/.exec(line)
    const assignment = /^(\s*)([a-z]) = (.*)$/.exec(line)

    if (declaration !== null) {
      const name = declaration[2]
      const assigned = lines.map((other, index) => !member(index, at) ? null : { index, match: new RegExp(`^\\s*${name} = (.*)$`).exec(other) }).filter((m) => m !== null && m.match !== null).map((m) => ({ at: m.index, text: m.match[1] }))
      const union = [{ at, text: declaration[3] }, ...assigned].map((item) => expressionType(item.text, item.at)).join(' | ')

      return `${declaration[1]}let box_${name}: ${union} = ${use(declaration[3])}; const get_${name} = (): ${union} => box_${name}; const set_${name} = (value: ${union}) => { box_${name} = value }`
    }

    if (assignment !== null && names.includes(assignment[2])) {
      return `${assignment[1]}set_${assignment[2]}(${use(assignment[3])})`
    }

    return use(line)
  }).join('\n')
}

// AWAIT_PLAIN=0 возвращает прежнее поведение: под `await` только промисы (для сравнения со старыми снимками)
const awaitPlain = process.env.AWAIT_PLAIN !== '0'

export const judge = (source, count = 200, seed = 1, extra = undefined, looseMode = true, outputs = false, forced = undefined, samplesOnly = false) => {
  // `forced` — готовые входы (массив `{ имя: тип }`) вместо случайных: проверка конкретных входов по tsc (журнал 1.69)
  if (forced !== undefined) {
    count = forced.length
  }

  const { levels, body, params, globals, arities, isAsync } = parseProgram(source)
  let raw
  const compiled = compileSourceCode(source, { debug: false, onRawGraph: (graph) => { raw = graph } })
  const reference = referenceSignature(raw)
  const referenceResult = outputs ? asResultDeclaration(referenceSignature(raw, true) ?? '', 'G') : undefined

  if (reference === undefined) {
    return { unsupported: true }
  }

  // `extra` — вариант печати для сравнения с истиной tsc на тех же входах: функция от печати эталона, строка заголовка или `{ declaration }` (готовое объявление `$Xa`)
  if (typeof extra === 'function') {
    extra = extra(reference)
  }

  let state = seed >>> 0
  const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const pick = (items) => items[Math.floor(random() * items.length)]
  // объединения и подтипы нужны, чтобы вывод переменных мест (в том числе `$1 | $2`) проверялся на значениях разной ширины
  const paramTypes = ['unknown', 'number', 'string', 'Function', 'unknown', '((p0: number) => number)', '((p0: unknown) => unknown)', '((p0: string) => void)', '((p0: number) => unknown)', 'number | string', '{ a: number }', ...(isAsync ? ['number | Promise<number>', 'Promise<number>', 'string | Promise<string>', 'Promise<string>', 'number | Promise<number>', 'Promise<unknown>'] : [])]
  // функция, принимающая колбэк, обязана описывать его тип (иначе параметры колбэка не выводятся)
  const callbackTypes = ['((p0: number) => number)', '((p0: unknown) => unknown)', '((p0: number) => unknown)', '((p0: ((p0: number) => number)) => unknown)', ...(['((p0: string) => void)', '((p0: ((p0: unknown) => unknown)) => void)']), '((p0: number) => Function)', '((p0: number) => object)']
  const resultTypes = ['unknown', 'number', 'string', 'boolean', 'unknown', '((p0: number) => number)']
  const promised = ['number', 'string', 'number', 'string', 'unknown', 'boolean']

  // типы параметров лямбд-колбэков в текущей выборке
  let lambdaTypes = new Map()
  let sampledPlain = []
  let loose = false

  // `await name(…)(…)`: промис на этом звене цепочки; `for (const e of name)`: итерируемое с типом элемента `e`
  // значения, присвоенные `let` (`let x = b`, `x = c`): `await x()` ждёт и `b()`, и `c()`
  const assignedTo = new Map()

  for (const match of body.matchAll(/^\s*(?:let )?([a-z]) = ([a-z])\s*$/gm)) {
    assignedTo.set(match[1], [...(assignedTo.get(match[1]) ?? []), match[2]])
  }

  const withAliases = (entries) => entries.flatMap(([name, value]) => [[name, value], ...(assignedTo.get(name) ?? []).map((alias) => [alias, value])])
  const awaitedAt = new Map(withAliases(Array.from(body.matchAll(/await ([a-z])((?:\([a-z, ]*\))*)/g)).map((match) => [match[1], (match[2].match(/\(/g) ?? []).length])))
  // `const c = b(x); await c` ждёт результат вызова: промис на звене `b` (по числу скобок вызова); цепочка присваиваний — до неподвижной точки
  for (let changed = true; changed;) {
    changed = false

    for (const match of body.matchAll(/^\s*(?:const|let) ([a-z]) = ([a-z])((?:\([a-z, ]*\))+)\s*$/gm)) {
      if (awaitedAt.get(match[1]) === 0 && !awaitedAt.has(match[2])) {
        awaitedAt.set(match[2], (match[3].match(/\(/g) ?? []).length)
        changed = true
      }
    }
  }

  const iterated = new Map(withAliases(Array.from(body.matchAll(/for (?:await )?\(const ([a-z]) of ([a-z])\)/g)).map((match) => [match[2], match[1]])))
  // `for await` над значением `let` — и над присвоенными ему значениями: иначе они получали бы `Iterable`, который tsc принимает, а эталон по решению владельца — нет
  const asyncIterated = new Set(withAliases(Array.from(body.matchAll(/for await \(const [a-z] of ([a-z])\)/g)).map((match) => [match[1], true])).map(([name]) => name))

  // условие `if (b)` / `if (c(…))` принимает только boolean: иначе почти все выборки не проходят само условие, и истинных входов для таких программ нет
  const conditional = new Set(Array.from(body.matchAll(/\b(?:if|while) \(([a-z])\)/g)).map((match) => match[1]))
  const conditionalCall = new Set(Array.from(body.matchAll(/\b(?:if|while) \((?:await )?([a-z])\(/g)).map((match) => match[1]))

  const typeOf = (name) => {
    const chain = arities.get(name)

    if (chain === undefined && iterated.has(name)) {
      return `${asyncIterated.has(name) ? 'AsyncIterable' : 'Iterable'}<${typeOf(iterated.get(name))}>`
    }

    if (chain === undefined && awaitedAt.get(name) === 0) {
      const value = pick(['number', 'string', 'boolean', '{ a: number }', 'unknown'])

      // `await` допускает и промис, и обычное значение (решение владельца): судья проверяет оба вида входов
      return !awaitPlain || pick([true, false]) ? `Promise<${value}>` : value
    }

    if (chain === undefined) {
      const type = conditional.has(name) ? pick(['boolean', 'boolean', 'true', 'false']) : pick(['number', 'string', 'boolean', '((p0: number) => unknown)', 'Function', 'number | string', '{ a: number }', '{ a: number, b: string }'])

      sampledPlain.push(type)

      return type
    }

    const build = (level, wrapped = false) => {
      if (awaitedAt.get(name) === level && !wrapped && (!awaitPlain || pick([true, false]))) {
        return `Promise<${build(level, true)}>`
      }

      if (level === chain.length) {
        return conditionalCall.has(name) ? pick(['boolean', 'boolean', 'true']) : wrapped ? pick(promised) : pick(resultTypes)
      }

      const receiver = level === 0 && new RegExp(`\\b${name}\\((?:async )?\\(`).test(body)
      // параметры функций часто берут типы уже выбранных значений (и их надтипы): иначе значения почти никогда не подходят друг другу и тесты принимающих случаев редки
      const related = sampledPlain.filter((type) => type !== 'Function' && !type.includes('=>'))
      const base = receiver ? callbackTypes : body.includes('=>') ? paramTypes.filter((type) => type !== 'Function') : paramTypes
      // нечётные выборки «свободные»: параметры чаще `unknown` — без них программы с многими связанными вызовами почти никогда не имеют истинных входов
      const pool = receiver ? base : loose ? ['unknown', 'unknown', 'unknown', 'unknown', ...related, ...related] : [...base, ...related, ...related, ...related]
      // тип колбэка строится по параметрам лямбды: параметр, который лямбда вызывает, обязан быть функцией с достаточным числом параметров
      // лямбды одного получателя: форма колбэка — максимальной арности, параметры одной позиции получают один тип
      const split = (text) => text.split(',').map((part) => part.trim()).filter((part) => part !== '')
      const lambdas = receiver && chain[level] === 1 ? Array.from(body.matchAll(new RegExp(`\\b${name}\\((?:async )?\\(([^)]*)\\) =>( \\(([^)]*)\\) =>)?`, 'g'))).map((match) => ({ names: split(match[1]), inner: match[2] === undefined ? undefined : split(match[3]) })) : []
      const groupsOf = (lists) => Array.from({ length: Math.max(0, ...lists.map((names) => names.length)) }, (_, i) => lists.flatMap((names) => names[i] ?? []))
      const lambdaNames = lambdas.length === 0 ? undefined : groupsOf(lambdas.map((lambda) => lambda.names))
      const innerNames = groupsOf(lambdas.flatMap((lambda) => lambda.inner === undefined ? [] : [lambda.inner]))
      const hasInner = lambdas.some((lambda) => lambda.inner !== undefined)
      // async-лямбда возвращает промис: принимает его только `unknown` или `void`
      const hasAsync = new RegExp(`\\b${name}\\(async \\(`).test(body)
      const typeOfGroup = (group) => {
        const type = typeOf(group.find((lambdaName) => arities.has(lambdaName)) ?? group[0]).replace(/^Function$/, 'number')

        group.forEach((lambdaName) => { lambdaTypes.set(lambdaName, type); lambdaTypes.set(`${name}:${lambdaName}`, type) })

        return type
      }
      // лямбда, возвращающая лямбду: результат колбэка — вложенный колбэк
      const resultOf = () => hasInner ? `((${innerNames.map((group, i) => `p${i}: ${typeOfGroup(group)}`).join(', ')}) => ${pick(['unknown', 'void'])})` : hasAsync ? pick(['unknown', 'void']) : pick(['unknown', 'number', 'void', 'string', 'Function', 'object'])
      const callbackOf = () => `((${lambdaNames.map((group, i) => `p${i}: ${typeOfGroup(group)}`).join(', ')}) => ${resultOf()})`
      const parameters = Array.from({ length: chain[level] }, (_, i) => `p${i}: ${lambdaNames === undefined || lambdaNames.length === 0 ? pick(pool) : callbackOf()}`)

      return `((${parameters.join(', ')}) => ${build(level + 1)})`
    }

    return build(0)
  }

  const lines = `declare const cond: (x: boolean) => boolean\ntype Arg<F, K extends number> = F extends (...a: infer A) => unknown ? A[K] : never\ntype ArgAll<F, K extends number> = (F extends unknown ? (x: Arg<F, K>) => void : never) extends (x: infer I) => void ? I : never\n${asDeclaration(headerOf(compiled), 'C')}\n${asDeclaration(reference, 'R')}${extra === undefined ? '' : typeof extra === 'object' ? `\n${extra.declaration}` : `\n${asDeclaration(extra, 'X')}`}${outputs && referenceResult !== undefined ? `\n${referenceResult}` : ''}${outputs ? `\n${compiled.replace(/^export /gm, '').replace(/\$A\b/g, '$FA').replace(/\$a\b/g, '$Fa')}` : ''}`.split('\n')
  const regions = []
  const samples = []
  const env = `{ ${globals.join(', ')} }`
  const known = new Set([...params, ...globals])
  const apply = levels.map((level) => `(${level.map((name) => `v_${name}`).join(', ')})`).join('')

  for (let n = 0; n < count; n++) {
    lambdaTypes = new Map()
    sampledPlain = []
    loose = looseMode && n % 2 === 1

    const types = forced !== undefined ? new Map(Object.entries(forced[n])) : new Map([...params, ...globals].map((name) => [name, typeOf(name)]))

    lines.push('{')
    lines.push(...globals.map((name) => `const ${name} = null as unknown as ${types.get(name)}`))
    lines.push(...params.map((name) => `const v_${name} = null as unknown as ${types.get(name)}`))

    const truthStart = lines.length + 1

    lines.push(`const t = ${levels.map((level, depth) => `${isAsync && depth === levels.length - 1 ? 'async ' : ''}(${level.map((name) => `${name}: ${types.get(name)}`).join(', ')}) => `).join('')}{`, ...annotateLets(typeLocals(body, known), lambdaTypes).split('\n').map((line) => line.replace(/\b(if|while) \(([^{}]*?)\) \{/g, '$1 (cond($2)) {')), '}')

    const truthEnd = lines.length

    lines.push(`$Ca${globals.length > 0 ? `(${env})` : ''}${apply}`)

    const compilerLine = lines.length

    lines.push(`$Ra${globals.length > 0 ? `(${env})` : ''}${apply}`)
    const referenceLine = lines.length

    if (extra !== undefined) {
      lines.push(`$Xa${globals.length > 0 ? `(${env})` : ''}${apply}`)
    }

    // выходы: тип результата настоящей функции (тело компилятора) при этих входах против типа результата истины
    let outputLine
    if (outputs) {
      lines.push(`const tr = t${apply}`, `const fr = $Fa${globals.length > 0 ? `(${env})` : ''}${apply}`, 'const o_wide: typeof tr = fr', 'const o_narrow: typeof fr = tr', 'const o_tr: never = tr', 'const o_fr: never = fr')
      outputLine = lines.length - 2

      if (referenceResult !== undefined) {
        lines.push(`const gr = $Ga${globals.length > 0 ? `(${env})` : ''}${apply}`, 'const g_wide: typeof tr = gr', 'const g_narrow: typeof gr = tr', 'const g_tr: never = tr', 'const g_gr: never = gr')
      }
    }

    regions.push({ truthStart, truthEnd, compilerLine, referenceLine, extraLine: lines.length, outputLine })
    samples.push(types)
    lines.push('}')
  }

  // только входы (без tsc): для поиска различающих входов моделью (журнал 1.69)
  if (samplesOnly) {
    return samples.map((types) => Object.fromEntries(types))
  }

  // отладка: JUDGE_DUMP=файл — записать проверяемый TS-файл
  if (process.env.JUDGE_DUMP) { writeFileSync(process.env.JUDGE_DUMP, lines.join('\n')) }
  const rawErrors = errorsOf(lines.join('\n'))
  const errors = rawErrors.filter((error) => !/implicitly has an 'any' type/.test(error)).map((error) => Number(error.split(':', 1)[0]))
  const hit = (from, to) => errors.some((line) => line >= from && line <= to)
  const result = { total: count, truth: 0, extraUnsound: 0, extraIncomplete: 0, compilerUnsound: 0, compilerIncomplete: 0, referenceUnsound: 0, referenceIncomplete: 0, examples: [], outputNarrow: 0, outputWide: 0, outputOther: 0, outputExamples: [], referenceResults: 0, referenceOutputNarrow: 0, referenceOutputWide: 0, referenceOutputOther: 0, referenceOutputExamples: [] }

  regions.forEach((region, index) => {
    const truth = !hit(region.truthStart, region.truthEnd)
    const compilerAccepts = !hit(region.compilerLine, region.compilerLine)
    const referenceAccepts = !hit(region.referenceLine, region.referenceLine)

    result.truth += truth ? 1 : 0

    // отладка: JUDGE_ROWS=файл — строка JSON на выборку (сигнатура эталона, типы входов, вердикт tsc) для модели вывода TS (`tools/tsmodel.mjs`)
    if (process.env.JUDGE_ROWS) {
      const resultBase = region.outputLine + 3
      const typeOfLine = (line) => (rawErrors.find((error) => error.startsWith(`${line}:`)) ?? '').replace(/^\d+: Type '([\s\S]*)' is not assignable to type 'never'.*$/, '$1')
      const withResult = outputs && referenceResult !== undefined && truth && referenceAccepts

      appendFileSync(process.env.JUDGE_ROWS, `${JSON.stringify({ source, declaration: asDeclaration(reference, 'R'), compilerDeclaration: asDeclaration(headerOf(compiled), 'R'), compilerAccepts, globals, levels, types: Object.fromEntries(samples[index]), accepts: referenceAccepts, truth, ...(withResult ? { resultDeclaration: referenceResult.replace(/\$G(A|a)\b/g, '$$R$1'), truthResult: typeOfLine(resultBase + 3), referenceResult: typeOfLine(resultBase + 4), resultWide: hit(resultBase + 1, resultBase + 1), resultNarrow: hit(resultBase + 2, resultBase + 2) } : {}) })}\n`)
    }

    if (outputs && truth && compilerAccepts) {
      const wide = hit(region.outputLine - 1, region.outputLine - 1)
      const narrow = hit(region.outputLine, region.outputLine)

      result.outputNarrow += narrow ? 1 : 0
      result.outputWide += wide && !narrow ? 1 : 0
      result.outputOther += wide && narrow ? 1 : 0

      if (wide || narrow) {
        const typeAt = (line) => (rawErrors.find((error) => error.startsWith(`${line}:`)) ?? '').replace(/^\d+: Type '([\s\S]*)' is not assignable to type 'never'.*$/, '$1')

        result.outputExamples.push({ kind: narrow ? (wide ? 'unrelated' : 'narrower than truth') : 'wider than truth', types: Object.fromEntries(samples[index]), truthResult: typeAt(region.outputLine + 1), compilerResult: typeAt(region.outputLine + 2) })
      }
    }

    if (outputs && referenceResult !== undefined && truth && referenceAccepts) {
      const base = region.outputLine + 3
      const wide = hit(base + 1, base + 1)
      const narrow = hit(base + 2, base + 2)

      result.referenceResults += 1
      result.referenceOutputNarrow += narrow ? 1 : 0
      result.referenceOutputWide += wide && !narrow ? 1 : 0
      result.referenceOutputOther += wide && narrow ? 1 : 0

      if (wide || narrow) {
        const typeAt = (line) => (rawErrors.find((error) => error.startsWith(`${line}:`)) ?? '').replace(/^\d+: Type '([\s\S]*)' is not assignable to type 'never'.*$/, '$1')

        result.referenceOutputExamples.push({ kind: narrow ? (wide ? 'unrelated' : 'narrower than truth') : 'wider than truth', types: Object.fromEntries(samples[index]), truthResult: typeAt(base + 3), referenceResult: typeAt(base + 4) })
      }
    }

    if (extra !== undefined) {
      const extraAccepts = !hit(region.extraLine, region.extraLine)

      result.extraUnsound += extraAccepts && !truth ? 1 : 0
      result.extraIncomplete += !extraAccepts && truth ? 1 : 0
    }
    result.compilerUnsound += compilerAccepts && !truth ? 1 : 0
    result.compilerIncomplete += !compilerAccepts && truth ? 1 : 0
    result.referenceUnsound += referenceAccepts && !truth ? 1 : 0
    result.referenceIncomplete += !referenceAccepts && truth ? 1 : 0

    const extraAccepts = extra === undefined ? truth : !hit(region.extraLine, region.extraLine)

    if (truth !== compilerAccepts || truth !== referenceAccepts || truth !== extraAccepts) {
      result.examples.push({ truth, compilerAccepts, referenceAccepts, extraAccepts, types: Object.fromEntries(samples[index]) })
    }
  })

  return result
}

if (process.argv[1].endsWith('judge.mjs')) {
  const outputsFlag = process.argv.includes('--outputs')
  const [, , source, count = '200', seed = '1', extra] = process.argv.filter((arg) => arg !== '--outputs')
  const result = judge(source, Number(count), Number(seed), extra, true, outputsFlag)

  if (result.unsupported === true) {
    console.log('вне фрагмента эталона')
  } else {
    const { examples, outputExamples, referenceOutputExamples, ...counts } = result

    console.log(counts)

    if (outputsFlag) {
      outputExamples.slice(0, 3).forEach((example) => console.log(J(example)))
      referenceOutputExamples.slice(0, 3).forEach((example) => console.log(`reference: ${J(example)}`))
    }

    for (const example of examples.filter((e) => extra === undefined ? (e.truth && !e.referenceAccepts) || (!e.truth && e.referenceAccepts) : e.extraAccepts === false).slice(0, 3)) {
      console.log(J(example))
    }
  }
}

function J(value) {
  return JSON.stringify(value)
}
