// Аудит до traverse (диагностика, не критерий): привязка имён против независимого оракула (по терминам `src/terms.ts`)
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { generate, illTyped, makeRandom, optionsOf, render } from './gen.mjs'
const load = async (p) => import(pathToFileURL(join(tmpdir(), 'holyscript-build', 'src') + '/' + p).href)
const { getTokensFromSourceCode } = await load('lexer.js')
const { parseCst } = await load('cst-parser.js')
const { parseRootCstNode } = await load('parser.js')
const { getRefsDeclarations } = await load('frontend/refs-declarations.js')
const { getTermsDepths } = await load('frontend/terms-depths.js')
const E = await import(new URL('../node_modules/@awerlogus/data-types/lib/either.js', import.meta.url).href)
const parse = (src) => { const t = getTokensFromSourceCode(src); if (t.errors.length > 0) return undefined; const c = parseCst(t.tokens); if (E.isLeft(c)) return undefined; return parseRootCstNode(E.get(c)) }
// оракул: области видимости как цепочка, объявление видно после своего места в блоке, замыкания видят весь блок; глубина параметра = число вложенных стрелок + 1, глобал = 0
const oracle = (root) => {
  const refs = new Map(), depth = new Map()
  const walk = (term, scopes, d) => {
    if (term === undefined || term === null || typeof term !== 'object') return
    if (Array.isArray(term)) { term.forEach((t) => walk(t, scopes, d)); return }
    switch (term.type) {
      case 'arrow-expression': {
        const inner = [...scopes, new Map(term.params.map((p) => [p.name, { decl: p, depth: d + 1 }]))]
        depth.set(term, d)
        // тело разбирается позже: замыкание видит и объявления, сделанные после него в охватывающем блоке
        pending.push(() => walk(term.body, inner, d + 1))
        return
      }
      case 'block-statement': { const inner = [...scopes, new Map()]; term.statements.forEach((s) => walk(s, inner, d)); return }
      case 'basic-for-statement': { const inner = [...scopes, new Map()]; if (term.init !== undefined && term.init !== null) { const init = Array.isArray(term.init) ? term.init : (term.init.type === undefined ? [] : [term.init]); init.forEach((t) => walk(t, inner, d)) } walk(term.condition, inner, d); walk(term.update, inner, d); walk(term.body, inner, d); return }
      case 'let-statement': case 'const-statement': term.declarators.forEach((dc) => { walk(dc.value, scopes, d); scopes.at(-1).set(dc.name, { decl: dc, depth: depth.get(dc.value) ?? d }) }); return
      case 'for-of-statement': case 'for-await-of-statement': { walk(term.iterable, scopes, d); const inner = [...scopes, new Map([[term.declarator.name, { decl: term.declarator, depth: d }]])]; walk(term.body, inner, d); return }
      case 'ref-expression': { for (let i = scopes.length - 1; i >= 0; i--) { const e = scopes[i].get(term.name); if (e !== undefined) { refs.set(term, e.decl); return } } refs.set(term, null); return }
      default: for (const k of Object.keys(term)) if (k !== 'type') walk(term[k], scopes, d)
    }
  }
  const pending = []
  walk(root, [], 1)
  while (pending.length > 0) pending.shift()()
  return { refs }
}
let programs = 0, refMismatch = 0, parseFail = 0
const check = (src) => {
  const root = parse(src); if (root === undefined) { parseFail++; return }
  for (const stmt of root.statements) {
    let actual; try { actual = getRefsDeclarations(stmt) } catch { continue }
    const expected = oracle(stmt).refs
    programs++
    for (const [ref, decl] of expected) if ((actual.get(ref) ?? null) !== decl) { refMismatch++; if (refMismatch < 4) console.log('REF', src.replace(/\s+/g, ' ').slice(0, 160)) ; break }
  }
}
const cases = Array.from(readFileSync(new URL('../src/compiler.test.ts', import.meta.url), 'utf8').matchAll(/Deno\.test\('Case (\d+) test'[\s\S]*?const sourceCode = `([\s\S]*?)`/g)).map((m) => m[2])
cases.forEach(check)
const rng = makeRandom(5), options = optionsOf(['--let', '--cb', '--join', '--shapes', '--ctl', '--ret'])
for (let i = 0; i < 800; i++) { let p = generate(rng, options); while (illTyped(p)) p = generate(rng, options); check(render(p)) }
console.log({ cases: cases.length, programs, parseFail, refMismatch })
