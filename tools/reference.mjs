// Сравнение эталонных сигнатур (src/reference) с выходом компилятора: node tools/dev.mjs snapshot <имя>; node tools/reference.mjs <имя> [-v]
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(tmpdir(), 'holyscript-build')
const [, , snapshotName, flag] = process.argv
const { compileSourceCode } = await import(pathToFileURL(join(out, 'src/compiler.js')).href)
const { referenceSignature } = await import(pathToFileURL(join(out, 'src/reference/reference.js')).href)
const testSource = readFileSync(join(root, 'src/compiler.test.ts'), 'utf8')
const snapshot = new Map(readFileSync(join(root, '.snapshots', `${snapshotName}.txt`), 'utf8').split('##### ').slice(1).map((chunk) => [chunk.split('\n', 1)[0], chunk.slice(chunk.indexOf('\n') + 1).trimEnd()]))
const headerOf = (code) => code.slice(0, code.indexOf('=> {', code.indexOf('export const $a')) + 4)
const re = /Deno\.test\('(Case \d+ test)'[\s\S]*?const sourceCode = `([\s\S]*?)`/g
let same = 0
let reordered = 0

/** Порядок перегрузок не учитывается: сравнение с точностью до их перестановки и переименования переменных */
const permutations = (items) => items.length <= 1 ? [items] : items.flatMap((item, index) => permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]))

const rename = (text) => {
  const names = new Map()

  return text.replace(/\$\d+/g, (name) => names.get(name) ?? (names.set(name, `$${names.size + 1}`), names.get(name)))
}

const canonicals = (header) => {
  const lines = header.split('\n').map((line) => line.replace(/<(\$\d+(, )?)+>/g, ''))

  const variants = lines.map((line) => {
    const match = /^(\s+\w+: )(.*)$/.exec(line)

    return match && match[2].includes(') & ((p0') ? permutations(splitTop(match[2])).map((parts) => match[1] + parts.join(' & ')) : [line]
  })

  return variants.reduce((all, options) => all.flatMap((prefix) => options.map((option) => [...prefix, option])), [[]]).map((chosen) => rename(chosen.join('\n')))
}

const splitTop = (text) => {
  const parts = []
  let depth = 0
  let start = 0

  for (let index = 0; index < text.length; index++) {
    if ('(<'.includes(text[index])) { depth++ } else if (text[index] === ')' || (text[index] === '>' && text[index - 1] !== '=')) { depth-- } else if (depth === 0 && text.startsWith(' & ', index)) { parts.push(text.slice(start, index)); start = index + 3 }
  }

  parts.push(text.slice(start))

  return parts
}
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
  } else if (canonicals(current).some((variant) => canonicals(reference).includes(variant))) {
    reordered++
  } else {
    different++
    console.log(`${match[1]}: РАСХОДИТСЯ`)

    if (flag === '-v') {
      console.log(`--- текущий\n${current}\n--- эталон\n${reference}\n`)
    }
  }
}

console.log(`совпало: ${same}, с точностью до порядка перегрузок: ${reordered}, расходится: ${different}, вне фрагмента: ${unsupported}`)
