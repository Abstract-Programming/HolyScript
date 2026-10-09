import { isValidTypescriptCode } from './typescript-type-check.ts'
import { assertEquals, assertThrows } from 'jsr:@std/assert'
import { compileSourceCode } from './compiler.ts'

// SECTION Library

const prepareExpectedOutput = (string: string) => string.split('\n').map(line => line.slice(4)).join('\n').trim()

// SECTION Tests

Deno.test('Case 1 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      c: ((p0: $1) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => (b: $1) => {
      $.c(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 2 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: ((p0: $1) => unknown)
      d: ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1 & $2) => {
      $.c(b);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 3 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      d(c, b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1, p1: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $2, c: $1) => {
      $.d(c, b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 4 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(c(b))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $3, $3> = {
      c: ((p0: $1) => $2)
      d: ((p0: $3) => unknown)
    }

    export const $a = <$1, $2 extends $3, $3>($: $A<$1, $2, $3>) => (b: $1) => {
      $.d($.c(b));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 5 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const d = c(b)

      e(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $3, $3> = {
      c: ((p0: $1) => $2)
      e: ((p0: $3) => unknown)
    }

    export const $a = <$1, $2 extends $3, $3>($: $A<$1, $2, $3>) => (b: $1) => {
      const d = $.c(b);
      $.e(d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 6 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      d(b)
      d(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      d: ((p0: $1) => $2) & ((p0: $3) => $4)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $1, c: $3) => {
      $.d(b);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 7 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      d(b)(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => ((p0: $2) => $3))
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => (b: $1, c: $2) => {
      $.d(b)(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 8 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      d(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: ((p0: $1) => $2) & $3,
      d: ((p0: $3) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $1) => {
      $.c(b);
      $.d($.c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 9 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(c)
      c(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: $1 & ((p0: $2) => $3),
      d: ((p0: $1) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $2) => {
      $.d($.c);
      $.c(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 10 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      c(b, b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: ((p0: $1) => $2) & ((p0: $3, p1: $4) => $5),
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: $1 & $3 & $4) => {
      $.c(b);
      $.c(b, b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 11 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      d(d(b, c), c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      d: ((p0: $1, p1: $2) => $3) & ((p0: $3, p1: $4) => $5),
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: $1, c: $2 & $4) => {
      $.d($.d(b, c), c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 12 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(c, b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      c: $1 & ((p0: $1, p1: $2) => $3),
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => (b: $2) => {
      $.c($.c, b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 13 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      d(c)
      d(e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6> = {
      c: ((p0: $1) => $2) & $3,
      d: ((p0: $3) => $4) & ((p0: $5) => $6),
      e: $5,
    }

    export const $a = <$1, $2, $3, $4, $5, $6>($: $A<$1, $2, $3, $4, $5, $6>) => (b: $1) => {
      $.c(b);
      $.d($.c);
      $.d($.e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 14 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      c: $1,
    }

    export const $a = <$1>($: $A<$1>) => <$2>(b: ((p0: $1) => $2)) => {
      b($.c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 15 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(b)(c)
      e(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: $1,
      d: ((p0: $2) => ((p0: $1) => $3)) & $4,
      e: ((p0: $4) => $5),
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: $2) => {
      $.d(b)($.c);
      $.e($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 16 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: $1,
      d: $2,
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3>(b: ((p0: $1) => ((p0: $2) => $3))) => {
      b($.c)($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 17 test', async () => {
  const sourceCode = `
    const a = (b) => {
     b(c)
     d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: $1,
      d: ((p0: ((p0: $2) => $3)) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5>(b: ((p0: $1) => $5) & ((p0: $2) => $3)) => {
      b($.c);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 18 test', async () => {
  const sourceCode = `
    const a = (b) => {
     d(b)
     b(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: $1,
      d: ((p0: ((p0: $2) => $3)) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5>(b: ((p0: $2) => $3) & ((p0: $1) => $5)) => {
      $.d(b);
      b($.c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 19 test', async () => {
  const sourceCode = `
    const a = () => {
      b(c, d)
      e(c)
      f(b)
      f(e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7, $8, $9> = {
      b: ((p0: $1, p1: $2) => $3) & $4,
      c: $1 & $5,
      d: $2,
      e: ((p0: $5) => $6) & $7,
      f: ((p0: $4) => $8) & ((p0: $7) => $9),
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7, $8, $9>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9>) => () => {
      $.b($.c, $.d);
      $.e($.c);
      $.f($.b);
      $.f($.e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 20 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      b(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      c: ((p0: ((p0: $1) => $2)) => $3),
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4>(b: ((p0: $1) => $2) & ((p0: ((p0: ((p0: $1) => $2)) => $3)) => $4)) => {
      $.c(b);
      b($.c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 21 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)
      c(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      c: ((p0: ((p0: $1) => $2)) => $3),
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4>(b: ((p0: ((p0: ((p0: $1) => $2)) => $3)) => $4) & ((p0: $1) => $2)) => {
      b($.c);
      $.c(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 22 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b(c))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: ((p0: $1) => $2),
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: ((p0: ((p0: $1) => $2)) => $1)) => {
      $.c(b($.c));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 23 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c(b))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      c: ((p0: ((p0: $1) => $2)) => $3),
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4>(b: ((p0: $1) => $2) & ((p0: $3) => $4)) => {
      b($.c(b));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 24 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(b: $1 & ((p0: $1) => $2)) => {
      b(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 25 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(c)
      e(c)
      d(b)
      e(b)
      b(d)
      b(e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14> = {
      c: $1 & $2,
      d: ((p0: $1) => $3) & ((p0: ((p0: $4) => $5) & ((p0: $6) => $7)) => $8),
      e: ((p0: $2) => $9) & ((p0: ((p0: $10) => $11) & ((p0: $12) => $13)) => $14),
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14>) => <$15, $16>(b: ((p0: $4) => $5) & ((p0: $6) => $7) & ((p0: $10) => $11) & ((p0: $12) => $13) & ((p0: ((p0: $1) => $3) & ((p0: ((p0: $4) => $5) & ((p0: $6) => $7)) => $8)) => $15) & ((p0: ((p0: $2) => $9) & ((p0: ((p0: $10) => $11) & ((p0: $12) => $13)) => $14)) => $16)) => {
      $.d($.c);
      $.e($.c);
      $.d(b);
      $.e(b);
      b($.d);
      b($.e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 26 test', async () => {
  const sourceCode = `
    const a = () => {
      b(c)
      d(c, e)
      f(b)
      f(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7, $8, $9> = {
      b: ((p0: $1) => $2) & $3,
      c: $1 & $4,
      d: ((p0: $4, p1: $5) => $6) & $7,
      e: $5,
      f: ((p0: $3) => $8) & ((p0: $7) => $9),
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7, $8, $9>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9>) => () => {
      $.b($.c);
      $.d($.c, $.e);
      $.f($.b);
      $.f($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 27 test', async () => {
  const sourceCode = `
    const a = (b, c, d) => {
      b(b, c)
      b(c, d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2, $3, $4, $5, $6>(b: $1 & ((p0: $1, p1: $2) => $3) & ((p0: $4, p1: $5) => $6), c: $2 & $4, d: $5) => {
      b(b, c);
      b(c, d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 28 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(c)
      b(c)
      d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: $2 & $1,
      d: ((p0: $2) => $3) & ((p0: ((p0: $1) => $4)) => $5),
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => <$6>(b: ((p0: $2 & $1) => $6) & ((p0: $1) => $4)) => {
      $.d($.c);
      b($.c);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 29 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(c)
      b(e)
      d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6 extends $3> = {
      c: $1,
      d: ((p0: $1) => $2) & ((p0: ((p0: $3) => $4)) => $5),
      e: $6,
    }

    export const $a = <$1, $2, $3, $4, $5, $6 extends $3>($: $A<$1, $2, $3, $4, $5, $6>) => <$7>(b: ((p0: $6) => $7) & ((p0: $3) => $4)) => {
      $.d($.c);
      b($.e);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 30 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(b)
      c(e)
      b(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: ((p0: $5) => $1) & $2,
      d: ((p0: ((p0: $2) => $3)) => $4),
      e: $5,
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => <$6>(b: ((p0: $2) => $3) & ((p0: ((p0: $5) => $1) & $2) => $6)) => {
      $.d(b);
      $.c($.e);
      b($.c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 31 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const d = b(c)

      e(d)
      d(f)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5 extends $2> = {
      c: $1,
      e: ((p0: ((p0: $2) => $3)) => $4),
      f: $5,
    }

    export const $a = <$1, $2, $3, $4, $5 extends $2>($: $A<$1, $2, $3, $4, $5>) => <$6>(b: ((p0: $1) => ((p0: $2) => $3) & ((p0: $5) => $6))) => {
      const d = b($.c);
      $.e(d);
      d($.f);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 32 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const d = b(c)

      d(e(d))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: $1,
      e: ((p0: ((p0: $2) => $3)) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5 extends $3>(b: ((p0: $1) => ((p0: $4 | $2) => $5))) => {
      const d = b($.c);
      d($.e(d));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 33 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(b)(c)
      b(e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5 extends $3, $6> = {
      d: ((p0: ((p0: $1) => $2)) => ((p0: $3) => $4)),
      c: $5,
      e: $6,
    }

    export const $a = <$1, $2, $3, $4, $5 extends $3, $6>($: $A<$1, $2, $3, $4, $5, $6>) => <$7 extends $2>(b: ((p0: $6 | $1) => $7)) => {
      $.d(b)($.c);
      b($.e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 34 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(b)(c)
      b(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7 extends $5> = {
      d: ((p0: ((p0: ((p0: $1) => ((p0: $2) => $3))) => $4)) => ((p0: $5) => $6)),
      c: $7,
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7 extends $5>($: $A<$1, $2, $3, $4, $5, $6, $7>) => <$8 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => $4) & $1, $9 extends $5 & $2, $10 extends $4>(b: ((p0: ((p0: $8) => ((p0: $9) => $6 | $3))) => $10)) => {
      $.d(b)($.c);
      b($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 35 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(b)(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1 extends ((p0: $1) => ((p0: $2) => $3)), $2 extends ((p0: $4) => ((p0: $5) => $6)), $3, $4 extends ((p0: $1) => ((p0: $2) => $3)), $5 extends ((p0: $4) => ((p0: $5) => $6)), $6, $7 extends $3 & $6>(b: ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))) => {
      b(b)(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 36 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(b(b))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1 extends ((p0: $1) => $2), $2, $3 extends ((p0: $1) => $2) & $2>(b: ((p0: ((p0: $1) => $2)) => $3)) => {
      b(b(b));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 37 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      c(c)(c)
      b(c)
      d(e)
      d(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7, $8, $9 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))> = {
      d: ((p0: ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))) => $8),
      e: $9,
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7, $8, $9 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9>) => <$10 extends ((p0: $14) => ((p0: $15) => $3)), $11 extends ((p0: $16) => ((p0: $17) => $6)), $12, $13, $14 extends ((p0: $14) => ((p0: $15) => $3)) & $1, $15 extends ((p0: $16) => ((p0: $17) => $6)) & $2, $16 extends ((p0: $14) => ((p0: $15) => $3)) & $4, $17 extends ((p0: $16) => ((p0: $17) => $6)) & $5, $18 extends $3 & $6 & $12 & $7>(b: ((p0: ((p0: $10) => ((p0: $11) => $12))) => $13), c: ((p0: ((p0: $14) => ((p0: $15) => $3))) => ((p0: ((p0: $16) => ((p0: $17) => $6))) => $18))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 38 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      c(c)(c)
      b(c)
      d(e)
      d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => $4)> = {
      d: ((p0: ((p0: ((p0: $1) => ((p0: $2) => $3))) => $4)) => $5),
      e: $6,
    }

    export const $a = <$1, $2, $3, $4, $5, $6 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => $4)>($: $A<$1, $2, $3, $4, $5, $6>) => <$7 extends ((p0: $10) => ((p0: $11) => $12)) & $1, $8 extends ((p0: $13) => ((p0: $14) => $15)) & $2, $9 extends $4, $10 extends ((p0: $10) => ((p0: $11) => $12)), $11 extends ((p0: $13) => ((p0: $14) => $15)), $12, $13 extends ((p0: $10) => ((p0: $11) => $12)), $14 extends ((p0: $13) => ((p0: $14) => $15)), $15, $16 extends $12 & $15 & $3>(b: ((p0: ((p0: $7) => ((p0: $8) => $3))) => $9), c: ((p0: ((p0: $10) => ((p0: $11) => $12))) => ((p0: ((p0: $13) => ((p0: $14) => $15))) => $16))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 39 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      c(c)(c)
      b(c)
      d(e)
      c(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4 extends $1> = {
      d: ((p0: $1) => ((p0: $2) => $3)),
      e: $4,
    }

    export const $a = <$1, $2, $3, $4 extends $1>($: $A<$1, $2, $3, $4>) => <$5 extends ((p0: $9) => ((p0: $10) => $3)), $6 extends ((p0: $11) => ((p0: $12) => $13)), $7, $8, $9 extends ((p0: $9) => ((p0: $10) => $3)) & $1, $10 extends ((p0: $11) => ((p0: $12) => $13)) & $2, $11 extends ((p0: $9) => ((p0: $10) => $3)), $12 extends ((p0: $11) => ((p0: $12) => $13)), $13, $14 extends $3 & $13 & $7>(b: ((p0: ((p0: $5) => ((p0: $6) => $7))) => $8), c: ((p0: ((p0: $9) => ((p0: $10) => $3))) => ((p0: ((p0: $11) => ((p0: $12) => $13))) => $14))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      c($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 40 test', async () => {
  const sourceCode = `
    const a = () => {
      c(c)(c)
      b(c)
      d(e)
      c(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends ((p0: $1) => ((p0: $2) => $3)) & $12, $2 extends ((p0: $4) => ((p0: $5) => $6)), $3, $4 extends ((p0: $1) => ((p0: $2) => $3)), $5 extends ((p0: $4) => ((p0: $5) => $6)), $6, $7 extends $3 & $6 & $10, $8 extends ((p0: $1) => ((p0: $2) => $3)), $9 extends ((p0: $4) => ((p0: $5) => $6)), $10, $11, $12, $13 extends ((p0: $2) => $3), $14 extends $12> = {
      c: ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7)),
      b: ((p0: ((p0: $8) => ((p0: $9) => $10))) => $11),
      d: ((p0: $12) => $13),
      e: $14,
    }

    export const $a = <$1 extends ((p0: $1) => ((p0: $2) => $3)) & $12, $2 extends ((p0: $4) => ((p0: $5) => $6)), $3, $4 extends ((p0: $1) => ((p0: $2) => $3)), $5 extends ((p0: $4) => ((p0: $5) => $6)), $6, $7 extends $3 & $6 & $10, $8 extends ((p0: $1) => ((p0: $2) => $3)), $9 extends ((p0: $4) => ((p0: $5) => $6)), $10, $11, $12, $13 extends ((p0: $2) => $3), $14 extends $12>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14>) => () => {
      $.c($.c)($.c);
      $.b($.c);
      $.d($.e);
      $.c($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 41 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      d(c, b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: $1, p1: $2) => $3),
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4 extends $2>(b: $4) => <$5 extends $1>(c: $5) => {
      $.d(c, b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 42 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      d(b)
      d(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1) => $2),
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3 extends $1>(b: $3) => <$4 extends $1>(c: $4) => {
      $.d(b);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 43 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      d(c)
      d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1) => $2),
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3 extends $1>(b: $3) => <$4 extends $1>(c: $4) => {
      $.d(c);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 44 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      d(b)(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => ((p0: $2) => $3)),
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4 extends $1>(b: $4) => <$5 extends $2>(c: $5) => {
      $.d(b)(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 45 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      d(c)(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => ((p0: $2) => $3)),
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4 extends $2>(b: $4) => <$5 extends $1>(c: $5) => {
      $.d(c)(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 46 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      d(d(b, c), c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3 extends $1> = {
      d: ((p0: $1, p1: $2) => $3),
    }

    export const $a = <$1, $2, $3 extends $1>($: $A<$1, $2, $3>) => <$4 extends $1, $5 extends $2>(b: $4, c: $5) => {
      $.d($.d(b, c), c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 47 test', async () => {
  const sourceCode = `
    const a = (b) => (c, d) => {
      b(b, c)
      b(c, d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1 extends ((p0: $1, p1: $2) => $3), $2 extends $4, $3, $4, $5 extends $3>(b: ((p0: ((p0: $1, p1: $2) => $3), p1: $4) => $5)) => <$6 extends $4 & ((p0: $1, p1: $2) => $3), $7 extends $4>(c: $6, d: $7) => {
      b(b, c);
      b(c, d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 48 test', async () => {
  const sourceCode = `
    const a = (b) => (c, d) => {
      c(b, c)
      c(d, b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2, $3>(b: ((p0: $1, p1: $2) => $3)) => <$4 extends $1, $5 extends $2, $6 extends ((p0: $4, p1: $5) => $3) & $1, $7 extends ((p0: $6, p1: $7) => $3) & $2, $8 extends $3, $9 extends ((p0: $4, p1: $5) => $3)>(c: ((p0: ((p0: $4, p1: $5) => $3), p1: ((p0: $6, p1: $7) => $3)) => $8), d: $9) => {
      c(b, c);
      c(d, b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 49 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      c(c)(c)
      b(c)
      d(e)
      d(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7, $8, $9 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))> = {
      d: ((p0: ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))) => $8),
      e: $9,
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7, $8, $9 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9>) => <$10, $11, $12 extends $3, $13, $14, $15 extends $6, $16, $17>(b: ((p0: ((p0: ((p0: $10) => ((p0: $11) => $12))) => ((p0: ((p0: $13) => ((p0: $14) => $15))) => $16))) => $17)) => <$18 extends ((p0: $18) => ((p0: $19) => $3)) & $10 & $1, $19 extends ((p0: $20) => ((p0: $21) => $6)) & $11 & $2, $20 extends ((p0: $18) => ((p0: $19) => $3)) & $13 & $4, $21 extends ((p0: $20) => ((p0: $21) => $6)) & $14 & $5, $22 extends $3 & $6 & $16 & $7>(c: ((p0: ((p0: $18) => ((p0: $19) => $3))) => ((p0: ((p0: $20) => ((p0: $21) => $6))) => $22))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 50 test', async () => {
  const sourceCode = `
    const a = (c) => (b) => {
      c(c)(c)
      b(c)
      d(e)
      d(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7, $8, $9 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))> = {
      d: ((p0: ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))) => $8),
      e: $9,
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7, $8, $9 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9>) => <$10 extends ((p0: $10) => ((p0: $11) => $3)) & $1, $11 extends ((p0: $12) => ((p0: $13) => $6)) & $2, $12 extends ((p0: $10) => ((p0: $11) => $3)) & $4, $13 extends ((p0: $12) => ((p0: $13) => $6)) & $5, $14 extends $3 & $6 & $7>(c: ((p0: ((p0: $10) => ((p0: $11) => $3))) => ((p0: ((p0: $12) => ((p0: $13) => $6))) => $14))) => <$15 extends ((p0: $10) => ((p0: $11) => $3)), $16 extends ((p0: $12) => ((p0: $13) => $6)), $17>(b: ((p0: ((p0: $15) => ((p0: $16) => $14))) => $17)) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 51 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      c(c)(c)
      b(c)
      d(e)
      d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10 extends ((p0: ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))) => $8)> = {
      d: ((p0: ((p0: ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))) => $8)) => $9),
      e: $10,
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7, $8, $9, $10 extends ((p0: ((p0: ((p0: $1) => ((p0: $2) => $3))) => ((p0: ((p0: $4) => ((p0: $5) => $6))) => $7))) => $8)>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10>) => <$11 extends $3, $12 extends $6, $13 extends $8>(b: ((p0: ((p0: ((p0: $1) => ((p0: $2) => $11))) => ((p0: ((p0: $4) => ((p0: $5) => $12))) => $7))) => $13)) => <$14 extends ((p0: $14) => ((p0: $15) => $11)) & $1, $15 extends ((p0: $16) => ((p0: $17) => $12)) & $2, $16 extends ((p0: $14) => ((p0: $15) => $11)) & $4, $17 extends ((p0: $16) => ((p0: $17) => $12)) & $5, $18 extends $11 & $12 & $7>(c: ((p0: ((p0: $14) => ((p0: $15) => $11))) => ((p0: ((p0: $16) => ((p0: $17) => $12))) => $18))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 52 test', async () => {
  const sourceCode = `
    const a = (c) => (b) => {
      c(c)(c)
      b(c)
      d(e)
      d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => $4)> = {
      d: ((p0: ((p0: ((p0: $1) => ((p0: $2) => $3))) => $4)) => $5),
      e: $6,
    }

    export const $a = <$1, $2, $3, $4, $5, $6 extends ((p0: ((p0: $1) => ((p0: $2) => $3))) => $4)>($: $A<$1, $2, $3, $4, $5, $6>) => <$7 extends ((p0: $7) => ((p0: $8) => $9)), $8 extends ((p0: $10) => ((p0: $11) => $12)), $9, $10 extends ((p0: $7) => ((p0: $8) => $9)), $11 extends ((p0: $10) => ((p0: $11) => $12)), $12, $13 extends $9 & $12 & $3>(c: ((p0: ((p0: $7) => ((p0: $8) => $9))) => ((p0: ((p0: $10) => ((p0: $11) => $12))) => $13))) => <$14 extends ((p0: $7) => ((p0: $8) => $9)) & $1, $15 extends ((p0: $10) => ((p0: $11) => $12)) & $2, $16 extends $4>(b: ((p0: ((p0: $14) => ((p0: $15) => $3))) => $16)) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 53 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      c(c)(c)
      b(c)
      d(e)
      c(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4 extends $1> = {
      d: ((p0: $1) => ((p0: $2) => $3)),
      e: $4,
    }

    export const $a = <$1, $2, $3, $4 extends $1>($: $A<$1, $2, $3, $4>) => <$5, $6, $7 extends $3, $8, $9, $10, $11, $12>(b: ((p0: ((p0: ((p0: $5) => ((p0: $6) => $7))) => ((p0: ((p0: $8) => ((p0: $9) => $10))) => $11))) => $12)) => <$13 extends ((p0: $13) => ((p0: $14) => $3)) & $1 & $5, $14 extends ((p0: $15) => ((p0: $16) => $10)) & $2 & $6, $15 extends ((p0: $13) => ((p0: $14) => $3)) & $8, $16 extends ((p0: $15) => ((p0: $16) => $10)) & $9, $17 extends $3 & $10 & $11>(c: ((p0: ((p0: $13) => ((p0: $14) => $3))) => ((p0: ((p0: $15) => ((p0: $16) => $10))) => $17))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      c($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 54 test', async () => {
  const sourceCode = `
    const a = (c) => (b) => {
      c(c)(c)
      b(c)
      d(e)
      c(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4 extends $1> = {
      d: ((p0: $1) => ((p0: $2) => $3)),
      e: $4,
    }

    export const $a = <$1, $2, $3, $4 extends $1>($: $A<$1, $2, $3, $4>) => <$5 extends ((p0: $5) => ((p0: $6) => $3)) & $1, $6 extends ((p0: $7) => ((p0: $8) => $9)) & $2, $7 extends ((p0: $5) => ((p0: $6) => $3)), $8 extends ((p0: $7) => ((p0: $8) => $9)), $9, $10 extends $3 & $9>(c: ((p0: ((p0: $5) => ((p0: $6) => $3))) => ((p0: ((p0: $7) => ((p0: $8) => $9))) => $10))) => <$11 extends ((p0: $5) => ((p0: $6) => $3)), $12 extends ((p0: $7) => ((p0: $8) => $9)), $13>(b: ((p0: ((p0: $11) => ((p0: $12) => $10))) => $13)) => {
      c(c)(c);
      b(c);
      $.d($.e);
      c($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 55 test', async () => {
  const sourceCode = `
    const a = (b, c, d) => {
      b(c)
      b(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2, $3 extends $1, $4 extends $1>(b: ((p0: $1) => $2), c: $3, d: $4) => {
      b(c);
      b(d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 56 test', async () => {
  const sourceCode = `
    const a = (c, d) => (b) => {
      b(c)
      b(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(c: $1, d: $2) => <$3>(b: ((p0: $1 | $2) => $3)) => {
      b(c);
      b(d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 57 test', async () => {
  const sourceCode = `
    const a = (c, d) => (b) => (e) => {
      b(c)
      b(d)
      b(e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(c: $1, d: $2) => <$3>(b: ((p0: $1 | $2) => $3)) => <$4 extends $1 | $2>(e: $4) => {
      b(c);
      b(d);
      b(e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 58 test', async () => {
  const sourceCode = `
    const a = (b) => b
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: $1) => b
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 59 test', async () => {
  const sourceCode = `
    const a = (b) => {
      return () => {
        return b
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: $1) => {
      return () => {
        return b;
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 60 test', async () => {
  const sourceCode = `
    const a = (b) => {
      return (c) => {
        return c
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: $1) => {
      return <$2>(c: $2) => {
        return c;
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 61 test', async () => {
  const sourceCode = `
    const a = (b) => {
      return (c) => {
        return b(c)
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(b: ((p0: $1) => $2)) => {
      return <$3 extends $1>(c: $3) => {
        return b(c);
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 62 test', async () => {
  const sourceCode = `
    const a = (b) => {
      return (c) => {
        return c(b)
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: $1) => {
      return <$2>(c: ((p0: $1) => $2)) => {
        return c(b);
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 63 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        return d
      }

      return c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1>(b: $1) => {
  //     const c = <$2>(d: $2) => {
  //       return d;
  //     }
  //     return c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 64 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => {
        return e
      }

      d(b)

      return d(c)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1, $2>(b: $1, c: $2) => {
  //     const d = <$3>(e: $3) => {
  //       return e;
  //     }
  //     d(b);
  //     return d(c);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 65 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const d = (e) => (f) => {
        return f(e)
      }

      return d(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1>(b: $1) => {
  //     const d = <$2>(e: $2) => <$3>(f: ((p0: $2) => $3)) => {
  //       return f(e);
  //     }
  //     return d(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 66 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const d = (e) => (f) => {
        return e(f)
      }

      return d(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$4, $5>(b: ((p0: $4) => $5)) => {
  //     const d = <$2, $3>(e: ((p0: $2) => $3)) => <$1 extends $2>(f: $1) => {
  //       return e(f);
  //     }
  //     return d(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 67 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => (f) => {
        return e(f)
      }

      return d(b)(c)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1 extends $5, $5, $6>(b: ((p0: $5) => $6), c: $1) => {
  //     const d = <$3, $4>(e: ((p0: $3) => $4)) => <$2 extends $3>(f: $2) => {
  //       return e(f);
  //     }
  //     return d(b)(c);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 68 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => (e) => {
        e(d)
        return d(e)
      }

      return c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$3, $8, $9, $10>(b: ((p0: ((p0: ((p0: $9) => $10)) => $8)) => $3)) => {
  //     const c = <$2, $4, $6, $7>(d: ((p0: ((p0: ((p0: $6) => $7)) => $4)) => $2)) => <$1 extends $4, $5 extends ((p0: ((p0: $6) => $7)) => $4) & $6>(e: ((p0: ((p0: $5) => $2 | $7)) => $1)) => {
  //       e(d);
  //       return d(e);
  //     }
  //     return c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 69 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => (e) => {
        d(e)
        return e(d)
      }

      return c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$4, $9, $10, $11>(b: ((p0: ((p0: ((p0: $10) => $11)) => $9)) => $4)) => {
  //     const c = <$1, $6, $7, $8>(d: ((p0: ((p0: ((p0: $7) => $8)) => $6)) => $1)) => <$2 extends $6, $5 extends ((p0: ((p0: $7) => $8)) => $6) & $7>(e: ((p0: ((p0: $5) => $1 | $8)) => $2)) => {
  //       d(e);
  //       return e(d);
  //     }
  //     return c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 70 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        return c(d(e))
      }

      return c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$2> = {
  //     e: $2,
  //   }

  //   export const $a = <$2>($: $A<$2>) => <$3 extends ((p0: $2) => $3)>(b: ((p0: $2) => ((p0: $2) => $3))) => {
  //     const c = (d: ((p0: $2) => ((p0: $2) => $3))) => {
  //       return c(d($.e));
  //     }
  //     return c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 71 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        e(d)
      }

      c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$3, $4> = {
  //     e: ((p0: $3) => $4),
  //   }

  //   export const $a = <$3, $4>($: $A<$3, $4>) => <$1 extends $3>(b: $1) => {
  //     const c = <$2 extends $3>(d: $2) => {
  //       $.e(d);
  //     }
  //     c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 72 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        return e(d)
      }

      return e(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends ((p0: $1) => $2), $2, $3 extends $2> = {
      e: ((p0: ((p0: $1) => $2)) => $3),
    }

    export const $a = <$1 extends ((p0: $1) => $2), $2, $3 extends $2>($: $A<$1, $2, $3>) => <$4>(b: $4) => {
      const c = (d: $1) => {
        return $.e(d);
      }
      return $.e(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 73 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => (e) => f(e, d)

      return c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$4, $5, $6> = {
  //     f: ((p0: $4, p1: $5) => $6),
  //   }

  //   export const $a = <$4, $5, $6>($: $A<$4, $5, $6>) => <$1 extends $5>(b: $1) => {
  //     const c = <$2 extends $5>(d: $2) => <$3 extends $4>(e: $3) => $.f(e, d);
  //     return c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 74 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        const e = (f) => g(f)

        return e(d)
      }

      return c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$4, $5> = {
  //     g: ((p0: $4) => $5),
  //   }

  //   export const $a = <$4, $5>($: $A<$4, $5>) => <$1 extends $4>(b: $1) => {
  //     const c = <$2 extends $4>(d: $2) => {
  //       const e = <$3 extends $4>(f: $3) => $.g(f);
  //       return e(d);
  //     }
  //     return c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 75 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        const e = (f) => g(f, d)

        return e(d)
      }

      return c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$4, $5, $6> = {
  //     g: ((p0: $4, p1: $5) => $6),
  //   }

  //   export const $a = <$4, $5, $6>($: $A<$4, $5, $6>) => <$1 extends $5 & $4>(b: $1) => {
  //     const c = <$2 extends $5 & $4>(d: $2) => {
  //       const e = <$3 extends $4>(f: $3) => $.g(f, d);
  //       return e(d);
  //     }
  //     return c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 76 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        return e(d)
      }

      const e = (d) => {
        return f(d)
      }

      const g = (d) => {
        return h(d)
      }

      return g(c(b))
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$4, $5 extends $7, $7, $8> = {
  //     f: ((p0: $4) => $5),
  //     h: ((p0: $7) => $8),
  //   }

  //   export const $a = <$4, $5 extends $7, $7, $8>($: $A<$4, $5, $7, $8>) => <$1 extends $4>(b: $1) => {
  //     const c = <$2 extends $4>(d: $2) => {
  //       return e(d);
  //     }
  //     const e = <$3 extends $4>(d: $3) => {
  //       return $.f(d);
  //     }
  //     const g = <$6 extends $7>(d: $6) => {
  //       return $.h(d);
  //     }
  //     return g(c(b));
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 77 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        return e(d)
      }

      const e = (d) => {
        return f(d)
      }

      const g = (d) => {
        return h(d)
      }

      return g(c(b))
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$4, $5 extends $7, $7, $8> = {
  //     f: ((p0: $4) => $5),
  //     h: ((p0: $7) => $8),
  //   }

  //   export const $a = <$4, $5 extends $7, $7, $8>($: $A<$4, $5, $7, $8>) => <$1 extends $4>(b: $1) => {
  //     const c = <$2 extends $4>(d: $2) => {
  //       return e(d);
  //     }
  //     const e = <$3 extends $4>(d: $3) => {
  //       return $.f(d);
  //     }
  //     const g = <$6 extends $7>(d: $6) => {
  //       return $.h(d);
  //     }
  //     return g(c(b));
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 78 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = () => {}

      c(b())
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 79 test', async () => {
  const sourceCode = `
    const a = () => c((() => {})())
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 80 test', async () => {
  const sourceCode = `
    const a = () => {
      if (b(c)) {
        return x
      } else if (c(d)) {
        return y
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow must be total or return nothing')
})

Deno.test('Case 81 test', async () => {
  const sourceCode = `
    const a = () => {
      if (b(c)) {
        return x
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow must be total or return nothing')
})

Deno.test('Case 82 test', async () => {
  const sourceCode = `
    const a = () => {
      if (b(c)) { }

      return b(z)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $1, $3 extends $1> = {
      b: ((p0: $1) => boolean),
      c: $2,
      z: $3,
    }

    export const $a = <$1, $2 extends $1, $3 extends $1>($: $A<$1, $2, $3>) => () => {
      if ($.b($.c)) { }
      return $.b($.z);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 83 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = () => {
        if (b(c)) {
          return x
        } else {
          return y
        }

        return b(z)
      }

      r(d())
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1, $2 extends $3, $3, $4, $5, $6 extends $3> = {
  //     r: ((p0: boolean | $5 | $4) => $1),
  //     b: ((p0: $3) => boolean),
  //     c: $2,
  //     x: $4,
  //     y: $5,
  //     z: $6,
  //   }

  //   export const $a = <$1, $2 extends $3, $3, $4, $5, $6 extends $3>($: $A<$1, $2, $3, $4, $5, $6>) => () => {
  //     const d = () => {
  //       if ($.b($.c)) {
  //         return $.x;
  //       } else {
  //         return $.y;
  //       }
  //       return $.b($.z);
  //     }
  //     $.r(d());
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 84 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = (x) => {
        if (b(c)) {
          return x
        } else {
          return y
        }

        return b(z)
      }

      return d(d(x))
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1, $3 extends $4, $4, $5, $6 extends $4> = {
  //     b: ((p0: $4) => boolean),
  //     x: $1,
  //     c: $3,
  //     y: $5,
  //     z: $6,
  //   }

  //   export const $a = <$1, $3 extends $4, $4, $5, $6 extends $4>($: $A<$1, $3, $4, $5, $6>) => () => {
  //     const d = <$2>(x: $2) => {
  //       if ($.b($.c)) {
  //         return x;
  //       } else {
  //         return $.y;
  //       }
  //       return $.b($.z);
  //     }
  //     return d(d($.x));
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 85 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = () => {
        if (b(c)) {
          return x
        } else {
          return
        }

        return b(z)
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow must be total or return nothing')
})

Deno.test('Case 86 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = () => {
        if (b(c)) {
          return x
        } else {
          return y
        }
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $1, $3, $4> = {
      b: ((p0: $1) => boolean),
      c: $2,
      x: $3,
      y: $4,
    }

    export const $a = <$1, $2 extends $1, $3, $4>($: $A<$1, $2, $3, $4>) => () => {
      const d = () => {
        if ($.b($.c)) {
          return $.x;
        } else {
          return $.y;
        }
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 87 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = () => {
        if (b(c)) {
          return x
        } else {}

        return
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow must be total or return nothing')
})

Deno.test('Case 88 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = () => {
          return d
          return e
      }

      b(f)
      b(g)

      b(c())
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1, $3, $4, $5> = {
  //     f: $1,
  //     g: $3,
  //     d: $4,
  //     e: $5,
  //   }

  //   export const $a = <$1, $3, $4, $5>($: $A<$1, $3, $4, $5>) => <$2>(b: ((p0: $5 | $4 | $3 | $1) => $2)) => {
  //     const c = () => {
  //       return $.d;
  //       return $.e;
  //     }
  //     b($.f);
  //     b($.g);
  //     b(c());
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 89 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = () => {
        return d
        return e
      }

      const f = () => {
        return c()
        return f()
      }


      b(f())
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$2, $3> = {
  //     d: $2,
  //     e: $3,
  //   }

  //   export const $a = <$2, $3>($: $A<$2, $3>) => <$1>(b: ((p0: $3 | $2) => $1)) => {
  //     const c = () => {
  //       return $.d;
  //       return $.e;
  //     }
  //     const f = () => {
  //       return c();
  //       return f();
  //     }
  //     b(f());
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 90 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c) => {
        return b(d)
        return b(e)
      }

      b(x)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1, $4, $5> = {
  //     x: $1,
  //     d: $4,
  //     e: $5,
  //   }

  //   export const $a = <$1, $4, $5>($: $A<$1, $4, $5>) => () => {
  //     const b = <$3>(c: $3) => {
  //       return b($.d);
  //       return b($.e);
  //     }
  //     b($.x);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 91 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c) => {
        return d(c)
        return e(c)
      }

      b(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1, $2, $3 extends ((p0: $3 | $4) => $2 | $1), $4 extends ((p0: $3 | $4) => $2 | $1)> = {
  //     d: ((p0: ((p0: $4) => $2 | $1)) => $1),
  //     e: ((p0: ((p0: $3) => $2 | $1)) => $2),
  //   }

  //   export const $a = <$1, $2, $3 extends ((p0: $3 | $4) => $2 | $1), $4 extends ((p0: $3 | $4) => $2 | $1)>($: $A<$1, $2, $3, $4>) => () => {
  //     const b = (c: ((p0: $3 | $4) => $2 | $1)) => {
  //       return $.d(c);
  //       return $.e(c);
  //     }
  //     b(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 92 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => (e) => f(e, d)

      return c(b)(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$4, $5, $6> = {
  //     f: ((p0: $4, p1: $5) => $6),
  //   }

  //   export const $a = <$4, $5, $6>($: $A<$4, $5, $6>) => <$1 extends $5 & $4>(b: $1) => {
  //     const c = <$2 extends $5>(d: $2) => <$3 extends $4>(e: $3) => $.f(e, d);
  //     return c(b)(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 93 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => e

      return d(b)(c)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1 extends $2, $2, $3>(b: ((p0: $2) => $3), c: $1) => {
  //     const d = <$4>(e: $4) => e;
  //     return d(b)(c);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 94 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c) => {
        return (d) => b(d)
        return c
      }
      return b(c)(d)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1 extends $6, $6, $7> = {
  //     c: ((p0: $6) => $7),
  //     d: $1,
  //   }

  //   export const $a = <$1 extends $6, $6, $7>($: $A<$1, $6, $7>) => () => {
  //     const b = <$2>(c: $2) => {
  //       return <$3>(d: $3) => b(d);
  //       return c;
  //     }
  //     return b($.c)($.d);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 95 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => {
        return (f) => {
          if (f(e)) {
            return d(g(e))(f)
          }

          return d(c)(f)
        }
      }

      return d(b)(h)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1 extends $3, $3> = {
  //     h: ((p0: $3) => boolean),
  //     g: ((p0: $1) => $1),
  //   }

  //   export const $a = <$1 extends $3, $3>($: $A<$1, $3>) => (b: $1, c: $1) => {
  //     const d = (e: $1) => {
  //       return (f: ((p0: $1) => boolean)) => {
  //         if (f(e)) {
  //           return d($.g(e))(f);
  //         }
  //         return d(c)(f);
  //       }
  //     }
  //     return d(b)($.h);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 96 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c) => {
        return (d) => e(d)
        return c
      }
      return b(c)(d)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1 extends $5 & $4, $4, $5, $6, $7> = {
  //     c: ((p0: $5) => $6),
  //     e: ((p0: $4) => $7),
  //     d: $1,
  //   }

  //   export const $a = <$1 extends $5 & $4, $4, $5, $6, $7>($: $A<$1, $4, $5, $6, $7>) => () => {
  //     const b = <$2>(c: $2) => {
  //       return <$3 extends $4>(d: $3) => $.e(d);
  //       return c;
  //     }
  //     return b($.c)($.d);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 97 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c, d) => {
        return (e) => e(c)
        return (e) => e(d)
      }
      return b(c, d)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1, $2> = {
  //     c: $1,
  //     d: $2,
  //   }

  //   export const $a = <$1, $2>($: $A<$1, $2>) => () => {
  //     const b = <$3, $4>(c: $3, d: $4) => {
  //       return <$5>(e: ((p0: $3) => $5)) => e(c);
  //       return <$6>(e: ((p0: $4) => $6)) => e(d);
  //     }
  //     return b($.c, $.d);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 98 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c, d) => {
        return (e) => e(c)
        return (e) => e(d)
      }
      return b(c, d)(f)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1 extends $7, $2 extends $7, $7, $8> = {
  //     f: ((p0: $7) => $8),
  //     c: $1,
  //     d: $2,
  //   }

  //   export const $a = <$1 extends $7, $2 extends $7, $7, $8>($: $A<$1, $2, $7, $8>) => () => {
  //     const b = <$3, $4>(c: $3, d: $4) => {
  //       return <$5>(e: ((p0: $3) => $5)) => e(c);
  //       return <$6>(e: ((p0: $4) => $6)) => e(d);
  //     }
  //     return b($.c, $.d)($.f);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 99 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c, d) => {
        return (e) => e(c)
        return (e) => e(d)
      }
      return b(c, d)
      return b(e, f)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1, $2, $3, $4> = {
  //     c: $1,
  //     d: $2,
  //     e: $3,
  //     f: $4,
  //   }

  //   export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => () => {
  //     const b = <$5, $6>(c: $5, d: $6) => {
  //       return <$7>(e: ((p0: $5) => $7)) => e(c);
  //       return <$8>(e: ((p0: $6) => $8)) => e(d);
  //     }
  //     return b($.c, $.d);
  //     return b($.e, $.f);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 100 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c) => {
        return (e) => e(c)
      }
      return b(c)
      return b(d)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1, $2> = {
  //     c: $1,
  //     d: $2,
  //   }

  //   export const $a = <$1, $2>($: $A<$1, $2>) => () => {
  //     const b = <$3>(c: $3) => {
  //       return <$4>(e: ((p0: $3) => $4)) => e(c);
  //     }
  //     return b($.c);
  //     return b($.d);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 101 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c) => {
        return c
      }
      return b(c)(d)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1 extends $2, $2, $3> = {
  //     c: ((p0: $2) => $3),
  //     d: $1,
  //   }

  //   export const $a = <$1 extends $2, $2, $3>($: $A<$1, $2, $3>) => () => {
  //     const b = <$4>(c: $4) => {
  //       return c;
  //     }
  //     return b($.c)($.d);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 102 test', async () => {
  const sourceCode = `
    const a = (b, c, d) => {
      b(d)
      c(d)

      const e = () => {
        return b
        return c
      }

      e()(f)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$4> = {
  //     f: $4,
  //   }

  //   export const $a = <$4>($: $A<$4>) => <$1 extends $4, $2, $3>(b: ((p0: $4) => $2), c: ((p0: $4) => $3), d: $1) => {
  //     b(d);
  //     c(d);
  //     const e = () => {
  //       return b;
  //       return c;
  //     }
  //     e()($.f);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 103 test', async () => {
  const sourceCode = `
    const a = () => {
      f(g)
      const b = (c, d) => {
        return (e) => e(c)
        return (e) => e(d)
      }
      return b(c, d)(f)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1 extends $2, $2, $3, $4 extends $2, $5 extends $2> = {
  //     f: ((p0: $2) => $3),
  //     g: $1,
  //     c: $4,
  //     d: $5,
  //   }

  //   export const $a = <$1 extends $2, $2, $3, $4 extends $2, $5 extends $2>($: $A<$1, $2, $3, $4, $5>) => () => {
  //     $.f($.g);
  //     const b = <$6, $7>(c: $6, d: $7) => {
  //       return <$8>(e: ((p0: $6) => $8)) => e(c);
  //       return <$9>(e: ((p0: $7) => $9)) => e(d);
  //     }
  //     return b($.c, $.d)($.f);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 104 test', async () => {
  const sourceCode = `
    const a = () => {
      f(g)
      const b = (c, d) => {
        return (e) => e(c)
        return d
      }
      return b(c, d)(f)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1 extends $2, $2, $3 extends $10, $4 extends $2, $8, $9 extends $2, $10> = {
  //     d: ((p0: ((p0: $9) => $10)) => $8),
  //     f: ((p0: $2) => $3),
  //     g: $1,
  //     c: $4,
  //   }

  //   export const $a = <$1 extends $2, $2, $3 extends $10, $4 extends $2, $8, $9 extends $2, $10>($: $A<$1, $2, $3, $4, $8, $9, $10>) => () => {
  //     $.f($.g);
  //     const b = <$5, $6>(c: $5, d: $6) => {
  //       return <$7>(e: ((p0: $5) => $7)) => e(c);
  //       return d;
  //     }
  //     return b($.c, $.d)($.f);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 105 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d, e) => {
        if (b(d)) {
          return c(e, d)
        }
        return e
      }
      return c(b, c)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 106 test', async () => {
  const sourceCode = `
    const a = (b) => {
      if (b(b)) {
        return c
      }
      return d
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: $1,
      d: $2,
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3 extends ((p0: $3) => boolean)>(b: ((p0: ((p0: $3) => boolean)) => boolean)) => {
      if (b(b)) {
        return $.c;
      }
      return $.d;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 107 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
        const d = (e) => (f) => {
          if (f(b)) {
            return e((g) => c(g))
          }
          return b
        }
        return d(c)(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$2 extends $6, $5 extends ((p0: $5) => $6), $6, $7 extends ((p0: $7) => boolean)>(b: ((p0: ((p0: $7) => boolean)) => boolean), c: ((p0: ((p0: $5) => $6)) => $2)) => {
  //     const d = <$1, $3 extends ((p0: $5) => $6)>(e: ((p0: ((p0: $3) => $2)) => $1)) => <$4 extends ((p0: $7) => boolean)>(f: ((p0: ((p0: $4) => boolean)) => boolean)) => {
  //       if (f(b)) {
  //         return e((g: $3 | $5) => c(g));
  //       }
  //       return b;
  //     }
  //     return d(c)(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 108 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        if (d(b)) {
          return c((e) => e)
        }
        return (f) => f(d)
      }
      return c(b)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 109 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => {
        if (c(e)) {
          return () => d(b)
        }
        return (f) => b(f)
      }
      return d(c)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$4, $5 extends $4 & ((p0: $5) => boolean)>(b: ((p0: $4) => boolean), c: ((p0: ((p0: $5) => boolean)) => boolean)) => {
  //     const d = <$1 extends ((p0: $5) => boolean)>(e: $1) => {
  //       if (c(e)) {
  //         return () => d(b);
  //       }
  //       return <$3 extends $4>(f: $3) => b(f);
  //     }
  //     return d(c);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 110 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => {
        if (c(e)) {
          return () => d(b)
        }
        return (f) => b(f)
      }
      return d(c)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$4, $5 extends $4 & ((p0: $5) => boolean)>(b: ((p0: $4) => boolean), c: ((p0: ((p0: $5) => boolean)) => boolean)) => {
  //     const d = <$1 extends ((p0: $5) => boolean)>(e: $1) => {
  //       if (c(e)) {
  //         return () => d(b);
  //       }
  //       return <$3 extends $4>(f: $3) => b(f);
  //     }
  //     return d(c);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 111 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => {
        if (b(e)) {
          return d(c)
        }
        return (f) => f(e)
      }
      return d(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1 extends ((p0: $7) => boolean), $7 extends ((p0: $7) => boolean)>(b: ((p0: ((p0: $7) => boolean)) => boolean), c: $1) => {
  //     const d = <$2 extends ((p0: $7) => boolean)>(e: $2) => {
  //       if (b(e)) {
  //         return d(c);
  //       }
  //       return <$3>(f: ((p0: $2) => $3)) => f(e);
  //     }
  //     return d(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 112 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        return (e) => {
          if (e(d)) {
            return c(b)
          }
          return d
        }
      }
      return c(b)(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$3 extends ((p0: $3) => boolean)>(b: ((p0: ((p0: $3) => boolean)) => boolean)) => {
  //     const c = <$1>(d: $1) => {
  //       return (e: ((p0: $1) => boolean)) => {
  //         if (e(d)) {
  //           return c(b);
  //         }
  //         return d;
  //       }
  //     }
  //     return c(b)(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 113 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => {
        return (f) => {
          if (f(c)) {
            return d(b)
          }
          return e
        }
      }
      return d(c)(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1 extends $4, $4>(b: ((p0: $4) => boolean), c: $1) => {
  //     const d = <$2>(e: $2) => {
  //       return (f: ((p0: $1) => boolean)) => {
  //         if (f(c)) {
  //           return d(b);
  //         }
  //         return e;
  //       }
  //     }
  //     return d(c)(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 114 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        if (b(d)) {
          return () => c(d)
        }
        return b
      }
      return c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$3 extends ((p0: $3) => boolean)>(b: ((p0: ((p0: $3) => boolean)) => boolean)) => {
  //     const c = <$1 extends ((p0: $3) => boolean)>(d: $1) => {
  //       if (b(d)) {
  //         return () => c(d);
  //       }
  //       return b;
  //     }
  //     return c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 115 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => {
        if (c(e)) {
          return (f) => d(f)
        }
        return () => e
      }
      return d(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1 extends $3, $3>(b: $1, c: ((p0: $3) => boolean)) => {
  //     const d = <$2 extends $3>(e: $2) => {
  //       if (c(e)) {
  //         return <$4 extends $3>(f: $4) => d(f);
  //       }
  //       return () => e;
  //     }
  //     return d(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 116 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => (f) => {
        if (b(f)) {
          return e
        }
        return d(c)(b)
      }
      return d(c)(c)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1 extends ((p0: $4) => boolean), $4 extends ((p0: $4) => boolean)>(b: ((p0: ((p0: $4) => boolean)) => boolean), c: $1) => {
  //     const d = <$2>(e: $2) => <$3 extends ((p0: $4) => boolean)>(f: $3) => {
  //       if (b(f)) {
  //         return e;
  //       }
  //       return d(c)(b);
  //     }
  //     return d(c)(c);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 117 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        const e = (f) => {
          if (b(f)) {
            return d
          }
          return () => e(d)
        }
        return e(b)
      }
      return c(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$4 extends ((p0: $4) => boolean)>(b: ((p0: ((p0: $4) => boolean)) => boolean)) => {
  //     const c = <$1 extends ((p0: $4) => boolean)>(d: $1) => {
  //       const e = <$2 extends ((p0: $4) => boolean)>(f: $2) => {
  //         if (b(f)) {
  //           return d;
  //         }
  //         return () => e(d);
  //       }
  //       return e(b);
  //     }
  //     return c(b);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 118 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = () => {
        return (e) => {
          if (c(e)) {
            return b
          }
          return d()
        }
      }
      return d()(c)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1, $4 extends ((p0: $4) => boolean)>(b: $1, c: ((p0: ((p0: $4) => boolean)) => boolean)) => {
  //     const d = () => {
  //       return <$2 extends ((p0: $4) => boolean)>(e: $2) => {
  //         if (c(e)) {
  //           return b;
  //         }
  //         return d();
  //       }
  //     }
  //     return d()(c);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 119 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        if (d(b)) {
          return () => c(b)
        }
        return d
      }
      return c(() => b)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 120 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => {
        return (f) => {
          if (b(e)) {
            return f
          }
          return d(f)(c)
        }
      }
      return d(c)(b)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export const $a = <$1, $4 extends ((p0: $4) => boolean)>(b: $1, c: ((p0: ((p0: $4) => boolean)) => boolean)) => {
  //     const d = () => {
  //       return <$2 extends ((p0: $4) => boolean)>(e: $2) => {
  //         if (c(e)) {
  //           return b;
  //         }
  //         return d();
  //       }
  //     }
  //     return d()(c);
  //   }
  // `)

  // assertEquals(compileSourceCode(sourceCode), expectedOutput)
  // assertEquals(await isValidTypescriptCode(expectedOutput), true)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 121 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => {
        const f = (g) => {
          if (e(g)) {
            return d(c)(f)
          }
          return () => g(e)
        }
        return f
      }
      return d(b)(b)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 122 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = () => {}

      if (b()) {
        return c
      }

      return c
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 123 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = (g) => g(e)
      const e = (g) => g(d)

      return d(e)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 124 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)

      const d = (e) => {
        b(e)
      }

      d(c)
    }
  `

  // const expectedOutput = prepareExpectedOutput(`
  //   export type $A<$1> = {
  //     c: $1,
  //   }

  //   export const $a = <$1>($: $A<$1>) => <$2>(b: ((p0: $1) => $2)) => {
  //     b($.c);
  //     const d = <$3 extends $1>(e: $3) => {
  //       b(e);
  //     }
  //     d($.c);
  //   }
  // `)

  // const compiledSourceCode = compileSourceCode(sourceCode) as string

  // assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  // assertEquals(compiledSourceCode, expectedOutput)

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 125 test', async () => {
  const sourceCode = `
    const a = (b) => {
      while (c(b)) {
        d(b)
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      c: ((p0: $1) => boolean),
      d: ((p0: $2) => $3),
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4 extends $1 & $2>(b: $4) => {
      while ($.c(b)) {
        $.d(b);
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 126 test', async () => {
  const sourceCode = `
    const a = (b) => {
      do {
        c(b)
      } while (d(b))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => boolean),
      c: ((p0: $2) => $3),
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4 extends $1 & $2>(b: $4) => {
      do {
        $.c(b);
      } while ($.d(b));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 127 test ', async () => {
  const sourceCode = `
    const a = (b) => {
      while (c(b)) {
        d(b)
        e(b)
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: ((p0: $1) => boolean),
      d: ((p0: $2) => $3),
      e: ((p0: $4) => $5),
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => <$6 extends $1 & $2 & $4>(b: $6) => {
      while ($.c(b)) {
        $.d(b);
        $.e(b);
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 128 test ', async () => {
  const sourceCode = `
    const a = (b) => {
      while (c(b)) {
        while (d(b)) {
          e(b)
        }
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: ((p0: $1) => boolean),
      d: ((p0: $2) => boolean),
      e: ((p0: $3) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5 extends $1 & $2 & $3>(b: $5) => {
      while ($.c(b)) {
        while ($.d(b)) {
          $.e(b);
        }
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 129 test ', async () => {
  const sourceCode = `
    const a = (b) => {
      while (c(b)) {
        const x = d(b)
        e(x)
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3 extends $4, $4, $5> = {
      c: ((p0: $1) => boolean),
      d: ((p0: $2) => $3),
      e: ((p0: $4) => $5),
    }

    export const $a = <$1, $2, $3 extends $4, $4, $5>($: $A<$1, $2, $3, $4, $5>) => <$6 extends $1 & $2>(b: $6) => {
      while ($.c(b)) {
        const x = $.d(b);
        $.e(x);
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 130 test ', async () => {
  const sourceCode = `
    const a = () => {
      for (const b = c(); d(b); e(b)) {
        f(b)
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2 & $3 & $5, $2, $3, $4, $5, $6> = {
      c: (() => $1),
      d: ((p0: $2) => boolean),
      e: ((p0: $3) => $4),
      f: ((p0: $5) => $6),
    }

    export const $a = <$1 extends $2 & $3 & $5, $2, $3, $4, $5, $6>($: $A<$1, $2, $3, $4, $5, $6>) => () => {
      for (const b = $.c(); $.d(b); $.e(b)) {
        $.f(b);
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 131 test ', async () => {
  const sourceCode = `
    const a = () => {
      for (;;) {
        b()
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      b: (() => $1),
    }

    export const $a = <$1>($: $A<$1>) => () => {
      for (;;) {
        $.b();
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 132 test ', async () => {
  const sourceCode = `
    const a = () => {
      for (; c();) {
        b()
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      c: (() => boolean),
      b: (() => $1),
    }

    export const $a = <$1>($: $A<$1>) => () => {
      for (; $.c();) {
        $.b();
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 133 test ', async () => {
  const sourceCode = `
    const a = () => {
      let b = c

      b = d
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: $1,
      d: $2,
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => () => {
      let b: $1 | $2 = $.c;
      b = $.d;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 134 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c) => {
        return (d) => b(d)
        return c
      }
      return b(c)(d)(b)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 135 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = (e) => {
        return e(d)
        return e
      }

      d(d(g))
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 136 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = (e) => {
        return e(r)
        return e
      }

      const r = (e) => {
        return e(d)
        return e
      }

      d(g)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 137 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = (e) => {
        return e(r)
        return e
      }

      const r = (e) => {
        return e(d)
        return e
      }

      d(r(g))
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 138 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = (e) => {
        return e(r)
        return e
      }

      const r = (e) => {
        return e(d)
        return e
      }

      d(r(d(g)))
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 139 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = (e) => {
        return e(r)
        return e
      }

      const r = (e) => {
        return e(d)
        return e
      }

      d(r(r(g)))
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 140 test', async () => {
  const sourceCode = `
    const a = () => {
      const d = (e) => (f) => d(e)(f)

      d(d(g))(d(g))
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 141 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = c

      b = d
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Non let assignments')
})

Deno.test('Case 142 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c

      {
        const b = d

        b = e
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Non let assignments')
})

Deno.test('Case 143 test', async () => {
  const sourceCode = `
    const a = () => {
      const c = () => f
      const f = () => r

      c()()
      b(c())
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 144 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (c) => {
        c(e)
        d(c)
      }

      d(b)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Void to something assignability error')
})

Deno.test('Case 145 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = () => {
        return c
        return b()()
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 146 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = () => c()
      const c = () => b()()
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 147 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = (f) => {
        f(c)
      }

      const c = (f) => {
        f(b)
      }

      c(b)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 148 test', async () => {
  const sourceCode = `
    const a = (b, c, d) => {
      const e = (f) => { d(f); return f }

      return e(e(b)(e(c)))
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 149 test', async () => {
  const sourceCode = `
    const a = (b, c, d) => {
      const e = (f) => { f(d); return f }

      return e(e(b)(e(c)))
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 150 test', async () => {
  const sourceCode = `
    const a = () => {
      const b1 = (c1, c2) => {
        const d = (e) => {
          return e(r)
          return e
          return c1
        }

        const r = (e) => {
          return e(d)
          return e
          return c2
        }

        return r
      }

      return (e) => {
        return e(b1)
        return e
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow is passed to higher depth function')
})

Deno.test('Case 151 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      b = d
      b()
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Let variable call')
})

Deno.test('Case 152 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      b = d
      const e = b
      e()
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Let variable call')
})


Deno.test('Case 153 test', async () => {
  const sourceCode = `
  const a = () => {
      let b = c

      b = d

      const e = (f) => {
        b = f

        return f
      }

      return e
    }
`

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: $1,
      d: $2,
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => () => {
      let b: $1 | $2 = $.c;
      b = $.d;
      const e = <$3 extends $1 | $2>(f: $3) => {
        b = f;
        return f;
      }
      return e;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 154 test', async () => {
  const sourceCode = `
    const mapArray = (array, func) => {
      const result = emptyArray()
      const end = length(array)

      for (let i = start; !reached(i, end); i = next(i)) {
        push(result, func(getByIndex(array, i)))
      }

      return result
    }
`

  const expectedOutput = prepareExpectedOutput(`
    export type $MapArray<$1 extends $9, $2, $3 extends $6, $4 extends $5 & $7 & $13, $5, $6, $7, $8 extends $5 & $7 & $13, $9, $10, $11, $12, $13, $14> = {
      emptyArray: (() => $1),
      length: ((p0: $2) => $3),
      start: $4,
      reached: ((p0: $5, p1: $6) => boolean),
      next: ((p0: $7) => $8),
      push: ((p0: $9, p1: $10) => $11),
      getByIndex: ((p0: $12, p1: $13) => $14),
    }

    export const $mapArray = <$1 extends $9, $2, $3 extends $6, $4 extends $5 & $7 & $13, $5, $6, $7, $8 extends $5 & $7 & $13, $9, $10, $11, $12, $13, $14>($: $MapArray<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14>) => <$15 extends $2 & $12, $16 extends $10>(array: $15, func: ((p0: $14) => $16)) => {
      const result = $.emptyArray();
      const end = $.length(array);
      for (let i: $4 | $8 = $.start; !$.reached(i, end); i = $.next(i)) {
        $.push(result, func($.getByIndex(array, i)));
      }
      return result;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 155 test ', async () => {
  const sourceCode = `
    const a = (d) => {
      const b = () => {
        if (c) {}

        return c
      }

      d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A = {
      c: boolean,
    }

    export const $a = ($: $A) => <$1>(d: ((p0: (() => boolean)) => $1)) => {
      const b = () => {
        if ($.c) { }
        return $.c;
      }
      d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 156 test', async () => {
  const sourceCode = `
    const a = () => {
      const b = () => {}
      let c = d
      const e = b
      c = e
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow to let assignment')
})

Deno.test('Case 157 test', async () => {
  const sourceCode = `
    const a = async () => {
      b(await c())
      b(c())
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      b: ((p0: Promise<$1> | $1) => $2),
      c: (() => Promise<$1>),
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => async () => {
      $.b((await $.c()));
      $.b($.c());
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 158 test', async () => {
  const sourceCode = `
    const a = () => {
      await b
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Non async arrow awaits')
})

Deno.test('Case 159 test', async () => {
  const sourceCode = `
    const a = async () => {
      const b = () => {}
      const c = b
      await c
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Awaiting arrow expression')
})

Deno.test('Case 160 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(b)(b)(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1 extends ((p0: $1) => ((p0: $2) => ((p0: $3) => $4))), $2 extends ((p0: $5) => ((p0: $6) => ((p0: $7) => $8))), $3 extends ((p0: $9) => ((p0: $10) => ((p0: $11) => $12))), $4, $5 extends ((p0: $1) => ((p0: $2) => ((p0: $3) => $4))), $6 extends ((p0: $5) => ((p0: $6) => ((p0: $7) => $8))), $7 extends ((p0: $9) => ((p0: $10) => ((p0: $11) => $12))), $8, $9 extends ((p0: $1) => ((p0: $2) => ((p0: $3) => $4))), $10 extends ((p0: $5) => ((p0: $6) => ((p0: $7) => $8))), $11 extends ((p0: $9) => ((p0: $10) => ((p0: $11) => $12))), $12, $13 extends $4 & $8 & $12>(b: ((p0: ((p0: $1) => ((p0: $2) => ((p0: $3) => $4)))) => ((p0: ((p0: $5) => ((p0: $6) => ((p0: $7) => $8)))) => ((p0: ((p0: $9) => ((p0: $10) => ((p0: $11) => $12)))) => $13)))) => {
      b(b)(b)(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 161 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(b(b(b)))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1 extends ((p0: $1) => $2), $2, $3 extends ((p0: $1) => $2) & $2>(b: ((p0: ((p0: $1) => $2)) => $3)) => {
      b(b(b(b)));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 162 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(d)
      d(c)
      c(c)
      d(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends ((p0: $4) => $5) & ((p0: $1) => $2), $2, $3 extends $2 & $5, $4 extends ((p0: $1) => $2) & ((p0: $4) => $5), $5, $6 extends $2 & $5> = {
      c: ((p0: ((p0: $1) => $2)) => $3),
      d: ((p0: ((p0: $4) => $5)) => $6),
    }

    export const $a = <$1 extends ((p0: $4) => $5) & ((p0: $1) => $2), $2, $3 extends $2 & $5, $4 extends ((p0: $1) => $2) & ((p0: $4) => $5), $5, $6 extends $2 & $5>($: $A<$1, $2, $3, $4, $5, $6>) => <$7>(b: $7) => {
      $.c($.d);
      $.d($.c);
      $.c($.c);
      $.d($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 163 test', async () => {
  const sourceCode = `
    const a = () => {
      c(c(c))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends ((p0: $1) => $2), $2, $3 extends ((p0: $1) => $2) & $2> = {
      c: ((p0: ((p0: $1) => $2)) => $3),
    }

    export const $a = <$1 extends ((p0: $1) => $2), $2, $3 extends ((p0: $1) => $2) & $2>($: $A<$1, $2, $3>) => () => {
      $.c($.c($.c));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 164 test', async () => {
  const sourceCode = `
    const a = () => {
      d(c)
      e(d)
      c(e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends ((p0: $4) => $5), $2, $3 extends $8, $4 extends ((p0: $7) => $8), $5, $6 extends $2, $7 extends ((p0: $1) => $2), $8, $9 extends $5> = {
      d: ((p0: ((p0: $1) => $2)) => $3),
      c: ((p0: ((p0: $4) => $5)) => $6),
      e: ((p0: ((p0: $7) => $8)) => $9),
    }

    export const $a = <$1 extends ((p0: $4) => $5), $2, $3 extends $8, $4 extends ((p0: $7) => $8), $5, $6 extends $2, $7 extends ((p0: $1) => $2), $8, $9 extends $5>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9>) => () => {
      $.d($.c);
      $.e($.d);
      $.c($.e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 165 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = d(b)
      const e = f(c)
      const g = h(e)
      const i = j(g)
      k(i)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $3, $3, $4 extends $5, $5, $6 extends $7, $7, $8 extends $9, $9, $10> = {
      d: ((p0: $1) => $2),
      f: ((p0: $3) => $4),
      h: ((p0: $5) => $6),
      j: ((p0: $7) => $8),
      k: ((p0: $9) => $10),
    }

    export const $a = <$1, $2 extends $3, $3, $4 extends $5, $5, $6 extends $7, $7, $8 extends $9, $9, $10>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10>) => <$11 extends $1>(b: $11) => {
      const c = $.d(b);
      const e = $.f(c);
      const g = $.h(e);
      const i = $.j(g);
      $.k(i);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 166 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = d(b)
      const e = f(b)
      g(c, e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $5, $3, $4 extends $6, $5, $6, $7> = {
      d: ((p0: $1) => $2),
      f: ((p0: $3) => $4),
      g: ((p0: $5, p1: $6) => $7),
    }

    export const $a = <$1, $2 extends $5, $3, $4 extends $6, $5, $6, $7>($: $A<$1, $2, $3, $4, $5, $6, $7>) => <$8 extends $1 & $3>(b: $8) => {
      const c = $.d(b);
      const e = $.f(b);
      $.g(c, e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 167 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = d(b)
      const e = f(b)
      g(c, e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $5, $3, $4 extends $6, $5, $6, $7> = {
      d: ((p0: $1) => $2),
      f: ((p0: $3) => $4),
      g: ((p0: $5, p1: $6) => $7),
    }

    export const $a = <$1, $2 extends $5, $3, $4 extends $6, $5, $6, $7>($: $A<$1, $2, $3, $4, $5, $6, $7>) => <$8 extends $1 & $3>(b: $8) => {
      const c = $.d(b);
      const e = $.f(b);
      $.g(c, e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 168 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = d(b)
      const e = d(b)
      f(c, e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $3 & $4, $3, $4, $5> = {
      d: ((p0: $1) => $2),
      f: ((p0: $3, p1: $4) => $5),
    }

    export const $a = <$1, $2 extends $3 & $4, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => <$6 extends $1>(b: $6) => {
      const c = $.d(b);
      const e = $.d(b);
      $.f(c, e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 169 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      d(c(b))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $3, $3, $4> = {
      c: ((p0: $1) => $2),
      d: ((p0: $3) => $4),
    }

    export const $a = <$1, $2 extends $3, $3, $4>($: $A<$1, $2, $3, $4>) => <$5 extends $1>(b: $5) => {
      $.c(b);
      $.d($.c(b));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 170 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)
      d(b(e))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: $1,
      d: ((p0: $2) => $3),
      e: $4,
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5 extends $2>(b: ((p0: $1 | $4) => $5)) => {
      b($.c);
      $.d(b($.e));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 171 test', async () => {
  const sourceCode = `
    const a = async (b) => {
      const c = await b()
      const d = await f(c)
      return d
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      f: ((p0: $1) => Promise<$2>),
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => async <$3 extends $1>(b: (() => Promise<$3>)) => {
      const c = (await b());
      const d = (await $.f(c));
      return d;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 172 test', async () => {
  const sourceCode = `
    const a = async (b) => {
      const c = await b()
      d(c)
      e(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      d: ((p0: $1) => $2),
      e: ((p0: $3) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => async <$5 extends $1 & $3>(b: (() => Promise<$5>)) => {
      const c = (await b());
      $.d(c);
      $.e(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 173 test', async () => {
  const sourceCode = `
    const a = async (b) => {
      if (await c(b)) {
        return d
      }
      return e
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      c: ((p0: $1) => Promise<boolean>),
      d: $2,
      e: $3,
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => async <$4 extends $1>(b: $4) => {
      if ((await $.c(b))) {
        return $.d;
      }
      return $.e;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 174 test', async () => {
  const sourceCode = `
    const a = async (b) => {
      c(b())
      c(await b())
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: ((p0: Promise<$1> | $1) => $2),
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => async (b: (() => Promise<$1>)) => {
      $.c(b());
      $.c((await b()));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 175 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      d(b)
      e(b)
      f(b)
      g(b)
      h(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12> = {
      c: ((p0: $1) => $2),
      d: ((p0: $3) => $4),
      e: ((p0: $5) => $6),
      f: ((p0: $7) => $8),
      g: ((p0: $9) => $10),
      h: ((p0: $11) => $12),
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12>($: $A<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12>) => <$13 extends $1 & $3 & $5 & $7 & $9 & $11>(b: $13) => {
      $.c(b);
      $.d(b);
      $.e(b);
      $.f(b);
      $.g(b);
      $.h(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 176 test', async () => {
  const sourceCode = `
    const a = (b, c, d, e) => (f) => {
      f(b)
      f(c)
      f(d)
      f(e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2, $3, $4>(b: $1, c: $2, d: $3, e: $4) => <$5>(f: ((p0: $1 | $2 | $3 | $4) => $5)) => {
      f(b);
      f(c);
      f(d);
      f(e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 177 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      while (d(b)) {
        b = e(b)
      }
      return b
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2 & $3, $2, $3, $4 extends $2 & $3> = {
      c: $1,
      d: ((p0: $2) => boolean),
      e: ((p0: $3) => $4),
    }

    export const $a = <$1 extends $2 & $3, $2, $3, $4 extends $2 & $3>($: $A<$1, $2, $3, $4>) => () => {
      let b: $1 | $4 = $.c;
      while ($.d(b)) {
        b = $.e(b);
      }
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 178 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      if (d(b)) {
        b = e
      }
      b = f
      return b
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2, $2, $3 extends $2, $4 extends $2> = {
      c: $1,
      d: ((p0: $2) => boolean),
      e: $3,
      f: $4,
    }

    export const $a = <$1 extends $2, $2, $3 extends $2, $4 extends $2>($: $A<$1, $2, $3, $4>) => () => {
      let b: $1 | $3 | $4 = $.c;
      if ($.d(b)) {
        b = $.e;
      }
      b = $.f;
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 179 test', async () => {
  const sourceCode = `
    const a = (b) => {}
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: $1) => { }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 180 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      return b
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: ((p0: $1) => $2),
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3 extends $1>(b: $3) => {
      $.c(b);
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 181 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      c(b)(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4 extends $2> = {
      c: ((p0: $1) => ((p0: $2) => $3)),
      d: $4,
    }

    export const $a = <$1, $2, $3, $4 extends $2>($: $A<$1, $2, $3, $4>) => <$5 extends $1>(b: $5) => {
      $.c(b);
      $.c(b)($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})


Deno.test('Case 182 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)
      c(b)
      b(b(c))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: ((p0: ((p0: ((p0: $1) => $2)) => $3)) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5 extends ((p0: ((p0: $1) => $2)) => $3) & $1, $6 extends ((p0: $5) => $4 | $2) & $3>(b: ((p0: ((p0: $5) => $4 | $2)) => $6)) => {
      b($.c);
      $.c(b);
      b(b($.c));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 183 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)
      c(b)
      b(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: ((p0: ((p0: ((p0: $1) => $2)) => $3)) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5 extends ((p0: ((p0: $1) => $2)) => $3) & $1, $6 extends $3>(b: ((p0: ((p0: $5) => $4 | $2)) => $6)) => {
      b($.c);
      $.c(b);
      b($.c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 184 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      c(b)
      c(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: ((p0: $1) => $2),
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3 extends $1>(b: $3) => {
      $.c(b);
      $.c(b);
      $.c(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 185 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      b(c)
      c(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1 extends ((p0: $4) => $5), $2, $3 extends $5, $4 extends ((p0: $1) => $2), $5, $6 extends $2>(b: ((p0: ((p0: $1) => $2)) => $3), c: ((p0: ((p0: $4) => $5)) => $6)) => {
      b(c);
      c(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 186 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = d(b)
      const e = d(c)
      d(e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $1> = {
      d: ((p0: $1) => $2),
    }

    export const $a = <$1, $2 extends $1>($: $A<$1, $2>) => <$3 extends $1>(b: $3) => {
      const c = $.d(b);
      const e = $.d(c);
      $.d(e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 187 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = d(b)
      const e = f(c)
      d(e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2 extends $3, $3, $4 extends $1> = {
      d: ((p0: $1) => $2),
      f: ((p0: $3) => $4),
    }

    export const $a = <$1, $2 extends $3, $3, $4 extends $1>($: $A<$1, $2, $3, $4>) => <$5 extends $1>(b: $5) => {
      const c = $.d(b);
      const e = $.f(c);
      $.d(e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 188 test', async () => {
  const sourceCode = `
    const a = async (b) => {
      const c = b()
      const d = await c
      c(d)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow to Promise equality')
})

Deno.test('Case 189 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      b = d(b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2, $2, $3 extends $2> = {
      c: $1,
      d: ((p0: $2) => $3),
    }

    export const $a = <$1 extends $2, $2, $3 extends $2>($: $A<$1, $2, $3>) => () => {
      let b: $1 | $3 = $.c;
      b = $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 190 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      d(b, b)
      e(c)
      e(d)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow cardinality error')
})

Deno.test('Case 191 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      b(c)
      d(c)
      c(e)
      c(f)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      d: ((p0: ((p0: $1) => $2)) => $3),
      e: $4,
      f: $5,
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => <$6 extends $4 | $5 | $1, $7, $8>(b: ((p0: ((p0: $6) => $7)) => $8)) => <$9 extends $7 & $2>(c: ((p0: $4 | $5 | $1) => $9)) => {
      b(c);
      $.d(c);
      c($.e);
      c($.f);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 192 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => (d) => {
      b(d)
      c(b)
      d(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2, $3, $4>(b: ((p0: ((p0: ((p0: $1) => $2)) => $3)) => $4)) => <$5 extends ((p0: ((p0: $1) => $2)) => $3), $6 extends $2>(c: ((p0: ((p0: $5) => $4)) => $6)) => <$7 extends ((p0: $5) => $4) & $1, $8 extends $3>(d: ((p0: ((p0: $7) => $2)) => $8)) => {
      b(d);
      c(b);
      d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 193 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      b(c)
      c(b)
      d(b)
      d(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      d: ((p0: ((p0: ((p0: $1) => $2)) => $3)) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5 extends ((p0: $7) => $2) & $1, $6 extends $2 & $3, $7 extends ((p0: $5) => $2) & $1, $8 extends $2 & $3>(b: ((p0: ((p0: $5) => $2)) => $6), c: ((p0: ((p0: $7) => $2)) => $8)) => {
      b(c);
      c(b);
      $.d(b);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 194 test', async () => {
  const sourceCode = `
    const a = async (b) => {
      const c = await b()
      const d = await c()
      b(d)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow cardinality error')
})

Deno.test('Case 195 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      b(c)
      c(b)
      d(b)
      d(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      d: ((p0: ((p0: ((p0: $1) => $2)) => $3)) => $4),
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5 extends ((p0: $7) => $2) & $1, $6 extends $2 & $3, $7 extends ((p0: $5) => $2) & $1, $8 extends $2 & $3>(b: ((p0: ((p0: $5) => $2)) => $6), c: ((p0: ((p0: $7) => $2)) => $8)) => {
      b(c);
      c(b);
      $.d(b);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

// const a = (b) => {
//   b(async (c) => await c)
//   b(b(async (c) => { await c; return c }))
// }

    // const a = (b) => {
    //   const d = (r) => {
    //     r(e)
    //   }

    //   e(d)
    // }
