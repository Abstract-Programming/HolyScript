// Сравнение эталонных сигнатур (src/reference) с выходом компилятора: node tools/dev.mjs snapshot <имя>; node tools/reference.mjs <имя> [-v]
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname } from 'node:path'
import { headerOf, sameHeader } from './canon.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(tmpdir(), 'holyscript-build')
const [, , snapshotName, flag] = process.argv
const { compileSourceCode } = await import(pathToFileURL(join(out, 'src/compiler.js')).href)
const { referenceSignature } = await import(pathToFileURL(join(out, 'src/reference/reference.js')).href)
const testSource = readFileSync(join(root, 'src/compiler.test.ts'), 'utf8')
const snapshot = new Map(readFileSync(join(root, '.snapshots', `${snapshotName}.txt`), 'utf8').split('##### ').slice(1).map((chunk) => [chunk.split('\n', 1)[0], chunk.slice(chunk.indexOf('\n') + 1).trimEnd()]))

const re = /Deno\.test\('(Case \d+ test)'[\s\S]*?const sourceCode = `([\s\S]*?)`/g
let same = 0
let reordered = 0

let different = 0
let unsupported = 0

for (let match; (match = re.exec(testSource));) {
  let reference

  try {
    compileSourceCode(match[2], { debug: false, onRawGraph: (raw) => { reference = referenceSignature(raw) } })
  } catch {
    continue
  }

  if (reference === undefined) {
    unsupported++
    continue
  }

  const current = headerOf(snapshot.get(match[1]) ?? '')

  if (current === reference) {
    same++
  } else if (sameHeader(current, reference)) {
    reordered++

    if (flag === "-r") {
      console.log(`${match[1]}: порядок\n--- текущий\n${current}\n--- эталон\n${reference}\n`)
    }
  } else {
    different++
    console.log(`${match[1]}: РАСХОДИТСЯ`)

    if (flag === '-v') {
      console.log(`--- текущий\n${current}\n--- эталон\n${reference}\n`)
    }
  }
}

console.log(`совпало: ${same}, с точностью до порядка перегрузок: ${reordered}, расходится: ${different}, вне фрагмента: ${unsupported}`)
