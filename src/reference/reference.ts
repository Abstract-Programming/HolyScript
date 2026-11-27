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
 * Присваивание в `let` из колбэка (более глубокой стрелки): источник `let` несёт переменную, значение — границу `extends` или `NoInfer`-пересечение.
 * Всё вне фрагмента (вложенные стрелки в теле, `for await`, async-колбэки, смесь режимов в одном значении) возвращает `undefined`.
 */
type RawGraph = { globalsTypes: ReadonlyMap<string, TypeVar>, termsTypes: ReadonlyMap<Term, TypeVar> }

type Tagged = { kind: 'arrow', params: Array<Type>, result: Type, tag?: string }

const constructors: Record<string, string> = { 'async-iterable': 'AsyncIterable', iterable: 'Iterable', promise: 'Promise' }

/**
 * `Promise<T>`, `Iterable<T>`, `AsyncIterable<T>` — ковариантные конструкторы с одной позицией (docs/signature-theory.md, §6): кодируются стрелкой без параметров `() => T` с меткой,
 * `await x` и `for (… of x)` — вызов такого значения. Правила слотов, уровней и форм работают во внутренней позиции без изменений; метка нужна только печати.
 * Результат async-стрелки — сам `T` (обёртка `Promise` печатается как `async`). Граф копируется: компилятор свой не отдаёт.
 */
const translate = (raw: RawGraph): RawGraph => {
  const clones = new Map<number, TypeVar>()

  // стрелки async-выражений (объект один и тот же в границах самой стрелки и её соединений): результат — внутренность промиса
  const asyncArrows = new Set<Type>(Array.from(raw.termsTypes).flatMap(([term, variable]) => term.type === 'arrow-expression' && term.async ? variable.lowerBounds : []))

  // вызов (стрелка границы) один объект во всех переменных, где он лежит: на этом тождестве держатся группы вызовов
  const converted = new Map<Type, Type>()

  const convert = (type: Type): Type => {
    if (type.kind === 'var') {
      return cloneVar(type)
    }

    if (converted.has(type)) {
      return converted.get(type) as Type
    }

    if (type.kind === 'arrow') {
      const result = asyncArrows.has(type) && type.result.kind === 'promise' ? type.result.inner : type.result
      const copy = { ...type, params: [] as Array<Type>, result: type.result }

      converted.set(type, copy)
      copy.params = type.params.map(convert)
      copy.result = convert(result)

      return copy
    }

    // `Awaited<$T>` над переменной печатается как `$T` (§6): прозрачное ребро
    if (type.kind === 'awaited') {
      return convert((type as { inner: Type }).inner)
    }

    if (type.kind in constructors) {
      const wrapped = { kind: 'arrow', params: [], result: type, tag: constructors[type.kind] } as Tagged

      converted.set(type, wrapped)
      wrapped.result = convert((type as { inner: Type }).inner)

      return wrapped
    }

    return type
  }

  const cloneVar = (variable: TypeVar): TypeVar => {
    const known = clones.get(variable.id)

    if (known !== undefined) {
      return known
    }

    const clone = { ...variable, deeperInputs: [], lowerBounds: [], upperBounds: [] } as TypeVar

    clones.set(variable.id, clone)
    clone.deeperInputs.push(...variable.deeperInputs.map(cloneVar))
    clone.lowerBounds.push(...variable.lowerBounds.map(convert))
    clone.upperBounds.push(...variable.upperBounds.map(convert))

    return clone
  }

  const termsTypes = new Map(Array.from(raw.termsTypes, ([term, variable]) => [term, cloneVar(variable)] as const))
  const globalsTypes = new Map(Array.from(raw.globalsTypes, ([name, variable]) => [name, cloneVar(variable)] as const))

  return { globalsTypes, termsTypes }
}

export const referenceSignature = (input: RawGraph): string | undefined => {
  const raw = translate(input)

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

  if (!inFragment) {
    return out('graph')
  }

  // источники
  type Source = { calls: Array<Extract<Type, { kind: 'arrow' }>>, index: number, key: string, name: string, above?: Set<string>, parent?: Shape, scope: number, variable: TypeVar }

  const globals = Array.from(raw.globalsTypes).toSorted(([x], [y]) => x.localeCompare(y))

  const baseSources: Array<Source> = [
    ...globals.map(([name, variable]): Source => ({ calls: [], index: 0, key: `g:${name}`, name, scope: 0, variable })),
    ...chain.flatMap((arrow, depth) => arrow.params.map((param, i): Source => ({ calls: [], index: 0, key: `p:${param.name}`, name: param.name, scope: depth + 1, variable: paramVarsOf[depth][i] }))),
    ...callbacks.flatMap((callback) => callback.params.map(({ name, variable }): Source => ({ calls: [], index: 0, key: `c:${variable.id}`, name, scope: variable.scope - rootArrow.scope, variable }))),
  ]

  type Call = Extract<Type, { kind: 'arrow' }>

  // переменные-параметры всех вызовов: поток в них заканчивается местом
  const paramIds = new Set<number>()

  known.forEach((variable) => variable.upperBounds.forEach((bound) => bound.kind === 'arrow' && bound.params.forEach((param) => param.kind === 'var' && paramIds.add(param.id))))

  // лямбда, текущая в место вызова (колбэк), — её параметры видны в месте `let`; лямбда, которая нигде не передаётся (локальная, возвращаемая), — нет:
  // её параметры в `let` не текут, а ограничены его типом (§4), поэтому потока из них через `let` в места `let` нет
  const passed = (start: TypeVar): boolean => {
    const seen = new Set<number>()

    const visit = (id: number): boolean => {
      if (paramIds.has(id)) {
        return true
      }

      if (seen.has(id)) {
        return false
      }

      seen.add(id)

      return Array.from(upperVars.get(id) ?? []).some(visit)
    }

    return visit(start.id)
  }

  // единственное место, где решается видимость входа в месте `let` (порядок относителен): вход виден, если он параметр лямбды, текущей в место вызова
  // (его уровень — уровень получателя, не больше уровня `let`, объявленного в последней стрелке цепочки) — тогда он член union; иначе — только ограничен типом `let`
  const invisibleInputs = new Map<number, Array<TypeVar>>()

  for (const [term, letVar] of raw.termsTypes) {
    if ((term.type as string) !== 'let-declarator') {
      continue
    }

    for (const input of letVar.deeperInputs) {
      const owning = callbacks.find((callback) => callback.params.some((param) => param.variable === input))

      if (owning !== undefined && passed(owning.variable)) {
        continue
      }

      invisibleInputs.set(input.id, [...(invisibleInputs.get(input.id) ?? []), letVar])

      // из невидимого параметра потока через `let` нет; результат вызова внутри колбэка остаётся потоком (его место — результат получателя)
      if (owning !== undefined) {
        upperVars.get(input.id)?.delete(letVar.id)
        lowerVars.get(letVar.id)?.delete(input.id)
      }
    }
  }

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

    // примитивные границы результата (условие) принадлежат каждой копии; вызовы результата (`x(g)(b)`, `await x()`) — тоже: у каждой копии своя цепочка
    result.upperBounds.push(...(call.result as TypeVar).upperBounds.filter((bound) => bound.kind === 'boolean'))
    result.upperBounds.push(...(call.result as TypeVar).upperBounds.filter((bound): bound is Call => bound.kind === 'arrow').map(copyCall))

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
  const rootSource = (source: Source): Source => source.parent === undefined ? source : rootSource(source.parent.source)

  const relation = (value: Source, place: Source): 'check' | 'infer' | 'plain' => {
    const valueRoot = rootSource(value)
    const placeRoot = rootSource(place)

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
  // результаты колбэков — места (слоты) с владельцем-получателем; значение в них — обычный поток, а `void` принимает любое значение
  const sinkSlots = new Map<number, number>()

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
          const derived: Source = { calls, index: sources.length, key: `d:${source.key}:${shape.index}`, name: '', parent: shape, scope: source.scope, variable: shape.calls[0].result as TypeVar }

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

    // уровень колбэка — наименьший уровень его получателей; получатель лямбды в результате другой лямбды — место результата (его владелец известен после `sinkSlots`)
    const rescope = (source: Source, callback: Callback) => {
      const receivers = destinations([callback.variable]).flatMap((slot) => owner.has(slot) ? [(owner.get(slot) as Shape).source.scope] : [])

      source.scope = receivers.length === 0 ? source.variable.scope - rootArrow.scope : Math.min(...receivers)
      source.above = aboveOf(source)
    }

    for (const source of baseSources) {
      const callback = callbackOf(source)

      if (callback === undefined) {
        continue
      }

      rescope(source, callback)
    }

    sourceOfVar = new Map<number, Source>(sources.filter((source) => source.parent === undefined).map((source) => [source.variable.id, source]))
    sources.forEach((source) => source.calls.forEach((call) => sourceOfVar.set((call.result as TypeVar).id, source)))

    sinkSlots.clear()

    callbacks.forEach((callback, index) => {
      const receivers = destinations([callback.variable]).filter((slot) => owner.has(slot)).toSorted((x, y) => (owner.get(x) as Shape).source.scope - (owner.get(y) as Shape).source.scope)
      const sink = find(callback.result.id)

      if (receivers.length === 0) {
        return
      }

      if (owner.has(sink)) {
        inFragment = false

        return
      }

      owner.set(sink, owner.get(receivers[0]) as Shape)
      slotClasses.add(sink)
      sinkSlots.set(sink, index)
    })

    // лямбда в результате другой лямбды получила получателя только теперь
    for (const source of baseSources) {
      const callback = callbackOf(source)

      if (callback !== undefined) {
        rescope(source, callback)
      }
    }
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

  sinkSlots.forEach((_, sink) => order.set(sink, order.size))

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

  // возвращаемая лямбда: значения, текущие в её результат, тоже возвращаются
  for (let changed = true; changed;) {
    changed = false

    for (const callback of callbacks) {
      if (reachesResult.has(callback.variable.id) && !reachesResult.has(callback.result.id)) {
        reachesResult.add(callback.result.id)
        reach(callback.result)
        changed = true
      }
    }
  }


  // область вывода — вызов: окружение (0), затем стрелка (1). Источник раньше владельца места вывода его несёт, позже — только проверяется на уже выведенном, в той же — `NoInfer`
  // источник, которому принадлежит место (получатель формы), и его корень (до результатов вызовов)
  const ownerSource = (slot: number): Source => (owner.get(slot) as Shape).source
  const ownerRoot = (slot: number): Source => rootSource(ownerSource(slot))

  const modeOf = (value: Value, slot: number): 'check' | 'infer' | 'plain' => relation(value.source, ownerSource(slot))

  const everyone = [...values, ...results]

  const inferSources = (slot: number) => everyone.filter((value) => value.dests.includes(slot) && modeOf(value, slot) === 'infer')
  // значение течёт в слот собственного вызова, где другое значение выводит переменную (`let x = c; c(x); x = b`): оно член слота под собственным именем
  // (слот — `$1 | $c`, `c: $c & (p0: $1 | $c) => …`), а не проверка на выведенном: `c ≤ тип b` слишком строго
  const selfMember = (value: Value, slot: number) => modeOf(value, slot) === 'check' && ownerRoot(slot) === rootSource(value.source) && inferSources(slot).length > 0

  const selfMembers = (slot: number) => everyone.filter((value) => value.dests.includes(slot) && selfMember(value, slot))
  const selfNamed = new Set(everyone.flatMap((value) => value.shape === undefined && value.dests.some((slot) => selfMember(value, slot)) ? [value.source.key] : []))

  // собственная переменная результата вызова (возвращаемого или члена слота собственного вызова)
  const resultKey = (shape: Shape): string => `ret:${shape.source.key}:${shape.index}`

  // собственная переменная члена слота: значение — именованная переменная источника, результат — переменная результата вызова
  const selfKey = (value: Value): string => value.shape === undefined ? namedKey(value.source) : resultKey(value.shape)
  const sourceId = (value: Value) => value.shape ? `r:${value.source.key}:${value.shape.index}` : value.source.key

  const names = new Map<string, string>()
  const label = (key: string) => {
    if (!names.has(key)) {
      names.set(key, `$${names.size + 1}`)
    }

    return names.get(key) as string
  }

  // синтаксис переменной (`$n`) известен здесь и в `label`: остальной код спрашивает у текста, какие переменные он называет
  const varsIn = (text: string): Array<string> => text.match(/\$\d+/g) ?? []
  const mapVars = (text: string, rename: (variable: string) => string) => text.replace(/\$\d+/g, rename)
  const isClosed = (form: string) => varsIn(form).length === 0

  const bounds = new Map<string, Array<number>>()
  // замкнутые формы (без переменных) — границы `extends` переменной: форма Promise/Iterable и примитив `boolean`
  const closedForms = new Map<string, Set<string>>()
  const closeKey = (key: string, form: string) => closedForms.set(key, (closedForms.get(key) ?? new Set()).add(form))
  // переменные с границей-примитивом: `boolean` — место с фиксированным текстом; источник, текущий ещё и в слоты, ограничивает переменные слотов (или свою несомую переменную)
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

  // лямбда, не текущая никуда (ни в место вызова, ни в результат): её тело ограничивает окружение, а параметры — источники без получателя, они только проверяются.
  // Значения, текущие в её результат, ведут себя как возвращаемые: у них собственные переменные (компилятор печатает возвращаемый тип лямбды)
  callbacks
    .filter((callback) => !reachesResult.has(callback.variable.id) && !Array.from(callbacksIn.values()).some((list) => list.includes(callback)))
    .forEach((callback) => {
      reachesResult.add(callback.result.id)
      reach(callback.result)
    })

  // собственный тип источника, как он печатается в сигнатуре
  const sourceTypeText = (source: Source): string => {
    const depth = source.key.startsWith('p:') ? chain.findIndex((arrow) => arrow.params.some((param) => `p:${param.name}` === source.key)) : -1

    if (depth >= 0) {
      return chainParamText(depth, chain[depth].params.findIndex((param) => `p:${param.name}` === source.key)).replace(/^[^:]*: /, '')
    }

    return textOf(source) || 'unknown'
  }

  // место, которое только проверяет значение и кандидата не вносит
  const noInfer = (text: string) => `NoInfer<${text}>`

  // результат колбэка — место получателя: переменная места (несомая, если в него течёт источник вывода); `void` без значений — явный `void`
  const sinkParts = (callback: Callback): Array<string> => {
    const index = callbacks.indexOf(callback)
    const sink = Array.from(sinkSlots).find(([, found]) => found === index)?.[0]
    const parts: Array<string> = []

    // в результат течёт значение или лямбда (колбэк внутри колбэка): место результата печатает её форму
    const lambdaInside = sink !== undefined && (callbacksIn.get(sink)?.length ?? 0) > 0

    if (sink !== undefined && (lambdaInside || everyone.some((value) => value.dests.includes(sink)))) {
      // в результат текут только значения, объявленные внутри получателя (plain): переменная места выводится в месте их объявления, результат кандидата не вносит (иначе `void`-результат получателя вытесняет параметр)
      // `NoInfer` оборачивает переменную места; форма вложенной лямбды печатает свои `NoInfer` внутри сама (иначе `NoInfer<((p0: …) => …)>`)
      const own = !lambdaInside && everyone.filter((value) => value.dests.includes(sink)).every((value) => modeOf(value, sink) === 'plain')

      const text = slotText(sink)

      parts.push(own ? noInfer(text) : text)
    }

    if (callback.result.lowerBounds.some((bound) => bound.kind === 'void')) {
      parts.push('void')
    }

    if (callback.result.lowerBounds.some((bound) => bound.kind !== 'void' && bound.kind !== 'var' && !(bound.kind === 'arrow' && lambdaInside))) {
      inFragment = false
    }

    return parts
  }

  // место с колбэками: параметры (отрицательная позиция) — пересечение, результат (положительная) — union
  const callbacksText = (here: ReadonlyArray<Callback>): string => {
    // лямбды с разным числом параметров в одном месте: форма колбэка — максимальной арности, лямбда с меньшим числом параметров просто не использует хвост
    const arity = Math.max(...here.map((callback) => callback.params.length))

    const params = Array.from({ length: arity }, (_, j) => {
      const texts = Array.from(new Set(here.filter((callback) => callback.params[j] !== undefined).map((callback) => textOf(baseSources.find((source) => source.key === `c:${callback.params[j].variable.id}`) as Source)).filter((text) => text !== '')))

      return `p${j}: ${texts.length === 0 ? 'unknown' : texts.map((text) => texts.length > 1 && text.includes(' | ') ? `(${text})` : text).join(' & ')}`
    })

    const results = Array.from(new Set(here.flatMap(sinkParts)))
    const asyncKinds = new Set(here.map((callback) => (callback.term as { async?: boolean }).async === true))

    // async и обычная лямбда в одном месте: результат был бы и промисом, и значением
    if (asyncKinds.size > 1) {
      inFragment = false
    }

    const result = results.length === 0 ? 'unknown' : results.join(' | ')

    return `((${params.join(', ')}) => ${asyncKinds.has(true) ? `Promise<${result}>` : result})`
  }

  // в слот текут значения (не только колбэки)
  const hasValues = (slot: number): boolean => everyone.some((value) => value.dests.includes(slot))

  const slotText = (slot: number): string => {
    const callbacksHere = callbacksIn.get(slot) ?? []

    // колбэк вместе с другими значениями в слоте: слот — для значений, форма колбэка — отдельная перегрузка-требование получателя (как у функции, текущей в место)
    if (callbacksHere.length > 0 && !hasValues(slot)) {
      return callbacksText(callbacksHere)
    }

    const infer = inferSources(slot)

    // слот с источником вывода и позднее значение (позже владельца): слот — union переменных выводящих источников и собственной переменной слота (параметр владельца целиком),
    // позднее значение печатает этот же текст; `$1 | $2` сохраняет `$1 ≤ параметр владельца`, а вычитание `$1` при выводе `$2` восстанавливается в union
    const later = everyone.some((value) => value.dests.includes(slot) && value.shape === undefined && modeOf(value, slot) === 'plain')

    return infer.length >= 1 ? [...infer.map((value) => label(ownLabel(value, slot))), ...selfMembers(slot).map((value) => label(selfKey(value))), ...(later ? [label(slotLabel(slot))] : [])].join(' | ') : label(slotLabel(slot))
  }

  let fresh = 0

  /** Часть типа значения: куда оно течёт (без формы) */
  // в слот текут только значения, обязанные быть примитивом
  const onlyPrimitives = (slot: number) => everyone.every((other) => !other.dests.includes(slot) || other.primitive)

  // требование места: переменная слота; для результата колбэка `void` принимает любое значение, поэтому требование не вносит кандидата
  const requirement = (slot: number): string => {
    const text = slotText(slot)

    return sinkSlots.has(slot) ? `(${text} extends void ? unknown : ${text})` : text
  }

  // значение лежит внутри объявления владельца места (параметр колбэка в результате этого же колбэка): оно сама переменная места
  const insideOwner = (value: Value, slot: number) => rootSource(value.source).above?.has(ownerRoot(slot).key) ?? false

  // значение более глубокой стрелки, присвоенное в `let`: не слагаемое union, а его верхняя граница (`extends` напечатанным типом источников `let`)
  const letsOf = new Map<number, Array<TypeVar>>()

  invisibleInputs.forEach((lets, id) => letsOf.set(id, lets))

  const extraBounds = new Map<string, Set<string>>()

  // источник `let` с более глубокими входами ограничивает их своим настоящим типом, а не требованием мест: ему нужна собственная переменная (как возвращаемому)
  const letSources = (letVar: TypeVar): Array<Source> => Array.from(new Set(originSources(letVar.id).filter((source) => !letVar.deeperInputs.some((input) => sourceOfVar.get(input.id) === source))))

  const bounding = new Set<string>()

  for (const letVar of new Set(Array.from(letsOf.values()).flat())) {
    letSources(letVar).forEach((source) => bounding.add(source.key))
  }

  // значение более глубокой стрелки в `let` тоже именуется: его граница не должна сужать переменную общего места
  // ключ собственной именованной переменной источника
  const namedKey = (source: Source) => `named:${source.key}`

  // зачем источнику нужно имя — единственное место, где это решается
  const nameReasons = (source: Source): Array<'returned' | 'let-source' | 'self-member' | 'let-input'> => source.parent !== undefined ? [] : [
    ...(reachesResult.has(source.variable.id) ? ['returned' as const] : []),
    ...(bounding.has(source.key) ? ['let-source' as const] : []),
    ...(selfNamed.has(source.key) ? ['self-member' as const] : []),
    ...(letsOf.has(source.variable.id) ? ['let-input' as const] : []),
  ]

  const needsName = (source: Source) => nameReasons(source).length > 0

  // источник вывода несёт переменную сам: собственная не нужна; иначе — именованная, если есть причина
  const carriesVar = (source: Source, value: Value) => source.parent === undefined && value.dests.some((slot) => modeOf(value, slot) === 'infer')
  const nameOf = (source: Source, value: Value): string | undefined => !carriesVar(source, value) && needsName(source) ? namedKey(source) : undefined

  // тип `let` для границы — union настоящих типов его источников (их собственные переменные)
  const letType = (letVar: TypeVar): string | undefined => {
    const members = letSources(letVar)

    if (members.some((source) => source.parent !== undefined || !needsName(source))) {
      inFragment = false

      return undefined
    }

    members.forEach(textOf)

    return members.length === 0 ? undefined : members.map((source) => label(namedKey(source))).join(' | ')
  }

  // граница значения — `extends` настоящим типом `let`; вывода из значения быть не должно, поэтому граница на переменной, а не пересечение
  const letBounds = (value: Value, keys: Array<string>) => {
    if (value.shape !== undefined || value.source.parent !== undefined) {
      return
    }

    // граница не может ссылаться на источник позже места значения (его переменной там ещё нет): вне фрагмента
    if ((letsOf.get(value.source.variable.id) ?? []).some((letVar) => letSources(letVar).some((source) => source.scope > value.source.scope))) {
      inFragment = false
    }

    const texts = (letsOf.get(value.source.variable.id) ?? []).flatMap((letVar) => letType(letVar) ?? [])

    texts.forEach((text) => keys.forEach((key) => extraBounds.set(key, (extraBounds.get(key) ?? new Set()).add(text))))
  }

  const carriedKeys = new Map<Value, Array<string>>()

  const flowText = (value: Value): string | undefined => {
    const carried: Array<string> = []
    const checks: Array<number> = []
    const plain: Array<number> = []

    for (const slot of value.dests) {
      const mode = modeOf(value, slot)

      if (mode === 'infer') {
        carried.push(ownLabel(value, slot))
      } else if (mode === 'check') {
        // член слота собственного вызова (см. `selfMember`): граница на слот не нужна
        if (selfMember(value, slot)) {
          continue
        }

        checks.push(slot)
      } else {
        plain.push(slot)
      }
    }

    // примитив-место: если все значения, текущие в слот, обязаны быть примитивом, это граница переменной слота (`$1 extends boolean`);
    // иначе граница сузила бы остальных — значение получает собственную перегрузку-требование владельца слота со свежей переменной `$n extends boolean`
    if (value.primitive && value.dests.length > 0) {
      if (carried.length > 0) {
        // переменная выводящего значения своя: граница `extends boolean` на неё не сужает остальных значений слота
        carried.forEach((key) => closeKey(key, 'boolean'))
      } else {
        for (const slot of [...plain, ...checks]) {
          if (!onlyPrimitives(slot)) {
            // в слот текут и другие значения: граница сузила бы их, примитив — замкнутая форма значения (`boolean & $1`)
          } else if (inferSources(slot).length > 0) {
            inFragment = false
          } else {
            closeKey(slotLabel(slot), 'boolean')
          }
        }
      }
    }

    const mixed = value.primitive && [...plain, ...checks].some((slot) => !onlyPrimitives(slot))
    const withForm = (text: string | undefined) => mixed && text !== undefined ? `boolean & ${text}` : text
    // результат вызова стоит в выходной позиции: требование `void` к месту в его тип не попадает
    const textFor = (slot: number) => sinkSlots.has(slot) && !insideOwner(value, slot) && value.shape === undefined ? requirement(slot) : slotText(slot)

    // значение без места, которое только возвращается, несёт собственную именованную переменную
    const ownName = nameOf(value.source, value)

    letBounds(value, carried.length > 0 ? Array.from(new Set(carried)) : ownName === undefined ? [] : [ownName])

    // источник вывода несёт переменную во все места; остальные места (проверка, plain) — границы этой переменной
    if (carried.length > 0) {
      Array.from(new Set(carried)).forEach((key) => bounds.set(key, [...(bounds.get(key) ?? []), ...checks, ...plain]))

      carriedKeys.set(value, Array.from(new Set(carried)))

      return Array.from(new Set(carried)).map(label).join(' & ')
    }

    // значение без своей переменной: пересечение требований мест — plain берёт переменную места, проверка — `NoInfer`
    const slotChecks = checks.filter((slot) => !sinkSlots.has(slot))

    const parts = [
      ...plain.map(textFor),
      ...(slotChecks.length > 0 ? [noInfer(slotChecks.map(textFor).join(' & '))] : []),
      ...checks.filter((slot) => sinkSlots.has(slot)).map((slot) => value.shape === undefined ? requirement(slot) : slotText(slot)),
    ]

    return parts.length > 0 ? withForm(parts.join(' & ')) : value.primitive ? 'boolean' : undefined
  }

  // значение-функция: параметр или результат-функция (источник его вызовов)
  const functionOf = (value: Value): Source | undefined => {
    const fn = value.shape === undefined ? value.source : derivedOf.get(value.shape)

    return fn !== undefined && (shapesOf.get(fn)?.length ?? 0) > 0 ? fn : undefined
  }

  // форма вызовов: стрелка или конструктор с меткой (`Promise<T>`, `Iterable<T>`)
  const formText = (calls: ReadonlyArray<Call>, slots: string, result: string): string => {
    const tag = (calls[0] as Tagged).tag

    return tag === undefined ? `((${slots}) => ${result})` : `${tag}<${result}>`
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

    return formText(shape.calls, params, innerShape === undefined ? label(`f:${id}:${path}:r`) : instanceOf(innerShape, id, `${path}>`))
  }

  const resultText = (shape: Shape): string => {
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

    // результат течёт в слот собственного вызова, где другое значение выводит (`d(x(c))` при `x = d`): собственная переменная результата, слот печатает её членом union;
    // остальные места результата — её границы
    if (value.dests.some((slot) => selfMember(value, slot))) {
      bounds.set(resultKey(shape), value.dests.filter((slot) => !selfMember(value, slot)))

      return label(resultKey(shape))
    }

    if (text !== undefined && !(returned && value.dests.length === 0)) {
      // результат, который ещё и возвращается, течёт дальше как собственная переменная, ограниченная местами (правило 4);
      // источник вывода уже несёт переменную мест
      if (returned && !value.primitive && value.dests.every((slot) => modeOf(value, slot) !== 'infer')) {
        const key = resultKey(shape)

        bounds.set(key, value.dests)

        return label(key)
      }

      return text
    }

    if (returned && value.primitive) {
      closeKey(resultKey(shape), 'boolean')
    }

    return returned ? label(resultKey(shape)) : 'unknown'
  }

  // значение, которому нужно имя (возвращается): собственная переменная, ограниченная местами и замкнутой формой;
  // открытая форма остаётся пересечением — TS выводит её переменные из самого значения, но не из границы `extends`
  // замкнутая форма (без переменных) — граница переменных, которые значение несёт; возвращает остаток — открытые формы, они остаются пересечением.
  // Пересечение `Promise<unknown> & $1` не годится: TS не выводит `$1` из источника, совпавшего с формой, а `$1 extends Promise<unknown>` выводит всегда
  const closedBound = (keys: ReadonlyArray<string>, forms: Array<string>): Array<string> => {
    const closed = forms.filter(isClosed)

    if (closed.length > 0) {
      keys.forEach((key) => closed.forEach((form) => closeKey(key, form)))
    }

    return forms.filter((form) => !isClosed(form))
  }

  const named = (key: string, value: Value, flow: string | undefined, forms: Array<string>): { flow: string, forms: Array<string> } => {
    if (flow === 'boolean') {
      closeKey(key, 'boolean')
    } else if (flow !== undefined) {
      bounds.set(key, value.dests)
    }

    return { flow: label(key), forms: closedBound([key], forms) }
  }

  const textOf = (source: Source): string => {
    const { flow, forms } = textPartsOf(source)

    return [...forms, ...(flow === undefined ? [] : [flow])].join(' & ')
  }

  // поток значения (места) и его формы раздельно
  const textPartsOf = (source: Source): { flow: string | undefined, forms: Array<string> } => {
    const value = source.parent === undefined ? values[source.index] : results.find((candidate) => candidate.shape === source.parent) as Value
    const parts: Array<string> = []
    const flow = flowText(value)

    // источник (глобал, параметр, параметр колбэка), который ещё и возвращается: течёт дальше как собственная переменная, ограниченная местами (правило 4)
    // источник вывода, текущий ещё и в результат, сам несёт переменную мест: собственная не нужна
    const ownName = nameOf(source, value)

    if (ownName !== undefined && (shapesOf.get(source)?.length ?? 0) === 0) {
      return named(ownName, value, flow, [])
    }

    for (const shape of shapesOf.get(source) ?? []) {
      const slotsText = shape.slots.map((slot, k) => `p${k}: ${slotText(slot)}`).join(', ')
      const result = resultText(shape)

      parts.push(formText(shape.calls, slotsText, result))

      // колбэки вместе с другими значениями в одном слоте: перегрузка, где слот заменён формой колбэка (перегрузки слота — первые, затем формы)
      shape.slots.forEach((slot, k) => {
        const callbacksHere = callbacksIn.get(slot) ?? []

        if (callbacksHere.length > 0 && hasValues(slot)) {
          parts.push(formText(shape.calls, shape.slots.map((other, j) => `p${j}: ${j === k ? callbacksText(callbacksHere) : slotText(other)}`).join(', '), result))
        }
      })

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

            parts.push(formText(shape.calls, slotsOf, result))
          }
        })
      })
    }

    // возвращаемый глобал с формой: собственная переменная; замкнутая форма (без переменных) — её граница, открытая остаётся пересечением:
    // TS выводит переменные формы из самого значения, но не из границы `extends`
    if (ownName !== undefined && parts.length > 0) {
      return named(ownName, value, flow, parts)
    }

    // значение, несущее переменную вывода: замкнутая форма — граница этой переменной
    const carried = carriedKeys.get(value)

    return { flow, forms: carried === undefined ? parts : closedBound(carried, parts) }
  }

  const computeParamText = (depth: number, index: number): string => {
    const param = chain[depth].params[index]
    const source = sources.find((candidate) => candidate.key === `p:${param.name}`) as Source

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
  const mentioned = new Set(varsIn(aliasText))

  const printed = (key: string) => {
    const base = label(key)
    const limit = [...(closedForms.get(key) ?? []), ...(bounds.get(key) ?? []).map(requirement), ...Array.from(extraBounds.get(key) ?? [])]

    return limit.length > 0 ? `${base} extends ${limit.join(' & ')}` : base
  }

  const allKeys = Array.from(names.keys())
  const envKeys = allKeys.filter((key) => mentioned.has(label(key)))

  // generic значения объявляется на стрелке, в параметрах которой он упомянут первым
  const levelTexts = paramTextsOf.map((texts) => texts.join(', '))
  const levelOf = (key: string) => Math.max(0, levelTexts.findIndex((text) => text.includes(`${label(key)}`) && new RegExp(`\\${label(key)}(?!\\d)`).test(text)))
  const arrowKeys = allKeys.filter((key) => !mentioned.has(label(key)))

  // нумерация переменных — по порядку первого появления в теле (псевдоним, затем параметры стрелок); только в границах — после, в порядке появления
  const numbering = new Map<string, number>()
  const scanLabels = (text: string) => varsIn(text).forEach((token) => void (numbering.has(token) || numbering.set(token, numbering.size + 1)))
  const rank = (text: string) => numbering.get(varsIn(text)[0]) as number
  const renumber = (text: string) => mapVars(text, (token) => `$${numbering.get(token)}`)

  scanLabels(aliasText)
  levelTexts.forEach(scanLabels)

  const envGenerics = envKeys.map(printed)
  const levelGenerics = chain.map((_, depth) => arrowKeys.filter((key) => levelOf(key) === depth).map(printed))

  envGenerics.forEach(scanLabels)
  levelGenerics.forEach((generics) => generics.forEach(scanLabels))

  const levels = chain.map((_, depth) => {
    const generics = levelGenerics[depth].toSorted((x, y) => rank(x) - rank(y))

    return `${depth === chain.length - 1 && chain[depth].async ? 'async ' : ''}${generics.length > 0 ? `<${generics.join(', ')}>` : ''}(${levelTexts[depth]}) => `
  }).join('')

  if (globals.length === 0) {
    return renumber(`export const $a = ${levels}{`)
  }

  const sortedEnv = envGenerics.toSorted((x, y) => rank(x) - rank(y))
  const header = sortedEnv.length > 0 ? `<${sortedEnv.join(', ')}>` : ''
  const envArgs = sortedEnv.length > 0 ? `<${sortedEnv.map((text) => varsIn(text)[0]).join(', ')}>` : ''

  return renumber(`export type $A${header} = {\n${aliasText}\n}\n\nexport const $a = ${header}($: $A${envArgs}) => ${levels}{`)
}
