// Проверка сравнения заголовков (tools/canon.mjs): node tools/canon.test.mjs
import { sameHeader } from './canon.mjs'

const wrap = (member) => `export type $A<$1, $2> = {\n  c: ${member}\n}\n\nexport const $a = <$1, $2>($: $A<$1, $2>) => () => {`

const cases = [
  ['порядок операндов', '$1 & ((p0: $2) => unknown)', '((p0: $1) => unknown) & $2', true],
  ['порядок перегрузок', '((p0: $1) => unknown) & ((p0: $2) => unknown)', '((p0: $2) => unknown) & ((p0: $1) => unknown)', true],
  ['имена переменных', '$1 & ((p0: $2) => unknown)', '$2 & ((p0: $1) => unknown)', true],
  ['результат стрелки', '((p0: $1) => $2 & ((p0: $1) => unknown))', '((p0: $1) => ((p0: $1) => unknown) & $2)', true],
  ['разные связи переменных', '((p0: $1) => $2) & ((p0: $2) => $1)', '((p0: $1) => $1) & ((p0: $2) => $2)', false],
  ['одиночный аргумент NoInfer', 'NoInfer<$1> & ((p0: $1) => unknown)', 'NoInfer<$2> & ((p0: $1) => unknown)', false],
  ['одиночный аргумент Promise', 'Promise<$1> & ((p0: $1) => unknown)', 'Promise<$2> & ((p0: $1) => unknown)', false],
]

const failed = cases.filter(([, left, right, expected]) => sameHeader(wrap(left), wrap(right)) !== expected)

failed.forEach(([name]) => console.log(`НЕ СОВПАЛО ожидание: ${name}`))
console.log(`проверок: ${cases.length}, ошибок: ${failed.length}`)
process.exit(failed.length === 0 ? 0 : 1)
