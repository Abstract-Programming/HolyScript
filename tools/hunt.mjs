// Поиск ошибок эталона по судье, а не по компилятору: каждая случайная программа проверяется на истинных входах.
// Ловит то, что fuzz.mjs не видит: эталон и компилятор могут совпасть и быть оба неверны, а расхождение с компилятором — не ошибка эталона.
//   node tools/dev.mjs snapshot tmp
//   node tools/hunt.mjs [программ] [seed] [--let] [--cb] [--async] [--shapes] [--samples N] [--jobs N] [--compiler] [--old-sampling] [--cluster] [--outputs] [--json файл]
// Выход: минимальные программы, где у эталона ложные принятия (unsound) или ложные отказы (incomplete); `--compiler` — то же для компилятора.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { generate, illTyped, makeRandom, optionsOf, render } from './gen.mjs'
import { canonical, clusters, shrinkText } from './shrink.mjs'

const argv = process.argv.slice(2)
const flag = (name, fallback) => argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback
const positional = argv.filter((arg, index) => !arg.startsWith('--') && !['--samples', '--jobs', '--shard', '--json'].includes(argv[index - 1]))
const [countArg = '200', seedArg = '1'] = positional
const samples = Number(flag('--samples', '120'))
const jobs = Number(flag('--jobs', '1'))
const worker = argv.includes('--worker')
const options = optionsOf(argv)
const target = argv.includes('--compiler') ? 'compiler' : 'reference'

// без истинных входов судья ничего не проверяет: «ложные принятия» там пусты по смыслу (программа невалидна по языку, дыра 14)
// с `--outputs` эталон проверяется и по результату: тип результата уже истины (`result unsound`) или шире (`result wide`)
// выходы компилятора: узкий результат при `let` с присваиванием — сужение TS по потоку (принято, журнал 1.40); остальное — дефект
const narrowing = (code) => /^\s*let [a-z] = /m.test(code) && /^\s+[a-z] = /m.test(code)

const defect = (counts, who, code = '') => counts.truth === 0 ? undefined : counts[`${who}Unsound`] > 0 ? 'unsound' : counts[`${who}Incomplete`] > 0 ? 'incomplete'
  : who === 'reference' && counts.referenceOutputNarrow + counts.referenceOutputOther > 0 ? 'result unsound'
    : who === 'reference' && counts.referenceOutputWide > 0 ? 'result wide'
      : who === 'compiler' && argv.includes('--outputs') && counts.outputWide + counts.outputOther > 0 ? 'result wide'
        : who === 'compiler' && argv.includes('--outputs') && counts.outputNarrow > 0 && !narrowing(code) ? 'result unsound' : undefined

const run = async () => {
  const { judge } = await import('./judge.mjs')

  const verdict = (code) => {
    try {
      const { examples, outputExamples, referenceOutputExamples, ...counts } = judge(code, samples, 1, undefined, !argv.includes('--old-sampling'), argv.includes('--outputs'))

      return counts.unsupported === true ? undefined : counts
    } catch {
      return undefined
    }
  }

  // сначала целые операторы, затем мелкие правки (`shrink.mjs`): ошибка того же вида на программе меньше
  const shrink = (program, kind) => shrinkText(render(program), (code) => {
    const counts = verdict(code)

    return counts !== undefined && defect(counts, target, code) === kind
  })

  const rng = makeRandom(Number(seedArg) + Number(flag('--shard', '0')) * 1000003)
  const found = new Map()
  const stats = { total: 0, judged: 0, silent: 0, referenceBad: 0, compilerBad: 0, bothBad: 0 }

  for (let index = 0; index < Number(countArg); index++) {
    let program = generate(rng, options)

    while (options.async && illTyped(program)) {
      program = generate(rng, options)
    }

    stats.total++

    const counts = verdict(render(program))

    if (counts === undefined) {
      continue
    }

    stats.judged++
    stats.silent += counts.truth === 0 ? 1 : 0

    const reference = defect(counts, 'reference')
    const compiler = defect(counts, 'compiler', render(program))

    stats.referenceBad += reference === undefined ? 0 : 1
    stats.compilerBad += compiler === undefined ? 0 : 1
    stats.bothBad += reference !== undefined && compiler !== undefined ? 1 : 0

    const kind = target === 'reference' ? reference : compiler

    if (kind !== undefined) {
      const code = shrink(program, kind)

      if (!Array.from(found.keys()).some((other) => canonical(other) === canonical(code)) && !found.has(code)) {
        found.set(code, { counts: verdict(code), kind })
      }
    }
  }

  return { found: Array.from(found), stats }
}

if (worker) {
  process.stdout.write(`${JSON.stringify(await run())}\n`)
} else if (jobs > 1) {
  const script = fileURLToPath(import.meta.url)
  const children = Array.from({ length: jobs }, (_, shard) => new Promise((resolve) => {
    const child = spawn('node', [script, ...argv, '--worker', '--shard', String(shard)], { stdio: ['ignore', 'pipe', 'inherit'] })
    let output = ''

    child.stdout.on('data', (chunk) => { output += chunk })
    child.on('close', () => resolve(JSON.parse(output.trim().split('\n').at(-1) ?? '{}')))
  }))

  const results = await Promise.all(children)
  const merged = new Map(results.flatMap((result) => result.found ?? []))
  const stats = results.reduce((sum, result) => Object.fromEntries(Object.entries(sum).map(([key, value]) => [key, value + (result.stats?.[key] ?? 0)])), { total: 0, judged: 0, silent: 0, referenceBad: 0, compilerBad: 0, bothBad: 0 })

  report(merged, stats)
} else {
  const { found, stats } = await run()

  report(new Map(found), stats)
}

function report(found, stats) {
  if (flag('--json', undefined) !== undefined) {
    writeFileSync(flag('--json', ''), JSON.stringify(Array.from(found, ([code, { counts, kind }]) => ({ code, kind, counts })), null, 1))
  }

  if (argv.includes('--cluster')) {
    const groups = clusters(Array.from(found, ([code, { counts, kind }]) => ({ code, kind, counts })))

    groups.forEach((group) => console.log(`=== ${group.key}: ${group.items.length} (${Array.from(group.kinds, ([kind, count]) => `${kind} ${count}`).join(', ')})\n${group.items[0].code}`))
    console.log(`программ: ${stats.total}, проверено судьёй: ${stats.judged}; ошибки: эталон ${stats.referenceBad}, компилятор ${stats.compilerBad}, оба ${stats.bothBad}; уникальных: ${groups.reduce((sum, group) => sum + group.items.length, 0)}, кластеров: ${groups.length}`)

    return
  }

  for (const [code, { counts, kind }] of found) {
    console.log(`--- ${target === 'reference' ? 'эталон' : 'компилятор'}: ${kind}\n${code}\nистина ${counts.truth}/${counts.total}; компилятор ${counts.compilerUnsound}/${counts.compilerIncomplete}; эталон ${counts.referenceUnsound}/${counts.referenceIncomplete}\n`)
  }

  console.log(`программ: ${stats.total}, проверено судьёй: ${stats.judged} (без истинных входов: ${stats.silent})`)
  console.log(`ошибки у эталона: ${stats.referenceBad}, у компилятора: ${stats.compilerBad}, у обоих: ${stats.bothBad}; уникальных минимальных программ: ${found.size}`)
}
