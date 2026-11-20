// Единообразие по глубине: глобал — это параметр стрелки глубины 0.
// Программа с глобалами g, h и та же программа с внешней стрелкой `(g, h) =>` должны давать одни и те же типы входов (с точностью до упаковки).
// node tools/dev.mjs build; node tools/uniform.mjs [число] [seed]
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { canonicals, splitComma } from './canon.mjs'

const out = join(tmpdir(), 'holyscript-build')
const useReference = process.argv.includes('--reference')
const [, , countArg = '300', seedArg = '1'] = process.argv.filter((arg) => arg !== '--reference')
const { compileSourceCode: compileOriginal } = await import(pathToFileURL(join(out, 'src/compiler.js')).href)
const { referenceSignature } = await import(pathToFileURL(join(out, 'src/reference/reference.js')).href)

// с `--reference` сравниваются сигнатуры эталона (вне его фрагмента программа пропускается)
const compileSourceCode = (code, options) => {
  if (!useReference) {
    return compileOriginal(code, options)
  }

  let raw
  const compiled = compileOriginal(code, { ...options, onRawGraph: (graph) => { raw = graph } })
  const reference = raw === undefined ? undefined : referenceSignature(raw)

  if (reference === undefined) {
    throw new Error('вне фрагмента')
  }

  return reference
}

let state = Number(seedArg) >>> 0
const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const pick = (items) => items[Math.floor(random() * items.length)]
const chance = (p) => random() < p

const generate = () => {
  const levels = pick([1, 1, 2, 2])
  const levelParams = []
  let rest = ['b', 'c', 'd', 'e']

  for (let level = 0; level < levels; level++) {
    const count = chance(0.25) ? 2 : 1
    levelParams.push(rest.slice(0, count))
    rest = rest.slice(count)
  }

  const globals = ['g', 'h', 'i'].slice(0, pick([1, 2, 3]))
  const names = [...levelParams.flat(), ...globals]
  const arity = new Map(names.map((name) => [name, chance(0.2) ? 2 : 1]))

  const call = (depth) => {
    const callee = pick(names)
    const args = Array.from({ length: arity.get(callee) }, () => depth < 1 && chance(0.25) ? call(depth + 1) : pick(names))

    return `${callee}(${args.map((arg) => arg === callee ? pick(names.filter((name) => name !== callee)) : arg).join(', ')})`
  }

  return { levelParams, globals, statements: Array.from({ length: 1 + Math.floor(random() * 4) }, () => call(0)) }
}

const body = (statements) => `{\n${statements.map((statement) => `  ${statement}\n`).join('')}}`
const plain = ({ levelParams, statements }) => `const a = ${levelParams.map((names) => `(${names.join(', ')}) => `).join('')}${body(statements)}`
const lifted = ({ levelParams, globals, statements }) => `const a = (${globals.join(', ')}) => ${levelParams.map((names) => `(${names.join(', ')}) => `).join('')}${body(statements)}`

/** Типы входов по именам: из alias окружения и из параметров стрелок */
const inputsOf = (code) => {
  const result = new Map()
  const header = code.slice(0, code.indexOf('=> {', code.indexOf('export const $a')) + 4)

  for (const match of header.matchAll(/^ {2}(\w+): (.*)$/gm)) {
    result.set(match[1], match[2])
  }

  const arrows = header.slice(header.indexOf('export const $a')).replace(/^[^=]*= /, '')

  for (let depth = 0, start = -1, index = 0; index < arrows.length; index++) {
    const char = arrows[index]

    if (char === '(' && depth === 0) { start = index + 1 }

    if (char === '(' || char === '<') { depth++ } else if (char === ')' || (char === '>' && arrows[index - 1] !== '=')) {
      depth--

      if (depth === 0 && char === ')' && arrows.startsWith(') =>', index)) {
        for (const param of splitComma(arrows.slice(start, index))) {
          const colon = param.indexOf(': ')

          if (colon > 0 && /^\w+$/.test(param.slice(0, colon))) { result.set(param.slice(0, colon), param.slice(colon + 2)) }
        }
      }
    }
  }

  result.delete('$')

  return result
}

const view = (code, names) => names.map((name) => `  ${name}: ${inputsOf(code).get(name) ?? 'unknown'}`).join('\n')

// режим одной программы: node tools/uniform.mjs --one 'g,h' 'const a = (b) => { ... }'
if (process.argv[2] === '--one') {
  const globals = process.argv[3].split(',')
  const code = process.argv[4]
  const lifted = code.replace(/^const a = /, `const a = (${globals.join(', ')}) => `)
  const first = compileSourceCode(code, { debug: false })
  const second = compileSourceCode(lifted, { debug: false })
  const names = [...globals, ...Array.from(code.matchAll(/\((\w+(?:, \w+)*)\) =>/g)).flatMap((m) => m[1].split(', '))]

  console.log(`--- глобалы\n${view(first, names)}\n--- параметры внешней стрелки\n${view(second, names)}`)
  process.exit(0)
}

const counts = { same: 0, diff: 0, skip: 0 }
const shown = new Set()

for (let index = 0; index < Number(countArg); index++) {
  const program = generate()

  try {
    const first = compileSourceCode(plain(program), { debug: false })
    const second = compileSourceCode(lifted(program), { debug: false })
    const names = [...program.globals, ...program.levelParams.flat()]
    const left = canonicals(view(first, names))
    const right = canonicals(view(second, names))

    if (left.some((variant) => right.includes(variant))) {
      counts.same++
    } else {
      counts.diff++

      if (shown.size < 5 && !shown.has(plain(program))) {
        shown.add(plain(program))
        console.log(`--- глобалы\n${plain(program)}\n${view(first, names)}\n--- параметры внешней стрелки\n${lifted(program)}\n${view(second, names)}\n`)
      }
    }
  } catch (error) {
    counts.skip++
  }
}

console.log(`одинаково: ${counts.same}, различается: ${counts.diff}, ошибка: ${counts.skip}`)
