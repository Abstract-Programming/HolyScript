// Классификация расхождений корпуса: для каждого случая судья говорит, кто из двух выводов (компилятор, эталон) ошибается.
// node tools/dev.mjs build; node tools/classify.mjs [число выборок] номер...
import { readFileSync } from 'node:fs'
import { judge } from './judge.mjs'

const [, , countArg, ...numbers] = process.argv
const source = readFileSync(new URL('../src/compiler.test.ts', import.meta.url), 'utf8')
const cases = new Map()

for (const match of source.matchAll(/Deno\.test\('Case (\d+) test'[\s\S]*?const sourceCode = `([\s\S]*?)`/g)) {
  if (!cases.has(match[1])) {
    cases.set(match[1], match[2])
  }
}

for (const number of numbers) {
  const code = cases.get(number)

  try {
    const { examples, ...counts } = judge(code, Number(countArg), 1)

    if (counts.unsupported === true) {
      console.log(`${number}\tсудья: вне фрагмента`)
    } else {
      const verdict = counts.compilerUnsound + counts.compilerIncomplete > 0 && counts.referenceUnsound + counts.referenceIncomplete === 0 ? 'ОШИБКА КОМПИЛЯТОРА'
        : counts.compilerUnsound + counts.compilerIncomplete === 0 && counts.referenceUnsound + counts.referenceIncomplete > 0 ? 'ОШИБКА ЭТАЛОНА'
        : counts.compilerUnsound + counts.compilerIncomplete > 0 ? 'ОБА ОШИБАЮТСЯ' : 'ОБА ВЕРНЫ (разные записи)'

      console.log(`${number}\t${verdict}\tистина ${counts.truth}/${counts.total}; компилятор ${counts.compilerUnsound}/${counts.compilerIncomplete}; эталон ${counts.referenceUnsound}/${counts.referenceIncomplete}`)
    }
  } catch (error) {
    console.log(`${number}\tсудья: ошибка ${String(error.message).slice(0, 70)}`)
  }
}
