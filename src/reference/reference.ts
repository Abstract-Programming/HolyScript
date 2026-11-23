import type { Term } from '../terms.ts'
import type { Type, TypeVar } from '../types.ts'

// MODULE Reference signatures

/**
 * Эталонная реализация теории сигнатур для цепочки каррированных стрелок (`let` — прозрачный псевдоним источников, независимо от порядка строк): значения — параметры стрелок и функции окружения, у каждого могут быть вызовы (форма), потоки идут в места вызовов.
 * Вычисляет сигнатуру прямо из графа ограничений после обхода, без упрощений и проходов конвейера. Правила (см. docs/signature-theory.md):
 *   1. Место — одна переменная: вызовы одного значения с одинаковым профилем позиций, получающих источник вывода, сливаются в одну форму (общие места параметров и результата);
 *      места назначения результата перегрузки не разделяют (rank-1). Разные профили — отдельные перегрузки.
 *   2. Поток значения `u` в место `Y` вызова значения `o`. Область вывода — вызов: окружение (глобалы) или стрелка (параметры).
 *      Если `u` и `o` из одной области, `u` место только проверяет: `NoInfer<Y>`. Иначе `u` — место вывода для `Y`:
 *      единственный источник вывода несёт `Y` сам, несколько — каждый свою переменную, а `Y` — их объединение.
 *      Источник вывода несёт одну переменную во все места, куда течёт. Остальные места, в которые он течёт, становятся `extends` его переменной.
 *   3. Форма значения — `(p0: места…) => результат`; результат — такой же источник. Источник-функция, текущий в место вызова, добавляет получателю перегрузку-требование формы.
 *   4. Источник, который ещё и возвращается, течёт дальше как собственная переменная, ограниченная местами.
 *   5. Примитив `boolean` (условие) — место с фиксированным текстом: если в слот текут только значения-примитивы, это граница слота (`extends boolean`),
 *      иначе значения с примитивом получают общую перегрузку-требование владельца слота со свежей переменной `$n extends boolean`.
 *   6. `let` — соединение: его чтения и вызовы относятся к каждому присвоенному значению (у каждого источника свои места вызова), порядок строк не важен.
 *   7. Возвращаемый источник с формой — собственная переменная, ограниченная и местами, и формой (`$2 extends (() => unknown)`).
 * Всё вне фрагмента (присваивание в `let` из более глубокой стрелки, вложенные стрелки, `await`, результат-функция, самоприменение, смесь режимов в одном значении) возвращает `undefined`.
 */
export const referenceSignature = (raw: { globalsTypes: ReadonlyMap<string, TypeVar>, termsTypes: ReadonlyMap<Term, TypeVar> }): string | undefined => {
  const out = (why: string): undefined => {
    if (process.env.REFDBG) {
      console.error(`out: ${why}`)
    }

    return undefined
  }

  const arrows = Array.from(raw.termsTypes.keys()).filter((term) => term.type === 'arrow-expression')

  // цепочка каррированных стрелок: тело каждой — следующая стрелка
  const chain: Array<typeof arrows[number]> = []

  for (let arrow: Term | undefined = arrows.find((term) => !arrows.some((other) => (other as { body: Term }).body === term)); arrow !== undefined && arrow.type === 'arrow-expression'; arrow = (arrow.body as Term)) {
    chain.push(arrow)
  }

  if (arrows.length === 0 || chain.length === 0) {
    return out('arrows')
  }

  const chainVars = chain.map((arrow) => raw.termsTypes.get(arrow) as TypeVar)
  const rootArrow = chainVars[0]

  // колбэки: стрелки вне цепочки; параметры — источники на своих уровнях, а сама стрелка — значение, текущее в место вызова
  type Callback = { params: Array<{ name: string, variable: TypeVar }>, result: TypeVar, term: Term, variable: TypeVar }

  const callbacks: Array<Callback> = []

  for (const term of arrows.filter((arrow) => !chain.includes(arrow))) {
    const variable = raw.termsTypes.get(term) as TypeVar
    const shape = variable.lowerBounds.length === 1 ? variable.lowerBounds[0] : undefined

    if (shape === undefined || shape.kind !== 'arrow' || shape.result.kind !== 'var' || shape.params.some((param) => param.kind !== 'var') || variable.deeperInputs.length > 0) {
      return out('arrows')
    }

    callbacks.push({ term, params: (term as Extract<Term, { type: 'arrow-expression' }>).params.map((param) => ({ name: param.name, variable: raw.termsTypes.get(param as unknown as Term) as TypeVar })), result: shape.result, variable })
  }

  const paramVarsOf = chain.map((arrow) => arrow.params.map((param) => raw.termsTypes.get(param as unknown as Term) as TypeVar))

  // граф: только переменные и стрелки вызова; примитивы и промисы вне фрагмента
  const scanned = new Set<number>()
  let inFragment = true

  const scan = (variable: TypeVar) => {
    if (scanned.has(variable.id)) {
      return
    }

    scanned.add(variable.id)

    if (variable.settled) {
      inFragment = false
    }

    for (const bound of [...variable.lowerBounds, ...variable.upperBounds]) {
      if (bound.kind === 'var') {
        scan(bound)
      } else if (bound.kind === 'arrow') {
        [...bound.params, bound.result].forEach((part) => part.kind === 'var' ? scan(part) : (inFragment = false))
      } else if (bound.kind !== 'void' && bound.kind !== 'boolean') {
        inFragment = false
      }
    }
  }

  Array.from(raw.termsTypes.values()).filter((variable) => !chainVars.includes(variable)).forEach(scan)
  raw.globalsTypes.forEach((variable) => scan(variable))

  // ребро `u ≤ w` записано то в верхних границах `u`, то в нижних границах `w`: собираем обе стороны
  const known = new Map<number, TypeVar>()

  const collect = (variable: TypeVar) => {
    if (known.has(variable.id)) {
      return
    }

    known.set(variable.id, variable)

    for (const bound of [...variable.lowerBounds, ...variable.upperBounds]) {
      if (bound.kind === 'var') {
        collect(bound)
      } else if (bound.kind === 'arrow') {
        [...bound.params, bound.result].forEach((part) => part.kind === 'var' && collect(part))
      }
    }
  }

  raw.termsTypes.forEach(collect)
  raw.globalsTypes.forEach((variable) => collect(variable))

  const upperVars = new Map<number, Set<number>>()
  const lowerVars = new Map<number, Set<number>>()

  const link = (below: number, above: number) => {
    upperVars.set(below, (upperVars.get(below) ?? new Set()).add(above))
    lowerVars.set(above, (lowerVars.get(above) ?? new Set()).add(below))
  }

  known.forEach((variable) => {
    variable.upperBounds.forEach((bound) => bound.kind === 'var' && link(variable.id, bound.id))
    variable.lowerBounds.forEach((bound) => bound.kind === 'var' && link(bound.id, variable.id))
  })

  // присваивание в `let` из более глубокой стрелки — граница, а не слагаемое (ещё не реализовано)
  const letVars = Array.from(raw.termsTypes).filter(([term]) => (term.type as string) === 'let-declarator').map(([, variable]) => variable)

  if (letVars.some((variable) => variable.deeperInputs.length > 0)) {
    return out('let')
  }

  if (!inFragment) {
    return out('graph')
  }

  // источники
  // home: где печатается тип источника — в параметрах стрелки или внутри объявленного типа (глобал, параметр колбэка)
  type Source = { calls: Array<Extract<Type, { kind: 'arrow' }>>, index: number, key: string, name: string, above?: Set<string>, home: 'arrow' | 'type', parent?: Shape, scope: number, variable: TypeVar }

  const globals = Array.from(raw.globalsTypes).toSorted(([x], [y]) => x.localeCompare(y))

  const baseSources: Array<Source> = [
    ...globals.map(([name, variable]): Source => ({ calls: [], index: 0, key: `g:${name}`, home: 'type', name, scope: 0, variable })),
    ...chain.flatMap((arrow, depth) => arrow.params.map((param, i): Source => ({ calls: [], index: 0, key: `p:${param.name}`, home: 'arrow', name: param.name, scope: depth + 1, variable: paramVarsOf[depth][i] }))),
    ...callbacks.flatMap((callback) => callback.params.map(({ name, variable }): Source => ({ calls: [], index: 0, key: `c:${variable.id}`, home: 'type', name, scope: variable.scope - rootArrow.scope, variable }))),
  ]

  type Call = Extract<Type, { kind: 'arrow' }>

  // переменные-параметры всех вызовов: поток в них заканчивается местом
  const paramIds = new Set<number>()

  known.forEach((variable) => variable.upperBounds.forEach((bound) => bound.kind === 'arrow' && bound.params.forEach((param) => param.kind === 'var' && paramIds.add(param.id))))

  // вызовы значения: вызовы переменных, куда оно течёт до мест параметров (`let c = b; c(x)`, `const d = b(c); d(f)`)
  const callsReaching = (starts: ReadonlyArray<TypeVar>): Array<Call> => {
    const seen = new Set<number>()
    const found: Array<Call> = []

    const visit = (variable: TypeVar) => {
      if (seen.has(variable.id)) {
        return
      }

      seen.add(variable.id)
      variable.upperBounds.forEach((bound) => bound.kind === 'arrow' && !found.includes(bound) && found.push(bound))
      upperVars.get(variable.id)?.forEach((nextId) => !paramIds.has(nextId) && visit(known.get(nextId) as TypeVar))
    }

    starts.forEach(visit)

    return found
  }

  const validCalls = (calls: ReadonlyArray<Extract<Type, { kind: 'arrow' }>>) => calls.every((call) => call.params.every((param) => param.kind === 'var') && call.result.kind === 'var' && call.params.length === calls[0].params.length)

  baseSources.forEach((source, index) => {
    source.index = index
    source.calls = callsReaching([source.variable])

    if (source.variable.lowerBounds.length > 0 || !validCalls(source.calls)) {
      inFragment = false
    }
  })

  // вызов значения-соединения (`let b = c; b = d; b(x)`) относится к каждому источнику соединения: у каждого свои места
  const originals = new Set<Call>()
  let nextId = Math.max(...Array.from(known.keys())) + 1

  const freshVar = (like: TypeVar): TypeVar => {
    const variable = { ...like, id: nextId++, deeperInputs: [], lowerBounds: [], upperBounds: [] } as TypeVar

    known.set(variable.id, variable)

    return variable
  }

  const copyCall = (call: Call): Call => {
    const params = call.params.map((param) => {
      const copy = freshVar(param as TypeVar)

      lowerVars.get((param as TypeVar).id)?.forEach((below) => link(below, copy.id))
      paramIds.add(copy.id)

      return copy
    })

    const result = freshVar(call.result as TypeVar)

    // примитивные границы результата (условие) принадлежат каждой копии
    result.upperBounds.push(...(call.result as TypeVar).upperBounds.filter((bound) => bound.kind === 'boolean'))

    upperVars.get((call.result as TypeVar).id)?.forEach((above) => link(result.id, above))

    return { ...call, params, result }
  }

  const reachedBy = new Map<Call, Array<Source>>()

  baseSources.forEach((source) => source.calls.forEach((call) => reachedBy.set(call, [...(reachedBy.get(call) ?? []), source])))

  reachedBy.forEach((owners, call) => {
    if (owners.length > 1) {
      originals.add(call)
      owners.forEach((source) => void (source.calls = source.calls.map((candidate) => candidate === call ? copyCall(call) : candidate)))
    }
  })

  if (!inFragment) {
    return out('sources')
  }

  // union-find мест вызовов и результатов; вызовы одного значения сливаются, пока их результаты текут в одни и те же места (иначе — отдельные формы-перегрузки)
  type Shape = { calls: Array<Call>, index: number, result: number, slots: Array<number>, source: Source }

  const parent = new Map<number, number>()
  const find = (id: number): number => parent.get(id) === undefined || parent.get(id) === id ? id : (parent.set(id, find(parent.get(id) as number)), parent.get(id) as number)
  const union = (a: number, b: number) => void parent.set(find(a), find(b))

  const contains = (root: unknown, target: unknown, seen = new Set<unknown>()): boolean => {
    if (root === target) {
      return true
    }

    if (typeof root !== 'object' || root === null || seen.has(root)) {
      return false
    }

    seen.add(root)

    return Object.values(root).some((child) => contains(child, target, seen))
  }

  // порядок источников относителен: уровень (глубина стрелки, где печатается тип) и вложенность объявлений на одном уровне;
  // источник раньше другого, если тот лежит внутри его объявления (тип получателя, тело лямбды); несвязанные на одном уровне проверяют друг друга
  const relation = (value: Source, place: Source): 'check' | 'infer' | 'plain' => {
    const valueRoot = value.parent === undefined ? value : (function up(source: Source): Source { return source.parent === undefined ? source : up(source.parent.source) })(value)
    const placeRoot = place.parent === undefined ? place : (function up(source: Source): Source { return source.parent === undefined ? source : up(source.parent.source) })(place)

    if (value.scope !== place.scope) {
      return value.scope < place.scope ? 'infer' : 'plain'
    }

    if (placeRoot.above?.has(valueRoot.key)) {
      return 'infer'
    }

    return valueRoot.above?.has(placeRoot.key) ? 'plain' : 'check'
  }

  let sources = baseSources
  let groups = new Map<Call, number>()
  const derivedOf = new Map<Shape, Source>()
  let shapesOf = new Map<Source, Array<Shape>>()
  let owner = new Map<number, Shape>()
  let slotClasses = new Set<number>()
  let sourceOfVar = new Map<number, Source>()

  const callsOfResults = (calls: ReadonlyArray<Call>): Array<Call> => callsReaching(calls.map((call) => call.result as TypeVar))

  const build = () => {
    parent.clear()
    shapesOf = new Map()
    owner = new Map()
    sources = [...baseSources]
    derivedOf.clear()

    for (let at = 0; at < sources.length; at++) {
      if (sources.length >= 100) {
        // защита от разрастания цепочки результатов: молча обрезать нельзя
        inFragment = false

        break
      }

      const source = sources[at]
      const byGroup = new Map<number, Array<Call>>()

      source.calls.forEach((call) => byGroup.set(groups.get(call) ?? 0, [...(byGroup.get(groups.get(call) ?? 0) ?? []), call]))

      const shapes = Array.from(byGroup.values()).map((calls, index): Shape => {
        const arity = calls[0].params.length

        for (let k = 0; k < arity; k++) {
          calls.forEach((call) => union((call.params[k] as TypeVar).id, (calls[0].params[k] as TypeVar).id))
        }

        calls.forEach((call) => union((call.result as TypeVar).id, (calls[0].result as TypeVar).id))

        return { calls, index, result: 0, slots: [], source }
      })

      shapesOf.set(source, shapes)

      for (const shape of shapes) {
        const calls = callsOfResults(shape.calls)

        if (calls.length > 0) {
          const derived: Source = { calls, index: sources.length, key: `d:${source.key}:${shape.index}`, home: source.home, name: '', parent: shape, scope: source.scope, variable: shape.calls[0].result as TypeVar }

          if (!validCalls(calls)) {
            inFragment = false
          }

          sources.push(derived)
          derivedOf.set(shape, derived)
        }
      }
    }

    for (const shapes of shapesOf.values()) {
      for (const shape of shapes) {
        shape.slots = shape.calls[0].params.map((param) => find((param as TypeVar).id))
        shape.result = find((shape.calls[0].result as TypeVar).id)
        shape.slots.forEach((slot) => owner.set(slot, shape))
      }
    }

    slotClasses = new Set(owner.keys())

    // уровень параметра колбэка — уровень получателя; «раньше» — по вложенности объявлений (см. relation), а не по числу
    const rootOf = (source: Source): Source => source.parent === undefined ? source : rootOf(source.parent.source)
    const byKey = new Map(baseSources.map((source) => [source.key, source]))
    const callbackOf = (source: Source) => callbacks.find((callback) => callback.params.some(({ variable }) => `c:${variable.id}` === source.key))
    const aboveOf = (source: Source, busy = new Set<string>()): Set<string> => {
      if (source.above !== undefined) {
        return source.above
      }

      const found = new Set<string>()
      const callback = callbackOf(source)

      if (callback !== undefined && !busy.has(source.key)) {
        busy.add(source.key)

        // получатель: объявление, внутри которого лежит тип параметра; и лямбды, в теле которых лежит эта лямбда
        const holders = [
          ...destinations([callback.variable]).flatMap((slot) => owner.has(slot) ? [rootOf((owner.get(slot) as Shape).source)] : []),
          ...callbacks.filter((other) => other !== callback && contains(other.term, callback.term)).flatMap((other) => other.params.map(({ variable }) => byKey.get(`c:${variable.id}`) as Source))
        ]

        holders.forEach((holder) => {
          found.add(holder.key)
          aboveOf(holder, busy).forEach((key) => found.add(key))
        })
      }

      return found
    }

    for (const source of baseSources) {
      const callback = callbackOf(source)

      if (callback === undefined) {
        continue
      }

      const receivers = destinations([callback.variable]).flatMap((slot) => owner.has(slot) ? [(owner.get(slot) as Shape).source.scope] : [])

      source.scope = receivers.length === 0 ? source.variable.scope - rootArrow.scope : Math.min(...receivers)
      source.above = aboveOf(source)
    }

    sourceOfVar = new Map<number, Source>(sources.filter((source) => source.parent === undefined).map((source) => [source.variable.id, source]))
    sources.forEach((source) => source.calls.forEach((call) => sourceOfVar.set((call.result as TypeVar).id, source)))
  }

  // места, куда течёт значение переменных (через цепочки переменных без вызовов)
  const primitiveFlow = new Map<ReadonlyArray<TypeVar>, boolean>()

  const destinations = (starts: ReadonlyArray<TypeVar>): Array<number> => {
    const seen = new Set<number>()
    const found = new Set<number>()
    let primitive = false

    const visit = (variable: TypeVar) => {
      primitive ||= variable.upperBounds.some((bound) => bound.kind === 'boolean')

      for (const bound of variable.upperBounds) {
        if (bound.kind === 'arrow') {
          // вызовы значения и его результатов — формы; прочие вызовы (промежуточных переменных вне цепочки результата) вне фрагмента
          inFragment &&= originals.has(bound) || sources.some((source) => source.calls.includes(bound))
        }
      }

      for (const nextId of upperVars.get(variable.id) ?? []) {
        const next = known.get(nextId) as TypeVar

        if (!seen.has(next.id)) {
          seen.add(next.id)

          if (slotClasses.has(find(next.id))) {
            found.add(find(next.id))
          } else {
            visit(next)
          }
        }
      }
    }

    starts.forEach((start) => visit(start))
    primitiveFlow.set(starts, primitive)

    return Array.from(found)
  }

  // откуда течёт значение в место вызова: области источников (через цепочки переменных)
  const originSources = (id: number, seen = new Set<number>()): Array<Source> => Array.from(lowerVars.get(id) ?? []).flatMap((below) => {
    if (seen.has(below)) {
      return []
    }

    seen.add(below)

    return sourceOfVar.has(below) ? [sourceOfVar.get(below) as Source] : originSources(below, seen)
  })

  // вызовы с разным набором мест, получающих источник вывода (из более раннего источника), — разные перегрузки
  const modesOf = (call: Call, source: Source) => call.params.map((param) => originSources((param as TypeVar).id).some((origin) => relation(origin, source) === 'infer') ? 'i' : '-').join('')

  let converged = false

  for (let round = 0; round < 12; round++) {
    build()

    const next = new Map<Call, number>()
    let changed = false

    for (const source of sources) {
      const keyed = new Map<string, number>()

      // места назначения результатов перегрузки не разделяют: для значений без параметрического полиморфизма (rank-1) допустимые входы те же, а форма минимальна;
      // результат объединённой перегрузки — пересечение требований всех мест
      const keys = source.calls.map((call) => `${groups.get(call) ?? 0}|${modesOf(call, source)}`)

      source.calls.forEach((call, index) => {
        if (!keyed.has(keys[index])) {
          keyed.set(keys[index], keyed.size)
        }

        next.set(call, keyed.get(keys[index]) as number)
      })

      if (new Set(source.calls.map((call) => groups.get(call) ?? 0)).size !== keyed.size) {
        changed = true
      }
    }

    groups = next

    if (!changed) {
      build()
      converged = true

      break
    }
  }

  if (!converged) {
    return out('groups')
  }

  type Value = { dests: Array<number>, primitive: boolean, scope: number, shape?: Shape, source: Source }

  const order = new Map<number, number>()

  sources.forEach((source) => (shapesOf.get(source) ?? []).forEach((shape) => shape.slots.forEach((slot) => order.set(slot, order.size))))

  const sorted = (classes: ReadonlyArray<number>) => classes.toSorted((x, y) => (order.get(x) ?? 0) - (order.get(y) ?? 0))

  const valueOf = (source: Source): Value => {
    const starts = [source.variable]
    const dests = sorted(destinations(starts))

    return { dests, primitive: primitiveFlow.get(starts) ?? false, scope: source.scope, source }
  }

  const resultValue = (shape: Shape): Value => {
    const starts = shape.calls.map((call) => call.result as TypeVar)
    const dests = sorted(destinations(starts))

    return { dests, primitive: primitiveFlow.get(starts) ?? false, scope: shape.source.scope, shape, source: shape.source }
  }

  const values = baseSources.map(valueOf)
  const results = sources.flatMap((source) => (shapesOf.get(source) ?? []).map(resultValue))

  if (!inFragment) {
    return out('destinations')
  }

  // что течёт в результат корневой стрелки
  const reachesResult = new Set<number>()
  let rootShape: Extract<Type, { kind: 'arrow' }> | undefined

  for (let level: TypeVar | undefined = rootArrow, depth = 0; level !== undefined && depth < chain.length; depth++) {
    rootShape = level.lowerBounds.find((bound): bound is Extract<Type, { kind: 'arrow' }> => bound.kind === 'arrow')
    level = rootShape?.result.kind === 'var' && depth < chain.length - 1 ? rootShape.result : undefined
  }

  const reach = (variable: TypeVar) => {
    for (const belowId of lowerVars.get(variable.id) ?? []) {
      if (!reachesResult.has(belowId)) {
        reachesResult.add(belowId)
        reach(known.get(belowId) as TypeVar)
      }
    }
  }

  if (rootShape && rootShape.result.kind === 'var') {
    reach(rootShape.result)
  }

  const ownOf = chain.map((): Array<string> => [])

  // значения, текущие в результат каждого колбэка: слот результата — переменная, выводимая из объявления получателя; значение проверяется на ней (в `void` принимается любое)
  const sinkReach = new Map<number, number>()
  const callbackReach = callbacks.map((callback) => {
    const found = new Set<number>()

    const walk = (variable: TypeVar) => {
      for (const belowId of lowerVars.get(variable.id) ?? []) {
        if (!found.has(belowId)) {
          found.add(belowId)
          walk(known.get(belowId) as TypeVar)
        }
      }
    }

    walk(callback.result)

    // параметр колбэка, текущий в результат, ведёт себя как возвращаемый; остальные значения — проверки на переменной результата колбэка (sinkReach)
    found.forEach((id) => {
      if (baseSources.some((source) => source.key.startsWith('c:') && source.variable.id === id)) {
        reachesResult.add(id)
      } else if (!sinkReach.has(id)) {
        sinkReach.set(id, callbacks.indexOf(callback))
      }
    })

    return found
  })

  // область вывода — вызов: окружение (0), затем стрелка (1). Источник раньше владельца места вывода его несёт, позже — только проверяется на уже выведенном, в той же — `NoInfer`
  const modeOf = (value: Value, slot: number): 'check' | 'infer' | 'plain' => relation(value.source, (owner.get(slot) as Shape).source)

  const everyone = [...values, ...results]

  // значение, тип которого печатается в алиасе окружения без `NoInfer` (источник вывода, параметр колбэка окружения), вносит кандидата в переменную места
  const declaredInAlias = (value: Value, slot: number) => value.dests.includes(slot) && modeOf(value, slot) === 'infer'

  // у места несколько объявляющих позиций: переменная — соединение их типов, а не тип входа владельца; результат тогда только ограничен ею сверху
  const sharesCallbackSlot = (value: Value) => value.shape !== undefined && value.dests.some((slot) => values.some((other) => declaredInAlias(other, slot)))

  const inferSources = (slot: number) => everyone.filter((value) => value.dests.includes(slot) && modeOf(value, slot) === 'infer')
  const sourceId = (value: Value) => value.shape ? `r:${value.source.key}:${value.shape.index}` : value.source.key

  const names = new Map<string, string>()
  const label = (key: string) => {
    if (!names.has(key)) {
      names.set(key, `$${names.size + 1}`)
    }

    return names.get(key) as string
  }

  const bounds = new Map<string, Array<number>>()
  const extendsText = new Map<string, string>()
  // переменные с границей-примитивом: `boolean` — место с фиксированным текстом; источник, текущий ещё и в слоты, ограничивает переменные слотов (или свою несомую переменную)
  const primitiveBounded = new Set<string>()
  // источник вывода несёт одну переменную во все места, куда течёт: места-приёмники объединяются в один класс (источники проверки и позже создают по месту)
  const labelParent = new Map<number, number>()
  const labelRoot = (slot: number): number => labelParent.has(slot) ? labelRoot(labelParent.get(slot) as number) : slot

  for (const value of everyone) {
    const inferred = value.dests.filter((slot) => modeOf(value, slot) === 'infer')

    inferred.slice(1).forEach((slot) => labelParent.set(labelRoot(slot), labelRoot(inferred[0])))
  }

  const slotLabel = (slot: number) => `s:${labelRoot(slot)}`
  // метка источника вывода — по классу его слотов: источник несёт одну переменную во все места, даже если в месте несколько источников
  const ownLabel = (value: Value, slot: number) => `v:${sourceId(value)}:${labelRoot(slot)}`

  // колбэки, текущие в места
  const callbacksIn = new Map<number, Array<Callback>>()

  callbacks.forEach((callback) => destinations([callback.variable]).forEach((slot) => callbacksIn.set(slot, [...(callbacksIn.get(slot) ?? []), callback])))

  // собственный тип источника, как он печатается в сигнатуре
  const sourceTypeText = (source: Source): string => {
    const depth = source.key.startsWith('p:') ? chain.findIndex((arrow) => arrow.params.some((param) => `p:${param.name}` === source.key)) : -1

    if (depth >= 0) {
      return chainParamText(depth, chain[depth].params.findIndex((param) => `p:${param.name}` === source.key)).replace(/^[^:]*: /, '')
    }

    return textOf(source) || 'unknown'
  }

  // результат колбэка — положительная позиция: union собственных типов значений, текущих в него
  const sinkParts = (callback: Callback): Array<string> => {
    const reached = callbackReach[callbacks.indexOf(callback)]

    const index = callbacks.indexOf(callback)
    const reachedSources = baseSources.filter((source) => reached.has(source.variable.id))
    const reachedResults = results.filter((value) => value.shape !== undefined && value.shape.calls.some((call) => reached.has((call.result as TypeVar).id)))

    const parts = [
      ...reachedSources.filter((source) => source.key.startsWith('c:')).map(sourceTypeText),
      ...(reachedSources.some((source) => !source.key.startsWith('c:')) || reachedResults.length > 0 ? [label(`snk:${index}`)] : []),
    ]

    if (callback.result.lowerBounds.some((bound) => bound.kind === 'void')) {
      parts.push('void')
    }

    if (callback.result.lowerBounds.some((bound) => bound.kind !== 'void' && bound.kind !== 'var')) {
      inFragment = false
    }

    return parts
  }

  // место с колбэками: параметры (отрицательная позиция) — пересечение, результат (положительная) — union
  const callbacksText = (here: ReadonlyArray<Callback>): string => {
    if (here.some((callback) => callback.params.length !== here[0].params.length)) {
      inFragment = false
    }

    const params = here[0].params.map((_, j) => {
      const texts = Array.from(new Set(here.map((callback) => textOf(baseSources.find((source) => source.key === `c:${callback.params[j].variable.id}`) as Source)).filter((text) => text !== '')))

      return `p${j}: ${texts.length === 0 ? 'unknown' : texts.map((text) => texts.length > 1 && text.includes(' | ') ? `(${text})` : text).join(' & ')}`
    })

    const results = Array.from(new Set(here.flatMap(sinkParts)))

    return `((${params.join(', ')}) => ${results.length === 0 ? 'unknown' : results.join(' | ')})`
  }

  const slotText = (slot: number): string => {
    const callbacksHere = callbacksIn.get(slot) ?? []

    if (callbacksHere.length > 0) {
      // колбэк вместе с другими источниками в одном месте — пока вне фрагмента
      if (everyone.some((value) => value.dests.includes(slot))) {
        inFragment = false
      }

      return callbacksText(callbacksHere)
    }

    const infer = inferSources(slot)

    return infer.length >= 1 ? infer.map((value) => label(ownLabel(value, slot))).join(' | ') : label(slotLabel(slot))
  }

  let fresh = 0

  /** Часть типа значения: куда оно течёт (без формы) */
  // в слот текут только значения, обязанные быть примитивом
  const sharesSlot = (slot: number) => everyone.every((other) => !other.dests.includes(slot) || other.primitive)
  // одна переменная-требование на слот: значения с примитивом в одном слоте делят перегрузку
  const demandKey = (slot: number) => `${slotLabel(slot)}:p`

  const flowText = (value: Value): string | undefined => {
    const carried: Array<string> = []
    const checks: Array<number> = []
    const plain: Array<number> = []

    for (const slot of value.dests) {
      const mode = modeOf(value, slot)

      if (mode === 'infer') {
        carried.push(ownLabel(value, slot))
      } else if (mode === 'check') {
        checks.push(slot)
      } else {
        plain.push(slot)
      }
    }

    if ((carried.length > 0 ? 1 : 0) + (checks.length > 0 && carried.length === 0 ? 1 : 0) + (plain.length > 0 ? 1 : 0) > 1) {
      inFragment = false
    }

    // примитив-место: если все значения, текущие в слот, обязаны быть примитивом, это граница переменной слота (`$1 extends boolean`);
    // иначе граница сузила бы остальных — значение получает собственную перегрузку-требование владельца слота со свежей переменной `$n extends boolean`
    if (value.primitive && value.dests.length > 0) {
      if (carried.length > 0) {
        if (value.dests.every(sharesSlot)) {
          carried.forEach((key) => primitiveBounded.add(key))
        } else {
          inFragment = false
        }
      } else {
        for (const slot of [...plain, ...checks]) {
          if (!sharesSlot(slot)) {
            primitiveBounded.add(demandKey(slot))
          } else if (inferSources(slot).length > 0) {
            inFragment = false
          } else {
            primitiveBounded.add(slotLabel(slot))
          }
        }
      }
    }

    const textFor = (slot: number) => value.primitive && !sharesSlot(slot) ? label(demandKey(slot)) : slotText(slot)

    if (plain.length > 0) {
      return plain.map(textFor).join(' & ')
    }

    if (carried.length > 0) {
      Array.from(new Set(carried)).forEach((key) => bounds.set(key, [...(bounds.get(key) ?? []), ...checks]))

      return Array.from(new Set(carried)).map(label).join(' & ')
    }

    return checks.length > 0 ? `NoInfer<${checks.map(textFor).join(' & ')}>` : value.primitive ? 'boolean' : undefined
  }

  // значение-функция: параметр или результат-функция (источник его вызовов)
  const functionOf = (value: Value): Source | undefined => {
    const fn = value.shape === undefined ? value.source : derivedOf.get(value.shape)

    return fn !== undefined && (shapesOf.get(fn)?.length ?? 0) > 0 ? fn : undefined
  }

  const arityChain = (shape: Shape): string => {
    const inner = derivedOf.get(shape)
    const innerShape = inner === undefined ? undefined : shapesOf.get(inner)?.[0]

    return `${shape.slots.length}${innerShape === undefined ? '' : `>${arityChain(innerShape)}`}`
  }

  // экземпляр формы: структура по арностям, на листьях свежие переменные
  const instanceOf = (shape: Shape, id: number, path: string): string => {
    const params = shape.slots.map((_, j) => `p${j}: ${label(`f:${id}:${path}:${j}`)}`).join(', ')
    const inner = derivedOf.get(shape)
    const innerShape = inner === undefined ? undefined : shapesOf.get(inner)?.[0]

    return `((${params}) => ${innerShape === undefined ? label(`f:${id}:${path}:r`) : instanceOf(innerShape, id, `${path}>`)})`
  }

  // значение, текущее в результат колбэка, проверяется на переменной результата; `void` принимает любое значение, поэтому переменная не вносит ограничения
  const sinkCheck = (index: number) => `(${label(`snk:${index}`)} extends void ? unknown : ${label(`snk:${index}`)})`

  const resultText = (shape: Shape): string => {
    const base = resultTextBase(shape)
    const index = shape.calls.map((call) => sinkReach.get((call.result as TypeVar).id)).find((found) => found !== undefined)

    if (index === undefined) {
      return base
    }

    if (derivedOf.has(shape)) {
      inFragment = false
    }

    return base === 'unknown' ? sinkCheck(index) : `${base} & ${sinkCheck(index)}`
  }

  const resultTextBase = (shape: Shape): string => {
    const value = results.find((candidate) => candidate.shape === shape) as Value
    const derived = derivedOf.get(shape)

    // результат-функция: поток результата и его собственные формы
    if (derived !== undefined) {
      if (shape.calls.some((call) => reachesResult.has((call.result as TypeVar).id))) {
        inFragment = false
      }

      return textOf(derived)
    }

    const text = flowText(value)
    const returned = shape.calls.some((call) => reachesResult.has((call.result as TypeVar).id))

    if (text !== undefined && !(returned && value.dests.length === 0)) {
      // результат, который ещё и возвращается, течёт дальше как собственная переменная, ограниченная местами (правило 4);
      // источник вывода уже несёт переменную мест
      if ((returned || sharesCallbackSlot(value)) && !value.primitive && value.dests.every((slot) => modeOf(value, slot) !== 'infer')) {
        const key = `ret:${shape.source.key}:${shape.index}`

        bounds.set(key, value.dests)

        return label(key)
      }

      return text
    }

    if (returned && value.primitive) {
      primitiveBounded.add(`ret:${shape.source.key}:${shape.index}`)
    }

    return returned ? label(`ret:${shape.source.key}:${shape.index}`) : 'unknown'
  }

  const textOf = (source: Source): string => {
    const { flow, forms } = textPartsOf(source)

    return [...forms, ...(flow === undefined ? [] : [flow])].join(' & ')
  }

  // поток значения (места) и его формы раздельно
  const textPartsOf = (source: Source): { flow: string | undefined, forms: Array<string> } => {
    const base = ownPartsOf(source)
    const index = source.parent === undefined ? sinkReach.get(source.variable.id) : undefined

    return index === undefined ? base : { flow: [...(base.flow === undefined ? [] : [base.flow]), sinkCheck(index)].join(' & '), forms: base.forms }
  }

  const ownPartsOf = (source: Source): { flow: string | undefined, forms: Array<string> } => {
    const value = source.parent === undefined ? values[source.index] : results.find((candidate) => candidate.shape === source.parent) as Value
    const parts: Array<string> = []
    const flow = flowText(value)

    // глобал, который ещё и возвращается: течёт дальше как собственная переменная, ограниченная местами (правило 4)
    // источник вывода, текущий ещё и в результат, сам несёт переменную мест: собственная не нужна
    const carries = source.parent === undefined && value.dests.some((slot) => modeOf(value, slot) === 'infer')

    if (source.parent === undefined && source.home === 'type' && !carries && reachesResult.has(source.variable.id) && (shapesOf.get(source)?.length ?? 0) === 0) {
      const key = `gret:${source.name}`

      if (flow === 'boolean') {
        primitiveBounded.add(key)
      } else if (flow !== undefined) {
        bounds.set(key, value.dests)
      }

      return { flow: label(key), forms: [] }
    }

    for (const shape of shapesOf.get(source) ?? []) {
      const slotsText = shape.slots.map((slot, k) => `p${k}: ${slotText(slot)}`).join(', ')
      const result = resultText(shape)

      parts.push(`((${slotsText}) => ${result})`)

      // получатель формы: функция, текущая в место вызова позже его вывода, требует от места принимать и функции любой из её форм:
      // перегрузка, где это место заменено формой-экземпляром (структура формы источника, на листьях свежие переменные), остальные места как в основной
      shape.slots.forEach((slot, k) => {
        const shaped = everyone.filter((candidate) => candidate.dests.includes(slot) && functionOf(candidate) !== undefined && functionOf(candidate) !== source && modeOf(candidate, slot) === 'plain')

        // экземпляры с одной цепочкой арностей неразличимы: требуется выполнимость формы, а не число источников
        const seenForms = new Set<string>()

        shaped.forEach((candidate) => {
          for (const candidateShape of shapesOf.get(functionOf(candidate) as Source) as Array<Shape>) {
            const form = arityChain(candidateShape)

            if (seenForms.has(form)) {
              continue
            }

            seenForms.add(form)
            fresh++

            const id = fresh
            const instance = instanceOf(candidateShape, id, '')
            const slotsOf = shape.slots.map((other, j) => `p${j}: ${j === k ? instance : slotText(other)}`).join(', ')

            parts.push(`((${slotsOf}) => ${result})`)
          }
        })

        // значение с примитивом в общем слоте: перегрузка, где слот заменён его переменной с границей-примитивом
        if (everyone.some((candidate) => candidate.primitive && candidate.dests.includes(slot) && !sharesSlot(slot) && modeOf(candidate, slot) !== 'infer')) {
          const slotsOf = shape.slots.map((other, j) => `p${j}: ${j === k ? label(demandKey(slot)) : slotText(other)}`).join(', ')

          parts.push(`((${slotsOf}) => ${result})`)
        }
      })
    }

    // возвращаемый глобал с формой: собственная переменная; замкнутая форма (без переменных) — её граница, открытая остаётся пересечением:
    // TS выводит переменные формы из самого значения, но не из границы `extends`
    if (source.parent === undefined && source.home === 'type' && !carries && reachesResult.has(source.variable.id) && parts.length > 0) {
      const key = `gret:${source.name}`
      const closed = parts.filter((part) => !/\$\d/.test(part))

      if (flow === 'boolean') {
        primitiveBounded.add(key)
      } else if (flow !== undefined) {
        bounds.set(key, value.dests)
      }

      if (closed.length > 0) {
        extendsText.set(key, closed.join(' & '))
      }

      return { flow: label(key), forms: parts.filter((part) => /\$\d/.test(part)) }
    }

    return { flow, forms: parts }
  }

  // колбэк обязан течь в место вызова и не возвращаться
  if (callbacks.some((callback) => reachesResult.has(callback.variable.id) || !Array.from(callbacksIn.values()).some((list) => list.includes(callback)))) {
    return out('arrows')
  }

  const computeParamText = (depth: number, index: number): string => {
    const param = chain[depth].params[index]
    const source = sources.find((candidate) => candidate.key === `p:${param.name}`) as Source

    // источник вывода, текущий ещё и в результат, уже сам несёт переменную мест (его тип и есть она): собственная переменная не нужна
    const carries = values[source.index].dests.some((slot) => modeOf(values[source.index], slot) === 'infer')

    if (reachesResult.has(paramVarsOf[depth][index].id) && !carries) {
      const generic = label(`own:${param.name}`)

      // возвращаемый источник с формой: собственная переменная ограничена местами и замкнутой формой, открытая форма остаётся пересечением
      if ((shapesOf.get(source)?.length ?? 0) > 0) {
        const { flow, forms } = textPartsOf(source)
        const bound = [...forms.filter((form) => !/\$\d/.test(form)), ...(flow === undefined ? [] : [flow])]

        ownOf[depth].push(bound.length > 0 ? `${generic} extends ${bound.join(' & ')}` : generic)

        return `${param.name}: ${[...forms.filter((form) => /\$\d/.test(form)), generic].join(' & ')}`
      }

      const flow = flowText(values[source.index])

      ownOf[depth].push(flow === undefined ? generic : `${generic} extends ${flow}`)

      return `${param.name}: ${generic}`
    }

    return `${param.name}: ${textOf(source) || 'unknown'}`
  }

  const paramMemo = new Map<string, string>()
  const paramBusy = new Set<string>()

  const chainParamText = (depth: number, index: number): string => {
    const key = `${depth}:${index}`

    if (paramBusy.has(key)) {
      // тип параметра зависит от самого себя через колбэк: вне фрагмента
      inFragment = false

      return 'unknown'
    }

    if (!paramMemo.has(key)) {
      paramBusy.add(key)
      paramMemo.set(key, computeParamText(depth, index))
      paramBusy.delete(key)
    }

    return paramMemo.get(key) as string
  }

  const paramTextsOf = chain.map((arrow, depth) => arrow.params.map((_, index) => chainParamText(depth, index)))

  const alias = globals.map(([name]) => `  ${name}: ${textOf(sources.find((source) => source.key === `g:${name}`) as Source)}`)

  if (!inFragment) {
    return out('emit')
  }

  const aliasText = alias.join('\n')
  const mentioned = new Set(aliasText.match(/\$\d+/g) ?? [])

  const printed = (key: string) => {
    const base = label(key)
    const limit = [...(bounds.get(key) ?? []).map(slotText), ...(extendsText.has(key) ? [extendsText.get(key) as string] : []), ...(primitiveBounded.has(key) ? ['boolean'] : [])]

    return limit.length > 0 ? `${base} extends ${limit.join(' & ')}` : base
  }

  const allKeys = Array.from(names.keys()).filter((key) => !key.startsWith('own:'))
  const envKeys = allKeys.filter((key) => mentioned.has(label(key)))

  // generic значения объявляется на стрелке, в параметрах которой он упомянут первым
  const levelTexts = paramTextsOf.map((texts) => texts.join(', '))
  const levelOf = (key: string) => Math.max(0, levelTexts.findIndex((text) => text.includes(`${label(key)}`) && new RegExp(`\\${label(key)}(?!\\d)`).test(text)))
  const arrowKeys = allKeys.filter((key) => !mentioned.has(label(key)))

  // нумерация переменных — по порядку первого появления в теле (псевдоним, затем параметры стрелок); только в границах — после, в порядке появления
  const numbering = new Map<string, number>()
  const scanLabels = (text: string) => (text.match(/\$\d+/g) ?? []).forEach((token) => void (numbering.has(token) || numbering.set(token, numbering.size + 1)))
  const rank = (text: string) => numbering.get((text.match(/\$\d+/) as RegExpMatchArray)[0]) as number
  const renumber = (text: string) => text.replace(/\$\d+/g, (token) => `$${numbering.get(token)}`)

  scanLabels(aliasText)
  levelTexts.forEach(scanLabels)

  // собственная переменная параметра, упомянутая в типе окружения (результат колбэка), объявляется там же
  const ownMentioned = (text: string) => mentioned.has((text.match(/\$\d+/) as RegExpMatchArray)[0])
  const envGenerics = [...envKeys.map(printed), ...ownOf.flatMap((own) => own.filter(ownMentioned))]
  const levelGenerics = chain.map((_, depth) => [...arrowKeys.filter((key) => levelOf(key) === depth).map(printed), ...ownOf[depth].filter((text) => !ownMentioned(text))])

  envGenerics.forEach(scanLabels)
  levelGenerics.forEach((generics) => generics.forEach(scanLabels))

  const levels = chain.map((_, depth) => {
    const generics = levelGenerics[depth].toSorted((x, y) => rank(x) - rank(y))

    return `${generics.length > 0 ? `<${generics.join(', ')}>` : ''}(${levelTexts[depth]}) => `
  }).join('')

  if (globals.length === 0) {
    return renumber(`export const $a = ${levels}{`)
  }

  const sortedEnv = envGenerics.toSorted((x, y) => rank(x) - rank(y))
  const header = sortedEnv.length > 0 ? `<${sortedEnv.join(', ')}>` : ''
  const envArgs = sortedEnv.length > 0 ? `<${sortedEnv.map((text) => (text.match(/\$\d+/) as RegExpMatchArray)[0]).join(', ')}>` : ''

  return renumber(`export type $A${header} = {\n${aliasText}\n}\n\nexport const $a = ${header}($: $A${envArgs}) => ${levels}{`)
}
