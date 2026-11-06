// Check the assembled block of one compiled-output test: expectedOutput + assertAcceptsCallers.
//
//   node .agents/skills/signature-probing/scripts/check-case.mjs <case number> [path to compiler.test.ts]
//
// Extracts both template strings from `Case N test`, applies the same four-space strip as `prepareExpectedOutput`,
// and runs tsc twice from /tmp (no tsconfig, see SKILL.md):
//   with directives    — must exit 0 (an unused directive is TS2578; a directive covers only the NEXT line, so a group
//                        of lines under one directive fails here);
//   without directives — must report errors on exactly the lines that follow a `@ts-expect-error`.
// Prints every directive with the decisive tsc message so each message can be compared with its comment.
// Does not run the test suite and does not need the compiler: expectedOutput is the pinned signature.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const [, , caseNumber, testPathArgument] = process.argv

if (caseNumber === undefined) {
  console.error('usage: check-case.mjs <case number> [compiler.test.ts]')
  process.exit(2)
}

const testPath = resolve(testPathArgument ?? 'src/compiler.test.ts')
const test = readFileSync(testPath, 'utf8')
const start = test.indexOf(`Deno.test('Case ${caseNumber} test'`)

if (start < 0) {
  console.error(`Case ${caseNumber} not found in ${testPath}`)
  process.exit(2)
}

const next = test.indexOf("Deno.test('Case ", start + 1)
const block = test.slice(start, next < 0 ? undefined : next)
const prepare = (text) => text.split('\n').map((line) => line.slice(4)).join('\n').trim()
const expected = /const expectedOutput = prepareExpectedOutput\(`([\s\S]*?)`\)/.exec(block)?.[1]
const callers = /assertAcceptsCallers\(compiledSourceCode, `([\s\S]*?)`\)/.exec(block)?.[1] ?? ''

if (expected === undefined) {
  console.error('expectedOutput not found')
  process.exit(2)
}

const withDirectives = `${prepare(expected)}\n\n${prepare(callers)}`.split('\n')
const directiveLines = withDirectives.flatMap((line, index) => (line.includes('@ts-expect-error') ? [index + 1] : []))
const withoutDirectives = withDirectives.map((line) => (line.includes('@ts-expect-error') ? '//' : line))

mkdirSync('/tmp/signature-check', { recursive: true })

const run = (name, lines) => {
  const file = `/tmp/signature-check/case-${caseNumber}-${name}.ts`

  writeFileSync(file, lines.join('\n'))

  const result = spawnSync('node', [resolve('node_modules/.bin/tsc'), '--noEmit', '--strict', '--skipLibCheck', '--target', 'esnext', '--ignoreConfig', file], { cwd: '/tmp/signature-check', encoding: 'utf8' })
  const errors = new Map()

  for (const line of `${result.stdout}\n${result.stderr}`.split('\n')) {
    const match = /\((\d+),\d+\): error (TS\d+): (.*)$/.exec(line)

    if (match) {
      errors.set(Number(match[1]), `${match[2]} ${match[3]}`.slice(0, 200))
    }
  }

  return errors
}

const withErrors = run('with', withDirectives)
const withoutErrors = run('without', withoutDirectives)

let failed = false

for (const [line, message] of withErrors) {
  failed = true
  console.log(`FAIL with directives, line ${line}: ${message}`)
  console.log(`  -> ${withDirectives[line - 1]?.trim()}`)

  if (directiveLines.some((directive) => directive < line && withDirectives.slice(directive, line - 1).every((between) => !between.includes('@ts-expect-error') && between.trim() !== ''))) {
    console.log('  hint: a @ts-expect-error covers only the next line; put one directive before every rejected call')
  }
}

const expectedLines = new Set(directiveLines.map((line) => line + 1))

for (const line of expectedLines) {
  if (!withoutErrors.has(line)) {
    failed = true
    console.log(`FAIL without directives: line ${line} is accepted but marked @ts-expect-error: ${withDirectives[line - 1]?.trim()}`)
  }
}

for (const [line, message] of withoutErrors) {
  if (!expectedLines.has(line)) {
    failed = true
    console.log(`FAIL without directives: unexpected error on line ${line}: ${message}`)
  }
}

for (const line of directiveLines) {
  console.log(`${withDirectives[line - 1].trim()}\n    ${withDirectives[line]?.trim()}\n    => ${withoutErrors.get(line + 1) ?? 'no error'}`)
}

console.log(failed ? `Case ${caseNumber}: FAILED` : `Case ${caseNumber}: OK (${directiveLines.length} rejected calls)`)
process.exit(failed ? 1 : 0)
