import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { generate, illTyped, makeRandom, optionsOf, render } from './gen.mjs'
const load = async (p) => import(pathToFileURL(join(tmpdir(), 'holyscript-build', 'src') + '/' + p).href)
const { getTokensFromSourceCode } = await load('lexer.js')
const { parseCst } = await load('cst-parser.js')
const { parseRootCstNode } = await load('parser.js')
const { getArrowsReturnedExpressions } = await load('frontend/arrows-returned-expressions.js')
const { getArrowsTotalities } = await load('frontend/arrows-totality.js')
const E = await import(new URL('../node_modules/@awerlogus/data-types/lib/either.js', import.meta.url).href)
const parse = (src) => { const t = getTokensFromSourceCode(src); if (t.errors.length > 0) return undefined; const c = parseCst(t.tokens); if (E.isLeft(c)) return undefined; return parseRootCstNode(E.get(c)) }
// оракул возвращаемых выражений: тело-выражение или `return e` в теле, не заходя во вложенные стрелки
const returned = (root) => {
  const out = new Map()
  const walk = (term, arrow) => {
    if (term === undefined || term === null || typeof term !== 'object') return
    if (Array.isArray(term)) { term.forEach((t) => walk(t, arrow)); return }
    if (term.type === 'arrow-expression') { out.set(term, []); if (term.body.type !== 'block-statement') out.get(term).push(term.body); walk(term.body, term); return }
    if (term.type === 'return-statement' && arrow !== undefined) out.get(arrow).push(term.expression)
    for (const k of Object.keys(term)) if (k !== 'type') walk(term[k], arrow)
  }
  walk(root, undefined)
  return out
}
// оракул полноты: путь «всегда возвращает»: return; if/else — обе ветви; блок — какой-то оператор; цикл — только do-while (тело выполняется хотя бы раз)
const always = (s) => {
  if (s === undefined || s === null) return false
  switch (s.type) {
    case 'return-statement': return true
    case 'block-statement': return s.statements.some(always)
    case 'if-statement': return s.elseStatement !== undefined && s.elseStatement !== null && always(s.thenStatement) && always(s.elseStatement)
    case 'do-while-statement': return always(s.body)
    default: return false
  }
}
const hasReturn = (t) => { if (t === undefined || t === null || typeof t !== 'object') return false; if (Array.isArray(t)) return t.some(hasReturn); if (t.type === 'arrow-expression') return false; if (t.type === 'return-statement' || t.type === 'empty-return-statement') return true; return Object.keys(t).some((k) => k !== 'type' && hasReturn(t[k])) }
const hasEmpty = (t) => { if (t === undefined || t === null || typeof t !== 'object') return false; if (Array.isArray(t)) return t.some(hasEmpty); if (t.type === 'arrow-expression') return false; if (t.type === 'empty-return-statement') return true; return Object.keys(t).some((k) => k !== 'type' && hasEmpty(t[k])) }
const totality = (arrow) => arrow.body.type !== 'block-statement' ? 'total' : !hasReturn(arrow.body) ? 'empty' : (hasEmpty(arrow.body) || !always(arrow.body)) ? 'partial' : 'total'
let programs = 0, retMismatch = 0, totMismatch = 0
const bad = []
const check = (src) => {
  const root = parse(src); if (root === undefined) return
  for (const stmt of root.statements) {
    programs++
    const actualRet = getArrowsReturnedExpressions(stmt), expectedRet = returned(stmt)
    for (const [arrow, exprs] of expectedRet) { const a = actualRet.get(arrow) ?? []; if (a.length !== exprs.length || exprs.some((e) => !a.includes(e))) { retMismatch++; if (retMismatch < 3) console.log('RET', src.replace(/\s+/g, ' ').slice(0, 140)); break } }
    const actualTot = getArrowsTotalities(stmt)
    const arrows = []; const collect = (t) => { if (t === undefined || t === null || typeof t !== 'object') return; if (Array.isArray(t)) { t.forEach(collect); return } if (t.type === 'arrow-expression') arrows.push(t); for (const k of Object.keys(t)) if (k !== 'type') collect(t[k]) }
    collect(stmt)
    for (const arrow of arrows) if (actualTot.get(arrow) !== totality(arrow)) { totMismatch++; if (bad.length < 5) bad.push(src.replace(/\s+/g, ' ').slice(0, 150) + ` | actual=${actualTot.get(arrow)} expected=${totality(arrow)}`); break }
  }
}
Array.from(readFileSync(new URL('../src/compiler.test.ts', import.meta.url), 'utf8').matchAll(/Deno\.test\('Case (\d+) test'[\s\S]*?const sourceCode = `([\s\S]*?)`/g)).forEach((m) => check(m[2]))
const rng = makeRandom(6), options = optionsOf(['--let', '--cb', '--join', '--shapes', '--ctl', '--ret', '--async'])
for (let i = 0; i < 800; i++) { let p = generate(rng, options); while (illTyped(p)) p = generate(rng, options); check(render(p)) }
console.log({ programs, retMismatch, totMismatch }); bad.forEach((b) => console.log(b))
// циклы: тело может не выполниться ни разу, поэтому `return` только в теле цикла не делает стрелку полной (кроме do-while)
for (const src of ['const a = (c) => { for (const r of c) { return r } }', 'const a = (c, d) => { while (d) { return c } }', 'const a = (c) => { for (let x = c; x; x = c) { return c } }', 'const a = (c, d) => { do { return c } while (d) }']) {
  const root = parse(src); const arrowNode = root.statements[0].value
  console.log(totality(arrowNode) === getArrowsTotalities(root.statements[0]).get(arrowNode) ? 'ok      ' : 'MISMATCH', `ожидание ${totality(arrowNode)}, компилятор ${getArrowsTotalities(root.statements[0]).get(arrowNode)}:`, src)
}
