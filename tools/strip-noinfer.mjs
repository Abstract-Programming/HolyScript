// Эксперимент (журнал 1.63): печать эталона без всех обёрток `NoInfer` против истины tsc на тех же входах (`judge` с `extra`-функцией). Использование: node tools/strip-noinfer.mjs [программ на режим] [сид]
import { generate, makeRandom, render, optionsOf, illTyped } from './gen.mjs'
import { judge } from './judge.mjs'
const flags = [['--let', '--cb', '--shapes', '--locals', '--nest', '--async'], ['--let', '--cb', '--shapes', '--locals', '--ctl', '--wide'], ['--cb', '--shapes', '--nest']]
// убрать все обёртки NoInfer<…> со сбалансированными скобками
const unwrap = (text) => { let at; while ((at = text.indexOf('NoInfer<')) !== -1) { let depth = 1, i = at + 8; while (depth > 0) { depth += text[i] === '<' ? 1 : text[i] === '>' && text[i - 1] !== '=' ? -1 : 0; i++ } text = text.slice(0, at) + text.slice(at + 8, i - 1) + text.slice(i) } return text }
const budget = Number(process.argv[2] ?? 20); const seedBase = Number(process.argv[3] ?? 8100)
const total = { programs: 0, stripped: 0, samples: 0, truth: 0, refUnsound: 0, refIncomplete: 0, extraUnsound: 0, extraIncomplete: 0 }
flags.forEach((f, k) => { const o = optionsOf(f); for (let i = 1, n = 0; n < budget && i < budget * 4; i++) { const p = generate(makeRandom(seedBase * (k + 1) + i), o); if (illTyped(p)) continue; n++
  const code = render(p); let changed = false
  try {
    const r = judge(code, 60, 5, (header) => { const out = unwrap(header); changed = out !== header; return out })
    if (r.unsupported) continue
    total.programs++; total.stripped += changed ? 1 : 0
    if (!changed) continue
    total.samples += r.total; total.truth += r.truth; total.refUnsound += r.referenceUnsound; total.refIncomplete += r.referenceIncomplete; total.extraUnsound += r.extraUnsound; total.extraIncomplete += r.extraIncomplete
    if (r.extraUnsound > r.referenceUnsound || r.extraIncomplete > r.referenceIncomplete) console.log('--- хуже эталона:', code.replace(/\n/g, ' '), `ref ${r.referenceUnsound}/${r.referenceIncomplete}, без NoInfer ${r.extraUnsound}/${r.extraIncomplete}`)
  } catch (e) {} } })
console.log(JSON.stringify(total))
