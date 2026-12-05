// Выходы: тип результата настоящей функции (тело компилятора) при принятых входах против типа результата истины (тело с подставленными типами).
// narrower — результат уже истины (сигнатура врёт), wider — шире (теряется точность), unrelated — несравнимы.
// Эталон печатает только заголовок, поэтому сравнивается результат компилятора; цель — понять, насколько выходы вообще расходятся с истиной.
//   node tools/dev.mjs snapshot tmp
//   node tools/outputs.mjs [--jobs 2] [--samples 100] [--regress]   — корпус (или tools/regress.json)
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
const flag = (name, fallback) => argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback
const samples = Number(flag('--samples', '100'))
const jobs = Number(flag('--jobs', '1'))
const shard = argv.includes('--shard') ? Number(flag('--shard', '0')) : undefined

const cases = argv.includes('--regress')
  ? (() => { const data = JSON.parse(readFileSync(join(root, 'tools/regress.json'), 'utf8')); return (data.examples ?? data).map((entry, index) => [`R${index + 1} ${entry.name}`, entry.program]) })()
  : Array.from(readFileSync(join(root, 'src/compiler.test.ts'), 'utf8').matchAll(/Deno\.test\('Case (\d+) test'[\s\S]*?const sourceCode = `([\s\S]*?)`/g), (match) => [match[1], match[2]])

const measure = async (selected) => {
  const { judge } = await import('./judge.mjs')

  return selected.map(([name, source]) => {
    try {
      const result = judge(source, samples, 1, undefined, true, true)

      return result.unsupported === true ? { name, unsupported: true } : { name, source, truth: result.truth, narrow: result.outputNarrow, wide: result.outputWide, other: result.outputOther, example: result.outputExamples[0] }
    } catch (error) {
      return { name, error: String(error.message).slice(0, 60) }
    }
  })
}

if (shard !== undefined) {
  process.stdout.write(`${JSON.stringify(await measure(cases.filter((_, index) => index % jobs === shard)))}\n`)
} else {
  const results = jobs > 1
    ? (await Promise.all(Array.from({ length: jobs }, (_, index) => new Promise((resolve) => {
      const child = spawn('node', [fileURLToPath(import.meta.url), ...argv, '--shard', String(index)], { stdio: ['ignore', 'pipe', 'inherit'] })
      let output = ''

      child.stdout.on('data', (chunk) => { output += chunk })
      child.on('close', () => resolve(JSON.parse(output.trim().split('\n').at(-1))))
    })))).flat()
    : await measure(cases)

  const judged = results.filter((entry) => entry.truth !== undefined)
  const bad = judged.filter((entry) => entry.narrow + entry.wide + entry.other > 0)

  bad.forEach((entry) => console.log(`${entry.name}: narrower ${entry.narrow}, wider ${entry.wide}, unrelated ${entry.other} (истинных ${entry.truth})\n${entry.source.trim().split('\n').slice(0, 12).join('\n')}\n${JSON.stringify(entry.example)}\n`))
  console.log(`судимых ${judged.length}; расхождений выходов ${bad.length}: узких ${judged.filter((entry) => entry.narrow > 0).length}, широких ${judged.filter((entry) => entry.wide > 0).length}, несравнимых ${judged.filter((entry) => entry.other > 0).length}; ошибок ${results.filter((entry) => entry.error).length} (${Array.from(new Set(results.filter((entry) => entry.error).map((entry) => entry.error))).slice(0, 4).join("; ")})`)
}
