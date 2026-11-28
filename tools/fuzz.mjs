// Случайные программы из фрагмента эталона: сравнение эталона с компилятором (не из тестов, калибровки на них нет).
// node tools/dev.mjs build; node tools/fuzz.mjs [число программ] [seed]
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { headerOf, sameHeader } from './canon.mjs'
import { errorsOf } from './tsc.mjs'
import { generate, illTyped, makeRandom, optionsOf, render } from './gen.mjs'

const out = join(tmpdir(), 'holyscript-build')
const [, , countArg = '1000', seedArg = '1'] = process.argv.filter((arg) => arg !== '--judge' && arg !== '--let' && arg !== '--cb' && arg !== '--async' && arg !== '--shapes')
const { compileSourceCode } = await import(pathToFileURL(join(out, 'src/compiler.js')).href)
const { referenceSignature } = await import(pathToFileURL(join(out, 'src/reference/reference.js')).href)

const rng = makeRandom(seedArg)
const options = optionsOf(process.argv)

const check = (program) => {
  const code = render(program)

  let reference

  try {
    const compiled = compileSourceCode(code, { debug: false, onRawGraph: (raw) => { reference = referenceSignature(raw) } })

    return reference === undefined ? { kind: 'skip' } : sameHeader(headerOf(compiled), reference) ? { kind: 'same' } : { kind: 'diff', compiled: headerOf(compiled), reference }
  } catch (error) {
    return { kind: 'skip' }
  }
}

const shrink = (program) => {
  let current = program

  for (let changed = true; changed;) {
    changed = false

    for (let index = 0; index < current.statements.length && current.statements.length > 1; index++) {
      const smaller = { ...current, statements: current.statements.filter((_, other) => other !== index) }

      if (check(smaller).kind === 'diff') {
        current = smaller
        changed = true
        break
      }
    }
  }

  return current
}

const compileOf = (program) => {
  try {
    return compileSourceCode(render(program), { debug: false })
  } catch {
    return undefined
  }
}

const invalid = (program) => {
  const compiled = compileOf(program)

  return compiled === undefined ? undefined : errorsOf(compiled)[0]
}

const shrinkInvalid = (program) => {
  let current = program

  for (let changed = true; changed;) {
    changed = false

    for (let index = 0; index < current.statements.length && current.statements.length > 1; index++) {
      const smaller = { ...current, statements: current.statements.filter((_, other) => other !== index) }

      if (invalid(smaller) !== undefined) {
        current = smaller
        changed = true
        break
      }
    }
  }

  return current
}

const counts = { same: 0, diff: 0, skip: 0, invalid: 0, total: 0 }
const invalidSeen = new Map()
const seen = new Map()

for (let index = 0; index < Number(countArg); index++) {
  let program = generate(rng, options)

  while (options.async && illTyped(program)) {
    program = generate(rng, options)
  }

  const result = check(program)
  const error = invalid(program)

  counts.total++

  if (error !== undefined) {
    counts.invalid++

    const small = shrinkInvalid(program)

    invalidSeen.set(render(small), `${invalid(small)}\n${compileOf(small)}`)
  }

  counts[result.kind]++

  if (result.kind === 'diff') {
    const small = shrink(program)
    const key = render(small)

    if (!seen.has(key)) {
      const final = check(small)

      seen.set(key, final)
    }
  }
}

const withJudge = process.argv.includes('--judge')
const { judge } = withJudge ? await import('./judge.mjs') : {}

for (const [code, result] of seen) {
  let verdict = ''

  if (withJudge) {
    try {
      const { examples, ...counts } = judge(code, 400, 5)

      verdict = `[судья] ${counts.unsupported === true ? 'вне фрагмента' : `истина ${counts.truth}/${counts.total}; компилятор: ложных принятий ${counts.compilerUnsound}, ложных отказов ${counts.compilerIncomplete}; эталон: ${counts.referenceUnsound}/${counts.referenceIncomplete}`}\n`
    } catch (error) {
      verdict = `[судья] ошибка ${String(error.message).slice(0, 80)}\n`
    }
  }

  console.log(`--- расхождение\n${code}\n[компилятор]\n${result.compiled}\n[эталон]\n${result.reference}\n${verdict}`)
}

for (const [code, detail] of invalidSeen) {
  console.log(`--- невалидный выход компилятора\n${code}\n${detail}\n`)
}

console.log(`программ: ${counts.total}, невалидных выходов компилятора: ${counts.invalid} (уникальных: ${invalidSeen.size})`)
console.log(`совпало: ${counts.same}, расходится: ${counts.diff} (уникальных после сжатия: ${seen.size}), вне фрагмента/ошибка: ${counts.skip}`)
