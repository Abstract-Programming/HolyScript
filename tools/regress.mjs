// Каталог примеров, найденных судьёй, и их ожидаемые счётчики: ловит регрессии эталона на программах, где он когда-то ошибался.
//   node tools/dev.mjs snapshot tmp
//   node tools/regress.mjs            — проверить каталог (код возврата 1, если у эталона стало хуже)
//   node tools/regress.mjs --update   — перезаписать ожидаемые счётчики текущими (после осознанного изменения)
//   node tools/regress.mjs --add 'имя' 'программа'   — добавить пример и записать его счётчики
// Счётчики — на 300 входах, seed 1 (судья детерминирован); `note` — что ловит пример и какая дыра теории.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { judge } from './judge.mjs'

const file = join(dirname(fileURLToPath(import.meta.url)), 'regress.json')
const argv = process.argv.slice(2)
const catalog = JSON.parse(readFileSync(file, 'utf8'))

const measure = (program) => {
  const { examples, ...counts } = judge(program, 300, 1)

  return counts.unsupported === true ? { unsupported: true } : { truth: counts.truth, referenceUnsound: counts.referenceUnsound, referenceIncomplete: counts.referenceIncomplete, compilerUnsound: counts.compilerUnsound, compilerIncomplete: counts.compilerIncomplete }
}

if (argv[0] === '--add') {
  const [, name, program, note = ''] = argv

  catalog.push({ name, note, program, expected: measure(program) })
  writeFileSync(file, `${JSON.stringify(catalog, null, 2)}\n`)
  console.log(`добавлено: ${name}`, catalog.at(-1).expected)
} else {
  const update = argv.includes('--update')
  let worse = 0
  let better = 0

  for (const entry of catalog) {
    const actual = measure(entry.program)
    const bad = (actual.referenceUnsound ?? 0) + (actual.referenceIncomplete ?? 0)
    const was = (entry.expected.referenceUnsound ?? 0) + (entry.expected.referenceIncomplete ?? 0)
    const status = actual.unsupported === true ? entry.expected.unsupported === true ? 'ok' : 'вне фрагмента' : entry.expected.unsupported === true ? 'лучше' : bad > was || actual.referenceUnsound > (entry.expected.referenceUnsound ?? 0) ? 'ХУЖЕ' : bad < was ? 'лучше' : JSON.stringify(actual) === JSON.stringify(entry.expected) ? 'ok' : 'изменилось'

    worse += status === 'ХУЖЕ' || status === 'вне фрагмента' ? 1 : 0
    better += status === 'лучше' ? 1 : 0

    console.log(`${status.padEnd(12)} ${entry.name}${status === 'ok' ? '' : `: эталон ${entry.expected.referenceUnsound}/${entry.expected.referenceIncomplete} → ${actual.referenceUnsound}/${actual.referenceIncomplete}`}`)

    if (update) {
      entry.expected = actual
    }
  }

  if (update) {
    writeFileSync(file, `${JSON.stringify(catalog, null, 2)}\n`)
  }

  console.log(`\nпримеров: ${catalog.length}, хуже: ${worse}, лучше: ${better}`)
  process.exitCode = worse > 0 ? 1 : 0
}
