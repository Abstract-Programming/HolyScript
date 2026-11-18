// Мутационная проверка выходов: «выход нельзя улучшить» ≈ ни одна упрощающая или ослабляющая правка сигнатуры не остаётся и корректной, и принимающей все вызывающие кода из теста.
//   node tools/dev.mjs snapshot <имя>; node tools/mutate.mjs <имя> [regex номера кейса]
// Мутант «выживает», если тело проходит tsc с мутировавшей сигнатурой и все вызывающие из compiler.test.ts дают тот же вердикт (принимаются, а `@ts-expect-error` по-прежнему ошибочны).
// Выживший мутант: либо сигнатуру можно упростить/обобщить, либо вызывающих в тесте не хватает, чтобы его убить.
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

const errorsOf = (code) => {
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
  const file = program.getSourceFile('case.ts')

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

// SECTION Прогон

let total = 0
let survivors = 0

for (const [name, code] of snapshot) {
  const number = name.replace(/^Case (\d+) test$/, '$1')

  if (filter && !new RegExp(filter).test(number)) {
    continue
  }

  const callers = callersByCase.get(name) ?? []

  if (callers.length === 0) {
    continue
  }

  if (errorsOf(code).length > 0 || callers.some((c) => errorsOf(`${code}\n\n${c}`).length > 0)) {
    console.log(`Case ${number}: исходный выход не проходит собственные вызовы!`)
    continue
  }

  const alive = []

  for (const mutant of mutationsOf(code)) {
    total++

    if (mutant.code === code || errorsOf(mutant.code).length > 0) {
      continue
    }

    if (callers.every((c) => errorsOf(`${mutant.code}\n\n${c}`).length === 0)) {
      alive.push(mutant)
    }
  }

  survivors += alive.length

  for (const mutant of alive) {
    console.log(`Case ${number}: ВЫЖИЛ ${mutant.desc}`)
  }
}

console.log(`мутантов: ${total}, выживших: ${survivors}`)
