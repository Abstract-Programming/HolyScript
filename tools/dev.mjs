// Инструменты разработки без Deno: сборка во временный каталог, снимки выходов всех кейсов, сравнение снимков, тесты, отладочный дамп.
//   node tools/dev.mjs snapshot <имя>        — собрать и сохранить выходы всех кейсов compiler.test.ts в .snapshots/<имя>.txt
//   node tools/dev.mjs diff <а> <б>          — какие кейсы различаются между снимками
//   node tools/dev.mjs test [regex]          — прогнать compiler.test.ts (фильтр по имени теста)
//   node tools/dev.mjs dbg '<исходник>'      — отладочный дамп конвейера для одного исходника
//   node tools/dev.mjs compile '<исходник>'  — только результат компиляции
import { mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import assert from 'node:assert'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// сборка вне репозитория: tsc ищет tsconfig.json вверх по каталогам, а с ним отказывается проверять файлы из командной строки
const out = join(tmpdir(), 'holyscript-build')
const snapshots = join(root, '.snapshots')
const ts = createRequire(root + '/')('typescript')
const walk = (d) => readdirSync(d).flatMap((f) => statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)])
const options = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, rewriteRelativeImportExtensions: true }

const build = (withTests) => {
  for (const f of walk(join(root, 'src')).filter((f) => f.endsWith('.ts'))) {
    const rel = f.slice(join(root, 'src').length + 1)
    let source = readFileSync(f, 'utf8')

    if (rel === 'compiler.test.ts') {
      if (!withTests) {
        continue
      }

      source = source.replace("'jsr:@std/assert'", "'./assert-shim.js'")
    }

    const dest = join(out, 'src', rel.replace(/\.ts$/, '.js'))

    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, ts.transpileModule(source, { compilerOptions: options }).outputText)
  }

  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'package.json'), '{"type":"module"}')
  writeFileSync(join(out, 'src/assert-shim.js'), "import assert from 'node:assert'\nexport const assertEquals = (a, b) => assert.deepStrictEqual(a, b)\nexport const assertThrows = (f) => assert.throws(f)\n")

  if (!existsSync(join(out, 'node_modules'))) {
    symlinkSync(join(root, 'node_modules'), join(out, 'node_modules'))
  }
}

const load = async (file) => import(pathToFileURL(join(out, 'src', file)).href)
const testSource = () => readFileSync(join(root, 'src/compiler.test.ts'), 'utf8')

const parseSnapshot = (name) => new Map(readFileSync(join(snapshots, `${name}.txt`), 'utf8').split('##### ').slice(1).map((chunk) => [chunk.split('\n', 1)[0], chunk]))

const [, , command, ...args] = process.argv

if (command === 'snapshot') {
  build(false)

  const { compileSourceCode } = await load('compiler.js')
  const re = /Deno\.test\('([^']+)'[\s\S]*?const sourceCode = `([\s\S]*?)`/g
  const results = []

  for (let match; (match = re.exec(testSource()));) {
    let result

    try {
      result = compileSourceCode(match[2])
    } catch (error) {
      result = `THROW ${error.message}`
    }

    results.push(`##### ${match[1]}\n${result}\n`)
  }

  mkdirSync(snapshots, { recursive: true })
  writeFileSync(join(snapshots, `${args[0]}.txt`), results.join(''))
  console.log(`${results.length} cases → .snapshots/${args[0]}.txt`)
} else if (command === 'diff') {
  const [a, b] = [parseSnapshot(args[0]), parseSnapshot(args[1])]
  const different = [...b.keys()].filter((name) => a.get(name) !== b.get(name))

  console.log(`${different.length} differ: ${different.map((name) => name.replace(/^Case (\d+) test$/, '$1')).join(', ')}`)

  if (args[2] === '-v') {
    for (const name of different) {
      console.log(`\n=== ${name}\n--- ${args[0]}\n${a.get(name)}\n+++ ${args[1]}\n${b.get(name)}`)
    }
  }
} else if (command === 'test') {
  build(true)

  // `typescript-type-check` пишет файлы в cwd и запускает `tsc`
  process.chdir(out)

  const tests = []

  globalThis.Deno = { test: (name, fn) => tests.push({ name, fn }) }

  await load('compiler.test.js')

  const re = args[0] ? new RegExp(args[0]) : /./
  const todo = tests.filter((t) => re.test(t.name))
  let pass = 0
  let i = 0

  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < todo.length) {
      const t = todo[i++]

      try {
        await t.fn()
        pass++
      } catch (error) {
        console.log('FAIL', t.name, String(error.message).slice(0, 600))
      }
    }
  }))

  console.log(`${pass}/${todo.length} passed`)
  process.exitCode = pass === todo.length ? 0 : 1
} else if (command === 'dbg' || command === 'compile') {
  build(false)

  const { compileSourceCode } = await load('compiler.js')

  console.log(compileSourceCode(args[0], command === 'dbg' ? { debug: true } : undefined))
} else {
  console.log('usage: node tools/dev.mjs snapshot|diff|test|dbg|compile …')
  process.exitCode = 2
}
