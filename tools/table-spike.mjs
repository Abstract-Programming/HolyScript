// Эксперимент «таблица решений» (журнал 1.56): определяется ли расстановка `NoInfer` вокруг вхождения переменной в сигнатуре эталона
// локальным контекстом вхождения? Признаки — положение, полярность, соседи, число вхождений, уровень объявления; метка — вхождение внутри `NoInfer`.
// Дерево решений обучается на сигнатурах одной выгрузки и проверяется на сигнатурах другой (`JUDGE_ROWS`). Использование:
//   node tools/table-spike.mjs обучение.jsonl проверка.jsonl [--depth N] [--leaf N] [--compiler]
import { readFileSync } from 'node:fs'
import { parsedOf, modelWith, assignable, parseType } from './tsmodel.mjs'

const argv = process.argv.slice(2)
const files = argv.filter((arg) => arg.endsWith('.jsonl'))
const value = (flag, fallback) => argv.includes(flag) ? Number(argv[argv.indexOf(flag) + 1]) : fallback
const maxDepth = value('--depth', 5)
const minLeaf = value('--leaf', 6)
const compiler = argv.includes('--compiler')
const withResults = argv.includes('--results') // цель — и принятие, и точность результата (строки с `resultDeclaration`)
const forced = argv.includes('--forced') // метки из модели: вынужденно ли текущее решение (переключение ухудшает согласие с tsc)
const target = argv.includes('--decl') ? 'decl' : 'noinfer'

const crossed = argv.includes('--cross') // обучение по эталону, проверка по компилятору
const allRows = new Map()
const signatures = (file, useCompiler = compiler) => {
  const seen = new Map()
  const lines = readFileSync(file, 'utf8').trim().split('\n')
  // печать с результатом общая для всех строк программы (в строках с отвергнутым входом результата нет)
  const resultOf = new Map(lines.map((text) => JSON.parse(text)).filter((raw) => raw.resultDeclaration !== undefined).map((raw) => [raw.source, raw.resultDeclaration]))

  for (const line of lines) {
    const raw = JSON.parse(line)
    const row = useCompiler ? { ...raw, declaration: raw.compilerDeclaration } : (withResults ? (resultOf.has(raw.source) ? { ...raw, declaration: resultOf.get(raw.source) } : undefined) : raw)

    if (row === undefined) {
      continue
    }

    if (!seen.has(row.declaration)) {
      seen.set(row.declaration, row)
    }

    allRows.set(row.declaration, [...(allRows.get(row.declaration) ?? []), row])
  }

  return Array.from(seen.values())
}

const cap = (n, limit) => Math.min(n, limit)

// переключатель обёртки `NoInfer` на i-м вхождении переменной (порядок обхода — как в `sitesOf`)
const toggled = (parsed, target) => {
  let n = 0
  let hit = false
  const walk = (type) => {
    switch (type.k) {
      case 'var': {
        const index = n++

        if (index === target) {
          hit = true

          return { k: 'noinfer', t: type }
        }

        return type
      }

      case 'noinfer': {
        if (type.t.k === 'var') {
          const index = n++

          if (index === target) {
            hit = true

            return type.t
          }

          return type
        }

        return { ...type, t: walk(type.t) }
      }

      case 'union': case 'inter': return { ...type, ts: type.ts.map(walk) }
      case 'ref': return { ...type, args: type.args.map(walk) }
      case 'obj': return { ...type, props: new Map(Array.from(type.props, ([name, prop]) => [name, walk(prop)])) }
      case 'arrow': return { ...type, params: type.params.map(walk), ret: walk(type.ret) }
      case 'cond': return { ...type, a: walk(type.a), b: walk(type.b) }
      default: return type
    }
  }
  const aliasHere = parsed.alias !== undefined
  let alias = parsed.alias
  // порядок как в sitesOf: параметр `$` заменяется псевдонимом на своём месте
  const levels = parsed.levels.map((level) => ({ ...level, params: level.params.map((param) => {
    if (param.name === '$' && aliasHere) {
      alias = walk(parsed.alias)

      return param
    }

    return { ...param, type: walk(param.type) }
  }) }))

  return hit ? { ...parsed, levels, alias } : undefined
}

const mismatches = (rows, parsed) => rows.slice(0, value('--rows', 12)).reduce((sum, row) => {
  try {
    const verdict = modelWith(row, parsed)

    if (verdict.accepts !== row.truth) {
      return sum + 1
    }

    if (withResults && row.truth && verdict.result !== undefined && row.truthResult !== undefined) {
      const truthType = parseType(row.truthResult.replace(/;\s*}/g, ' }').replace(/; /g, ', '))

      return sum + (assignable(verdict.result, truthType) && assignable(truthType, verdict.result) ? 0 : 1)
    }

    return sum
  } catch {
    return sum + 1
  }
}, 0)

// вхождения переменных одной сигнатуры с признаками и меткой
const sitesOf = (row) => {
  const parsed = parsedOf(row)
  const declared = new Map()

  parsed.levels.forEach((level, index) => level.generics.forEach((generic) => declared.set(generic.name, { level: index, bound: generic.bound !== undefined })))

  const occurrences = new Map()
  const sites = []

  const walk = (type, context) => {
    switch (type.k) {
      case 'var': {
        occurrences.set(type.n, (occurrences.get(type.n) ?? 0) + 1)
        sites.push({ name: type.n, context, order: occurrences.get(type.n) })

        return
      }

      case 'noinfer': walk(type.t, { ...context, noInfer: true, parent: 'noinfer' }); return
      case 'union': case 'inter': {
        const members = type.ts
        const info = {
          sibArrow: members.some((member) => member.k === 'arrow'),
          sibVars: members.filter((member) => member.k === 'var').length,
          sibForm: members.some((member) => member.k === 'ref' || member.k === 'arrow'),
          sibNoInfer: members.some((member) => member.k === 'noinfer'),
          size: members.length,
        }

        members.forEach((member) => walk(member, { ...context, parent: type.k, ...info }))

        return
      }

      case 'ref': type.args.forEach((arg) => walk(arg, { ...context, parent: 'ref', sibArrow: false, sibVars: 0, sibForm: false, sibNoInfer: false, size: 1 })); return
      case 'obj': type.props.forEach((prop) => walk(prop, { ...context, parent: 'obj', sibArrow: false, sibVars: 0, sibForm: false, sibNoInfer: false, size: 1 })); return
      case 'arrow':
        type.params.forEach((param) => walk(param, { ...context, parent: 'arrowParam', depth: context.depth + 1, polarity: -context.polarity, inResult: false, sibArrow: false, sibVars: 0, sibForm: false, sibNoInfer: false, size: 1 }))
        walk(type.ret, { ...context, parent: 'arrowRet', depth: context.depth + 1, inResult: true, sibArrow: false, sibVars: 0, sibForm: false, sibNoInfer: false, size: 1 })

        return

      case 'cond': walk(type.a, { ...context, parent: 'cond' }); walk(type.b, { ...context, parent: 'cond' }); return
      default:
    }
  }

  const base = (level) => ({ level, depth: 0, polarity: 1, inResult: false, noInfer: false, parent: 'top', sibArrow: false, sibVars: 0, sibForm: false, sibNoInfer: false, size: 1 })

  parsed.levels.forEach((level, index) => level.params.forEach((param) => walk(param.type === undefined ? param : (param.name === '$' && parsed.alias !== undefined ? parsed.alias : param.type), base(index))))

  if (target === 'decl') {
    // решение «на каком уровне объявлена переменная» — по одной записи на переменную
    return Array.from(declared, ([name, decl]) => {
      const own = sites.filter((site) => site.name === name)
      const levels = own.map((site) => site.context.level)
      const first = Math.min(...levels, 99)
      const last = Math.max(...levels, -1)
      const where = decl.level < first ? 'раньше первого' : decl.level === first ? 'на первом' : 'позже первого'

      return {
        label: own.length === 0 ? 'не используется' : where,
        features: {
          вхождений: String(cap(own.length, 5)),
          уровней_использования: String(cap(new Set(levels).size, 3)),
          есть_граница: String(decl.bound),
          в_результате: String(own.some((site) => site.context.inResult)),
          минус: String(own.some((site) => site.context.polarity < 0)),
          плюс: String(own.some((site) => site.context.polarity > 0)),
          в_NoInfer: String(own.some((site) => site.context.noInfer)),
          родитель_первого: own[0]?.context.parent ?? '-',
          первый_уровень: String(cap(first === 99 ? 0 : first, 3)),
          уровень_объявления: String(cap(decl.level, 3)),
          в_объединении: String(own.some((site) => site.context.parent === 'union')),
          в_пересечении: String(own.some((site) => site.context.parent === 'inter')),
        },
      }
    })
  }

  const baseline0 = forced ? mismatches(allRows.get(row.declaration), parsed) : 0

  return sites.map((site, siteIndex) => {
    const decl = declared.get(site.name)
    const relation = decl === undefined ? 'нет' : decl.level < site.context.level ? 'раньше' : decl.level === site.context.level ? 'тот же' : 'позже'

    return {
      label: forced ? (() => {
        const current = site.context.noInfer ? 'NoInfer' : 'голая'
        const variant = toggled(parsed, siteIndex)

        if (variant === undefined) {
          return 'не переключается'
        }

        return mismatches(allRows.get(row.declaration), variant) > baseline0 ? current : 'свободно'
      })() : (site.context.noInfer ? 'NoInfer' : 'голая'),
      features: {
        относительный_уровень: relation,
        родитель: site.context.parent,
        глубина: String(cap(site.context.depth, 3)),
        полярность: site.context.polarity > 0 ? '+' : '-',
        в_результате: String(site.context.inResult),
        сосед_стрелка: String(site.context.sibArrow),
        соседей_переменных: String(cap(site.context.sibVars, 3)),
        сосед_форма: String(site.context.sibForm),
        сосед_NoInfer: String(site.context.sibNoInfer),
        размер_группы: String(cap(site.context.size, 4)),
        вхождений: String(cap(occurrences.get(site.name), 5)),
        первое_вхождение: String(site.order === 1),
        есть_граница: String(decl?.bound ?? false),
        уровень_параметра: String(cap(site.context.level, 3)),
      },
    }
  })
}

const gather = (file, useCompiler) => signatures(file, useCompiler).slice(0, value('--sigs', 100000)).flatMap((row) => { try { return sitesOf(row) } catch { return [] } })
const train = gather(files[0], false)
const test = gather(files[1], compiler || crossed)
const count = (items) => items.reduce((map, item) => map.set(item.label, (map.get(item.label) ?? 0) + 1), new Map())
const majority = (items) => Array.from(count(items)).sort((a, b) => b[1] - a[1])[0]?.[0]
const entropy = (items) => Array.from(count(items).values()).reduce((sum, n) => sum - (n / items.length) * Math.log2(n / items.length), 0)

const build = (items, depth, used) => {
  const label = majority(items)
  const pure = new Set(items.map((item) => item.label)).size === 1

  if (pure || depth === 0 || items.length < minLeaf * 2) {
    return { leaf: label, n: items.length, wrong: items.filter((item) => item.label !== label).length }
  }

  let best
  const base = entropy(items)

  for (const feature of Object.keys(items[0].features)) {
    const groups = new Map()

    items.forEach((item) => groups.set(item.features[feature], [...(groups.get(item.features[feature]) ?? []), item]))

    if (groups.size < 2 || Array.from(groups.values()).some((group) => group.length < minLeaf)) {
      continue
    }

    const gain = base - Array.from(groups.values()).reduce((sum, group) => sum + (group.length / items.length) * entropy(group), 0)

    if (best === undefined || gain > best.gain) {
      best = { feature, groups, gain }
    }
  }

  if (best === undefined || best.gain < 0.005) {
    return { leaf: label, n: items.length, wrong: items.filter((item) => item.label !== label).length }
  }

  return { feature: best.feature, label, children: new Map(Array.from(best.groups, ([key, group]) => [key, build(group, depth - 1, used)])) }
}

const predict = (tree, features) => {
  if (tree.leaf !== undefined) {
    return tree.leaf
  }

  const child = tree.children.get(features[tree.feature])

  return child === undefined ? tree.label : predict(child, features)
}

const show = (tree, indent = '') => {
  if (tree.leaf !== undefined) {
    return `${indent}→ ${tree.leaf} (${tree.n}${tree.wrong > 0 ? `, ошибок ${tree.wrong}` : ''})\n`
  }

  return Array.from(tree.children).map(([key, child]) => `${indent}${tree.feature} = ${key}\n${show(child, `${indent}  `)}`).join('')
}

const accuracy = (tree, items) => items.filter((item) => predict(tree, item.features) === item.label).length / Math.max(1, items.length)
const tree = build(train, maxDepth, new Set())
const baseline = (items) => (count(items).get(majority(train)) ?? 0) / Math.max(1, items.length)

console.log(`метки обучения: ${Array.from(count(train), ([k, n]) => `${k} ${n}`).join(", ")}`)
console.log(`вхождений: обучение ${train.length} (NoInfer ${count(train).get('NoInfer') ?? 0}), проверка ${test.length} (NoInfer ${count(test).get('NoInfer') ?? 0})`)
console.log(`доля большинства (${majority(train)}): обучение ${(100 * baseline(train)).toFixed(2)}%, проверка ${(100 * baseline(test)).toFixed(2)}%`)
console.log(`дерево: обучение ${(100 * accuracy(tree, train)).toFixed(2)}%, проверка ${(100 * accuracy(tree, test)).toFixed(2)}%`)
console.log(`\n${show(tree)}`)

const confusion = new Map()

test.forEach((item) => {
  const key = `${item.label} → ${predict(tree, item.features)}`

  confusion.set(key, (confusion.get(key) ?? 0) + 1)
})

console.log(`проверка (метка → предсказание): ${Array.from(confusion, ([key, n]) => `${key}: ${n}`).join('; ')}`)
