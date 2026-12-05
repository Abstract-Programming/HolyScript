// Проверка модели вывода TS (`tools/tsmodel.mjs`) против настоящего tsc: судья выгружает строки (сигнатура, типы входов, вердикт tsc),
// модель предсказывает вердикт. Использование:
//   node tools/tsmodel-check.mjs [--programs N] [--seed S] [--compiler]   новые программы (по N на режим генератора)
//   node tools/tsmodel-check.mjs --rows файл.jsonl [--compiler]            готовая выгрузка (`JUDGE_ROWS=файл`)
// `--compiler`: сигнатуры компилятора вместо сигнатур эталона. Печатает долю совпадений и расходящиеся сигнатуры.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generate, makeRandom, render, optionsOf, illTyped } from './gen.mjs'
import { judge } from './judge.mjs'
import { model } from './tsmodel.mjs'

const argv = process.argv.slice(2)
const value = (flag, fallback) => argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : fallback
const compiler = argv.includes('--compiler')
let file = value('--rows')
let directory

if (file === undefined) {
  directory = mkdtempSync(join(tmpdir(), 'tsmodel-'))
  file = join(directory, 'rows.jsonl')
  process.env.JUDGE_ROWS = file

  const programs = Number(value('--programs', 30))
  const seed = Number(value('--seed', 1))
  const modes = [['--let', '--cb', '--shapes', '--locals', '--nest', '--async'], ['--let', '--cb', '--shapes', '--locals', '--ctl', '--wide'], ['--cb', '--shapes', '--nest']]

  modes.forEach((flags, mode) => {
    const options = optionsOf(flags)

    for (let i = 1, made = 0; made < programs && i < programs * 4; i++) {
      const program = generate(makeRandom(seed * 1000 + mode * 100000 + i), options)

      if (!illTyped(program)) {
        made++

        try { judge(render(program), 40, 1) } catch { /* диагностика компилятора: вне набора */ }
      }
    }
  })
}

if (!existsSync(file)) {
  console.error('нет выгрузки строк')
  process.exit(1)
}

const rows = readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))
const mismatches = new Map()
let agree = 0
let errors = 0

for (const row of rows) {
  const declaration = compiler ? row.compilerDeclaration : row.declaration
  const tsc = compiler ? row.compilerAccepts : row.accepts

  try {
    const verdict = model({ ...row, declaration })

    if (verdict.accepts === tsc) {
      agree++
    } else if (!mismatches.has(declaration)) {
      mismatches.set(declaration, { source: row.source, types: row.types, tsc, model: verdict.accepts, why: verdict.why })
    }
  } catch (error) {
    errors++
  }
}

console.log(`${compiler ? 'сигнатуры компилятора' : 'сигнатуры эталона'}: строк ${rows.length}, совпало ${agree} (${(100 * agree / Math.max(1, rows.length - errors)).toFixed(2)}%), ошибок разбора ${errors}, расходящихся сигнатур ${mismatches.size}`)

for (const [declaration, info] of Array.from(mismatches).slice(0, 3)) {
  console.log(`\n${info.source.replace(/\n/g, ' ')}\n${declaration.split('\n').filter((line) => line.trim() !== '').join('\n')}\ntsc ${info.tsc ? 'принимает' : 'отвергает'}, модель ${info.model ? 'принимает' : 'отвергает'}${info.why === undefined ? '' : `: ${info.why}`}\n${JSON.stringify(info.types)}`)
}

if (directory !== undefined) {
  rmSync(directory, { recursive: true, force: true })
}
