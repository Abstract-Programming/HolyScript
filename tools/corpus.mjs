// Судья по всему корпусу compiler.test.ts: счётчики эталона и компилятора на каждом кейсе и сравнение с сохранённой базой.
// Ловит регрессии эталона на кейсах, где он совпадает с компилятором (classify.mjs смотрит только расхождения).
//   node tools/dev.mjs snapshot tmp
//   node tools/corpus.mjs                 — сравнить с tools/corpus-baseline.json (код возврата 1, если у эталона стало хуже)
//   node tools/corpus.mjs --update        — записать текущие счётчики в базу
//   node tools/corpus.mjs --jobs 2        — параллельно (по числу ядер)
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const baselineFile = join(root, 'tools', 'corpus-baseline.json')
const argv = process.argv.slice(2)
const flag = (name, fallback) => argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback
const samples = Number(flag('--samples', '150'))
const jobs = Number(flag('--jobs', '1'))
const shard = argv.includes('--shard') ? Number(flag('--shard', '0')) : undefined

const cases = Array.from(readFileSync(join(root, 'src/compiler.test.ts'), 'utf8').matchAll(/Deno\.test\('Case (\d+) test'[\s\S]*?const sourceCode = `([\s\S]*?)`/g), (match) => [match[1], match[2]])

const measure = async (selected) => {
  const { judge } = await import('./judge.mjs')

  return Object.fromEntries(selected.map(([name, source]) => {
    try {
      const { examples, ...counts } = judge(source, samples, 1)

      return [name, counts.unsupported === true ? { unsupported: true } : { truth: counts.truth, referenceUnsound: counts.referenceUnsound, referenceIncomplete: counts.referenceIncomplete, compilerUnsound: counts.compilerUnsound, compilerIncomplete: counts.compilerIncomplete }]
    } catch (error) {
      return [name, { error: String(error.message).slice(0, 60) }]
    }
  }))
}

if (shard !== undefined) {
  process.stdout.write(`${JSON.stringify(await measure(cases.filter((_, index) => index % jobs === shard)))}\n`)
} else {
  const results = jobs > 1
    ? Object.assign({}, ...await Promise.all(Array.from({ length: jobs }, (_, index) => new Promise((resolve) => {
      const child = spawn('node', [fileURLToPath(import.meta.url), ...argv, '--shard', String(index)], { stdio: ['ignore', 'pipe', 'inherit'] })
      let output = ''

      child.stdout.on('data', (chunk) => { output += chunk })
      child.on('close', () => resolve(JSON.parse(output.trim().split('\n').at(-1))))
    }))))
    : await measure(cases)

  const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, 'utf8')) : {}
  const bad = (counts) => (counts?.referenceUnsound ?? 0) + (counts?.referenceIncomplete ?? 0)
  const lines = []
  let worse = 0
  let better = 0

  for (const [name, actual] of Object.entries(results)) {
    const was = baseline[name]

    if (was === undefined || JSON.stringify(was) === JSON.stringify(actual)) {
      continue
    }

    const worst = actual.error !== undefined || (actual.referenceUnsound ?? 0) > (was.referenceUnsound ?? 0) || bad(actual) > bad(was)

    worse += worst ? 1 : 0
    better += !worst && bad(actual) < bad(was) ? 1 : 0
    lines.push(`${worst ? 'ХУЖЕ ' : bad(actual) < bad(was) ? 'лучше' : 'иначе'} Case ${name}: эталон ${was.referenceUnsound}/${was.referenceIncomplete} → ${actual.referenceUnsound}/${actual.referenceIncomplete}`)
  }

  console.log(lines.join('\n'))

  const failing = Object.entries(results).filter(([, counts]) => bad(counts) > 0)

  const skipped = Object.values(results).filter((counts) => counts.error !== undefined || counts.unsupported === true).length

  console.log(`кейсов: ${Object.keys(results).length} (судимых ${Object.keys(results).length - skipped}; остальные — диагностики компилятора и вне фрагмента); у эталона ошибки в ${failing.length} (${failing.map(([name, counts]) => `${name}:${counts.referenceUnsound}/${counts.referenceIncomplete}`).join(' ')}); хуже: ${worse}, лучше: ${better}`)

  if (argv.includes('--update')) {
    writeFileSync(baselineFile, `${JSON.stringify(results, null, 1)}\n`)
  }

  process.exitCode = worse > 0 ? 1 : 0
}
