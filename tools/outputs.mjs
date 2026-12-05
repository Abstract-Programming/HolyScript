// Выходы: тип результата настоящей функции (тело компилятора) при принятых входах против типа результата истины (тело с подставленными типами).
// narrower — результат уже истины (сигнатура врёт), wider — шире (теряется точность), unrelated — несравнимы.
// Эталон печатает только заголовок, поэтому сравнивается результат компилятора; цель — понять, насколько выходы вообще расходятся с истиной.
//   node tools/dev.mjs snapshot tmp
//   node tools/outputs.mjs [--jobs 2] [--samples 100] [--regress] [--only 199,215]   — корпус (или tools/regress.json)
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

const known = JSON.parse(readFileSync(join(root, 'tools/outputs-known.json'), 'utf8'))
const only = argv.includes('--only') ? flag('--only', '').split(',') : undefined

const measure = async (selected) => {
  const { judge } = await import('./judge.mjs')

  return selected.filter(([name]) => only === undefined || only.includes(name)).map(([name, source]) => {
    try {
      const result = judge(source, samples, 1, undefined, true, true)

      return result.unsupported === true ? { name, unsupported: true } : { name, source, truth: result.truth, narrow: result.outputNarrow, wide: result.outputWide, other: result.outputOther, example: result.outputExamples[0], refResults: result.referenceResults, refNarrow: result.referenceOutputNarrow, refWide: result.referenceOutputWide, refOther: result.referenceOutputOther, refExample: result.referenceOutputExamples[0] }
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

  // сужение `let` в TS по присваиванию — известное, принятое расхождение (`let` в истине — union независимо от потока): узкий результат у программы с `let` и присваиванием.
  // Опасным оно становится, когда присваивание глубже объявления (замыкание, ветка, цикл): TS не видит, что оно могло сработать позже — такие случаи печатаются отдельно
  const lines = (entry) => entry.source.split('\n')
  const indentOf = (line) => line.length - line.trimStart().length
  const narrowing = (entry) => entry.narrow > 0 && entry.wide === 0 && entry.other === 0 && lines(entry).some((line) => /^\s*let [a-z] = /.test(line)) && lines(entry).some((line) => /^\s*[a-z] = /.test(line))
  const deeper = (entry) => lines(entry).some((line) => {
    const declared = /^(\s*)let ([a-z]) = /.exec(line)

    return declared !== null && lines(entry).some((other) => new RegExp(`^\\s*${declared[2]} = `).test(other) && indentOf(other) > declared[1].length)
  })

  const judged = results.filter((entry) => entry.truth !== undefined)
  const accepted = judged.filter(narrowing)
  const bad = judged.filter((entry) => entry.narrow + entry.wide + entry.other > 0 && !(narrowing(entry) && !deeper(entry)) && known[entry.name] === undefined)

  bad.forEach((entry) => console.log(`${entry.name}: narrower ${entry.narrow}, wider ${entry.wide}, unrelated ${entry.other} (истинных ${entry.truth})\n${entry.source.trim().split('\n').slice(0, 12).join('\n')}\n${JSON.stringify(entry.example)}\n`))
  // результат эталона: сравнивается только там, где эталон его печатает (возвращаются собственные переменные источников)
  const supported = judged.filter((entry) => entry.refResults > 0)
  const refBad = supported.filter((entry) => entry.refNarrow + entry.refWide + entry.refOther > 0)

  refBad.forEach((entry) => console.log(`эталон ${entry.name}: narrower ${entry.refNarrow}, wider ${entry.refWide}, unrelated ${entry.refOther} (из ${entry.refResults})\n${entry.source.trim().split('\n').slice(0, 12).join('\n')}\n${JSON.stringify(entry.refExample)}\n`))
  console.log(`результат эталона печатается у ${supported.length} из ${judged.length} судимых; расхождений ${refBad.length}`)
  console.log(`судимых ${judged.length}; сужение let (принято, без вложенных присваиваний): ${accepted.filter((entry) => !deeper(entry)).length}; с присваиванием глубже объявления: ${accepted.filter(deeper).length}; разобрано вручную (outputs-known.json): ${judged.filter((entry) => known[entry.name] !== undefined && entry.narrow + entry.wide + entry.other > 0).length}; к разбору — расхождений выходов ${bad.length}: узких ${bad.filter((entry) => entry.narrow > 0).length}, широких ${bad.filter((entry) => entry.wide > 0).length}, несравнимых ${bad.filter((entry) => entry.other > 0).length}; ошибок ${results.filter((entry) => entry.error).length} (${Array.from(new Set(results.filter((entry) => entry.error).map((entry) => entry.error))).slice(0, 4).join("; ")})`)
}
