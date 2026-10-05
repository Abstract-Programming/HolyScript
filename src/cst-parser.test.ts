import * as E from '@awerlogus/data-types/lib/either.js'
import { getTokensFromSourceCode } from './lexer.ts'
import { assertEquals } from 'jsr:@std/assert'
import { parseCst } from './cst-parser.ts'

// SECTION Library

const isValidSourceCode = (sourceCode: string) => E.isRight(parseCst(getTokensFromSourceCode(sourceCode).tokens))

const expectValidSourceCode = (sourceCode: string) => { assertEquals(isValidSourceCode(sourceCode), true) }

const expectInvalidSourceCode = (sourceCode: string) => { assertEquals(isValidSourceCode(sourceCode), false) }

const expectValidCases = (cases: ReadonlyArray<string>) => { cases.forEach(expectValidSourceCode) }

const expectInvalidCases = (cases: ReadonlyArray<string>) => { cases.forEach(expectInvalidSourceCode) }

// SECTION Tests

Deno.test('root-declarations', () => {
  expectValidCases([
    'const a = (b) => { c(b) }',
    'const a = (b) => { c(b); d(b) }',
    'const a = (b, c, d) => { e(b, c, d) }',
    'const a = (b) => { b }\nconst c = (d) => { d }',
    'const a = (b) => { b }\r\nconst c = (d) => { d }',
  ])
})

Deno.test('return-statements', () => {
  expectValidCases([
    'const a = (b) => { return c(b) }',
    'const a = (b) => { return }',
    'const a = (b) => { return b && c }',
    'const a = (b) => { return\n c(b) }',
    'const a = (b) => { return; }',
    'const a = (b) => { return b = b }',
    'const a = (b) => { return (c) => c }',
    'const a = (b) => { return c() }',
    'const a = (b) => { return await c() }',
    'const a = (b) => { if (b) { return c } }',
  ])
})

Deno.test('unary-expressions', () => {
  expectValidCases([
    'const a = (b) => { !b }',
    'const a = (b) => { !!b }',
    'const a = (b) => { await b }',
    'const a = (b) => { await await b }',
    'const a = (b) => { !await b }',
    'const a = (b) => { await !b }',
    'const a = (b) => { !c(b) }',
    'const a = (b) => { !await !b }',
    'const a = (b) => { !(b || c) }',
    'const a = (b) => { await (b) }',
  ])
})

Deno.test('logical-operators', () => {
  expectValidCases([
    'const a = (b) => { b && c }',
    'const a = (b) => { b || c }',
    'const a = (b) => { b && c || d }',
    'const a = (b) => { b || c && d || e }',
    'const a = (b) => { b && (c || d) }',
    'const a = (b) => { (b || c) && d }',
  ])
})

Deno.test('call-expressions', () => {
  expectValidCases([
    'const a = (b) => { c(b) }',
    'const a = (b) => { c(b)(d) }',
    'const a = (b) => { c() }',
    'const a = (b) => { c(b, d) }',
    'const a = (b) => { c()() }',
    'const a = (b) => { (c(b))(d) }',
    'const a = (b) => { c((d) => d) }',
    'const a = (b) => { c(async (d) => d) }',
  ])
})

Deno.test('assignment-expressions', () => {
  expectValidCases([
    'const a = (b) => { b = b }',
    'const a = (b) => { b = b = b }',
    'const a = (b) => { const c = b = b }',
    'const a = (b) => { c(b = b) }',
    'const a = (b) => { c((b = b)) }',
    'const a = (b) => { if (b = b) { c() } }',
    'const a = (b) => { while (b = b) { c() } }',
    'const a = (b) => { c = ((d) => d) }',
  ])
})

Deno.test('parenthesized-expressions', () => {
  expectValidCases([
    'const a = (b) => { (b) }',
    'const a = (b) => { (b || c) && d }',
    'const a = (b) => { ((b)) }',
    'const a = (b) => { ((c) => c)(b) }',
  ])
})

Deno.test('arrow-functions', () => {
  expectValidCases([
    'const a = (b) => { (c) => c }',
    'const a = async (b) => { await c(b) }',
    'const a = async (b) => { c(await b) }',
    'const a = async (b) => b',
    'const a = async (b) => await b',
    'const a = async () => b',
    'const a = (b) => b',
    'const a = (b) => b = b',
    'const a = (b) => (c) => c',
    'const a = () => { b }',
    'const a = (b, b) => { b }',
  ])
})

Deno.test('control-flow-statements', () => {
  expectValidCases([
    'const a = (b) => { if (b) { c() } }',
    'const a = (b) => { if (b) { c() } else { d() } }',
    'const a = (b) => { if (b) { c() } else if (b) { c() } else { d() } }',
    'const a = (b) => { if (b) c() }',
    'const a = (b) => { while (b) { c() } }',
    'const a = (b) => { while (b) c() }',
    'const a = (b) => { do { c() } while (b) }',
    'const a = (b) => { do { } while (b) }',
    'const a = (b) => { for (const c of b) { c() } }',
    'const a = (b) => { for (const c of d(b)) { c() } }',
    'const a = (b) => { for (const c of (d)) { c() } }',
    'const a = (b) => { for (let c = b; c; c = c) { c() } }',
    'const a = (b) => { for (let c = b, d = b; c; c = c, d = d) { c() } }',
    'const a = (b) => { for (c = b, d = b; c; c = c, d = d) { c() } }',
    'const a = (b) => { for (c = b, d(b); c; c = c) { c() } }',
    'const a = (b) => { for (c(b); b; c(b)) { c() } }',
    'const a = (b) => { for (let c = b; c; c = c, d = d) { c() } }',
    'const a = (b) => { for (const c of b) c() }',
    'const a = async (b) => { for (const c of b) { await c(c) } }',
    'const a = (b) => { for (let c = b, d = b; c; c = c, d = d) { } }',
    'const a = (b) => { for (let c = b, d = b; c; c = c) { let e = c; e = e } }',
    'const a = (b) => { for (;;) { c() } }',
    'const a = (b) => { for (;;) c = c }',
    'const a = (b) => { for (let c = b; c; c = c) { let d = c; d = d } }',
    'const a = (b) => { { c() } }',
    'const a = (b) => { }',
  ])
})

Deno.test('statement-separators', () => {
  expectValidCases([
    'const a = (b) => { c(b); d(b) }',
    'const a = (b) => { c(b)\nd(b) }',
    'const a = (b) => { c(b);; d(b) }',
    'const a = (b) => { if (b) { } c(b) }',
  ])

  expectInvalidCases([
    'const a = (b) => { c(b) d(b) }',
  ])
})

Deno.test('variable-declarations', () => {
  expectValidCases([
    'const a = (b) => { let c = b }',
    'const a = (b) => { let c = b; c = c }',
    'const a = (b) => { let c = b, d = b }',
    'const a = (b) => { let c = b, d = b; c = d }',
    'const a = (b) => { const c = b, d = b }',
    'const a = (b) => { const c = b, d = b; c = d }',
    'const a = (b) => { let c = b = b }',
    'const a = (b) => { const c = d(b) }',
    'const a = (b) => { let c = b, d = c }',
    'const a = (b) => { b; ; }',
  ])
})

Deno.test('invalid-expressions', () => {
  expectInvalidCases([
    'const a = b => b',
    'const a = (b) => { b, }',
    'const a = (b) =>',
    'const a = (b) => { (b }',
    'const a = (b) => { b) }',
    'const a = (b) => { () }',
    'const a = (b) => { await = b }',
  ])
})

Deno.test('invalid-syntax', () => {
  expectInvalidCases([
    'const a = (b) => { f(b,) }',
    'const a = (b) => { f(,) }',
    'const a = (b,) => { b }',
    'const a = (b) => { for (const c = b; c; c = c) { c() } }',
    'const a = (b) => { for (let c of b) { c() } }',
    'const a = (b) => { let c }',
    'const a = (b) => { for (const c = b; c; c = c) { c() } }',
    'const a = (b) => { for (let c = b, d(b); c; c = c) { c() } }',
    'const a = (b) => { let c = b, }',
    'const a = (b) => { let c = b, d }',
    'const a = (b) => { const c = b, d }',
    'const a = (b) => { { ; } }',
    'const a = (b) => { for (let c = b, d = b,) { } }',
    'const a = (b) => { for (let c = b; c) { } }',
    'const a = (b) => { for (; b; c() d()) { } }',
    'const a = (b) => { for (c = b, d = b,) { } }',
    'const a = (of) => of',
    'const a = (if) => b',
    'const a = (b) => { (async b) => b }',
  ])
})

Deno.test('invalid-assignments', () => {
  expectInvalidCases([
    'const a = (b) => { f(b) = b }',
    'const a = (b) => { (b) = b }',
    'const a = (b) => { !b = c }',
    'const a = (b) => { b && c = d }',
    'const a = (b) => { b || c = d }',
  ])
})

Deno.test('invalid-root', () => {
  expectInvalidCases([
    'let a = (b) => { b }',
    'const a = b',
    'const a = 1',
    'const a = (b) => { b } const c = (d) => { d }',
    'const a = (b) => { b }; const c = (d) => { d }',
    'const a = (b) => { b };',
    'const a = (b) => { b }, c = (d) => { d }',
    'const a = (b) => { do c() while (b) }',
  ])
})
