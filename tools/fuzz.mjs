// Случайные программы из фрагмента эталона: сравнение эталона с компилятором (не из тестов, калибровки на них нет).
// node tools/dev.mjs build; node tools/fuzz.mjs [число программ] [seed]
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { headerOf, sameHeader } from './canon.mjs'
import { errorsOf } from './tsc.mjs'

const out = join(tmpdir(), 'holyscript-build')
const [, , countArg = '1000', seedArg = '1'] = process.argv.filter((arg) => arg !== '--judge' && arg !== '--let' && arg !== '--cb' && arg !== '--async')
const { compileSourceCode } = await import(pathToFileURL(join(out, 'src/compiler.js')).href)
const { referenceSignature } = await import(pathToFileURL(join(out, 'src/reference/reference.js')).href)

let state = Number(seedArg) >>> 0
const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const pick = (items) => items[Math.floor(random() * items.length)]
const chance = (p) => random() < p

const generate = () => {
  const levels = pick([1, 1, 2, 2, 3])
  const paramNames = ['b', 'c', 'd'].slice(0, 3)
  const levelParams = []
  let rest = ['b', 'c', 'd', 'e']

  for (let level = 0; level < levels; level++) {
    const count = chance(0.25) ? 2 : 1
    levelParams.push(rest.slice(0, count))
    rest = rest.slice(count)
  }

  const params = levelParams.flat()
  const globals = ['g', 'h', 'i', 'j'].slice(0, pick([1, 2, 3, 4]))
  const plainNames = [...params, ...globals]
  const withLet = process.argv.includes('--let') && chance(0.6)
  const names = withLet ? [...plainNames, 'x'] : plainNames
  const arity = new Map(names.map((name) => [name, chance(0.2) ? 2 : 1]))

  if (withLet) {
    arity.set('x', arity.get(pick(plainNames)))
  }

  const withAsync = process.argv.includes('--async')
  // `await` допустим только вне колбэков (они не async)
  let allowAwait = withAsync
  const awaited = new Set()
  const resultCalled = new Set()

  const call = (depth) => {
    const callee = pick(names)
    const args = Array.from({ length: arity.get(callee) }, () => depth < 1 && chance(0.25) ? call(depth + 1) : pick(names))

    const plain = args.includes(callee) ? `${callee}(${args.map((arg) => arg === callee ? pick(names.filter((name) => name !== callee)) : arg).join(', ')})` : `${callee}(${args.join(', ')})`

    // результат-функция: `d(b)(c)`; результат вызова нельзя и ждать, и вызывать (значение было бы промисом и функцией)
    const called = !awaited.has(callee) && chance(0.2)
    const text = called ? `${plain}(${pick(names)})` : plain

    if (called) {
      resultCalled.add(callee)
    }

    // `await` только над вызовом без вложенных вызовов (судья разбирает его по шаблону)
    if (allowAwait && !/\([^()]*\(/.test(text) && (called || !resultCalled.has(callee)) && chance(0.3)) {
      if (!called) {
        awaited.add(callee)
      }

      return `await ${text}`
    }

    return text
  }

  // условия `if (...)` и возврат значения: примитив `boolean` в графе; значение в условии не должно быть функцией
  const statements = Array.from({ length: 1 + Math.floor(random() * 5) }, () => chance(0.2) ? `if (${call(0)}) { }` : call(0))
  // колбэк: `d((e) => { b(e) })`, параметр колбэка доступен внутри
  if (process.argv.includes('--cb') && chance(0.7)) {
    // получатель — не `let`: судья не умеет типизировать колбэк, переданный в `let` (его параметры типизируются по получателю-параметру)
    const receivers = names.filter((name) => name !== 'x' && arity.get(name) === 1 && !statements.some((statement) => statement.includes(`${name}(`) || statement.includes(`(${name}`)))

    if (receivers.length > 0) {
      // имя параметра колбэка не должно затенять параметр стрелки (судья различает значения только по имени)
      const callbackName = names.includes('e') ? 'k' : 'e'

      names.push(callbackName)
      arity.set(callbackName, chance(0.2) ? 2 : 1)
      // async-колбэк: `await` внутри допустим и не делает async внешнюю стрелку
      const asyncCallback = withAsync && chance(0.35)

      allowAwait = asyncCallback

      const inner = call(0)

      allowAwait = withAsync
      names.pop()
      statements.splice(Math.floor(random() * (statements.length + 1)), 0, `${pick(receivers)}(${asyncCallback ? 'async ' : ''}(${callbackName}) => { ${inner} })`)
    }
  }

  // цикл `for (const q of b)`: итерируемое не вызывается, элемент `q` — значение или функция
  if (withAsync && chance(0.4)) {
    const iterables = names.filter((name) => !statements.some((statement) => statement.includes(`${name}(`)))

    if (iterables.length > 0) {
      const source = pick(iterables)

      names.push('q')
      arity.set('q', chance(0.4) ? 2 : 1)

      const inner = call(0)

      names.pop()

      if (!inner.includes(`${source}(`) && !inner.includes(`await ${source}`)) {
        statements.splice(Math.floor(random() * (statements.length + 1)), 0, `for (const q of ${source}) { ${inner} }`)
      }
    }
  }

  const notCalled = names.filter((name) => !statements.some((statement) => statement.includes(`${name}(`)))

  if (notCalled.length > 0 && chance(0.25)) {
    statements.push(`if (${pick(notCalled)}) { }`)
  }

  if (chance(0.15)) {
    statements.push(`return ${pick(names)}`)
  }

  // локальный `let`: объявление и присваивания других значений
  if (withLet) {
    // присваиваемые `let` значения вызываются через него, поэтому у них одна арность (вызов значения с разным числом аргументов — ошибка языка)
    const members = plainNames.filter((name) => arity.get(name) === arity.get('x'))

    statements.unshift(`let x = ${pick(members)}`)

    for (let n = Math.floor(random() * 3); n > 0; n--) {
      statements.splice(1 + Math.floor(random() * statements.length), 0, `x = ${pick(members)}`)
    }
  }

  return { levelParams, statements }
}

// значение, присвоенное `let`, наследует использование самого `let`: ждать `x()` и вызывать результат `b(…)(…)` для `x = b` нельзя
const illTyped = ({ statements }) => {
  const aliases = (name) => [name, ...statements.flatMap((statement) => new RegExp(`^(?:let )?${name} = ([a-z])$`).exec(statement.trim())?.slice(1) ?? [])]
  const awaited = new Set(statements.flatMap((statement) => Array.from(statement.matchAll(/await ([a-z])\(/g)).flatMap(([, name]) => aliases(name))))
  const called = new Set(statements.flatMap((statement) => Array.from(statement.matchAll(/\b([a-z])\((?:[^()]|\([^()]*\))*\)\(/g)).flatMap(([, name]) => aliases(name))))

  return Array.from(awaited).some((name) => called.has(name))
}

const render = ({ levelParams, statements }) => `const a = ${levelParams.map((names, depth) => `${depth === levelParams.length - 1 && statements.some((statement) => statement.includes('await ') && !/^[a-z]\(async \(/.test(statement)) ? 'async ' : ''}(${names.join(', ')}) => `).join('')}{\n${statements.map((statement) => `  ${statement}\n`).join('')}}`

const check = (program) => {
  const code = render(program)

  let reference

  try {
    const compiled = compileSourceCode(code, { debug: false, onRawGraph: (raw) => { reference = referenceSignature(raw) } })

    return reference === undefined ? { kind: 'skip' } : sameHeader(headerOf(compiled), reference) ? { kind: 'same' } : { kind: 'diff', compiled: headerOf(compiled), reference }
  } catch (error) {
    return { kind: 'skip' }
  }
}

const shrink = (program) => {
  let current = program

  for (let changed = true; changed;) {
    changed = false

    for (let index = 0; index < current.statements.length && current.statements.length > 1; index++) {
      const smaller = { ...current, statements: current.statements.filter((_, other) => other !== index) }

      if (check(smaller).kind === 'diff') {
        current = smaller
        changed = true
        break
      }
    }
  }

  return current
}

const compileOf = (program) => {
  try {
    return compileSourceCode(render(program), { debug: false })
  } catch {
    return undefined
  }
}

const invalid = (program) => {
  const compiled = compileOf(program)

  return compiled === undefined ? undefined : errorsOf(compiled)[0]
}

const shrinkInvalid = (program) => {
  let current = program

  for (let changed = true; changed;) {
    changed = false

    for (let index = 0; index < current.statements.length && current.statements.length > 1; index++) {
      const smaller = { ...current, statements: current.statements.filter((_, other) => other !== index) }

      if (invalid(smaller) !== undefined) {
        current = smaller
        changed = true
        break
      }
    }
  }

  return current
}

const counts = { same: 0, diff: 0, skip: 0, invalid: 0, total: 0 }
const invalidSeen = new Map()
const seen = new Map()

for (let index = 0; index < Number(countArg); index++) {
  let program = generate()

  while (process.argv.includes('--async') && illTyped(program)) {
    program = generate()
  }

  const result = check(program)
  const error = invalid(program)

  counts.total++

  if (error !== undefined) {
    counts.invalid++

    const small = shrinkInvalid(program)

    invalidSeen.set(render(small), `${invalid(small)}\n${compileOf(small)}`)
  }

  counts[result.kind]++

  if (result.kind === 'diff') {
    const small = shrink(program)
    const key = render(small)

    if (!seen.has(key)) {
      const final = check(small)

      seen.set(key, final)
    }
  }
}

const withJudge = process.argv.includes('--judge')
const { judge } = withJudge ? await import('./judge.mjs') : {}

for (const [code, result] of seen) {
  let verdict = ''

  if (withJudge) {
    try {
      const { examples, ...counts } = judge(code, 400, 5)

      verdict = `[судья] ${counts.unsupported === true ? 'вне фрагмента' : `истина ${counts.truth}/${counts.total}; компилятор: ложных принятий ${counts.compilerUnsound}, ложных отказов ${counts.compilerIncomplete}; эталон: ${counts.referenceUnsound}/${counts.referenceIncomplete}`}\n`
    } catch (error) {
      verdict = `[судья] ошибка ${String(error.message).slice(0, 80)}\n`
    }
  }

  console.log(`--- расхождение\n${code}\n[компилятор]\n${result.compiled}\n[эталон]\n${result.reference}\n${verdict}`)
}

for (const [code, detail] of invalidSeen) {
  console.log(`--- невалидный выход компилятора\n${code}\n${detail}\n`)
}

console.log(`программ: ${counts.total}, невалидных выходов компилятора: ${counts.invalid} (уникальных: ${invalidSeen.size})`)
console.log(`совпало: ${counts.same}, расходится: ${counts.diff} (уникальных после сжатия: ${seen.size}), вне фрагмента/ошибка: ${counts.skip}`)
