// Генератор случайных программ из фрагмента эталона: общий для fuzz.mjs (сравнение с компилятором) и hunt.mjs (сравнение с судьёй).
// Опции: { let, cb, async, shapes, locals, nest, wide, ctl, ret, join } (`ret`: в одном месте две лямбды — первая возвращает `let`, вторая присваивает ему свой параметр: пара, на которой работают места `NoInfer` результата колбэка, смешанного параметра и параметра колбэка получателя, журнал 1.67) (`ctl`: `if/else` с присваиваниями, ранний `return` в ветке, `const y = вызов` с использованием, `while`, `for (const q of c) { x = q }`) (`wide`: до 4 уровней и 5 параметров, арность 3, вложенность вызовов 2, до 8 операторов, присваивания под `if`) — как флаги fuzz.mjs (`--shapes` включает `--cb`); тот же seed даёт те же программы.

export const makeRandom = (seed) => {
  let state = Number(seed) >>> 0
  const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32)

  return { chance: (p) => random() < p, pick: (items) => items[Math.floor(random() * items.length)], random }
}

export const optionsOf = (argv) => ({ async: argv.includes('--async'), cb: argv.includes('--cb') || argv.includes('--shapes'), let: argv.includes('--let'), locals: argv.includes('--locals'), ctl: argv.includes('--ctl'), ret: argv.includes('--ret'), join: argv.includes('--join'), nest: argv.includes('--nest'), wide: argv.includes('--wide'), shapes: argv.includes('--shapes') })

export const generate = ({ chance, pick, random }, options) => {
  const wide = options.wide === true
  const levels = wide ? pick([2, 3, 3, 4]) : pick([1, 1, 2, 2, 3])
  const paramNames = ['b', 'c', 'd'].slice(0, 3)
  const levelParams = []
  let rest = wide ? ['b', 'c', 'd', 'e', 'f'] : ['b', 'c', 'd', 'e']

  for (let level = 0; level < levels; level++) {
    const count = chance(0.25) ? 2 : 1
    levelParams.push(rest.slice(0, count))
    rest = rest.slice(count)
  }

  const params = levelParams.flat()
  const globals = ['g', 'h', 'i', 'j'].slice(0, pick([1, 2, 3, 4]))
  const plainNames = [...params, ...globals]
  const withLet = options.let === true && chance(0.6)
  const names = withLet ? [...plainNames, 'x'] : plainNames
  const arity = new Map(names.map((name) => [name, wide && chance(0.1) ? 3 : chance(0.2) ? 2 : 1]))

  if (withLet) {
    arity.set('x', arity.get(pick(plainNames)))
  }

  const withAsync = options.async === true
  // `await` допустим только вне колбэков (они не async)
  let allowAwait = withAsync
  const awaited = new Set()
  const resultCalled = new Set()

  const call = (depth) => {
    const callee = pick(names)
    const args = Array.from({ length: arity.get(callee) }, () => depth < (wide ? 2 : 1) && chance(0.25) ? call(depth + 1) : pick(names))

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
  const statements = Array.from({ length: 1 + Math.floor(random() * (wide ? 8 : 5)) }, () => chance(0.2) ? `if (${call(0)}) { }` : call(0))
  // колбэк: `d((e) => { b(e) })`, параметр колбэка доступен внутри
  if (options.cb === true && chance(0.7)) {
    // получатель — не `let`: судья не умеет типизировать колбэк, переданный в `let` (его параметры типизируются по получателю-параметру)
    const receivers = names.filter((name) => name !== 'x' && arity.get(name) === 1 && !statements.some((statement) => statement.includes(`${name}(`) || statement.includes(`(${name}`)))

    if (receivers.length > 0) {
      // имя параметра колбэка не должно затенять параметр стрелки (судья различает значения только по имени)
      const callbackName = names.includes('e') ? 'k' : 'e'
      const receiver = pick(receivers)
      // `shapes`: несколько лямбд в одном месте и `return` значения из колбэка (дыры 16 и 18)
      const paired = options.ret === true && withLet && names.includes('x') && chance(0.5)
      const lambdas = paired || (options.shapes === true && chance(0.4)) ? 2 : 1

      for (let lambda = 0; lambda < lambdas; lambda++) {
        names.push(callbackName)

        // `x = e` в теле колбэка: параметр глубже `let` — невидимый вход соединения (его граница, дыра 8); арность члена `let` одна
        const assigned = paired ? lambda === 1 : withLet && options.shapes === true && chance(0.3)

        arity.set(callbackName, assigned ? arity.get('x') : chance(0.2) ? 2 : 1)
        // async-колбэк: `await` внутри допустим и не делает async внешнюю стрелку
        const asyncCallback = withAsync && chance(0.35)

        allowAwait = asyncCallback

        const inner = call(0)

        allowAwait = withAsync

        // тело колбэка: вызов или возврат значения/вызова; возвращать `await` нельзя вне async (вызов без него)
        const returned = paired && lambda === 0 ? (chance(0.7) ? 'x' : `${pick(names.filter((name) => name !== callbackName && arity.get(name) === 1)) ?? 'x'}(x)`) : !assigned && options.shapes === true && chance(0.4) ? (chance(0.5) ? pick(names) : inner) : undefined

        // вложенный колбэк в теле колбэка: другой получатель, свой параметр (глубина 2)
        const second = options.nest === true && !assigned && !asyncCallback && returned === undefined ? receivers.find((other) => other !== receiver && !new RegExp(`\\b${other}\\b`).test(inner)) : undefined
        let nested

        if (second !== undefined && chance(0.5)) {
          names.push('w')
          arity.set('w', 1)
          allowAwait = false
          nested = `${second}((w) => { ${call(0)} })`
          allowAwait = withAsync
          names.pop()
        }

        names.pop()

        if (nested !== undefined) {
          statements.splice(Math.floor(random() * (statements.length + 1)), 0, `${receiver}((${callbackName}) => {\n    ${inner}\n    ${nested}\n  })`)

          continue
        }

        statements.splice(Math.floor(random() * (statements.length + 1)), 0, assigned ? `${receiver}(${asyncCallback ? 'async ' : ''}(${callbackName}) => {\n    ${inner}\n    x = ${callbackName}\n  })` : `${receiver}(${asyncCallback ? 'async ' : ''}(${callbackName}) => { ${returned === undefined ? inner : `return ${returned}`} })`)
      }
    }
  }

  // локальная функция `const m = (n) => { … }`: нигде не вызывается и не передаётся, параметр `n` вызывается и передаётся в вызовы (дыра 26)
  if (options.locals === true && chance(0.5)) {
    names.push('n')
    arity.set('n', chance(0.2) ? 2 : 1)
    allowAwait = false

    const lines = Array.from({ length: 1 + Math.floor(random() * 2) }, () => call(0))

    allowAwait = withAsync
    names.pop()

    if (lines.some((line) => /\bn\(/.test(line)) || lines.some((line) => new RegExp('\\(n[,)]|, n[,)]').test(line))) {
      statements.splice(Math.floor(random() * (statements.length + 1)), 0, `const m = (n) => {\n${lines.map((line) => `    ${line}\n`).join('')}  }`)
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
        statements.splice(Math.floor(random() * (statements.length + 1)), 0, `for ${chance(0.5) ? 'await ' : ''}(const q of ${source}) { ${inner} }`)
      }
    }
  }

  const notCalled = names.filter((name) => !statements.some((statement) => statement.includes(`${name}(`)))

  if (notCalled.length > 0 && chance(0.25)) {
    statements.push(`if (${pick(notCalled)}) { }`)
  }

  // `ctl`: ранний возврат в ветке и общий возврат (все пути возвращают значение)
  if (options.ctl === true && chance(0.25)) {
    statements.push(`if (${call(0)}) {\n    return ${pick(names)}\n  }`, `return ${pick(names)}`)
  } else if (chance(0.15)) {
    statements.push(`return ${pick(names)}`)
  }

  // `ctl`: цикл `while (условие) { вызов }`; условие — не вызываемое имя (примитив)
  const loopConditions = names.filter((name) => !statements.some((statement) => statement.includes(`${name}(`)))

  if (options.ctl === true && loopConditions.length > 0 && chance(0.3)) {
    const loopCondition = pick(loopConditions)
    const inner = call(0)

    if (!inner.includes(`${loopCondition}(`) && !inner.includes('await ')) {
      statements.splice(Math.floor(random() * (statements.length + 1)), 0, `while (${loopCondition}) {\n    ${inner}\n  }`)
    }
  }

  // `ctl`: `const y = вызов`, результат y — аргумент следующего за ним простого вызова
  if (options.ctl === true && chance(0.3)) {
    const index = statements.findIndex((statement, at) => /^[a-z]\([a-z](?:, [a-z])*\)$/.test(statement) && statements.slice(at + 1).some((later) => /^[a-z]\([a-z](?:, [a-z])*\)$/.test(later)))

    if (index !== -1) {
      const user = statements.findIndex((statement, at) => at > index && /^[a-z]\([a-z](?:, [a-z])*\)$/.test(statement))
      const callee = statements[user][0]

      statements[user] = statements[user].replace(/\(([a-z])/, '(y')
      statements.splice(user, 0, `const y = ${statements[index]}`)

      if (statements[user + 1].startsWith(`${callee}(y`) === false) {
        statements.splice(user, 1)
      }
    }
  }

  // локальный `let`: объявление и присваивания других значений
  if (withLet) {
    // присваиваемые `let` значения вызываются через него, поэтому у них одна арность (вызов значения с разным числом аргументов — ошибка языка)
    const members = plainNames.filter((name) => arity.get(name) === arity.get('x'))

    statements.unshift(`let x = ${pick(members)}`)

    // `ctl`: `if (…) { x = m } else { x = n }`
    if (options.ctl === true && chance(0.4)) {
      statements.splice(1 + Math.floor(random() * statements.length), 0, `if (${pick(names.filter((name) => name !== 'x'))}) {\n    x = ${pick(members)}\n  } else {\n    x = ${pick(members)}\n  }`)
    }

    // `join`: соединение двух функций и вызов результата внутри колбэка-возврата рядом со вторым возвращающим колбэком (дыра 29, `modeOf.fedByOthers`):
    // `let x = m; x = n; r((e) => { return x(a) }); r((k) => { return b })`
    const receivers = plainNames.filter((name) => name !== 'x' && arity.get(name) === 1)

    if (options.join === true && members.length >= 2 && receivers.length > 0 && !names.includes('e') && !names.includes('k')) {
      const [first, second] = [pick(members), pick(members)]
      const receiver = pick(receivers)

      statements.splice(1, 0, `x = ${second === first ? pick(members.filter((name) => name !== first).concat(first)) : second}`)
      const args = Array.from({ length: arity.get('x') }, () => pick(plainNames.filter((name) => name !== 'x'))).join(', ')

      statements.splice(2, 0, `${receiver}((e) => { return x(${args}) })`, `${receiver}((k) => { return ${pick(plainNames)} })`)
    }

    for (let n = Math.floor(random() * 3); n > 0; n--) {
      statements.splice(1 + Math.floor(random() * statements.length), 0, wide && chance(0.4) ? `if (${pick(names.filter((name) => name !== 'x'))}) {\n    x = ${pick(members)}\n  }` : `x = ${pick(members)}`)
    }
  }

  // `ctl`: `for (const q of c) { x = q }` — элемент итерируемого течёт в `let`; итерируемое — параметр или глобал, не вызываемое и не член `let` (иначе оно и функция, и итерируемое)
  if (options.ctl === true && withLet && arity.get('x') === 1 && chance(0.5)) {
    const joined = new Set(statements.flatMap((statement) => /^(?:let )?x = ([a-z])$/.exec(statement.trim())?.slice(1) ?? []))
    const iterables = plainNames.filter((name) => !joined.has(name) && !statements.some((statement) => statement.includes(`${name}(`) || /\bx = /.test(statement) && statement.includes(`(${name})`)))

    if (iterables.length > 0) {
      statements.splice(1 + Math.floor(random() * statements.length), 0, `for ${withAsync && chance(0.3) ? 'await ' : ''}(const r of ${pick(iterables)}) {\n    x = r\n  }`)
    }
  }

  return { levelParams, statements }
}

// значение, присвоенное `let`, наследует использование самого `let`: ждать `x()` и вызывать результат `b(…)(…)` для `x = b` нельзя
export const illTyped = ({ statements }) => {
  const aliases = (name) => [name, ...statements.flatMap((statement) => new RegExp(`^(?:let )?${name} = ([a-z])$`).exec(statement.trim())?.slice(1) ?? [])]
  const awaited = new Set(statements.flatMap((statement) => Array.from(statement.matchAll(/await ([a-z])\(/g)).flatMap(([, name]) => aliases(name))))
  const called = new Set(statements.flatMap((statement) => Array.from(statement.matchAll(/\b([a-z])\((?:[^()]|\([^()]*\))*\)\(/g)).flatMap(([, name]) => aliases(name))))

  // имя, которое и вызывают, и подставляют в условие / обходят циклом (или присвоено значению, которое вызывают): у такой программы нет истинных входов
  const callee = new Set(statements.flatMap((statement) => Array.from(statement.matchAll(/\b([a-z])\(/g)).flatMap(([, name]) => aliases(name))))
  const plain = new Set(statements.flatMap((statement) => [...Array.from(statement.matchAll(/\b(?:if|while) \(([a-z])\)/g)), ...Array.from(statement.matchAll(/\bfor (?:await )?\(const [a-z] of ([a-z])\)/g))].flatMap(([, name]) => aliases(name))))

  return Array.from(awaited).some((name) => called.has(name)) || Array.from(plain).some((name) => callee.has(name))
}

export const render = ({ levelParams, statements }) => `const a = ${levelParams.map((names, depth) => `${depth === levelParams.length - 1 && statements.some((statement) => statement.includes('await ') && !/^[a-z]\(async \(/.test(statement)) ? 'async ' : ''}(${names.join(', ')}) => `).join('')}{\n${statements.map((statement) => `  ${statement}\n`).join('')}}`
