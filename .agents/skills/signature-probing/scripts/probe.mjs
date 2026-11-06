// Probe emitted signatures against the ground truth of the implementation body.
//
// Edit CONFIG for the test under probe, then run:
//   node .agents/skills/signature-probing/scripts/probe.mjs
// Writes /tmp/signature-probe.ts and /tmp/signature-probe-tsc.log.
//
// Ground truth is the body executed with concrete values, not the signature.
// Keep the scope of the skill: no generics, no overloads, no `this`,
// no untyped lambdas, no `any` in the inputs.
//
// Everything below CONFIG is shape-agnostic: a case is an arbitrary list of
// declarations, and the argument list lives in `truth` / `variants[].call`.

import { writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const CONFIG = {
  // Each variant is checked on its own call. The declarations come from the case.
  // `decl` may span several lines: block boundaries are recorded after splitting on newlines.
  // Variant declarations share one scope: every variant must declare a distinct identifier.
  // A case may carry its own `call`, which overrides `variants[].call`.
  variants: [
    {
      name: 'unions-in-params',
      decl: `declare const $a: <$1, $2, $3>(
        b: NoInfer<$1> & ((p0: $1 | $2, p1: $2 | $3) => unknown),
        c: NoInfer<$2>,
        d: NoInfer<$3>
      ) => void`,
      call: '$a(b, c, d)',
    },
    {
      name: 'one-param-per-pos',
      decl: 'declare const $candidate: <$1, $2>(b: NoInfer<$1> & ((p0: $1, p1: $2) => unknown), c: NoInfer<$1 & $2>, d: NoInfer<$2>) => void',
      call: '$candidate(b, c, d)',
    },
  ],
  // One line per call the compiled body performs, same arguments, same order.
  truth: ['b(b, c)', 'b(c, d)'],
  // `decls` is emitted verbatim inside the block, so it may hold any number of declarations,
  // single-line or multi-line.
  cases: [
    { id: 'union-first-param', decls: ['const b = (x: number | object, y: string | number) => 0', 'const c = 1 as number', "const d = 'x' as string"] },
    { id: 'union-first-param-numbers', decls: ['const b = (x: number | object, y: string | number) => 0', 'const c = 1 as number', 'const d = 2 as number'] },
    { id: 'object-param-primitive-c', decls: ['const b = (x: object, y: {}) => 0', 'const c = 1 as number', "const d = 'x' as string"] },
    { id: 'unknown-params', decls: ['const b = (x: unknown, y: unknown) => 1', 'const c = 1', "const d = 'x'"] },
    { id: 'number-second-param', decls: ['const b = (x: unknown, y: number) => 1', 'const c = 1 as number', 'const d = 2 as number'] },
    { id: 'optional-second-param', decls: ['const b = (x: unknown, y?: number) => 1', 'const c = 1 as number', 'const d = 2 as number'] },
    { id: 'rest-param', decls: ['const b = (x: unknown, ...y: Array<unknown>) => 1', 'const c = 1', "const d = 'x'"] },
    { id: 'readonly-tuple-param', decls: ['const b = (x: unknown, y: readonly [number, string]) => 1', 'const c = [1, "x"] as const', 'const d = [2, "y"] as const'] },
    { id: 'reject-self-param', decls: ['const b = (x: number, y: unknown) => 1', 'const c = 1', "const d = 'x'"] },
    { id: 'reject-c-param', decls: ['const b = (x: object, y: unknown) => 1', 'const c = 1 as number', "const d = 'x'"] },
    { id: 'reject-d-param', decls: ['const b = (x: unknown, y: number) => 1', 'const c = 1 as number', "const d = 'x'"] },
  ],
}

// Another shape, kept as a reminder that the config is rewritten per test:
// the compiled body calls services on an object, and the callers pass that object.
//
// const CONFIG = {
//   variants: [
//     { name: 'current', decl: 'declare const $a: <$1, $2>($: { c: NoInfer<$1> & ((p0: $2) => unknown); d: ((p0: $1) => unknown) }) => (b: $2) => void', call: '$a({ c, d })(b)' },
//   ],
//   truth: ['c(b)', 'd(c)'],
//   cases: [
//     { id: 'narrow-d-param', decls: ['const b = 1 as number', 'const c = (x: number) => "a" as "a"', "const d = (g: (x: number) => 'b') => 0"] },
//   ],
// }

const PROBE_FILE = '/tmp/signature-probe.ts'
const LOG_FILE = '/tmp/signature-probe-tsc.log'
const PROBE_DIR = '/tmp'

const isOutOfScope = (probeCase) => probeCase.decls.some((declaration) => /\bany\b/.test(declaration))

// Two variants declaring the same identifier would make every later column test the first declaration,
// while the redeclaration error lands at the top of the file and maps to no case: refuse to run instead.
const declaredIdentifier = (decl) => /declare const (\$[\w$]+)/.exec(decl)?.[1] ?? null
const variantOwners = new Map()

for (const variant of CONFIG.variants) {
  const identifier = declaredIdentifier(variant.decl)

  if (!!identifier && variantOwners.has(identifier)) {
    throw new Error(`variants '${variantOwners.get(identifier)}' and '${variant.name}' both declare ${identifier}`)
  }

  if (!!identifier) {
    variantOwners.set(identifier, variant.name)
  }
}

// Block boundaries are physical line numbers, so multi-line declarations are expanded before counting.
const lines = CONFIG.variants.flatMap((variant) => variant.decl.split('\n'))
const blocks = []

const pushBlock = (kind, id, body) => {
  lines.push(`// @block ${kind} ${id}`)

  const start = lines.length + 1

  lines.push('{', ...body.flatMap((line) => line.split('\n')).map((line) => `  ${line}`), '}')
  blocks.push({ id, kind, start, end: lines.length })
}

const scopeDropped = []

for (const probeCase of CONFIG.cases) {
  if (isOutOfScope(probeCase)) {
    scopeDropped.push(probeCase.id)

    continue
  }

  pushBlock('truth', probeCase.id, [...probeCase.decls, ...CONFIG.truth])

  for (const variant of CONFIG.variants) {
    pushBlock(variant.name, probeCase.id, [...probeCase.decls, probeCase.call ?? variant.call])
  }
}

lines.push('')
writeFileSync(PROBE_FILE, lines.join('\n'))

const result = spawnSync(
  'tsc',
  ['--noEmit', '--strict', '--skipLibCheck', '--target', 'esnext', '--ignoreConfig', PROBE_FILE],
  { encoding: 'utf8', cwd: PROBE_DIR },
)
const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
const diagnostics = []

writeFileSync(LOG_FILE, output)

for (const line of output.split('\n')) {
  const match = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(line.trim())

  if (!!match) {
    diagnostics.push({ line: Number(match[2]), code: match[4], message: match[5] })
  }
}

const failures = new Map()

for (const block of blocks) {
  failures.set(`${block.id}::${block.kind}`, [])
}

for (const diagnostic of diagnostics) {
  const block = blocks.find((candidate) => diagnostic.line >= candidate.start && diagnostic.line <= candidate.end)

  if (!!block) {
    failures.get(`${block.id}::${block.kind}`).push(diagnostic)
  } else {
    console.log(`unmapped diagnostic at line ${diagnostic.line}: ${diagnostic.message}`)
  }
}

const pad = (value, length) => String(value).padEnd(length)
const classify = (accepted, truthAccepted) => {
  if (accepted === truthAccepted) {
    return 'consistent'
  }

  return accepted ? 'UNSOUND' : 'IMPRECISE'
}
const tally = new Map(CONFIG.variants.map((variant) => [variant.name, { consistent: 0, mismatch: 0 }]))
const mismatches = []
const header = ['case', 'direct', ...CONFIG.variants.map((variant) => variant.name)]
const rows = []

for (const probeCase of CONFIG.cases) {
  if (scopeDropped.includes(probeCase.id)) {
    continue
  }

  const truthAccepted = failures.get(`${probeCase.id}::truth`).length === 0
  const truthMessage = failures.get(`${probeCase.id}::truth`)[0]?.message ?? 'direct calls are valid'
  const verdicts = CONFIG.variants.map((variant) => {
    const own = failures.get(`${probeCase.id}::${variant.name}`)
    const accepted = own.length === 0
    const verdict = classify(accepted, truthAccepted)
    const counters = tally.get(variant.name)

    if (verdict === 'consistent') {
      counters.consistent += 1
    } else {
      counters.mismatch += 1
      mismatches.push({
        id: probeCase.id,
        variant: variant.name,
        verdict,
        message: verdict === 'UNSOUND' ? truthMessage : own[0]?.message ?? 'no diagnostic',
      })
    }

    return accepted ? 'ok' : 'rejected'
  })

  rows.push([probeCase.id, truthAccepted ? 'ok' : 'rejected', ...verdicts])
}

const widths = header.map((_, column) => Math.max(...[header, ...rows].map((row) => row[column].length)))
const printRow = (row) => console.log(row.map((cell, column) => pad(cell, widths[column])).join(' '))

console.log('')
printRow(header)

for (const row of rows) {
  printRow(row)
}

if (scopeDropped.length > 0) {
  console.log(`\ndropped as out of scope: ${scopeDropped.join(', ')}`)
}

console.log('\ncounters:')

for (const [name, counters] of tally) {
  console.log(`  ${pad(name, 22)} ${counters.consistent} consistent / ${counters.mismatch} mismatch`)
}

if (mismatches.length > 0) {
  console.log('\nmismatches:')

  for (const mismatch of mismatches) {
    console.log(`\n[${mismatch.id} | ${mismatch.variant} | ${mismatch.verdict}] ${mismatch.message.slice(0, 220)}`)
  }
}

console.log(`\nprobe: ${PROBE_FILE}\nlog:   ${LOG_FILE}`)
