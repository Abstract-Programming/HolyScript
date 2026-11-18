// Мутационная проверка выходов: «выход нельзя улучшить» ≈ ни одна упрощающая или ослабляющая правка сигнатуры не остаётся и корректной, и принимающей все вызывающие кода из теста.
//   node tools/dev.mjs snapshot <имя>; node tools/mutate.mjs <имя> [regex номера кейса]
// Мутант проверяется тремя способами:
//   1. тело проходит tsc с мутировавшей сигнатурой (иначе мутант некорректен);
//   2. вызывающие из compiler.test.ts дают тот же вердикт (принимаются, а `@ts-expect-error` по-прежнему ошибочны);
//   3. (пустые типы `number & функция` в параметрах результата считаются отказом)
//   3. сгенерированный корпус окружений: формы глобалов из `$A<…>`, где каждое вхождение generic'а независимо заменяется типом из решётки, плюс вызовы возвращённой функции со значениями из решётки.
// WIDEN=1: монотонность по ширине — принятое окружение остаётся принятым, когда каждое значение и результат функции заменены подтипом с лишним полем (`T & { __extra: 1 }`).
// Окружения не перегружены (перегрузки сливаются в одну сигнатуру); функциональные типы в решётке — только с FN=1: иначе обе перегрузки приёмника совпадают с одним параметром и вывод tsc вырожден.
// Итог по мутанту: KILLED (принимает меньше), GENERALIZES (принимает всё прежнее и ещё что-то — выход можно обобщить), SAME (на корпусе неотличим — избыточность или слабый корпус).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(root + '/')('typescript')
const [, , snapshotName, filter] = process.argv

// SECTION Проверка tsc в памяти

const options = { strict: true, noEmit: true, skipLibCheck: true, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, lib: ['lib.esnext.d.ts'] }
const libCache = new Map()
const baseHost = ts.createCompilerHost(options)

const programOf = (code) => {
  const host = {
    ...baseHost,
    fileExists: (name) => name === 'case.ts' || baseHost.fileExists(name),
    readFile: (name) => name === 'case.ts' ? code : baseHost.readFile(name),
    getSourceFile: (name, languageVersion) => {
      if (name === 'case.ts') {
        return ts.createSourceFile(name, code, languageVersion)
      }

      if (!libCache.has(name)) {
        libCache.set(name, baseHost.getSourceFile(name, languageVersion))
      }

      return libCache.get(name)
    },
  }

  const program = ts.createProgram(['case.ts'], options, host)

  return { file: program.getSourceFile('case.ts'), program }
}

const errorsOf = (code) => {
  const { file, program } = programOf(code)

  return ts.getPreEmitDiagnostics(program, file).map((d) => `${d.start === undefined ? '' : file.getLineAndCharacterOfPosition(d.start).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`)
}

// SECTION Тесты → (кейс, вызывающие)

const testSource = readFileSync(join(root, 'src/compiler.test.ts'), 'utf8')
const prepare = (string) => string.split('\n').map((line) => line.slice(4)).join('\n').trim()
const callersByCase = new Map()

for (const chunk of testSource.split("Deno.test('").slice(1)) {
  const name = chunk.slice(0, chunk.indexOf("'"))

  callersByCase.set(name, [...chunk.matchAll(/assertAcceptsCallers\(compiledSourceCode, `([\s\S]*?)`\)/g)].map((m) => prepare(m[1])))
}

const snapshot = new Map(readFileSync(join(root, '.snapshots', `${snapshotName}.txt`), 'utf8').split('##### ').slice(1).map((chunk) => [chunk.split('\n', 1)[0], chunk.slice(chunk.indexOf('\n') + 1).trimEnd()]))

// SECTION Мутации: правки текста по узлам AST

const mutationsOf = (code) => {
  const file = ts.createSourceFile('case.ts', code, ts.ScriptTarget.ESNext, true)
  const mutants = []
  const text = (node) => code.slice(node.getStart(file), node.end)
  const edit = (desc, edits) => mutants.push({ desc, code: edits.toSorted((a, b) => b.start - a.start).reduce((acc, e) => acc.slice(0, e.start) + e.text + acc.slice(e.end), code) })

  const visit = (node) => {
    if (ts.isTypeParameterDeclaration(node)) {
      const name = node.name.text

      if (node.constraint) {
        edit(`${name}: убрать extends ${text(node.constraint)}`, [{ start: node.name.end, end: node.constraint.end, text: '' }])

        if (ts.isIntersectionTypeNode(node.constraint)) {
          node.constraint.types.forEach((member, i, all) => {
            edit(`${name}: убрать ${text(member)} из extends`, [{ start: node.constraint.getStart(file), end: node.constraint.end, text: all.filter((_, j) => j !== i).map(text).join(' & ') }])
          })
        }
      }

      // слияние с другим параметром того же списка
      const list = node.parent.typeParameters ?? node.parent.parameters

      if (ts.isTypeParameterDeclaration(node) && node.parent.typeParameters) {
        for (const other of node.parent.typeParameters) {
          if (other !== node && other.pos < node.pos) {
            const refs = []
            const scope = node.parent

            const collect = (n) => {
              if (ts.isIdentifier(n) && n.text === name && n !== node.name) {
                refs.push({ start: n.getStart(file), end: n.end, text: other.name.text })
              }

              ts.forEachChild(n, collect)
            }

            collect(scope)

            const prev = node.parent.typeParameters[node.parent.typeParameters.indexOf(node) - 1]
            const next = node.parent.typeParameters[node.parent.typeParameters.indexOf(node) + 1]
            const removeFrom = prev ? prev.end : node.getStart(file)
            const removeTo = prev ? node.end : (next ? next.getStart(file) : node.end)

            edit(`слить ${name} в ${other.name.text}`, [...refs, { start: removeFrom, end: removeTo, text: '' }])
          }
        }
      }

      void list
    }

    if (ts.isIntersectionTypeNode(node) && !ts.isTypeParameterDeclaration(node.parent)) {
      node.types.forEach((member, i, all) => {
        edit(`пересечение: убрать ${text(member)}`, [{ start: node.getStart(file), end: node.end, text: all.filter((_, j) => j !== i).map(text).join(' & ') }])
      })
    }

    if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && node.typeName.text === 'NoInfer' && node.typeArguments?.length === 1) {
      edit(`убрать NoInfer<${text(node.typeArguments[0])}>`, [{ start: node.getStart(file), end: node.end, text: text(node.typeArguments[0]) }])
    }

    // аннотация параметра, являющаяся одним generic'ом → unknown
    if (ts.isParameter(node) && node.type && ts.isTypeReferenceNode(node.type) && /^\$\d+$/.test(text(node.type))) {
      edit(`параметр ${text(node.name)}: ${text(node.type)} → unknown`, [{ start: node.type.getStart(file), end: node.type.end, text: 'unknown' }])
    }

    ts.forEachChild(node, visit)
  }

  visit(file)

  return mutants
}

// SECTION Корпус окружений

const lattice = ['number', 'string', 'boolean', '1', '"a"', 'null', 'undefined', 'unknown', '{ a: number }', '{ a: number; b: string }', '{}', '1 | 2', 'string | number', '(x: number) => number', 'Promise<number>', 'Promise<string>', 'void'].filter((type) => process.env.FN || !type.includes('=>'))
const values = ['0', '"a"', 'true', 'null', 'undefined', '({ a: 1 })', '({ a: 1, b: "x" })', '((x: number) => x)', 'Promise.resolve(0)', 'Promise.resolve("a")']

const rngOf = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0

  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)

  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t

  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** Описание формы окружения исходного выхода: члены `$A` с generic'ами-дырками и число параметров возвращаемой функции */
const describe = (code) => {
  const file = ts.createSourceFile('case.ts', code, ts.ScriptTarget.ESNext, true)
  let alias
  let entry

  for (const statement of file.statements) {
    if (ts.isTypeAliasDeclaration(statement) && !alias) {
      alias = statement
    }

    if (ts.isVariableStatement(statement) && !entry) {
      entry = statement.declarationList.declarations[0]
    }
  }

  if (!alias || !ts.isTypeLiteralNode(alias.type) || !entry?.initializer) {
    return undefined
  }

  const holes = new Set((alias.typeParameters ?? []).map((tp) => tp.name.text))

  /** текст типа, где вхождения дырок заменены маркерами `@@$n@@` */
  const template = (node) => {
    const edits = []

    const visit = (inner) => {
      if (ts.isTypeReferenceNode(inner) && ts.isIdentifier(inner.typeName) && holes.has(inner.typeName.text)) {
        edits.push({ end: inner.end - node.getStart(file), hole: inner.typeName.text, start: inner.getStart(file) - node.getStart(file) })
      }

      ts.forEachChild(inner, visit)
    }

    visit(node)

    return edits.toSorted((x, y) => y.start - x.start).reduce((acc, e) => `${acc.slice(0, e.start)}@@${e.hole}@@${acc.slice(e.end)}`, node.getText(file))
  }

  const unwrap = (node) => ts.isParenthesizedTypeNode(node) ? unwrap(node.type) : node

  /** Значение окружения — одна функция, а не перегруженная: перегрузки сливаются в сигнатуру с объединением параметров и пересечением результатов */
  const memberTemplate = (type) => {
    const node = unwrap(type)
    const parts = ts.isIntersectionTypeNode(node) ? node.types.map(unwrap) : [node]
    const functions = parts.filter(ts.isFunctionTypeNode)
    const others = parts.filter((part) => !ts.isFunctionTypeNode(part))

    if (functions.length === 0) {
      return template(type)
    }

    const longest = functions.reduce((best, fn) => fn.parameters.length > best.parameters.length ? fn : best)

    const parameters = longest.parameters.map((parameter, index) => {
      const types = functions.flatMap((fn) => fn.parameters[index]?.type ? [`(${template(fn.parameters[index].type)})`] : [])

      return `${parameter.name.getText(file)}: ${types.join(' | ')}`
    })

    const merged = `(${parameters.join(', ')}) => ${functions.map((fn) => `(${template(fn.type)})`).join(' & ')}@@WIDE@@`

    return [...others.map((part) => `(${template(part)})`), `(${merged})`].join(' & ')
  }

  const members = alias.type.members.filter(ts.isPropertySignature).map((member) => ({ name: member.name.getText(file), text: memberTemplate(member.type) }))

  const outer = entry.initializer
  const inner = ts.isArrowFunction(outer) && ts.isArrowFunction(outer.body) ? outer.body : undefined

  return { arity: inner?.parameters.length ?? 0, entry: entry.name.getText(file), members }
}

const corpusOf = (code, seed, size = 150, widen = false) => {
  const shape = describe(code)

  if (!shape) {
    return undefined
  }

  const random = rngOf(seed)
  const pick = (array) => array[Math.floor(random() * array.length)]
  const declarations = []
  const calls = []

  // согласованное окружение: тип на каждую дырку; вхождение с малой вероятностью отклоняется (должно отвергаться, если дырка общая)
  const instantiate = (member, sigma, noise) => member.text.replace('@@WIDE@@', widen ? ' & { __extra: 1 }' : '').replace(/@@(\$\d+)@@/g, (_, hole) => {
    if (!sigma.has(hole)) {
      sigma.set(hole, pick(lattice))
    }

    return `(${random() < noise ? pick(lattice) : sigma.get(hole)})`
  })

  for (let i = 0; i < size; i++) {
    // треть корпуса — полностью согласованные окружения, остальные с шумом
    const sigma = new Map()
    const noise = i % 3 === 0 ? 0 : 0.12

    declarations.push(`declare const env${i}: { ${shape.members.map((member) => `${member.name}: ${instantiate(member, sigma, noise)}${widen ? ' & { __extra: 1 }' : ''}`).join('; ')} }`)
    calls.push(`chk(${shape.entry}(env${i}))`)

    for (let j = 0; j < 2; j++) {
      calls.push(`chk(${shape.entry}(env${i})(${Array.from({ length: shape.arity }, () => pick(values)).join(', ')}))`)
    }
  }

  // вызов принят, только если у результата-функции нет параметра `never`: вывод, делающий значение невозможным (`number & функция`), вырожденный, а не более общий
  const check = 'declare function chk<R>(r: R, ...e: R extends (...a: infer P) => unknown ? (true extends { [K in keyof P]: [P[K]] extends [never] ? true : false }[number] ? [never] : []) : []): void'

  return { calls, declarations: `${check}\n${declarations.join('\n')}` }
}

/** Тип, которому не соответствует ни одно значение: `never`, пересечение примитива с функцией (`number & ((x) => y)`; tsc такие пересечения в `never` не сводит), в том числе после раскрытия объединений */
const isUninhabited = (checker, type) => {
  const parts = (t) => t.isIntersection() ? t.types.flatMap(parts) : [t]

  const empty = (members) => {
    if (members.some((member) => (member.flags & ts.TypeFlags.Never) !== 0)) {
      return true
    }

    const union = members.find((member) => member.isUnion())

    if (union) {
      const rest = members.filter((member) => member !== union)

      return union.types.every((alternative) => empty([...rest, ...parts(alternative)]))
    }

    const primitive = members.some((member) => (member.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike | ts.TypeFlags.BigIntLike | ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void)) !== 0)
    const callable = members.some((member) => checker.getSignaturesOfType(member, ts.SignatureKind.Call).length > 0)

    return primitive && callable
  }

  return empty(parts(type))
}

/** Результат вызова — функция (или цепочка вложенных функций), чей параметр пуст при выведенных типах: вызывающий не смог бы передать подходящее значение */
const hasUninhabitedParam = (checker, type, depth = 0) => depth < 4 && checker.getSignaturesOfType(type, ts.SignatureKind.Call).some((signature) => signature.getParameters().some((parameter) => isUninhabited(checker, checker.getTypeOfSymbol(parameter))) || hasUninhabitedParam(checker, checker.getReturnTypeOfSignature(signature), depth + 1))

/** Вердикт по строкам вызовов: true — вызов принят и не даёт пустого параметра */
const verdict = (code, corpus, detail = false) => {
  const text = `${code}\n\n${corpus.declarations}\n${corpus.calls.join('\n')}\n`
  const start = text.split('\n').length - corpus.calls.length
  const { file, program } = programOf(text)
  const checker = program.getTypeChecker()
  const failed = new Set(ts.getPreEmitDiagnostics(program, file).map((d) => d.start === undefined ? -1 : file.getLineAndCharacterOfPosition(d.start).line + 1))
  const statements = new Map(file.statements.map((statement) => [file.getLineAndCharacterOfPosition(statement.getStart(file)).line + 1, statement]))

  // окружение, чей член сам пуст (`undefined & функция`), не реалистично: все его вызовы считаем отказом
  const emptyEnv = new Set()

  file.statements.forEach((statement) => {
    if (ts.isVariableStatement(statement)) {
      const declaration = statement.declarationList.declarations[0]
      const match = /^env(\d+)$/.exec(declaration.name.getText(file))

      if (match && checker.getPropertiesOfType(checker.getTypeAtLocation(declaration)).some((property) => isUninhabited(checker, checker.getTypeOfSymbol(property)) || checker.getSignaturesOfType(checker.getTypeOfSymbol(property), ts.SignatureKind.Call).some((signature) => (checker.getReturnTypeOfSignature(signature).flags & ts.TypeFlags.Never) !== 0))) {
        emptyEnv.add(Number(match[1]))
      }
    }
  })

  const result = corpus.calls.map((_, i) => {
    if (failed.has(start + i) || emptyEnv.has(Math.floor(i / 3))) {
      return false
    }

    const statement = statements.get(start + i)

    return !(statement && ts.isExpressionStatement(statement) && hasUninhabitedParam(checker, checker.getTypeAtLocation(ts.isCallExpression(statement.expression) && statement.expression.arguments.length > 0 ? statement.expression.arguments[0] : statement.expression)))
  })

  return detail ? { emptyEnv, result } : result
}

// SECTION Режим WIDEN=1: монотонность по ширине значений. Окружение, принятое выходом, должно приниматься и тогда, когда каждое его значение — подтип с лишним полем (`T & { __extra: 1 }`)

if (process.env.WIDEN) {
  let regressions = 0

  for (const [name, code] of snapshot) {
    const number = name.replace(/^Case (\d+) test$/, '$1')

    if (filter && !new RegExp(filter).test(number)) {
      continue
    }

    const base = corpusOf(code, Number(number))
    const wide = corpusOf(code, Number(number), 150, true)

    if (!base || !wide) {
      continue
    }

    const a = verdict(code, base)
    const { emptyEnv, result: b } = verdict(code, wide, true)

    // `null & { … }` схлопывается в never: такое окружение расширением не является
    const lost = a.map((ok, i) => ok && !b[i] && !emptyEnv.has(Math.floor(i / 3)) ? i : -1).filter((i) => i >= 0)

    if (lost.length > 0) {
      regressions++
      console.log(`Case ${number}: ${lost.length} из ${a.filter(Boolean).length} принятых не принимаются при расширении; пример:\n    ${wide.declarations.split('\n')[Math.floor(lost[0] / 3) + 1]}\n    ${wide.calls[lost[0]]}`)
    }
  }

  console.log(`кейсов с регрессией: ${regressions}`)
  process.exit(0)
}

// SECTION Прогон

const counts = { KILLED: 0, SAME: 0, GENERALIZES: 0, unsound: 0 }

for (const [name, code] of snapshot) {
  const number = name.replace(/^Case (\d+) test$/, '$1')

  if (filter && !new RegExp(filter).test(number)) {
    continue
  }

  const callers = callersByCase.get(name) ?? []

  if (callers.some((c) => errorsOf(`${code}\n\n${c}`).length > 0)) {
    console.log(`Case ${number}: исходный выход не проходит собственные вызовы!`)
    continue
  }

  const corpus = corpusOf(code, Number(number))
  const base = corpus ? verdict(code, corpus) : []
  const accepted = base.filter(Boolean).length

  const results = []

  for (const mutant of mutationsOf(code)) {
    if (mutant.code === code || errorsOf(mutant.code).length > 0) {
      counts.unsound++
      continue
    }

    if (!callers.every((c) => errorsOf(`${mutant.code}\n\n${c}`).length === 0)) {
      counts.KILLED++
      continue
    }

    const got = corpus ? verdict(mutant.code, corpus) : base
    const lost = base.some((ok, i) => ok && !got[i])
    const gained = base.some((ok, i) => !ok && got[i])
    const kind = lost ? 'KILLED' : gained ? 'GENERALIZES' : 'SAME'

    counts[kind]++

    if (kind !== 'KILLED') {
      const witness = base.findIndex((ok, i) => !ok && got[i])

      results.push(`Case ${number}: ${kind} ${mutant.desc}${kind === 'GENERALIZES' ? `\n    свидетель: ${corpus.declarations.split('\n')[1 + Math.floor(witness / 3)]}\n    вызов: ${corpus.calls[witness]}` : ''}`)
    }
  }

  console.log(`Case ${number}: корпус ${corpus ? `${accepted}/${base.length} принято` : 'нет'}, выживших ${results.length}`)
  results.forEach((line) => console.log(line))
}

console.log(JSON.stringify(counts))
