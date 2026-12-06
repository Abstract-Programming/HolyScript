// Проверка модели результата (журнал 1.63): вывод типа результата из `resultDeclaration` против оценок tsc (`resultWide`, `resultNarrow`).
// Использование: node tools/result-check.mjs выгрузка.jsonl [...]   (выгрузка `JUDGE_ROWS` с `--outputs`)
import { readFileSync } from 'node:fs'
import { assignable, modelWith, parseDeclaration, parseType, showType } from './tsmodel.mjs'

let total = 0
let agreeWide = 0
let agreeNarrow = 0
let parseFail = 0
const bad = []

for (const file of process.argv.slice(2).filter((arg) => arg.endsWith('.jsonl'))) {
  for (const line of readFileSync(file, 'utf8').trim().split('\n')) {
    const row = JSON.parse(line)

    if (row.resultDeclaration === undefined) {
      continue
    }

    total++

    try {
      const parsed = parseDeclaration(row.resultDeclaration, row.levels.length + (row.globals.length > 0 ? 1 : 0))
      const verdict = modelWith({ ...row, truth: true }, parsed)
      const truth = parseType(row.truthResult.replace(/;\s*}/g, ' }').replace(/; /g, ', '))
      const wide = !assignable(verdict.result, truth)
      const narrow = !assignable(truth, verdict.result)

      agreeWide += wide === row.resultWide ? 1 : 0
      agreeNarrow += narrow === row.resultNarrow ? 1 : 0

      if (wide !== row.resultWide || narrow !== row.resultNarrow) {
        bad.push(`${showType(verdict.result)}  ⟵ модель; tsc: ${row.truthResult}; wide ${row.resultWide}/${wide}, narrow ${row.resultNarrow}/${narrow}`)
      }
    } catch (error) {
      parseFail++
      bad.push(`ошибка: ${error.message} :: ${row.truthResult}`)
    }
  }
}

console.log(`строк с результатом: ${total}; «шире»: совпало ${agreeWide}; «уже»: совпало ${agreeNarrow}; ошибок разбора/вывода: ${parseFail}`)
bad.slice(0, 8).forEach((text) => console.log(`  ${text}`))
