import { isValidTypescriptCode } from './typescript-type-check.ts'
import { assertEquals, assertThrows } from 'jsr:@std/assert'
import { compileSourceCode } from './compiler.ts'

// SECTION Library

const prepareExpectedOutput = (string: string) => string.split('\n').map(line => line.slice(4)).join('\n').trim()

// Вывод принимает все корректные вызовы и отвергает некорректные (помечены `@ts-expect-error`): иначе вывод стал менее или более общим
const assertAcceptsCallers = async (compiledSourceCode: string, callers: string) => {
  assertEquals(await isValidTypescriptCode(`${compiledSourceCode}\n\n${prepareExpectedOutput(callers)}`), true)
}

// SECTION Tests

Deno.test('Case 1 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
    }
  `

  // Don't touch, fully verified to be valid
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

  await assertAcceptsCallers(compiledSourceCode, `
    // $1 is inferred from the parameter of c: b only has to be accepted by c
    $a({ c: (x: number) => 0 })(1 as number)
    $a({ c: (x: number) => 0 })(1)
    $a({ c: (x: number | string) => 0 })('x' as string)
    $a({ c: (x: (n: number) => string) => 0 })((n: number) => 'a')
    $a({ c: (x: {}) => 0 })(1 as number)
    $a({ c: (x: unknown) => 0 })(null)
    $a({ c: (x?: number) => 0 })(undefined)

    // the result of c is unused
    $a({ c: (x: number) => 'a' as string })(1 as number)
    $a({ c: (x: number) => {} })(1 as number)
    $a({ c: (x: number): never => { throw new Error() } })(1 as number)
    $a({ c: ((x: number) => 0) as { (p0: number): unknown } })(1 as number)

    // structural variants of c's parameter
    $a({ c: (...x: Array<unknown>) => 0 })(1 as number)
    $a({ c: (x: [number, string]) => 0 })([1, 'x'] as [number, string])
    $a({ c: (x: readonly [number, string]) => 0 })([1, 'x'] as const)
    $a({ c: (x: Array<number>) => 0 })([] as Array<number>)
    $a({ c: (x: number & {}) => 0 })(1 as number)
    $a({ c: (x: object) => 0 })((y: number) => 0)
    $a({ c: (x: Function) => 0 })((y: number) => 0)
    $a({ c: (x: number | ((y: number) => string)) => 0 })((y: number) => 'a')

    // unions of functions: b must be accepted by every member
    $a({ c: ((x: unknown) => 0) as ((x: number | string) => unknown) | ((x: number) => unknown) })(1 as number)
    $a({ c: ((x: unknown) => 0) as ((x: number) => unknown) | ((x: 1) => unknown) })(1)
    $a({ c: ((x: unknown) => 0) as ((x: unknown) => unknown) | ((x: number) => unknown) })(1 as number)

    // @ts-expect-error b must be accepted by c
    $a({ c: (x: number) => 0 })('x' as string)
    // @ts-expect-error b must be accepted by c
    $a({ c: (x: 1) => 0 })(1 as number)
    // @ts-expect-error b must be accepted by c
    $a({ c: (x: object) => 0 })(1 as number)
    // @ts-expect-error b must be accepted by c
    $a({ c: (x: number) => 0 })(undefined)
    // @ts-expect-error b must be accepted by c
    $a({ c: (x?: number) => 0 })('x' as string)
    // @ts-expect-error b must be accepted by c
    $a({ c: (x: never) => 0 })(1 as number)
    // @ts-expect-error b must be accepted by c
    $a({ c: (x: number | ((y: number) => string)) => 0 })((y: string) => 'a')

    // @ts-expect-error c's parameter must admit b structurally
    $a({ c: (x: readonly [number, string]) => 0 })([1, 2] as const)
    // @ts-expect-error c's parameter must admit b structurally
    $a({ c: (x: Array<number>) => 0 })([] as ReadonlyArray<number>)
    // @ts-expect-error c's parameter must admit b structurally
    $a({ c: (x: [number, string]) => 0 })([1, 2] as [number, number])
    // @ts-expect-error c's parameter must admit b structurally
    $a({ c: (x: number, y: number) => 0 })(1 as number)

    // @ts-expect-error a union of functions does not admit a single b
    $a({ c: ((x: unknown) => 0) as ((x: number) => unknown) | ((x: string) => unknown) })(1 as number)
    // @ts-expect-error a union of functions does not admit a single b
    $a({ c: ((x: unknown) => 0) as ((x: number | string) => unknown) | ((x: number) => unknown) | ((x: 1) => unknown) })(1 as number)
  `)
})

Deno.test('Case 2 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      d(b)
    }
  `

  // Don't touch, fully verified to be valid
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

  await assertAcceptsCallers(compiledSourceCode, `
    // $1 comes from c and $2 from d: b must be accepted by both
    $a({ c: (x: unknown) => 0, d: (x: unknown) => 0 })(1 as number)
    $a({ c: (x: number) => 0, d: (x: number) => 0 })(1 as number)
    $a({ c: (x: number | string) => 0, d: (x: string) => 0 })('x' as string)
    $a({ c: (x: number | string) => 0, d: (x: 1 | 2) => 0 })(1)
    $a({ c: (x: { p: number }) => 0, d: (x: { q: string }) => 0 })({ p: 1, q: 'x' } as { p: 1, q: 'x' })
    $a({ c: (x: (n: number) => string) => 0, d: (x: (n: number) => 'a') => 0 })((n: number) => 'a' as 'a')
    $a({ c: (x?: number) => 0, d: (x?: unknown) => 0 })(undefined)
    $a({ c: (x: Array<number>) => 0, d: (x: ReadonlyArray<number>) => 0 })([] as Array<number>)
    $a({ c: (x: {}) => 0, d: (x: object) => 0 })((y: number) => 0)

    // @ts-expect-error b must be accepted by both c and d
    $a({ c: (x: number | string) => 0, d: (x: number) => 0 })('x' as string)
    // @ts-expect-error b must be accepted by both c and d
    $a({ c: (x: number) => 0, d: (x: string) => 0 })(1 as number)
    // @ts-expect-error b must be accepted by both c and d
    $a({ c: (x: number) => 0, d: (x: never) => 0 })(1 as number)
    // @ts-expect-error b must be accepted by both c and d
    $a({ c: (x: {}) => 0, d: (x: object) => 0 })(1 as number)
    // @ts-expect-error b must be accepted by both c and d
    $a({ c: (x: number) => 0, d: (x: 1) => 0 })(1 as number)
    // @ts-expect-error b must be accepted by both c and d
    $a({ c: (x: 1) => 0, d: (x: number) => 0 })(1 as number)
    // @ts-expect-error b must be accepted by both c and d
    $a({ c: (x: Array<number>) => 0, d: (x: ReadonlyArray<number>) => 0 })([] as ReadonlyArray<number>)
    // @ts-expect-error b must be accepted by both c and d
    $a({ c: (x: [number, string]) => 0, d: (x: [string, number]) => 0 })(['x', 1] as [string, number])
  `)
})

Deno.test('Case 3 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      d(c, b)
    }
  `

  // Don't touch, verified to be valid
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: ((p0: $1) => NoInfer<$2>)
      d: ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1) => {
      $.d($.c(b));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    // $2 is inferred from the parameter of d; the result of c is only checked against it
    $a({ c: (x: number) => 1, d: (y: number | string) => 0 })(1)
    $a({ c: (x: number) => 1 as 1, d: (y: 1) => 0 })(1)
    // @ts-expect-error d does not accept everything c can return
    $a({ c: (x: number) => 1 as number | string, d: (y: number) => 0 })(1)
    // @ts-expect-error the result of c is unrelated to the parameter of d
    $a({ c: (x: number) => 'x', d: (y: number) => 0 })(1)
    // @ts-expect-error b must be accepted by c
    $a({ c: (x: number) => 1, d: (y: number) => 0 })('x')
  `)
})

Deno.test('Case 5 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const d = c(b)

      e(d)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: ((p0: $1) => NoInfer<$2>)
      e: ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1) => {
      const d = $.c(b);
      $.e(d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    // $2 is inferred from the parameter of d; the result of c is only checked against it
    $a({ c: (x: number) => 1, e: (y: number | string) => 0 })(1)
    $a({ c: (x: number) => 1 as 1, e: (y: 1) => 0 })(1)
    // @ts-expect-error d does not accept everything c can return
    $a({ c: (x: number) => 1 as number | string, e: (y: number) => 0 })(1)
    // @ts-expect-error the result of c is unrelated to the parameter of d
    $a({ c: (x: number) => 'x', e: (y: number) => 0 })(1)
    // @ts-expect-error b must be accepted by c
    $a({ c: (x: number) => 1, e: (y: number) => 0 })('x')
  `)
})

Deno.test('Case 6 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      d(b)
      d(c)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: ((p0: $1) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => (b: $1, c: $1) => {
      $.d(b);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ d: (x: number | string) => 1 })(1, 'x')
    // @ts-expect-error d must accept both arguments
    $a({ d: (x: number) => 1 })(1, 'x')
  `)
})

Deno.test('Case 7 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      d(b)(c)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1) => ((p0: $2) => unknown))
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1, c: $2) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: NoInfer<$1> & ((p0: $2) => unknown)
      d: ((p0: $1) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $2) => {
      $.c(b);
      $.d($.c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `

    const ca = (x: number) => 'a' as 'a'

    $a({ c: ca, d: (g: (x: number) => string) => 1 })(1)
    // @ts-expect-error c must be assignable to the parameter of d
    $a({ c: ca, d: (g: (x: number) => 'b') => 1 })(1)
    // @ts-expect-error c must be callable
    $a({ c: 1, d: (g: number) => 1 })(1)
  `)
})

Deno.test('Case 9 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(c)
      c(b)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: NoInfer<$1> & ((p0: $2) => unknown)
      d: ((p0: $1) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $2) => {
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

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow cardinality error')
})

Deno.test('Case 11 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      d(d(b, c), c)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1, p1: $2) => NoInfer<$1>)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1, c: $2) => {
      $.d($.d(b, c), c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ d: (x: number | string, y: string) => 1 })(1, 'x')
    // @ts-expect-error result of d must be assignable to its first parameter
    $a({ d: (x: number, y: string) => 'x' })(1, 'x')
    // the result of d does not have to equal its parameter
    $a({ d: (x: number | string, y: string) => 1 })('x', 'y')
    $a({ d: (x: number | string, y: string) => 'x' })(1, 'y')
  `)
})

Deno.test('Case 12 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(c, b)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: NoInfer<$1> & ((p0: $1, p1: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $2) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: NoInfer<$1> & ((p0: $2) => unknown)
      d: ((p0: $1) => unknown)
      e: NoInfer<$1>
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $2) => {
      $.c(b);
      $.d($.c);
      $.d($.e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const f = (x: unknown) => 1

    $a({ c: f, d: (x: (y: unknown) => number) => 1, e: f })(1)
    // @ts-expect-error e must be assignable to the parameter of d
    $a({ c: f, d: (x: (y: unknown) => number) => 1, e: 'x' })(1)

    const ca = (x: number) => 'a' as 'a'
    const cb = (x: number) => 'b' as 'b'
    const cw = (x: number) => 'w' as string
    const takes = (g: (x: number) => string) => 1

    // c and e are only checked against the parameter of d: unrelated, wider or narrower than each other
    $a({ c: ca, d: takes, e: cb })(1)
    $a({ c: ca, d: takes, e: cw })(1)
    $a({ c: cw, d: takes, e: ca })(1)
    $a({ c: ca, d: (g: ((x: number) => 'a') | ((x: number) => 'b')) => 1, e: cb })(1)
    // @ts-expect-error d must accept both c and e
    $a({ c: ca, d: (g: (x: number) => 'a') => 1, e: cb })(1)
    // @ts-expect-error c must be assignable to the parameter of d
    $a({ c: (x: string) => 'a' as 'a', d: takes, e: ca })('x')
  `)
})

Deno.test('Case 14 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      c: $1
    }

    export const $a = <$1>($: $A<$1>) => (b: ((p0: $1) => unknown)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      c: NoInfer<$1>
      d: NoInfer<$2> & ((p0: $3) => ((p0: $1) => unknown))
      e: ((p0: $2) => unknown)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => (b: $3) => {
      $.d(b)($.c);
      $.e($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `

    const returned = (b: number) => (c: string) => 1

    $a({ c: 'x', d: returned, e: (x: unknown) => 1 })(1)
    $a({ c: 'x', d: returned, e: (x: (b: number) => (c: string) => number) => 1 })(1)
    // @ts-expect-error c must fit the callback returned by d
    $a({ c: 1, d: returned, e: (x: unknown) => 1 })(1)
    // @ts-expect-error d must be assignable to the parameter of e
    $a({ c: 'x', d: returned, e: (x: () => void) => 1 })(1)
  `)
})

Deno.test('Case 16 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)(d)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: $1
      d: $2
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: ((p0: $1) => ((p0: $2) => unknown))) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: $1
      d: ((p0: $2) => unknown) & ((p0: ((p0: $3) => $4)) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $2 & ((p0: $1) => unknown)) => {
      b($.c);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `

    $a({ c: 1, d: (cb: (x: number) => unknown) => 1 })((x: number) => 1)
    // c is only a lower bound of the callback parameter: it may be unrelated to the parameter of d's callback
    $a({ c: 'x', d: (cb: (x: number) => unknown) => 1 })((x: number | string) => 1)
    // @ts-expect-error b must accept both c and the parameter of d's callback
    $a({ c: 'x', d: (cb: (x: number) => unknown) => 1 })((x: number) => 1)
  `)
})

Deno.test('Case 18 test', async () => {
  const sourceCode = `
    const a = (b) => {
     d(b)
     b(c)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: $1
      d: ((p0: $2) => unknown) & ((p0: ((p0: $3) => $4)) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $2 & ((p0: $1) => unknown)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      b: NoInfer<$1> & ((p0: $2, p1: $3) => unknown)
      c: NoInfer<$2 & $4>
      d: NoInfer<$3>
      e: NoInfer<$1> & ((p0: $4) => unknown)
      f: ((p0: $1) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => () => {
      $.b($.c, $.d);
      $.e($.c);
      $.f($.b);
      $.f($.e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const g = (x: unknown, y?: unknown) => 1

    $a({ b: g, c: 1, d: 'x', e: g, f: (x: unknown) => 1 })()
    // @ts-expect-error e must be callable
    $a({ b: g, c: 1, d: 'x', e: 1, f: (x: unknown) => 1 })()
  `)
})

Deno.test('Case 20 test', async () => {
  const sourceCode = `
    const a = (b) => {
      c(b)
      b(c)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: $1 & ((p0: $2) => unknown) & ((p0: ((p0: $3) => $4)) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $2 & ((p0: $1) => unknown)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: $1 & ((p0: $2) => unknown) & ((p0: ((p0: $3) => $4)) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $2 & ((p0: $1) => unknown)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: $1 & ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: ((p0: $1) => $2)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: ((p0: $1) => $2) & ((p0: ((p0: $3) => $4)) => $2)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $1 & ((p0: $2) => unknown)) => {
      b($.c(b));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `

    const narrow = (cb: (x: 'a' | 'b') => unknown) => 'a' as 'a'
    const wider = (cb: (x: 'a') => unknown) => 'a' as 'a' | 'b'
    const unrelated = (cb: (x: number) => unknown) => 'x'

    // the result of c is only a lower bound of the callback parameter: it may be narrower, wider or unrelated to the parameter of c's callback
    $a({ c: narrow })((x: 'a' | 'b') => 1)
    $a({ c: wider })((x: 'a' | 'b') => 1)
    $a({ c: unrelated })((x: number | string) => 1)
    // @ts-expect-error b must accept both the parameter of c's callback and the result of c
    $a({ c: unrelated })((x: number) => 1)
    // c decides what the callback returns: b must return what c's callback is required to return
    $a({ c: (x: (x: string) => number) => 'a' as string })((x: string) => 1)
    // @ts-expect-error b must return a number
    $a({ c: (x: (x: string) => number) => 'a' as string })((x: string) => 'x')
  `)
})

Deno.test('Case 24 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(b)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: NoInfer<$1> & ((p0: $1) => unknown)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6, $7, $8> = {
      c: NoInfer<$1 & $2>
      d: $3 & ((p0: $1) => unknown) & ((p0: ((p0: $4) => $5)) => unknown)
      e: $6 & ((p0: $2) => unknown) & ((p0: ((p0: $7) => $8)) => unknown)
    }

    export const $a = <$1, $2, $3, $4, $5, $6, $7, $8>($: $A<$1, $2, $3, $4, $5, $6, $7, $8>) => (b: $1 & $2 & ((p0: $3 | $6) => unknown)) => {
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

  await assertAcceptsCallers(compiledSourceCode, `
    const f2 = (x: number | ((y: number) => string)) => 0
    const f3 = (x: number) => 0
    const f4 = (x: unknown) => 0

    // @ts-expect-error d must accept a callback as well
    $a({ c: 1, d: f3, e: f3 })
    // @ts-expect-error c must be accepted by both d and e
    $a({ c: 'x', d: f2, e: f2 })

    // d and e are different functions: each receives its own copy of c
    $a({ c: 1, d: f4, e: f2 })((x: unknown) => 'a' as string)
    $a({ c: 1, d: f2, e: f4 })((x: unknown) => 'a' as string)
    $a({ c: 1, d: f2, e: f2 })((x: unknown) => 'a' as string)

    // p0 = unknown: b may accept anything p0 accepts
    const bA1 = (x: unknown) => 0
    const cA1 = 1 as number
    const dA1 = (x: unknown) => 0
    const eA1 = (x: unknown) => 0

    $a({ c: cA1, d: dA1, e: eA1 })(bA1)

    // p0 may be a union with a function member: c may be its value member
    const bB1 = (x: unknown) => 'a' as string
    const cB1 = 1 as number
    const dB1 = (x: number | ((y: number) => string)) => 0
    const eB1 = (x: number | ((y: number) => string)) => 0

    $a({ c: cB1, d: dB1, e: eB1 })(bB1)

    // the same union: c may be its function member
    const bB2 = (x: unknown) => 'a' as string
    const cB2 = (y: number) => 'a' as string
    const dB2 = (x: number | ((y: number) => string)) => 0
    const eB2 = (x: number | ((y: number) => string)) => 0

    $a({ c: cB2, d: dB2, e: eB2 })(bB2)

    // a union of two function members is admitted as a whole
    const bB3 = (x: unknown) => 'a' as string
    const cB3 = (y: number) => 'a' as string
    const dB3 = (x: ((y: number) => string) | ((y: string) => number)) => 0
    const eB3 = (x: ((y: number) => string) | ((y: string) => number)) => 0

    $a({ c: cB3, d: dB3, e: eB3 })(bB3)

    // a function member with a void result
    const bB5 = (x?: unknown) => 0
    const cB5 = (y: number) => 0
    const dB5 = (x: (y: number) => void) => 0
    const eB5 = (x: (y: number) => void) => 0

    $a({ c: cB5, d: dB5, e: eB5 })(bB5)

    // d and e admit different object shapes: c only has to fit both
    const bC4 = (x?: unknown) => 0
    const cC4 = { p: 1, q: 2 } as { p: 1, q: 2 }
    const dC4 = (x: { p: 1 } | ((y: number) => void)) => 0
    const eC4 = (x: { q: 2 } | ((y: number) => void)) => 0

    $a({ c: cC4, d: dC4, e: eC4 })(bC4)

    // conflicting optional properties do not constrain c
    const bC5 = (x?: unknown) => 0
    const cC5 = {} as {}
    const dC5 = (x: { p?: 1 } | ((y: number) => void)) => 0
    const eC5 = (x: { p?: 2 } | ((y: number) => void)) => 0

    $a({ c: cC5, d: dC5, e: eC5 })(bC5)

    // d accepts any object, e accepts only callbacks
    const bD3 = (x: unknown) => 'a' as string
    const cD3 = (y: number) => 'a' as string
    const dD3 = (x: object) => 0
    const eD3 = (x: (y: number) => string) => 0

    $a({ c: cD3, d: dD3, e: eD3 })(bD3)

    // p0 = unknown leaves the result of b unconstrained
    const bD4 = (x: unknown) => 'a' as string
    const cD4 = 1 as number
    const dD4 = (x: unknown) => 0
    const eD4 = (x: unknown) => 0

    $a({ c: cD4, d: dD4, e: eD4 })(bD4)

    // b and c that d and e must reject
    const bE1 = (x: number) => 0
    const cE1 = (n: number) => 0
    const dE1 = (x: object) => 0
    const eE1 = (x: object) => 0

    // @ts-expect-error b must be accepted by d and e
    $a({ c: cE1, d: dE1, e: eE1 })(bE1)

    const bE2 = (x: unknown) => 1 as number
    const cE2 = (y: number) => 'a' as string
    const dE2 = (x: (y: number) => string) => 0
    const eE2 = (x: (y: number) => string) => 0

    // @ts-expect-error b must return what the callback members of d and e return
    $a({ c: cE2, d: dE2, e: eE2 })(bE2)

    const bE3 = (x: unknown) => 'a' as string
    const cE3 = 1 as number
    const dE3 = (x: number | ((y: number) => string)) => 0
    const eE3 = (x: number | ((y: boolean) => number)) => 0

    // @ts-expect-error b must be accepted by both d and e
    $a({ c: cE3, d: dE3, e: eE3 })(bE3)

    const bE4 = (x: unknown) => 'a' as string
    const cE4 = true
    const dE4 = (x: number | ((y: number) => string)) => 0
    const eE4 = (x: string | ((y: number) => string)) => 0

    // @ts-expect-error c must be accepted by both d and e
    $a({ c: cE4, d: dE4, e: eE4 })(bE4)

    const bE5 = (x: unknown) => 'a' as string
    const cE5 = (y: number) => 1 as number
    const dE5 = (x: number | ((y: number) => string)) => 0
    const eE5 = (x: number | ((y: number) => string)) => 0

    // @ts-expect-error c must match the result of the callback members of d and e
    $a({ c: cE5, d: dE5, e: eE5 })(bE5)

    const bE6 = (x: (y: string) => string) => 'a' as string
    const cE6 = (y: number) => 'a' as string
    const dE6 = (x: (y: number) => string) => 0
    const eE6 = (x: (y: number) => string) => 0

    // @ts-expect-error the parameter of b must accept the callback parameters of d and e
    $a({ c: cE6, d: dE6, e: eE6 })(bE6)

    const bE7 = (x?: unknown) => 0
    const cE7 = 1 as number
    const dE7 = (x: number) => 0
    const eE7 = (x: number) => 0

    // @ts-expect-error d and e must accept a callback as well
    $a({ c: cE7, d: dE7, e: eE7 })(bE7)

    const bE8 = (x: unknown) => { throw new Error() }
    const cE8 = (y: boolean) => 'a' as string
    const dE8 = (x: number | ((y: number) => string)) => 0
    const eE8 = (x: number | ((y: string) => number)) => 0

    // @ts-expect-error c must be accepted by both d and e
    $a({ c: cE8, d: dE8, e: eE8 })(bE8)
  `)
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      b: NoInfer<$1> & ((p0: $2) => unknown)
      c: NoInfer<$2 & $3>
      d: NoInfer<$1> & ((p0: $3, p1: $4) => unknown)
      e: NoInfer<$4>
      f: ((p0: $1) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => () => {
      $.b($.c);
      $.d($.c, $.e);
      $.f($.b);
      $.f($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const g = (x: unknown, y?: unknown) => 1

    $a({ b: g, c: 1, d: g, e: 'x', f: (x: unknown) => 1 })()
    // @ts-expect-error d must be callable
    $a({ b: g, c: 1, d: 1, e: 'x', f: (x: unknown) => 1 })()

    // c is a function: it must fit the first parameter of b and of d
    $a({ b: (x: (n: number) => string) => 1, c: (n: number) => 'a', d: (x: (n: number) => string, y: number) => 1, e: 1 as number, f: (x: unknown) => 1 })()
    // d may accept a wider return than c provides
    $a({ b: (x: (n: number) => string) => 1, c: (n: number) => 'a', d: (x: (n: number) => string | number, y: number) => 1, e: 1 as number, f: (x: unknown) => 1 })()
    // @ts-expect-error c must accept everything the first parameter of d accepts
    $a({ b: (x: (n: number) => string) => 1, c: (n: 1) => 'a', d: (x: (n: number) => string, y?: unknown) => 1, e: 'x', f: (x: unknown) => 1 })()

    // structural variants of the second parameter of d
    $a({ b: (x: unknown) => 1, c: 1 as number, d: (x: unknown, ...y: Array<unknown>) => 1, e: 'x', f: (x: unknown) => 1 })()
    $a({ b: (x: unknown) => 1, c: 1 as number, d: (x: unknown, y: readonly [number, string]) => 1, e: [1, 'x'] as const, f: (x: unknown) => 1 })()
    // @ts-expect-error e must fit the second parameter of d
    $a({ b: (x: unknown) => 1, c: 1 as number, d: (x: unknown, y: number) => 1, e: 'x', f: (x: unknown) => 1 })()

    // object parameter of b and {} parameter of d both admit functions; c may be null
    $a({ b: (x: object) => 1, c: (n: number) => 1, d: (x: {}, y?: unknown) => 1, e: 'x', f: (x: unknown) => 1 })()
    $a({ b: (x: unknown) => 1, c: null, d: (x: null, y?: unknown) => 1, e: 'x', f: (x: unknown) => 1 })()
    // @ts-expect-error c must be assignable to the intersection of both parameters
    $a({ b: (x: unknown) => 1, c: 1 as number, d: (x: never, y?: unknown) => 1, e: 'x', f: (x: unknown) => 1 })()

    // f receives b and d: a union parameter is enough as long as both fit into it
    $a({ b: (x: unknown) => 'a' as string, c: 1 as number, d: (x: unknown, y?: unknown) => 'a' as string, e: 'x', f: (x: ((n: number) => string) | number) => 0 })()
    // @ts-expect-error b and d must be assignable to the parameter of f
    $a({ b: (x: unknown) => 1, c: 1 as number, d: (x: unknown, y?: unknown) => 1, e: 'x', f: (x: number) => 1 })()

    // b is called with one argument and d with two
    // @ts-expect-error b is called with a single argument
    $a({ b: (x: unknown, y: unknown) => 1, c: 1 as number, d: (x: unknown, y?: unknown) => 1, e: 'x', f: (x: unknown) => 1 })()
    // @ts-expect-error d is called with two arguments
    $a({ b: (x: unknown) => 1, c: 1 as number, d: (x: unknown, y: unknown, z: unknown) => 1, e: 'x', f: (x: unknown) => 1 })()
  `)
})

Deno.test('Case 27 test', async () => {
  const sourceCode = `
    const a = (b, c, d) => {
      b(b, c)
      b(c, d)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(b: NoInfer<$1> & ((p0: $1, p1: $2) => unknown), c: NoInfer<$1 & $2>, d: NoInfer<$2>) => {
      b(b, c);
      b(c, d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a((x: unknown, y: unknown) => 1, 1, 'x')
    // c and d are checked against b's parameters, not the other way round
    $a((x: unknown, y: number) => 1, 1, 2)
    // @ts-expect-error b is called with itself
    $a((x: number, y: number) => 1, 1, 2)

    // b is assignable to its own first parameter through object
    const g = (x: number | object, y: string | number) => 0

    $a(g, 1, 'x')
    $a(g, 1, 2)
    // @ts-expect-error c does not fit the first parameter
    $a((x: object, y: {}) => 0, 1, 'x')
    // @ts-expect-error the first parameter does not accept b itself
    $a((x: number, y: unknown) => 0, 1, 'x')
    // @ts-expect-error the second parameter does not accept d
    $a((x: unknown, y: number) => 0, 1, 'x')
    // optional, rest and tuple parameters stay valid
    $a((x: unknown, y?: number) => 0, 1, 2)
    $a((x: unknown, ...y: Array<unknown>) => 0, 1, 'x')
    $a((x: unknown, y: readonly [number, string]) => 0, [1, 'x'] as const, [2, 'y'] as const)
  `)
})

Deno.test('Case 28 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(c)
      b(c)
      d(b)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2, $2, $3, $4> = {
      c: $1
      d: ((p0: $2) => unknown) & ((p0: ((p0: $3) => $4)) => unknown)
    }

    export const $a = <$1 extends $2, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $2 & ((p0: $1) => unknown)) => {
      $.d($.c);
      b($.c);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    // c is a source for b as well: b only has to accept c, not everything d accepts
    const c = 1 as number
    const d = (x: number | ((y: number) => string)) => 0
    const b = (x: number) => 'a' as string

    $a({ c, d })(b)

    // @ts-expect-error b must accept c
    $a({ c, d })((x: string) => 'a' as string)
    // @ts-expect-error d must accept c
    $a({ c: 'x' as string, d })((x: unknown) => 'a' as string)
    // @ts-expect-error d must accept a callback as well
    $a({ c, d: (x: number) => 0 })((x: unknown) => 'a' as string)

    // object shapes that do not conflict: c is a member of the value union of d
    const bA1 = (x: { a: number }) => 'a' as string
    const cA1 = { a: 1 } as { a: number }
    const dA1 = (x: { a: number } | ((y: { a: number }) => string)) => 0

    $a({ c: cA1, d: dA1 })(bA1)

    // extra properties do not restrict c
    const bA2 = (x: { a: number }) => 'a' as string
    const cA2 = { a: 1, b: 2 } as { a: number, b: number }

    $a({ c: cA2, d: dA1 })(bA2)

    // the same for the shape { b }
    const bA3 = (x: { b: string }) => 1 as number
    const cA3 = { b: 'x' } as { b: string }
    const dA3 = (x: { b: string } | ((y: { b: string }) => number)) => 0

    $a({ c: cA3, d: dA3 })(bA3)

    // { a } as the value member, { a, b } as the parameter of the callback member
    const bA4 = (x: { a: number, b: string }) => 'a' as string
    const cA4 = { a: 1, b: 'x' } as { a: number, b: string }
    const dA4 = (x: { a: number } | ((y: { a: number, b: string }) => string)) => 0

    $a({ c: cA4, d: dA4 })(bA4)

    // an empty object fits an optional property
    const bA5 = (x: { a?: number }) => 'a' as string
    const cA5 = {} as {}
    const dA5 = (x: { a?: number } | ((y: { a?: number }) => string)) => 0

    $a({ c: cA5, d: dA5 })(bA5)

    // a nested shape
    const bA6 = (x: { a: { b: number } }) => 'a' as string
    const cA6 = { a: { b: 1 } } as { a: { b: number } }
    const dA6 = (x: { a: { b: number } } | ((y: { a: { b: number } }) => string)) => 0

    $a({ c: cA6, d: dA6 })(bA6)

    // d accepts a value only: it does not constrain b
    const bB1 = (x: number) => 'a' as string
    const cB1 = 1 as number
    const dB1 = (x: unknown) => 0

    $a({ c: cB1, d: dB1 })(bB1)

    const bB2 = (x: object) => 'a' as string
    const cB2 = (n: number) => 1
    const dB2 = (x: object) => 0

    $a({ c: cB2, d: dB2 })(bB2)

    const bB3 = (x: {}) => 'a' as string
    const cB3 = 1 as number
    const dB3 = (x: {}) => 0

    $a({ c: cB3, d: dB3 })(bB3)

    const bB4 = (x: Function) => 'a' as string
    const cB4 = (n: number) => 1
    const dB4 = (x: Function) => 0

    $a({ c: cB4, d: dB4 })(bB4)

    // a callable member restores the inference in either position
    const bB5 = (x: unknown) => 'a' as string
    const cB5 = 1 as number
    const dB5 = (x: unknown) => 0

    $a({ c: cB5, d: dB5 })(bB5)

    const bB6 = (x: string | number) => true
    const cB6 = 1 as number
    const dB6 = (x: number | ((y: string) => boolean)) => 0

    $a({ c: cB6, d: dB6 })(bB6)

    const bB7 = (x: string | number) => true
    const cB7 = 1 as number
    const dB7 = (x: ((y: string) => boolean) | number) => 0

    $a({ c: cB7, d: dB7 })(bB7)

    // a union of callback members
    const bC1 = (x: unknown) => true
    const cC1 = (y: number) => 'a' as string
    const dC1 = (x: ((y: number) => string) | ((y: number) => boolean)) => 0

    $a({ c: cC1, d: dC1 })(bC1)

    const bC2 = (x: unknown) => 'a' as string
    const cC2 = (y: number) => 'a' as string
    const dC2 = (x: ((y: number) => boolean) | ((y: number) => string)) => 0

    $a({ c: cC2, d: dC2 })(bC2)

    const bC3 = (x: unknown) => 'a' as string
    const cC3 = (y: number) => 'a' as string
    const dC3 = (x: ((y: string) => number) | ((y: number) => string)) => 0

    $a({ c: cC3, d: dC3 })(bC3)

    // b may match the first member instead
    const bC4 = (x: unknown) => true
    const cC4 = (y: number) => 'a' as string
    const dC4 = (x: ((y: number) => boolean) | ((y: number) => string)) => 0

    $a({ c: cC4, d: dC4 })(bC4)

    const bC5 = (x: unknown) => 1 as number
    const cC5 = (y: number) => 'a' as string
    const dC5 = (x: ((y: number) => string) | ((y: number) => boolean)) => 0

    // @ts-expect-error b must match the return of one of the members
    $a({ c: cC5, d: dC5 })(bC5)

    // an intersection of callback members: $3 and $4 come from the last member only
    const bD1 = (x: unknown) => 'a' as string
    const cD1 = (v: number | boolean) => 'a' as string
    const dD1 = (x: ((y: number) => string) & ((z: boolean) => string)) => 0

    // @ts-expect-error imprecision: d must accept the callback (p0: boolean) => string of its last member
    $a({ c: cD1, d: dD1 })(bD1)

    const bD2 = (x: unknown) => 'a' as string
    const cD2 = (v: number | boolean) => 'a' as string
    const dD2 = (x: ((z: boolean) => string) & ((y: number) => string)) => 0

    // @ts-expect-error imprecision: d must accept the callback (p0: number) => string of its last member
    $a({ c: cD2, d: dD2 })(bD2)

    const bD3 = (x: unknown) => { throw new Error() }
    const cD3 = (y: number) => { throw new Error() }
    const dD3 = (x: ((y: number) => string) & ((y: number) => boolean)) => 0

    // @ts-expect-error imprecision: d must accept the callback (p0: number) => boolean of its last member
    $a({ c: cD3, d: dD3 })(bD3)

    // identical members keep the intersection valid
    const bD4 = (x: unknown) => 'a' as string
    const cD4 = (y: number) => 'a' as string
    const dD4 = (x: ((y: number) => string) & ((y: number) => string)) => 0

    $a({ c: cD4, d: dD4 })(bD4)

    // a null value member
    const bE1 = (x: number | null) => 'a' as string
    const cE1 = null
    const dE1 = (x: null | ((y: number) => string)) => 0

    $a({ c: cE1, d: dE1 })(bE1)

    // a callback member with a void result
    const bE2 = (x: number | ((y: number) => string)) => 1 as number
    const cE2 = (y: number) => 'a' as string
    const dE2 = (x: (y: number) => void) => 0

    $a({ c: cE2, d: dE2 })(bE2)

    // a rest parameter in the callback member
    const bE3 = (x: unknown) => 'a' as string
    const cE3 = (...y: Array<number>) => 'a' as string
    const dE3 = (x: (...y: Array<number>) => string) => 0

    $a({ c: cE3, d: dE3 })(bE3)

    const bE4 = (x: null) => 'a' as string
    const cE4 = null
    const dE4 = (x: null | ((y: number) => string)) => 0

    // @ts-expect-error b must accept number, d calls it with a number
    $a({ c: cE4, d: dE4 })(bE4)
  `)
})

Deno.test('Case 29 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(c)
      b(e)
      d(b)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: NoInfer<$1>
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => $3)) => unknown)
      e: $4
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $1 & ((p0: $4) => unknown)) => {
      $.d($.c);
      b($.e);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    // c is only checked against the parameter of d, it does not have to be a callback
    const d = (x: number | ((y: number) => string)) => 0
    const b = (x: number) => 'a' as string

    $a({ c: 1 as number, d, e: 1 as number })(b)
    $a({ c: ((y: number) => 'a') as (y: number) => string, d, e: 1 as number })(b)

    // @ts-expect-error d must accept c
    $a({ c: 'x' as string, d, e: 1 as number })(b)
    // @ts-expect-error b must accept e
    $a({ c: 1 as number, d, e: 'x' as string })(b)
  `)
})

Deno.test('Case 30 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(b)
      c(e)
      b(c)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: $1 & ((p0: $2) => unknown)
      d: ((p0: $3) => unknown) & ((p0: ((p0: $4) => $5)) => unknown)
      e: NoInfer<$2>
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: $3 & ((p0: $1) => unknown)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: $1
      e: ((p0: $2) => unknown) & ((p0: ((p0: $3) => $4)) => unknown)
      f: $5
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: ((p0: $1) => $2 & ((p0: $5) => unknown))) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: $1
      e: ((p0: $2) => $3) & ((p0: ((p0: $4) => $5)) => $3)
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: ((p0: $1) => $2 & ((p0: $3) => unknown))) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: NoInfer<$1>
      d: ((p0: $2) => ((p0: $1) => unknown)) & ((p0: ((p0: $3) => $4)) => ((p0: $1) => unknown))
      e: $5
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: $2 & ((p0: $5) => unknown)) => {
      $.d(b)($.c);
      b($.e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `

    const returned = (cb: (x: number) => unknown) => (y: string) => 1

    $a({ c: 'x', d: returned, e: 1 })((x: number) => 1)
    // @ts-expect-error c must fit the callback returned by d
    $a({ c: 1, d: returned, e: 1 })((x: number) => 1)
    // @ts-expect-error e must fit the parameter of the callback passed to d
    $a({ c: 'x', d: returned, e: 'x' })((x: number) => 1)
  `)
})

Deno.test('Case 34 test', async () => {
  const sourceCode = `
    const a = (b) => {
      d(b)(c)
      b(d)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      c: NoInfer<$1>
      d: $2 & ((p0: $3) => ((p0: $1) => unknown)) & ((p0: ((p0: $4) => $5)) => ((p0: $1) => unknown))
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: $3 & ((p0: $2) => unknown)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(b: NoInfer<$1 & $2> & ((p0: $1) => ((p0: $2) => unknown))) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: NoInfer<$1> & ((p0: $1) => NoInfer<$1>)) => {
      b(b(b));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a((x: unknown) => 1)
    // @ts-expect-error b is called with its own result
    $a((x: number) => 1)
  `)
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => ((p0: $3) => $4))) => unknown)
      e: NoInfer<$1>
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5, $6>(b: ((p0: $5) => unknown), c: $1 & NoInfer<$5 & $6> & ((p0: $6) => ((p0: $6) => unknown))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const b = (x: unknown) => 1
    const g = (x: unknown) => (y: unknown) => 1

    $a({ d: (x: unknown) => 1, e: 1 })(b, g)
    // @ts-expect-error e must be assignable to the parameter of d
    $a({ d: (x: Function) => 1, e: 'x' })(b, g)
    // @ts-expect-error c must be callable
    $a({ d: (x: unknown) => 1, e: 1 })(b, 1)

    // b's parameter need not be a subtype of the parameter of d
    const bA = (x: number | Function) => 0
    const cA = (x: unknown) => (y: unknown) => 0
    const dA = (x: object) => 0
    const eA = { a: 1, b: 'x' }
    $a({ d: dA, e: eA })(bA, cA)

    // b's parameter need not be assignable to the parameter of c
    const bB = (x: number | Function) => 0
    const cB = (x: object) => (y: object) => 0
    const dB = (x: unknown) => 0
    const eB = 1
    $a({ d: dB, e: eB })(bB, cB)

    // the parameter of c is its own type, not the parameter of b
    const bC = (x: number | Function) => 0
    const cC = (x: Function) => (y: Function) => 0
    const dC = (x: object) => 0
    const eC = { a: 1, b: 'x' }
    $a({ d: dC, e: eC })(bC, cC)
  `)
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => $3)) => unknown)
      e: NoInfer<$1>
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4, $5, $6>(b: $1 & ((p0: $4) => unknown), c: NoInfer<$4 & $5 & $6> & ((p0: $5) => ((p0: $6) => unknown))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const g = (x: unknown) => (y: unknown) => 1

    $a({ d: (x: unknown) => 1, e: 1 })((x: unknown) => 1, g)
    // @ts-expect-error e must be assignable to the parameter of d
    $a({ d: (x: number) => 1, e: 'x' })((x: unknown) => 1, g)
    // @ts-expect-error b must be callable
    $a({ d: (x: unknown) => 1, e: 1 })(1, g)
  `)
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: $1 & ((p0: $2) => unknown)
      e: NoInfer<$2>
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3, $4, $5>(b: ((p0: $3) => unknown), c: NoInfer<$3 & $4 & $5> & ((p0: $4) => ((p0: $5) => unknown)) & ((p0: $1) => unknown)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      b: ((p0: $1) => unknown)
      c: NoInfer<$1 & $2 & $3> & ((p0: $2) => ((p0: $3) => unknown))
      d: NoInfer<$2> & ((p0: $4) => unknown)
      e: NoInfer<$4>
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => () => {
      $.c($.c)($.c);
      $.b($.c);
      $.d($.e);
      $.c($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const c = (x: unknown) => (y: unknown) => 1
    const d = (x: unknown) => 1

    $a({ b: (x: unknown) => 1, c, d, e: 1 })()
    // @ts-expect-error c must be callable
    $a({ b: (x: unknown) => 1, c: 1, d, e: 1 })()
    // @ts-expect-error d must be callable
    $a({ b: (x: unknown) => 1, c, d: 1, e: 1 })()
  `)
})

Deno.test('Case 41 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      d(c, b)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1, p1: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $2) => (c: $1) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: ((p0: $1) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => (b: $1) => (c: $1) => {
      $.d(b);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ d: (x: number | string) => 1 })(1)('x')
    // @ts-expect-error d must accept both arguments
    $a({ d: (x: number) => 1 })(1)('x')
  `)
})

Deno.test('Case 43 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      d(c)
      d(b)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: ((p0: $1) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => (b: $1) => (c: $1) => {
      $.d(c);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ d: (x: number | string) => 1 })(1)('x')
    // @ts-expect-error d must accept both arguments
    $a({ d: (x: number) => 1 })(1)('x')
  `)
})

Deno.test('Case 44 test', async () => {
  const sourceCode = `
    const a = (b) => (c) => {
      d(b)(c)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1) => ((p0: $2) => unknown))
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1) => (c: $2) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1) => ((p0: $2) => unknown))
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $2) => (c: $1) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1, p1: $2) => NoInfer<$1>)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1, c: $2) => {
      $.d($.d(b, c), c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ d: (x: number | string, y: string) => 1 })(1, 'y')
    // the result of d does not have to equal its parameter
    $a({ d: (x: number | string, y: string) => 1 })('x', 'y')
  `)
})

  // Don't touch, verified to be valid
Deno.test('Case 47 test', async () => {
  const sourceCode = `
    const a = (b) => (c, d) => {
      b(b, c)
      b(c, d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(b: NoInfer<$1> & ((p0: $1, p1: $2) => unknown)) => (c: $1 & $2, d: $2) => {
      b(b, c);
      b(c, d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a((x: unknown, y: unknown) => 1)(1, 'x')
    // @ts-expect-error b is called with itself
    $a((x: number, y: number) => 1)(1, 2)
  `)
})

  // Don't touch, verified to be valid
Deno.test('Case 48 test', async () => {
  const sourceCode = `
    const a = (b) => (c, d) => {
      c(b, c)
      c(d, b)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: $1) => <$2, $3>(c: NoInfer<$2> & ((p0: $3, p1: $1) => unknown) & ((p0: $1, p1: $2) => unknown), d: NoInfer<$3>) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => ((p0: $3) => $4))) => unknown)
      e: NoInfer<$1>
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5, $6, $7, $8>(b: ((p0: $5) => unknown) & ((p0: ((p0: $6) => ((p0: $7) => $8))) => unknown)) => <$9>(c: $1 & $5 & NoInfer<$9> & ((p0: $9) => ((p0: $9) => unknown))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const b = (x: unknown) => 1
    const g = (x: unknown) => (y: unknown) => 1

    $a({ d: (x: unknown) => 1, e: 1 })(b)(g)
    // @ts-expect-error e must be assignable to the parameter of d
    $a({ d: (x: number) => 1, e: 'x' })(b)(g)
    // @ts-expect-error c must be callable
    $a({ d: (x: unknown) => 1, e: 1 })(b)(1)
  `)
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => ((p0: $3) => $4))) => unknown)
      e: NoInfer<$1>
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5 extends $1 & $6, $6>(c: $5 & ((p0: $6) => ((p0: $6) => unknown))) => (b: ((p0: $5) => unknown)) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const b = (x: unknown) => 1
    const g = (x: unknown) => (y: unknown) => 1

    $a({ d: (x: unknown) => 1, e: 1 })(g)(b)
    // @ts-expect-error e must be assignable to the parameter of d
    $a({ d: (x: number) => 1, e: 'x' })(g)(b)
    // @ts-expect-error c must be callable
    $a({ d: (x: unknown) => 1, e: 1 })(1)(b)
  `)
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => $3)) => unknown)
      e: NoInfer<$1>
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4, $5, $6, $7>(b: $1 & ((p0: $4) => unknown) & ((p0: ((p0: $5) => ((p0: $6) => $7))) => unknown)) => <$8>(c: $4 & NoInfer<$8> & ((p0: $8) => ((p0: $8) => unknown))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    type Fn = (x: any) => unknown
    const b0 = (p: Fn) => {}
    const c0 = (x: any) => (y: any) => {}

    $a({ d: (x: string | typeof b0) => {}, e: 'x' })(b0)(c0)
    // @ts-expect-error d does not accept b
    $a({ d: (x: string) => {}, e: 'x' })(b0)
  `)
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => $3)) => unknown)
      e: NoInfer<$1>
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4 extends $5 & $6, $5, $6>(c: $4 & ((p0: $5) => ((p0: $6) => unknown))) => (b: $1 & ((p0: $4) => unknown)) => {
      c(c)(c);
      b(c);
      $.d($.e);
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const g = (x: unknown) => (y: unknown) => 1

    $a({ d: (x: unknown) => 1, e: 1 })(g)((x: unknown) => 1)
    // @ts-expect-error e must be assignable to the parameter of d
    $a({ d: (x: number) => 1, e: 'x' })(g)((x: unknown) => 1)
    // @ts-expect-error b must be callable
    $a({ d: (x: unknown) => 1, e: 1 })(g)(1)
  `)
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: $1 & ((p0: $2) => unknown)
      e: NoInfer<$2>
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3, $4, $5, $6>(b: ((p0: $3) => unknown) & ((p0: ((p0: $4) => ((p0: $5) => $6))) => unknown)) => <$7>(c: $3 & NoInfer<$7> & ((p0: $1) => unknown) & ((p0: $7) => ((p0: $7) => unknown))) => {
      c(c)(c);
      b(c);
      $.d($.e);
      c($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    type D = (x: number) => string
    const d0: D = (x) => String(x)
    type K = (x: K | D) => (y: K) => unknown
    declare const k: K
    const b0 = (p: unknown) => {}

    $a({ d: d0, e: 1 })(b0)(k)
  `)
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: $1 & ((p0: $2) => unknown)
      e: NoInfer<$2>
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3 extends $4 & $5, $4, $5>(c: $3 & ((p0: $4) => ((p0: $5) => unknown)) & ((p0: $1) => unknown)) => (b: ((p0: $3) => unknown)) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: ((p0: $1) => unknown), c: NoInfer<$1>, d: NoInfer<$1>) => {
      b(c);
      b(d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const f = (x: number | string) => x

    $a(f, 1, 'x')
    $a(f, 'x', 1)
    $a((x: 'a' | 'b') => x, 'a', 'b')
    // @ts-expect-error b must accept both arguments
    $a((x: number) => x, 1, 'x')
    // @ts-expect-error b must accept both arguments
    $a((x: number) => x, 'x', 1)
    // b is typed by inference from both arguments, not by the first one
    $a((x) => x, 1, 'x')
  `)
})

Deno.test('Case 56 test', async () => {
  const sourceCode = `
    const a = (c, d) => (b) => {
      b(c)
      b(d)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(c: $1, d: $2) => (b: ((p0: $1 | $2) => unknown)) => {
      b(c);
      b(d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const b: (x: string | number) => unknown

    $a('', 3)(b)
    $a(1, 2)((x: number) => 1)
    // @ts-expect-error b does not accept c
    $a('', 3)((x: number) => 1)
    // @ts-expect-error b does not accept d
    $a('', 3)((x: string) => 1)
    $a(1, 'x')((x) => x)
  `)
})

Deno.test('Case 57 test', async () => {
  const sourceCode = `
    const a = (c, d) => (b) => (e) => {
      b(c)
      b(d)
      b(e)
    }
  `

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(c: $1, d: $2) => <$3>(b: ((p0: $3) => unknown) & ((p0: $1 | $2) => unknown)) => (e: $3) => {
      b(c);
      b(d);
      b(e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const b: (x: string | number | boolean) => unknown

    $a(1, '')(b)('')
    $a(1, '')(b)(true)
    // @ts-expect-error b does not accept e
    $a(1, '')((x: string | number) => 1)(true)
    // @ts-expect-error b does not accept c
    $a(1, '')((x: string) => 1)('')
    // @ts-expect-error e is not accepted by b
    $a(1, '')(b)({})
  `)
})

Deno.test('Case 58 test', async () => {
  const sourceCode = `
    const a = (b) => b
  `

  // Don't touch, verified to be valid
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

  // Don't touch, verified to be valid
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export const $a = (b: unknown) => {
      return <$1>(c: $1) => {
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

  // Don't touch, verified to be valid
  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(b: ((p0: $1) => $2)) => {
      return (c: $1) => {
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

  // Don't touch, verified to be valid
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
    export type $A<$1, $2> = {
      e: ((p0: $1) => $2) & ((p0: ((p0: $1) => $2)) => $2)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: unknown) => {
      const c = (d: $1) => {
        return $.e(d);
      }
      return $.e(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const e = ((x: unknown) => 1) as ((x: unknown) => number)
    const r: number = $a({ e })(0)
    // @ts-expect-error e does not accept functions
    $a({ e: ((x: string) => 1) as (x: string) => number })
  `)
})

Deno.test('Case 73 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => (e) => f(e, d)

      return c(b)
    }
  `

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
    export type $A<$1, $2 extends boolean> = {
      b: ((p0: $1) => $2)
      c: NoInfer<$1>
      z: NoInfer<$1>
    }

    export const $a = <$1, $2 extends boolean>($: $A<$1, $2>) => () => {
      if ($.b($.c)) { }
      return $.b($.z);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `

    $a({ b: (x: number | string) => true, c: 1, z: 'x' })()
    // literals are not widened: b is the only source of the type
    $a({ b: (x: 'a' | 'b') => true, c: 'a', z: 'b' })()
    // @ts-expect-error z must be assignable to the parameter of b
    $a({ b: (x: number) => true, c: 1, z: 'x' })()
  `)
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
    export type $A<$1, $2, $3> = {
      b: ((p0: $1) => boolean)
      c: NoInfer<$1>
      x: $2
      y: $3
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => () => {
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

  await assertAcceptsCallers(compiledSourceCode, `

    $a({ b: (v: number | string) => true, c: 1, x: 'x', y: 2 })()
    // @ts-expect-error c must be assignable to the parameter of b
    $a({ b: (v: number) => true, c: 'x', x: 'x', y: 2 })()
  `)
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

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 92 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => (e) => f(e, d)

      return c(b)(b)
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow calls')
})

Deno.test('Case 93 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      const d = (e) => e

      return d(b)(c)
    }
  `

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
      c: $1
      d: $2
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => <$3>(b: NoInfer<$3> & ((p0: $3) => boolean)) => {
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
    export type $A<$1, $2> = {
      c: ((p0: $1) => boolean)
      d: ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1 & $2) => {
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
    export type $A<$1, $2> = {
      c: ((p0: $1) => unknown)
      d: ((p0: $2) => boolean)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1 & $2) => {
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
    export type $A<$1, $2, $3> = {
      c: ((p0: $1) => boolean)
      d: ((p0: $2) => unknown)
      e: ((p0: $3) => unknown)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => (b: $1 & $2 & $3) => {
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
    export type $A<$1, $2, $3> = {
      c: ((p0: $1) => boolean)
      d: ((p0: $2) => boolean)
      e: ((p0: $3) => unknown)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => (b: $1 & $2 & $3) => {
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
    export type $A<$1, $2, $3> = {
      c: ((p0: $1) => boolean)
      d: ((p0: $2) => NoInfer<$3>)
      e: ((p0: $3) => unknown)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => (b: $1 & $2) => {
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
      for (let b = c(); d(b); e(b)) {
        f(b)
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      c: (() => NoInfer<$1 & $2 & $3>)
      d: ((p0: $1) => boolean)
      e: ((p0: $2) => unknown)
      f: ((p0: $3) => unknown)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => () => {
      for (let b = $.c(); $.d(b); $.e(b)) {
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
    export type $A = {
      b: (() => unknown)
    }

    export const $a = ($: $A) => () => {
      for (;; ) {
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
    export type $A = {
      b: (() => unknown)
      c: (() => boolean)
    }

    export const $a = ($: $A) => () => {
      for (; $.c(); ) {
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
    export type $A = {
      c: unknown
      d: unknown
    }

    export const $a = ($: $A) => () => {
      let b = $.c;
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

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: ((p0: ((p0: $1) => unknown) | ((p0: ((p0: $1) => unknown)) => void)) => unknown)
      e: $1
    }

    export const $a = <$1>($: $A<$1>) => () => {
      const b = (c: ((p0: $1) => unknown)) => {
        c($.e);
        $.d(c);
      }
      $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const e: number
    declare const d: (p: ((x: number) => unknown) | ((p: (x: number) => unknown) => void)) => unknown
    $a({ d, e })()
  `)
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

  const expectedOutput = prepareExpectedOutput(`
    export type $A = {
      c: (() => unknown)
      d: (() => unknown)
    }

    export const $a = ($: $A) => () => {
      let b = $.c;
      b = $.d;
      b();
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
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

  const expectedOutput = prepareExpectedOutput(`
    export type $A = {
      c: (() => unknown)
      d: (() => unknown)
    }

    export const $a = ($: $A) => () => {
      let b = $.c;
      b = $.d;
      const e = b;
      e();
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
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
    export type $A = {
      c: unknown
      d: unknown
    }

    export const $a = ($: $A) => () => {
      let b = $.c;
      b = $.d;
      const e = <$1>(f: $1) => {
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
    export type $MapArray<$1 extends $9, $2, $3, $4, $5, $6, $7, $8, $9, $10> = {
      emptyArray: (() => $1)
      getByIndex: ((p0: $2, p1: $3) => $4)
      length: ((p0: $5) => NoInfer<$6>)
      next: ((p0: $7) => NoInfer<$3 & $7 & $8>)
      push: ((p0: $9, p1: $10) => unknown)
      reached: ((p0: $8, p1: $6) => boolean)
      start: NoInfer<$3 & $7 & $8>
    }

    export const $mapArray = <$1 extends $9, $2, $3, $4, $5, $6, $7, $8, $9, $10>($: $MapArray<$1, $2, $3, $4, $5, $6, $7, $8, $9, $10>) => (array: $2 & $5, func: ((p0: $4) => $10)) => {
      const result = $.emptyArray();
      const end = $.length(array);
      for (let i = $.start; !$.reached(i, end); i = $.next(i)) {
        $.push(result, func($.getByIndex(array, i)));
      }
      return result;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const arr: number[] = [1, 2]
    const ok: string[] = $mapArray({
      emptyArray: () => [] as string[],
      getByIndex: (a: number[], i: number) => a[i] as number,
      length: (a: number[]) => a.length,
      next: (i: number) => i + 1,
      push: (r: string[], x: string) => r.push(x),
      reached: (i: number, e: number) => i >= e,
      start: 0,
    })(arr, (x: number) => String(x))
    // @ts-expect-error next must return the index type
    $mapArray({ emptyArray: () => [] as string[], getByIndex: (a: number[], i: number) => a[i] as number, length: (a: number[]) => a.length, next: (i: number) => 'x', push: (r: string[], x: string) => r.push(x), reached: (i: number, e: number) => i >= e, start: 0 })
    // @ts-expect-error push must accept func results
    $mapArray({ emptyArray: () => [] as string[], getByIndex: (a: number[], i: number) => a[i] as number, length: (a: number[]) => a.length, next: (i: number) => i + 1, push: (r: string[], x: string) => r.push(x), reached: (i: number, e: number) => i >= e, start: 0 })(arr, (x: number) => x)
  `)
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
    export type $A<$1 extends boolean> = {
      c: $1
    }

    export const $a = <$1 extends boolean>($: $A<$1>) => (d: ((p0: (() => $1)) => unknown)) => {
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
    export type $A<$1> = {
      b: ((p0: $1 | Promise<$1>) => unknown)
      c: (() => Promise<$1>)
    }

    export const $a = <$1>($: $A<$1>) => async () => {
      $.b((await $.c()));
      $.b($.c());
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const b: (x: number | Promise<number>) => void
    declare const c: () => Promise<number>
    declare const bu: (x: unknown) => void
    declare const bw: (x: number | string | Promise<number>) => void
    declare const bs: (x: string | Promise<number>) => void
    declare const cs: () => Promise<string>
    declare const bst: (x: string | Promise<string>) => void

    $a({ b, c })
    $a({ b: bu, c })
    $a({ b: bw, c })
    $a({ b: bst, c: cs })
    // @ts-expect-error b does not accept the awaited number
    $a({ b: bs, c })
  `)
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
    export const $a = <$1, $2, $3>(b: NoInfer<$1 & $2 & $3> & ((p0: $1) => ((p0: $2) => ((p0: $3) => unknown)))) => {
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
    export const $a = <$1>(b: NoInfer<$1> & ((p0: $1) => NoInfer<$1>)) => {
      b(b(b(b)));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a((x: unknown) => 1)
    // @ts-expect-error b is called with its own result
    $a((x: number) => 1)
  `)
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
    export type $A<$1, $2> = {
      c: NoInfer<$1 & $2> & ((p0: $1) => unknown)
      d: NoInfer<$1 & $2> & ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: unknown) => {
      $.c($.d);
      $.d($.c);
      $.c($.c);
      $.d($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ c: (x: unknown) => 1, d: (x: unknown, y?: number) => 2 })(0)
    // @ts-expect-error c must be callable
    $a({ c: 1, d: (x: unknown) => 1 })(0)
  `)
})

Deno.test('Case 163 test', async () => {
  const sourceCode = `
    const a = () => {
      c(c(c))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      c: NoInfer<$1> & ((p0: $1) => NoInfer<$1>)
    }

    export const $a = <$1>($: $A<$1>) => () => {
      $.c($.c($.c));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ c: (x: unknown) => 1 })()
    // @ts-expect-error c is called with its own result
    $a({ c: (x: number) => 1 })()
  `)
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
    export type $A<$1, $2, $3> = {
      c: NoInfer<$1> & ((p0: $2) => unknown)
      d: NoInfer<$3> & ((p0: $1) => unknown)
      e: NoInfer<$2> & ((p0: $3) => unknown)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => () => {
      $.d($.c);
      $.e($.d);
      $.c($.e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const f = (x: unknown) => 1

    $a({ c: f, d: f, e: f })()
    $a({ c: (x: (p0: unknown) => unknown) => 1, d: f, e: f })()
    // @ts-expect-error c must accept e
    $a({ c: (x: number) => 1, d: f, e: f })()
    // @ts-expect-error c must be callable
    $a({ c: 1, d: f, e: f })()
    $a({ c: (x: { (y: unknown): number }) => 1, d: f, e: f })()
  `)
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
    export type $A<$1, $2, $3, $4, $5> = {
      d: ((p0: $1) => NoInfer<$2>)
      f: ((p0: $2) => NoInfer<$3>)
      h: ((p0: $3) => NoInfer<$4>)
      j: ((p0: $4) => NoInfer<$5>)
      k: ((p0: $5) => unknown)
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: $1) => {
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
    export type $A<$1, $2, $3, $4> = {
      d: ((p0: $1) => NoInfer<$2>)
      f: ((p0: $3) => NoInfer<$4>)
      g: ((p0: $2, p1: $4) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $1 & $3) => {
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
      return g(c, e)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5> = {
      d: ((p0: $1) => NoInfer<$2>)
      f: ((p0: $3) => NoInfer<$4>)
      g: ((p0: $2, p1: $4) => $5)
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => (b: $1 & $3) => {
      const c = $.d(b);
      const e = $.f(b);
      return $.g(c, e);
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
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => NoInfer<$2 & $3>)
      f: ((p0: $2, p1: $3) => unknown)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => (b: $1) => {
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
    export type $A<$1, $2> = {
      c: ((p0: $1) => NoInfer<$2>)
      d: ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1) => {
      $.c(b);
      $.d($.c(b));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    // $2 is inferred from the parameter of d; the result of c is only checked against it
    $a({ c: (x: number) => 1, d: (y: number | string) => 0 })(1)
    $a({ c: (x: number) => 1 as 1, d: (y: 1) => 0 })(1)
    // @ts-expect-error d does not accept everything c can return
    $a({ c: (x: number) => 1 as number | string, d: (y: number) => 0 })(1)
    // @ts-expect-error the result of c is unrelated to the parameter of d
    $a({ c: (x: number) => 'x', d: (y: number) => 0 })(1)
    // @ts-expect-error b must be accepted by c
    $a({ c: (x: number) => 1, d: (y: number) => 0 })('x')
  `)
})

Deno.test('Case 170 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(c)
      d(b(e))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      c: $1
      d: ((p0: $2) => unknown)
      e: $3
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => (b: ((p0: $1 | $3) => $2)) => {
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
      f: ((p0: $1) => Promise<$2>)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => async (b: (() => Promise<$1>)) => {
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
    export type $A<$1, $2> = {
      d: ((p0: $1) => unknown)
      e: ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => async (b: (() => Promise<$1 & $2>)) => {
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
      c: ((p0: $1) => Promise<boolean>)
      d: $2
      e: $3
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => async (b: $1) => {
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
    export type $A<$1> = {
      c: ((p0: $1 | Promise<$1>) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => async (b: (() => Promise<$1>)) => {
      $.c(b());
      $.c((await b()));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const f = $a({ c: (x: number | Promise<number>) => 1 })
    void f(() => Promise.resolve(1))
    const g = $a({ c: (x: unknown) => 1 })
    void g(() => Promise.resolve('s'))
    const h = $a({ c: (x: number | string | Promise<number>) => 1 })
    void h(() => Promise.resolve(1))
    // @ts-expect-error c does not accept the awaited number
    void $a({ c: (x: string | Promise<number>) => 1 })(() => Promise.resolve(1))
  `)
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
    export type $A<$1, $2, $3, $4, $5, $6> = {
      c: ((p0: $1) => unknown)
      d: ((p0: $2) => unknown)
      e: ((p0: $3) => unknown)
      f: ((p0: $4) => unknown)
      g: ((p0: $5) => unknown)
      h: ((p0: $6) => unknown)
    }

    export const $a = <$1, $2, $3, $4, $5, $6>($: $A<$1, $2, $3, $4, $5, $6>) => (b: $1 & $2 & $3 & $4 & $5 & $6) => {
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
    export const $a = <$1, $2, $3, $4>(b: $1, c: $2, d: $3, e: $4) => (f: ((p0: $1 | $2 | $3 | $4) => unknown)) => {
      f(b);
      f(c);
      f(d);
      f(e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const f: (x: number | string | boolean) => unknown

    $a(1, 'x', true, 2)(f)
    $a(1, 'x', true, 2)((x) => x)
    // @ts-expect-error f does not accept d
    $a(1, 'x', true, 2)((x: number | string) => 1)
  `)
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
      c: $1
      d: ((p0: $2) => boolean)
      e: ((p0: $3) => $4)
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

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ c: 1, d: (x: number | string) => true, e: (x: number | string) => 'x' })
    // the result of e may be wider than the type of c: it must not be a source for $1
    $a({ c: 1, d: (x: number | string) => true, e: (x: number | string) => 1 })
    $a({ c: 'x', d: (x: number | string) => true, e: (x: number | string) => 1 })
    // @ts-expect-error d must accept everything b can hold
    $a({ c: 1, d: (x: number) => true, e: (x: number | string) => 'x' })
  `)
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
      c: $1
      d: ((p0: $2) => boolean)
      e: $3
      f: $4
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

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ c: 1, d: (x: number | string) => true, e: 'x', f: 2 })()
    // @ts-expect-error d must accept everything b can hold
    $a({ c: 1, d: (x: number) => true, e: 'x', f: 2 })()
  `)
})

Deno.test('Case 179 test', async () => {
  const sourceCode = `
    const a = (b) => {}
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = (b: unknown) => { }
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
    export type $A<$1> = {
      c: ((p0: $1) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => <$2 extends $1>(b: $2) => {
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
    export type $A<$1, $2> = {
      c: ((p0: $1) => ((p0: $2) => unknown))
      d: NoInfer<$2>
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1) => {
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
      c: $1 & ((p0: $2) => unknown) & ((p0: ((p0: $3) => $4)) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => <$5>(b: $2 & ((p0: $5) => unknown) & ((p0: $1) => NoInfer<$5>)) => {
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
      c: $1 & ((p0: $2) => unknown) & ((p0: ((p0: $3) => $4)) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $2 & ((p0: $1) => unknown)) => {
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
    export type $A<$1> = {
      c: ((p0: $1) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => (b: $1) => {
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
    export const $a = <$1, $2>(b: NoInfer<$1> & ((p0: $2) => unknown), c: NoInfer<$2> & ((p0: $1) => unknown)) => {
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
    export type $A<$1> = {
      d: ((p0: $1) => NoInfer<$1>)
    }

    export const $a = <$1>($: $A<$1>) => (b: $1) => {
      const c = $.d(b);
      const e = $.d(c);
      $.d(e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ d: (x: number | string) => 1 })('x')
    // @ts-expect-error result of d must be assignable to its parameter
    $a({ d: (x: number) => 'x' })(1)
  `)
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
    export type $A<$1, $2> = {
      d: ((p0: $1) => NoInfer<$2>)
      f: ((p0: $2) => NoInfer<$1>)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: $1) => {
      const c = $.d(b);
      const e = $.f(c);
      $.d(e);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ d: (x: number) => 'x', f: (x: string) => 1 })(1)
    // @ts-expect-error result of f must be assignable to the parameter of d
    $a({ d: (x: number) => 'x', f: (x: string) => 'y' })(1)
    $a({ d: (x: number | string) => 'x', f: (x: string) => 1 })('y')
  `)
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
    export type $A<$1> = {
      c: NoInfer<$1>
      d: ((p0: $1) => NoInfer<$1>)
    }

    export const $a = <$1>($: $A<$1>) => () => {
      let b = $.c;
      b = $.d(b);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ c: 1, d: (x: number | string) => 1 })()
    // @ts-expect-error result of d must be assignable to its parameter
    $a({ c: 1, d: (x: number) => 'x' })()
  `)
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
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4> = {
      c: NoInfer<$1> & ((p0: $2) => unknown)
      d: NoInfer<$1> & ((p0: $3, p1: $4) => unknown)
      e: ((p0: $1) => unknown)
    }

    export const $a = <$1, $2, $3, $4>($: $A<$1, $2, $3, $4>) => (b: $2 & $3 & $4) => {
      $.c(b);
      $.d(b, b);
      $.e($.c);
      $.e($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const g = (x: unknown, y?: unknown) => 1

    $a({ c: g, d: g, e: (x: unknown) => 1 })(1)
    // @ts-expect-error d must be callable
    $a({ c: g, d: 1, e: (x: unknown) => 1 })(1)
  `)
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
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => $3)) => unknown)
      e: $4
      f: $5
    }

    export const $a = <$1, $2, $3, $4, $5>($: $A<$1, $2, $3, $4, $5>) => <$6, $7, $8>(b: ((p0: $6) => unknown) & ((p0: ((p0: $7) => $8)) => unknown)) => (c: $1 & $6 & ((p0: $4 | $5) => unknown)) => {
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
    export const $a = <$1, $2, $3, $4>(b: $1 & ((p0: $2) => unknown) & ((p0: ((p0: $3) => $4)) => unknown)) => <$5>(c: $5 & ((p0: $1) => unknown)) => (d: $2 & ((p0: $5) => unknown)) => {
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
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => $3)) => unknown)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4, $5>(b: $1 & NoInfer<$4> & ((p0: $5) => unknown), c: $1 & NoInfer<$5> & ((p0: $4) => unknown)) => {
      b(c);
      c(b);
      $.d(b);
      $.d(c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const f = (x: unknown) => 1

    $a({ d: (x: unknown) => 1 })(f, f)
    // @ts-expect-error b must be callable
    $a({ d: (x: unknown) => 1 })(1, f)
    // @ts-expect-error d must accept b and c
    $a({ d: (x: number) => 1 })(f, f)
  `)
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
    export type $A<$1, $2, $3> = {
      d: ((p0: $1) => unknown) & ((p0: ((p0: $2) => $3)) => unknown)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => <$4, $5>(b: $1 & NoInfer<$4> & ((p0: $5) => unknown), c: $1 & NoInfer<$5> & ((p0: $4) => unknown)) => {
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

Deno.test('Case 196 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(async (c) => await c)
      b(b(async (c) => { await c; return c }))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(b: ((p0: $1) => unknown) & ((p0: ((p0: Promise<$2>) => Promise<$2>)) => NoInfer<$1>)) => {
      b(async (c: Promise<$2>) => (await c));
      b(b(async (c: Promise<$2>) => {
        (await c);
        return c;
      }));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
  // an async callback that returns its awaited parameter returns the awaited type, not a nested promise
  await assertAcceptsCallers(compiledSourceCode, `
    type Q = (p: Promise<number>) => Promise<number>
    $a((f: Q): Q => f)
    $a((f: (p: Promise<number>) => Promise<number | string>) => f)

    // b must accept a function
    // @ts-expect-error
    $a((f: number) => f)

    // the result must be wider than the awaited value
    // @ts-expect-error
    $a((f: (p: Promise<number>) => Promise<string>) => f)
  `)
})

Deno.test('Case 197 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const d = (r) => {
        r(e)
      }
      e(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      e: $1 & ((p0: ((p0: ((p0: $1) => unknown)) => void)) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => (b: unknown) => {
      const d = (r: ((p0: $1) => unknown)) => {
        r($.e);
      }
      $.e(d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 198 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      b = d
      const e = b
      e()
      return b
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends (() => unknown), $2 extends (() => unknown)> = {
      c: $1
      d: $2
    }

    export const $a = <$1 extends (() => unknown), $2 extends (() => unknown)>($: $A<$1, $2>) => () => {
      let b: $1 | $2 = $.c;
      b = $.d;
      const e = b;
      e();
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const f = () => 1

    const g = () => 'x'

    $a({ c: f, d: f })
    $a({ c: f, d: g })
    // @ts-expect-error c must be callable
    $a({ c: 1, d: 1 })
    // @ts-expect-error d must be callable too
    $a({ c: f, d: 2 })
  `)
})

Deno.test('Case 199 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      b = d
      const e = (f) => {
        b = f
        return f
      }
      return b
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: $1
      d: $2
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => () => {
      let b: $1 | $2 = $.c;
      b = $.d;
      const e = <$3 extends $1 | $2>(f: $3) => {
        b = f;
        return f;
      }
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 200 test', async () => {
  const sourceCode = `
    const a = () => {
      b(c)
      e(c)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      b: ((p0: $1) => unknown)
      c: NoInfer<$1 & $2>
      e: ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => () => {
      $.b($.c);
      $.e($.c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `

    $a({ b: (x: number | string) => 1, c: 1, e: (x: number | string) => 1 })()
    $a({ b: (x: number | string) => 1, c: 1, e: (x: number) => 1 })()
    // @ts-expect-error c must be assignable to the parameter of e
    $a({ b: (x: number | string) => 1, c: 'x', e: (x: number) => 1 })()
    // @ts-expect-error c must be assignable to the parameter of b
    $a({ b: (x: number) => 1, c: 'x', e: (x: number | string) => 1 })()
  `)
})

Deno.test('Case 201 test', async () => {
  const sourceCode = `
    const a = () => {
      let c = d
      c = b

      if (b) {}

      return c
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends boolean, $2> = {
      b: $1
      d: $2
    }

    export const $a = <$1 extends boolean, $2>($: $A<$1, $2>) => () => {
      let c: $2 | $1 = $.d;
      c = $.b;
      if ($.b) { }
      return c;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 202 test', async () => {
  const sourceCode = `
    const a = (b) => {
      let c = d
      b()
      c = b
      return c
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: $1
    }

    export const $a = <$1>($: $A<$1>) => <$2 extends (() => unknown)>(b: $2) => {
      let c: $1 | $2 = $.d;
      b();
      c = b;
      return c;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 203 test', async () => {
  const sourceCode = `
    const a = (b) => {
      let c = d
      b()
      c = b
      return c
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: $1
    }

    export const $a = <$1>($: $A<$1>) => <$2 extends (() => unknown)>(b: $2) => {
      let c: $1 | $2 = $.d;
      b();
      c = b;
      return c;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 204 test', async () => {
  const sourceCode = `
    const a = () => {
      b()
      let c = d
      c = b
      return c
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends (() => unknown), $2> = {
      b: $1
      d: $2
    }

    export const $a = <$1 extends (() => unknown), $2>($: $A<$1, $2>) => () => {
      $.b();
      let c: $2 | $1 = $.d;
      c = $.b;
      return c;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ b: () => 1, d: 'x' })()
    // @ts-expect-error b must be callable
    $a({ b: 1, d: 'x' })()
  `)
})

Deno.test('Case 205 test', async () => {
  const sourceCode = `
    const a = () => {
      let c = d
      b(c)
      c = b
      return c
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2, $2, $3 extends $2> = {
      b: $1 & ((p0: $2) => unknown)
      d: $3
    }

    export const $a = <$1 extends $2, $2, $3 extends $2>($: $A<$1, $2, $3>) => () => {
      let c: $3 | $1 = $.d;
      $.b(c);
      c = $.b;
      return c;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const f = (x: unknown) => 1

    $a({ b: f, d: f })()
    $a({ b: f, d: 1 })()
    // @ts-expect-error b must accept everything c can hold, including b itself
    $a({ b: (x: number) => 1, d: 1 })()
  `)
})

Deno.test('Case 206 test', async () => {
  const sourceCode = `
    const a = () => {
      d(() => d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: $1 & ((p0: (() => $1)) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => () => {
      $.d(() => $.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 207 test', async () => {
  const sourceCode = `
    const a = () => {
      d(() => d(() => d))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: $1 & ((p0: (() => $2 | $1)) => $2)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => () => {
      $.d(() => $.d(() => $.d));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 208 test', async () => {
  const sourceCode = `
    const a = () => {
      d((e) => d((r) => e))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: ((p0: $1) => $2 | $1)) => $2)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => () => {
      $.d((e: $1) => $.d((r: unknown) => e));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const d1: (cb: (x: number) => string | number) => string
    declare const d2: (cb: (x: number) => number) => number
    declare const d3: (cb: (x: number) => string) => string

    $a({ d: d1 })
    $a({ d: d2 })
    // @ts-expect-error cb returns the number it receives, d3 accepts only strings
    $a({ d: d3 })
  `)
})

Deno.test('Case 209 test', async () => {
  const sourceCode = `
    const a = () => {
      d((e) => d(() => e))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: ((p0: $1) => $2 | $1)) => $2)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => () => {
      $.d((e: $1) => $.d(() => e));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const d1: (cb: (x: number) => string | number) => string
    declare const d2: (cb: (x: number) => number) => number
    declare const d3: (cb: (x: number) => string) => string

    $a({ d: d1 })
    $a({ d: d2 })
    // @ts-expect-error cb returns the number it receives, d3 accepts only strings
    $a({ d: d3 })
  `)
})

Deno.test('Case 210 test', async () => {
  const sourceCode = `
    const a = () => {
      d((e) => d((r) => r))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: ((p0: $1) => $2 | $1)) => $2)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => () => {
      $.d((e: unknown) => $.d((r: $1) => r));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 211 test', async () => {
  const sourceCode = `
    const a = () => {
      d((e) => d((r) => e(r)))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: ((p0: $1 & ((p0: $1) => $2)) => $3 | $2)) => $3)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => () => {
      $.d((e: ((p0: $1) => $2)) => $.d((r: $1) => e(r)));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 212 test', async () => {
  const sourceCode = `
    const a = () => {
      d((e) => d((r) => r(e)))
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3> = {
      d: ((p0: ((p0: $1 & ((p0: $1) => $2)) => $3 | $2)) => $3)
    }

    export const $a = <$1, $2, $3>($: $A<$1, $2, $3>) => () => {
      $.d((e: $1) => $.d((r: ((p0: $1) => $2)) => r(e)));
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 213 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      const d = (e) => {
        b = e
        e(b)
      }
      return b
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      c: $1
    }

    export const $a = <$1>($: $A<$1>) => () => {
      let b = $.c;
      const d = <$2 extends $1>(e: $2 & ((p0: $1) => unknown)) => {
        b = e;
        e(b);
      }
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 214 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      const d = (e) => {
        b = e
        e(b)
      }
      f(b)
      return b
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2, $2> = {
      c: $1
      f: ((p0: $2) => unknown)
    }

    export const $a = <$1 extends $2, $2>($: $A<$1, $2>) => () => {
      let b = $.c;
      const d = <$3 extends $1>(e: $3 & ((p0: $1) => unknown)) => {
        b = e;
        e(b);
      }
      $.f(b);
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 215 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      const d = (e) => {
        b = e
        e(b)
        return e
      }
      f(b)
      return b
      return d
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2, $2> = {
      c: $1
      f: ((p0: $2) => unknown)
    }

    export const $a = <$1 extends $2, $2>($: $A<$1, $2>) => () => {
      let b = $.c;
      const d = <$3 extends $1>(e: $3 & ((p0: $1) => unknown)) => {
        b = e;
        e(b);
        return e;
      }
      $.f(b);
      return b;
      return d;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 216 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      const d = (e) => {
        b = e
        e(b)
      }
      f(b)
      return b
      return d
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2, $2> = {
      c: $1
      f: ((p0: $2) => unknown)
    }

    export const $a = <$1 extends $2, $2>($: $A<$1, $2>) => () => {
      let b = $.c;
      const d = <$3 extends $1>(e: $3 & ((p0: $1) => unknown)) => {
        b = e;
        e(b);
      }
      $.f(b);
      return b;
      return d;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 217 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      const d = (e) => {
        b = e
        e(b)
      }
      e()
      return b
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      c: $1
      e: (() => unknown)
    }

    export const $a = <$1>($: $A<$1>) => () => {
      let b = $.c;
      const d = <$2 extends $1>(e: $2 & ((p0: $1) => unknown)) => {
        b = e;
        e(b);
      }
      $.e();
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 218 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      const d = (e) => {
        b = e
      }
      return b
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      c: $1
    }

    export const $a = <$1>($: $A<$1>) => () => {
      let b = $.c;
      const d = <$2 extends $1>(e: $2) => {
        b = e;
      }
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 219 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b((c) => {
        return c
      })
      b(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: $1
    }

    export const $a = <$1>($: $A<$1>) => <$2>(b: ((p0: $1 | ((p0: $2) => $2)) => unknown)) => {
      b((c: $2) => {
        return c;
      });
      b($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 220 test', async () => {
  const sourceCode = `
    const a = (b, d) => {
      b((c) => {
        return c
      })
      b(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(b: ((p0: $1) => unknown) & ((p0: ((p0: $2) => $2)) => unknown), d: NoInfer<$1>) => {
      b((c: $2) => {
        return c;
      });
      b(d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 221 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b((c, d) => {
        return c
      })
      d()
      b(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends (() => unknown)> = {
      d: $1
    }

    export const $a = <$1 extends (() => unknown)>($: $A<$1>) => <$2>(b: ((p0: $1 | ((p0: $2, p1: unknown) => $2)) => unknown)) => {
      b((c: $2, d: unknown) => {
        return c;
      });
      $.d();
      b($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 221 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b((c, d) => {
        return c
        return c(d)
      })
      d()
      b(d)
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends (() => unknown)> = {
      d: $1
    }

    export const $a = <$1 extends (() => unknown)>($: $A<$1>) => <$2 extends ((p0: $3) => $4), $3, $4 extends $2>(b: ((p0: $1 | ((p0: $2, p1: $3) => $2)) => unknown)) => {
      b((c: $2, d: $3) => {
        return c;
        return c(d);
      });
      $.d();
      b($.d);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 223 test', async () => {
  const sourceCode = `
    const a = () => {
      d(async () => {
        e()
      })
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A = {
      d: ((p0: (() => Promise<void>)) => unknown)
      e: (() => unknown)
    }

    export const $a = ($: $A) => () => {
      $.d(async () => {
        $.e();
      });
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const e: () => void
    declare const d1: (cb: () => Promise<void>) => void
    declare const d2: (cb: () => Promise<unknown>) => void
    declare const d3: (cb: () => Promise<string>) => void

    $a({ d: d1, e })
    $a({ d: d2, e })
    // @ts-expect-error the async callback without return resolves to void, d3 wants a string
    $a({ d: d3, e })
  `)
})

Deno.test('Case 224 test', async () => {
  const sourceCode = `
    const a = (b) => {
      for (const c of b) {
        c()
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = (b: Iterable<(() => unknown)>) => {
      for (const c of b) {
        c();
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a([() => 1])
    $a(new Set([() => {}]))
    $a([])
    // @ts-expect-error elements must be callbacks
    $a([1])
  `)
})

Deno.test('Case 225 test', async () => {
  const sourceCode = `
    const a = (b) => {
      for (const c of b) {
        d(c)
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: ((p0: $1) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => (b: Iterable<$1>) => {
      for (const c of b) {
        $.d(c);
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const d: (x: number) => void

    $a({ d })([1, 2])
    $a({ d })(new Set([3]))
    // @ts-expect-error d accepts only numbers
    $a({ d })(['x'])
  `)
})

Deno.test('Case 226 test', async () => {
  const sourceCode = `
    const a = (b) => {
      for (const c of b) {
        d(c)
      }
      for (const e of b) {
        f(e)
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      d: ((p0: $1) => unknown)
      f: ((p0: $2) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: Iterable<$1 & $2>) => {
      for (const c of b) {
        $.d(c);
      }
      for (const e of b) {
        $.f(e);
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const d: (x: number) => void
    declare const f: (x: number | string) => void

    $a({ d, f })([1])
    // @ts-expect-error elements go to d too, which accepts only numbers
    $a({ d, f })(['x'])
  `)
})

Deno.test('Case 227 test', async () => {
  const sourceCode = `
    const a = (b) => {
      for (const c of b) {
        for (const e of c) {
          d(e)
        }
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: ((p0: $1) => unknown)
    }

    export const $a = <$1>($: $A<$1>) => (b: Iterable<Iterable<$1>>) => {
      for (const c of b) {
        for (const e of c) {
          $.d(e);
        }
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const d: (x: number) => void

    $a({ d })([[1], [2, 3]])
    $a({ d })([])
    // @ts-expect-error b must be an iterable of iterables
    $a({ d })([1])
  `)
})

Deno.test('Case 228 test', async () => {
  const sourceCode = `
    const a = async (b) => {
      for (const c of b) {
        await c()
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = async (b: Iterable<(() => Promise<unknown>)>) => {
      for (const c of b) {
        (await c());
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a([async () => 1])
    $a([() => Promise.resolve()])
    // @ts-expect-error callbacks must return promises
    $a([() => 1])
  `)
})

Deno.test('Case 229 test', () => {
  const sourceCode = `
    const a = () => {
      for (const c of (x) => x) {
        d(c)
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Iterating arrow expression')
})

Deno.test('Case 230 test', () => {
  const sourceCode = `
    const a = (b) => {
      for (const c of b) {
        d(c)
      }
      b()
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow to Iterable equality')
})

Deno.test('Case 231 test', () => {
  const sourceCode = `
    const a = async (b) => {
      for (const c of b) {
        d(c)
      }
      await b
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Iterable to Promise equality')
})

Deno.test('Case 232 test', async () => {
  const sourceCode = `
    const a = async (b) => {
      for await (const c of b) {
        await c()
      }
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = async (b: AsyncIterable<(() => Promise<unknown>)>) => {
      for await (const c of b) {
        (await c());
      }
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    async function* g() { yield async () => 1 }
    $a(g())
    // @ts-expect-error sync iterable is not async iterable
    $a([async () => 1])
  `)
})

Deno.test('Case 233 test', () => {
  const sourceCode = `
    const a = (b) => {
      for await (const c of b) {
        d(c)
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Non async arrow awaits')
})

Deno.test('Case 234 test', () => {
  const sourceCode = `
    const a = async () => {
      for await (const c of (x) => x) {
        d(c)
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Iterating arrow expression')
})

Deno.test('Case 235 test', () => {
  const sourceCode = `
    const a = async (b) => {
      for await (const c of b) {
        d(c)
      }
      for (const e of b) {
        d(e)
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'AsyncIterable to Iterable equality')
})

Deno.test('Case 236 test', () => {
  const sourceCode = `
    const a = async (b) => {
      for await (const c of b) {
        d(c)
      }
      b()
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow to AsyncIterable equality')
})

Deno.test('Case 237 test', () => {
  const sourceCode = `
    const a = async (b) => {
      for await (const c of b) {
        d(c)
      }
      await b
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'AsyncIterable to Promise equality')
})

Deno.test('Case 238 test', async () => {
  const sourceCode = `
    const a = (b) => {
      let c = b
      c = d
      for (const e of d) {
        e(d)
      }
      return c
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1> = {
      d: $1 & Iterable<((p0: $1) => unknown)>
    }

    export const $a = <$1>($: $A<$1>) => <$2>(b: $2) => {
      let c: $2 | $1 = b;
      c = $.d;
      for (const e of $.d) {
        e($.d);
      }
      return c;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 239 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      let d = b
      d = c

      const e = (f) => {
        d = f
      }

      return d
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(b: $1, c: $2) => {
      let d: $1 | $2 = b;
      d = c;
      const e = <$3 extends $1 | $2>(f: $3) => {
        d = f;
      }
      return d;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 240 test', async () => {
  const sourceCode = `
    const a = (b, c) => {
      if (x) {
        return b
      }

      return c
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A = {
      x: boolean
    }

    export const $a = ($: $A) => <$1, $2>(b: $1, c: $2) => {
      if ($.x) {
        return b;
      }
      return c;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a({ x: true })(1, 'x')
    $a({ x: true })(1, 2)
    const r: number | string = $a({ x: true })(1, 'x')
    // @ts-expect-error result is a union of both parameters
    const q: number = $a({ x: true })(1, 'x')
  `)
})

Deno.test('Case 241 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      b = d
      return b()
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      c: (() => $1)
      d: (() => $2)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => () => {
      let b: (() => $1) | (() => $2) = $.c;
      b = $.d;
      return b();
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const c: () => string
    declare const d: () => number
    const e: string | number = $a({ c, d })()
  `)
})

Deno.test('Case 242 test', async () => {
  const sourceCode = `
    const a = (c, d) => {
      let b = c
      b = d
      return b()
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1, $2>(c: (() => $1), d: (() => $2)) => {
      let b: (() => $1) | (() => $2) = c;
      b = d;
      return b();
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const e: string | number = $a(() => 'x', () => 1)
    // @ts-expect-error result is a union of both results
    const g: string = $a(() => 'x', () => 1)
  `)
})

Deno.test('Case 243 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const c = (d) => {
        e(d)

        return d
      }

      e(c)

      return c
    }
  `

  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2> = {
      e: ((p0: $1) => unknown) & ((p0: ((p0: $1 & $2) => $2)) => unknown)
    }

    export const $a = <$1, $2>($: $A<$1, $2>) => (b: unknown) => {
      const c = <$3 extends $1 & $2>(d: $3) => {
        $.e(d);
        return d;
      }
      $.e(c);
      return c;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    declare const e1: (p: number | ((x: number) => number)) => void
    const r1: number = $a({ e: e1 })(0)(1)

    // overloaded e: inference looks only at the last signature, so the type arguments are explicit
    declare const e2: { (p: (x: string & { tag: 1 }) => { tag: 1 }): void, (p: string): void }
    const r2: string & { tag: 1 } = $a<string, { tag: 1 }>({ e: e2 })(0)('x' as string & { tag: 1 })
    // @ts-expect-error c requires the intersection $1 & $2
    $a<string, { tag: 1 }>({ e: e2 })(0)('x')

    declare const e3: (p: number) => void
    // @ts-expect-error e must accept the callback as well
    $a({ e: e3 })

    declare const e4: (p: unknown) => void
    const r4: unknown = $a({ e: e4 })(0)(1)
  `)
})

Deno.test('Case 244 test', async () => {
  const sourceCode = `
    const a = (b) => {
      const x = d(b)
      const y = d(e)

      g(x)
      h(y)
      b(f)
    }
  `

  // every overload of d returns the result of its own calls: the slot of e gives $2 for h, the slot of b gives $4 for g
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1, $2, $3, $4, $5, $6> = {
      d: ((p0: $1) => NoInfer<$2 & $3>) & ((p0: ((p0: $4) => $5)) => NoInfer<$2 & $3>)
      e: NoInfer<$1>
      f: $6
      g: ((p0: $2) => unknown)
      h: ((p0: $3) => unknown)
    }

    export const $a = <$1, $2, $3, $4, $5, $6>($: $A<$1, $2, $3, $4, $5, $6>) => (b: $1 & ((p0: $6) => unknown)) => {
      const x = $.d(b);
      const y = $.d($.e);
      $.g(x);
      $.h(y);
      b($.f);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)
})

Deno.test('Case 245 test', async () => {
  const sourceCode = `
    const a = (b) => {
      b(async (c) => c)
    }
  `

  // for a variable of unknown shape tsc infers Promise<$1> for an async return, not Promise<Awaited<$1>>
  const expectedOutput = prepareExpectedOutput(`
    export const $a = <$1>(b: ((p0: ((p0: $1) => Promise<$1>)) => unknown)) => {
      b(async (c: $1) => c);
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    $a((f: (p: number) => Promise<number>) => 0)
    $a((f: (p: number) => Promise<number | string>) => 0)

    // the callback returns a promise of its own parameter type
    // @ts-expect-error
    $a((f: (p: number) => Promise<string>) => 0)
  `)
})

Deno.test('Case 246 test', async () => {
  const sourceCode = `
    const a = () => {
      let b = c
      f(b)
      return b
    }
  `

  // c is a source of the let: it keeps its own variable that extends the parameter of f (the receiver), the let itself is not a bound of itself
  const expectedOutput = prepareExpectedOutput(`
    export type $A<$1 extends $2, $2> = {
      c: $1
      f: ((p0: $2) => unknown)
    }

    export const $a = <$1 extends $2, $2>($: $A<$1, $2>) => () => {
      let b = $.c;
      $.f(b);
      return b;
    }
  `)

  const compiledSourceCode = compileSourceCode(sourceCode) as string

  assertEquals(await isValidTypescriptCode(compiledSourceCode), true)
  assertEquals(compiledSourceCode, expectedOutput)

  await assertAcceptsCallers(compiledSourceCode, `
    const r: number = $a({ c: 1, f: (p: number | string) => 0 })()

    // @ts-expect-error
    $a({ c: 1, f: (p: string) => 0 })
  `)
})

Deno.test('Case 247 test', async () => {
  const sourceCode = `
    const a = (c) => {
      for (const r of c) {
        return r
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow must be total or return nothing')
})

Deno.test('Case 248 test', async () => {
  const sourceCode = `
    const a = (c, d) => {
      while (d) {
        return c
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow must be total or return nothing')
})

Deno.test('Case 249 test', async () => {
  const sourceCode = `
    const a = (c) => {
      for (let x = c; x; x = c) {
        return c
      }
    }
  `

  assertThrows(() => compileSourceCode(sourceCode), Error, 'Arrow must be total or return nothing')
})
