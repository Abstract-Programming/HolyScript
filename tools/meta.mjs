// Метаморфные проверки эталона без оракула: преобразование программы, которое не должно менять сигнатуру, не меняет её (с точностью до `canon`)
//   node tools/dev.mjs snapshot tmp
//   node tools/meta.mjs [программ на набор флагов, 300] [seed, 1] [--control]
// `--control` — контроль чувствительности: добавляет преобразование, которое сигнатуру меняет (удаление оператора-вызова); расхождения должны быть
// Преобразования: чтение через `let` с одним источником, дубль простого вызова-оператора (`f(a)` дважды — те же ограничения), обмен двух соседних операторов-вызовов без общих имён,
// переименование параметров и `let` (имена параметров в заголовке не сравниваются)
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { generate, illTyped, makeRandom, optionsOf, render } from './gen.mjs'
import { sameHeader } from './canon.mjs'

const build = join(tmpdir(), 'holyscript-build')
const { compileSourceCode } = await import(pathToFileURL(join(build, 'src/compiler.js')).href)
const { referenceSignature } = await import(pathToFileURL(join(build, 'src/reference/reference.js')).href)
const [, , countArg = '300', seedArg = '1'] = process.argv
const control = process.argv.includes('--control')

const signatureOf = (code) => {
  let raw

  try {
    compileSourceCode(code, { debug: false, onRawGraph: (graph) => { raw = graph } })

    return raw === undefined ? undefined : referenceSignature(raw)
  } catch {
    return undefined
  }
}

// имена параметров стрелок не входят в сравнение
const withoutParamNames = (header) => header.replace(/(\(|, )[a-z]: /g, '$1_: ')
const simpleCall = /^ {2}[a-z]\([a-z](, [a-z])*\)$/
const namesOf = (line) => new Set(line.match(/[a-z]/g) ?? [])

const transforms = {
  ...(control ? { remove: (lines) => { const at = lines.findIndex((line) => simpleCall.test(line)); return at === -1 ? undefined : [...lines.slice(0, at), ...lines.slice(at + 1)] } } : {}),
  duplicate: (lines) => {
    const at = lines.findIndex((line) => simpleCall.test(line))

    return at === -1 ? undefined : [...lines.slice(0, at + 1), lines[at], ...lines.slice(at + 1)]
  },
  // значение, прочитанное через `let` с единственным источником, ведёт себя как оно само
  viaLet: (lines) => {
    const at = lines.findIndex((line) => simpleCall.test(line))
    const free = 'pqrstuvwxyz'.split('').find((letter) => !lines.join('\n').includes(letter))

    if (at === -1 || free === undefined) {
      return undefined
    }

    const argument = /\(([a-z])/.exec(lines[at])[1]

    return [...lines.slice(0, at), `  let ${free} = ${argument}`, lines[at].replace(`(${argument}`, `(${free}`), ...lines.slice(at + 1)]
  },
  swap: (lines) => {
    const at = lines.findIndex((line, index) => simpleCall.test(line) && simpleCall.test(lines[index + 1] ?? '') && ![...namesOf(line)].some((name) => namesOf(lines[index + 1]).has(name)))

    return at === -1 ? undefined : [...lines.slice(0, at), lines[at + 1], lines[at], ...lines.slice(at + 2)]
  },
}

const renameParams = (code) => {
  const head = /^const a = ((?:(?:async )?\([^)]*\) => )+)/.exec(code)

  if (head === null) {
    return undefined
  }

  const locals = Array.from(code.matchAll(/^\s*let ([a-z]) = /gm), (match) => match[1])
  const params = [...Array.from(head[1].matchAll(/\(([^)]*)\)/g)).flatMap((match) => match[1].split(',').map((name) => name.trim()).filter((name) => name !== '')), ...locals]
  const free = 'pqrstuvwxyz'.split('').filter((letter) => !code.includes(letter))

  if (params.length === 0 || free.length < params.length) {
    return undefined
  }

  return params.reduce((text, name, index) => text.replace(new RegExp(`\\b${name}\\b`, 'g'), free[index]), code)
}

const sets = [['--let'], ['--cb', '--let'], ['--cb', '--let', '--async', '--shapes'], ['--shapes', '--let'], ['--async', '--cb']]
const failures = new Map()
let checked = 0

sets.forEach((flags, index) => {
  const options = optionsOf(flags)
  const random = makeRandom(Number(seedArg) * 100 + index)

  for (let at = 0; at < Number(countArg); at++) {
    let program = generate(random, options)

    while (options.async && illTyped(program)) {
      program = generate(random, options)
    }

    const code = render(program)
    const base = signatureOf(code)

    if (base === undefined) {
      continue
    }

    const lines = code.split('\n')
    const variants = Object.entries(transforms).map(([name, transform]) => [name, transform(lines)?.join('\n')]).concat([['rename', renameParams(code)]])

    variants.forEach(([name, changed]) => {
      if (changed === undefined) {
        return
      }

      const other = signatureOf(changed)

      checked++

      if (other === undefined || !sameHeader(withoutParamNames(base), withoutParamNames(other))) {
        const list = failures.get(name) ?? []

        failures.set(name, [...list, { code, changed, base, other }])
      }
    })
  }
})

console.log(`проверок: ${checked}`)
failures.forEach((list, name) => console.log(`${name}: расхождений ${list.length}`))

failures.forEach((list, name) => {
  const shortest = list.toSorted((x, y) => x.code.length - y.code.length).slice(0, 3)

  shortest.forEach((item) => console.log(`\n#### ${name}\n${item.code}\n--- после\n${item.changed}\n--- до\n${item.base}\n--- после\n${item.other}`))
})
