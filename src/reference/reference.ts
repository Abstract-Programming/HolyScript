import type { Term } from '../terms.ts'
import type { Type, TypeVar } from '../types.ts'
import { atom, arrow as arrowPos, neverParameters, ctor, inter, isClosed, noInfer, show, singleVarUnions, substituteResults, union as unite, unique, variable, variablesOf, voidFree } from './position.ts'
import type { Pos } from './position.ts'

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
 *   5. Примитив (сейчас `boolean`, условие) — место с фиксированным текстом, замкнутая форма значения: переменная, которую значение несёт или называет, ограничена ею (`extends boolean`),
 *      иначе значение держит форму пересечением (`boolean & $1`).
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

// покрытие правил: сколько раз сработало каждое подобранное условие (tools/coverage.mjs); на вывод не влияет
export const ruleHits = new Map<string, number>()

const probe = (rule: string, value: boolean): boolean => {
  ruleHits.set(`${rule}:${value}`, (ruleHits.get(`${rule}:${value}`) ?? 0) + 1)

  return value
}

export const referenceSignature = (input: RawGraph, withResult = false): string | undefined => {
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

  // лямбда, связанная с именем (`const e = (f) => …`): контекстного типа от получателя у неё нет, её параметры — как у локальной лямбды, даже если `e` потом передана в вызов
  const boundLambdas = new Set<Term>()

  for (const term of raw.termsTypes.keys()) {
    if (['const-declarator', 'let-declarator'].includes(term.type as string)) {
      boundLambdas.add((term as unknown as { value: Term }).value)
    }
  }

  for (const [term, letVar] of raw.termsTypes) {
    if ((term.type as string) !== 'let-declarator') {
      continue
    }

    for (const input of letVar.deeperInputs) {
      const owning = callbacks.find((callback) => callback.params.some((param) => param.variable === input))

      if (owning !== undefined && passed(owning.variable) && !boundLambdas.has(owning.term)) {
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
  // примитив места: текст замкнутой формы, которой значение обязано быть (сейчас язык знает только `boolean`)
  const primitiveFlow = new Map<ReadonlyArray<TypeVar>, Pos | undefined>()
  const primitiveOf = (variable: TypeVar): Pos | undefined => variable.upperBounds.some((bound) => bound.kind === 'boolean') ? atom('boolean') : undefined

  const destinations = (starts: ReadonlyArray<TypeVar>): Array<number> => {
    const seen = new Set<number>()
    const found = new Set<number>()
    let primitive: Pos | undefined

    const visit = (variable: TypeVar) => {
      primitive ??= primitiveOf(variable)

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
  // параметр вызова, общий с вызовом другого источника (`let x = j; x = r; x(i)`: один вызов `x(i)` — у `j` и у `r`): слот этого места общий, и слияние с другими вызовами источника захватило бы чужое место
  const sharedParam = (param: TypeVar) => sources.filter((other) => other.calls.some((call) => call.params.some((candidate) => (candidate as TypeVar).id === param.id))).length > 1

  const modesOf = (call: Call, source: Source) => call.params.map((param) => (originSources((param as TypeVar).id).some((origin) => relation(origin, source) === 'infer') ? 'i' : '-') + (sharedParam(param as TypeVar) ? 's' : '')).join('')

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

  type Value = { dests: Array<number>, primitive?: Pos, scope: number, shape?: Shape, source: Source }

  const order = new Map<number, number>()

  sources.forEach((source) => (shapesOf.get(source) ?? []).forEach((shape) => shape.slots.forEach((slot) => order.set(slot, order.size))))

  sinkSlots.forEach((_, sink) => order.set(sink, order.size))

  const sorted = (classes: ReadonlyArray<number>) => classes.toSorted((x, y) => (order.get(x) ?? 0) - (order.get(y) ?? 0))

  const valueOf = (source: Source): Value => {
    const starts = [source.variable]
    const dests = sorted(destinations(starts))

    return { dests, primitive: primitiveFlow.get(starts), scope: source.scope, source }
  }

  const resultValue = (shape: Shape): Value => {
    const starts = shape.calls.map((call) => call.result as TypeVar)
    const dests = sorted(destinations(starts))

    return { dests, primitive: primitiveFlow.get(starts), scope: shape.source.scope, shape, source: shape.source }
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

  // значение лежит внутри объявления владельца места (параметр колбэка в результате этого же колбэка): оно сама переменная места
  const insideOwner = (value: Value, slot: number) => rootSource(value.source).above?.has(ownerRoot(slot).key) ?? false

  // результат вызова параметра колбэка получателя (внутри объявления владельца места) в слоте-результате выводит свою переменную сам:
  // тип параметра задаёт получатель, переменная результата — его кандидат, а не переменная слота. Остальные результаты вызовов — по `relation`
  const modeOf = (value: Value, slot: number): 'check' | 'infer' | 'plain' => {
    const mode = relation(value.source, ownerSource(slot))

    if (value.shape !== undefined && sinkSlots.has(slot) && insideOwner(value, slot)) {
      return 'infer'
    }

    // слот питают и другие значения: позднее (`plain` вне объявления владельца: `let x = b; i(e => x(d)); x = g`) или результат другой функции
    // (соединение `let x = i; x = g; x(j)`): переменная результата своя, слот — union `$own | $слот`; одна общая переменная не выводится из разных типов
    const fedByOthers = () => everyone.some((other) => other.dests.includes(slot) && ((relation(other.source, ownerSource(slot)) === 'plain' && !insideOwner(other, slot)) || (other.shape !== undefined && other.shape !== value.shape)))

    return mode === 'check' && value.shape !== undefined && sinkSlots.has(slot) && probe('modeOf.fedByOthers', fedByOthers()) ? 'infer' : mode
  }

  const everyone = [...values, ...results]

  const inferSources = (slot: number) => everyone.filter((value) => value.dests.includes(slot) && modeOf(value, slot) === 'infer')
  // значение течёт в слот собственного вызова, где другое значение выводит переменную (`let x = c; c(x); x = b`): оно член слота под собственным именем
  // (слот — `$1 | $c`, `c: $c & (p0: $1 | $c) => …`), а не проверка на выведенном: `c ≤ тип b` слишком строго
  const selfMember = (value: Value, slot: number) => modeOf(value, slot) === 'check' && (inferSources(slot).length > 0 || (sinkSlots.has(slot) && ownerSource(slot) === value.source))

  // слот питается получателем: результат колбэка без выводящих членов — кандидат берётся из типа получателя, члены только проверяются или ограничены
  // (иначе слот питают его члены: он — объединение их переменных)
  const fedByReceiver = (slot: number): boolean => sinkSlots.has(slot) && inferSources(slot).length === 0

  const selfMembers = (slot: number) => everyone.filter((value) => value.dests.includes(slot) && selfMember(value, slot))
  const selfNamed = new Set(everyone.flatMap((value) => value.shape === undefined && value.dests.some((slot) => selfMember(value, slot)) ? [value.source.key] : []))

  // собственная переменная результата вызова (возвращаемого или члена слота собственного вызова)
  const resultKey = (shape: Shape): string => `ret:${shape.source.key}:${shape.index}`

  // результат, который возвращается или течёт в слот собственного вызова (`d(x(c))` при `x = d`), несёт собственную переменную, ограниченную местами
  // (то же правило имени, что у источников); источник вывода уже несёт переменную мест
  const namesResult = (value: Value): boolean => {
    const shape = value.shape

    if (shape === undefined) {
      return false
    }

    const returned = shape.calls.some((call) => reachesResult.has((call.result as TypeVar).id))
    const inOwnCall = value.dests.some((slot) => selfMember(value, slot))

    return inOwnCall || (returned && (value.dests.length === 0 || (value.primitive === undefined && value.dests.every((slot) => modeOf(value, slot) !== 'infer'))))
  }

  // собственная переменная члена слота: значение — именованная переменная источника, результат — переменная результата вызова
  const selfKey = (value: Value): string => {
    if (value.shape !== undefined) {
      return resultKey(value.shape)
    }

    // значение, которое уже выводит переменную в другое место, несёт её же: отдельное имя нигде не объявлено (`let x = b; c(x)(g); b(x)(c)`)
    const inferSlot = value.dests.find((slot) => modeOf(value, slot) === 'infer')

    return inferSlot === undefined ? namedKey(value.source) : ownLabel(value, inferSlot)
  }

  // параметры лямбд одного места — один источник: место одно, его параметр один (`g(f => …); g(f => …)`); пересечение переменных не выводится из одного кандидата
  const placeParam = (source: Source): string | undefined => {
    const callback = callbacks.find((candidate) => candidate.params.some(({ variable }) => `c:${variable.id}` === source.key))
    const place = callback === undefined ? undefined : Array.from(callbacksIn.entries()).find(([, list]) => list.includes(callback))?.[0]

    return callback === undefined || place === undefined ? undefined : `cb:${place}:${callback.params.findIndex(({ variable }) => `c:${variable.id}` === source.key)}`
  }

  // значения параметров лямбд одного места — одно значение: места текут от всех (`g(e => e); g(e => b(e))`)
  const groupOf = (value: Value): Array<Value> => {
    const place = value.shape === undefined ? placeParam(value.source) : undefined

    return place === undefined ? [value] : everyone.filter((other) => other.shape === undefined && placeParam(other.source) === place)
  }

  // переменные, которые значение (с остальными лямбдами своего места) выводит в другие места: они же — его собственные переменные
  const inferKeysOf = (value: Value): Array<string> => Array.from(new Set(groupOf(value).flatMap((owner) => owner.dests.filter((slot) => modeOf(owner, slot) === 'infer').map((slot) => ownLabel(owner, slot)))))

  // значение с собственной (несомой) переменной, не позже получателя результата колбэка, входит в результат своей переменной (`NoInfer<$1>`), а не границей слота:
  // единственное место, где это решается (границы несомой переменной, `sinkParts`)
  const carriedMember = (value: Value, slot: number) => sinkSlots.has(slot) && modeOf(value, slot) !== 'infer' && inferKeysOf(value).length > 0 && probe('carriedMember.scope', value.source.scope <= ownerSource(slot).scope)

  const sourceId = (value: Value) => value.shape ? `r:${value.source.key}:${value.shape.index}` : (placeParam(value.source) ?? value.source.key)

  // переменные позиций: ключ → позиция; порядок регистрации сохраняется, имена `$n` назначает слой печати
  const names = new Set<string>()
  const label = (key: string): Pos => {
    names.add(key)

    return variable(key)
  }

  const bounds = new Map<string, Array<number>>()
  // собственные границы `extends` переменной (не места): замкнутые формы Promise/Iterable, примитив `boolean`, настоящий тип `let`
  const limits = new Map<string, Array<Pos>>()
  const limitKey = (key: string, bound: Pos) => limits.set(key, unique([...(limits.get(key) ?? []), bound]))
  // переменные с границей-примитивом: `boolean` — место с фиксированным текстом; источник, текущий ещё и в слоты, ограничивает переменные слотов (или свою несомую переменную)
  const callbacksIn = new Map<number, Array<Callback>>()

  callbacks.forEach((callback) => destinations([callback.variable]).forEach((slot) => callbacksIn.set(slot, [...(callbacksIn.get(slot) ?? []), callback])))

  // лямбда, текущая в место вызова (колбэк)
  const passedToCall = (callback: Callback) => Array.from(callbacksIn.values()).some((list) => list.includes(callback))

  // источник вывода несёт одну переменную во все места, куда течёт: места-приёмники объединяются в один класс (источники проверки и позже создают по месту)
  const labelParent = new Map<number, number>()
  const labelRoot = (slot: number): number => labelParent.has(slot) ? labelRoot(labelParent.get(slot) as number) : slot

  // значения одного источника (`sourceId`) — параметры лямбд одного места — сливают свои места вместе, как один источник
  const inferredBy = new Map<string, Array<number>>()

  for (const value of everyone) {
    const inferred = value.dests.filter((slot) => modeOf(value, slot) === 'infer')

    inferredBy.set(sourceId(value), [...(inferredBy.get(sourceId(value)) ?? []), ...inferred])
  }

  inferredBy.forEach((inferred) => inferred.slice(1).forEach((slot) => {
    if (labelRoot(slot) !== labelRoot(inferred[0])) {
      labelParent.set(labelRoot(slot), labelRoot(inferred[0]))
    }
  }))

  // параметры лямбд одного места текут в места-результаты каждой лямбды: это одна позиция типа получателя, переменная одна (`b(e => e); b(e => e)`)
  const returnedBy = new Map<string, Array<number>>()

  for (const value of everyone) {
    const sinks = value.dests.filter((slot) => sinkSlots.has(slot) && modeOf(value, slot) !== 'infer')

    returnedBy.set(sourceId(value), [...(returnedBy.get(sourceId(value)) ?? []), ...sinks])
  }

  // переменная слота (позднего значения) сливается только через результаты одного места: выводящий источник у мест разных владельцев — разные кандидаты получателей
  const slotParent = new Map<number, number>()
  const slotRoot = (slot: number): number => slotParent.has(slot) ? slotRoot(slotParent.get(slot) as number) : slot

  // только места одного получателя: у `g((k) => b)` и `h((e) => x)` разные кандидаты (`void` у одного, `Function` у другого), общая переменная их смешала бы
  returnedBy.forEach((all) => {
    const owners = new Map<string, Array<number>>()

    all.forEach((sink) => owners.set(ownerSource(sink).key, [...(owners.get(ownerSource(sink).key) ?? []), sink]))
    owners.forEach((sinks) => sinks.slice(1).forEach((sink) => {
      if (probe('returnedBy.merge', labelRoot(sink) !== labelRoot(sinks[0]))) {
        labelParent.set(labelRoot(sink), labelRoot(sinks[0]))
      }

      if (slotRoot(sink) !== slotRoot(sinks[0])) {
        slotParent.set(slotRoot(sink), slotRoot(sinks[0]))
      }
    }))
  })

  const slotLabel = (slot: number) => `s:${slotRoot(slot)}`
  // метка источника вывода — по классу его слотов: источник несёт одну переменную во все места, даже если в месте несколько источников
  const ownLabel = (value: Value, slot: number) => `v:${sourceId(value)}:${labelRoot(slot)}`


  // лямбда, не текущая никуда (ни в место вызова, ни в результат): её тело ограничивает окружение, а параметры — источники без получателя, они только проверяются.
  // Значения, текущие в её результат, ведут себя как возвращаемые: у них собственные переменные (компилятор печатает возвращаемый тип лямбды)
  callbacks
    .filter((callback) => !reachesResult.has(callback.variable.id) && !passedToCall(callback))
    .forEach((callback) => {
      reachesResult.add(callback.result.id)
      reach(callback.result)
    })

  // результат колбэка — место получателя: переменная места (несомая, если в него течёт источник вывода); `void` без значений — явный `void`
  // результат колбэка вносит кандидата, если в его место текут только значения вне собственного вызова получателя (значения-не-результаты могут иметь и другие места): `void` получателя им не мешает
  // (результат вызова совместим с `=> void`; у самого значения при `void` у переменной места тип `$1 extends void ? unknown : $1`, см. `voidFree`)
  // параметр колбэка — значение из типа получателя: кандидатом в голое место-результат оно быть не может (тип места выводит получатель, а не значение)
  const isCallbackParameter = (source: Source) => callbacks.some((callback) => callback.params.some(({ variable }) => `c:${variable.id}` === source.key))

  // параметр колбэка `p` — переменная получателя, не свидетель (теория v2, правило P): режим определяют места `p` и наличие другого свидетеля в месте
  // `result` — течёт только в результаты колбэков (`x = e`, `return e`): тип задаёт получатель, в других местах он не участвует
  // `mixed` — течёт и в результат, и в обычные места, ни в одном не выводится: своя переменная, ограниченная местами
  // `later` — течёт только в обычные места как позднее значение, а в том же месте уже есть значение с проверкой (`let x = h; g(e => { x = e }); k(x)`):
  // `let` — union, место требует каждого слагаемого по отдельности: параметр — своя переменная, ограниченная местом, иначе он равен переменной места и требует `h ≤ тип параметра` (дыра 38)
  const parameterMode = (value: Value): 'result' | 'mixed' | 'later' | undefined => {
    if (!isCallbackParameter(value.source) || value.dests.length === 0) {
      return undefined
    }

    const toSink = value.dests.filter((slot) => sinkSlots.has(slot))

    if (toSink.length === value.dests.length) {
      return 'result'
    }

    if (needsName(value.source)) {
      return undefined
    }

    if (toSink.length > 0) {
      return value.dests.every((slot) => modeOf(value, slot) !== 'infer') ? 'mixed' : undefined
    }

    return value.dests.every((slot) => modeOf(value, slot) === 'plain' && everyone.some((other) => other !== value && other.dests.includes(slot) && other.shape === undefined && !isCallbackParameter(other.source) && modeOf(other, slot) !== 'plain')) ? 'later' : undefined
  }

  const resultOnlyParameter = (value: Value) => parameterMode(value) === 'result'
  const mixedParameter = (value: Value) => probe('mixedParameter', parameterMode(value) === 'mixed')
  const mixedKey = (value: Value) => `m:${sourceId(value)}`
  const laterParameter = (value: Value) => probe('laterParameter', parameterMode(value) === 'later')

  // результат-функция с открытой формой (`e(b)(x)`) печатается пересечением `F & $own`: TS выводит `$own` из такого пересечения лишь с низким приоритетом,
  // поэтому слот-результат не должен ещё и получать кандидата `void` получателя (`F & void`) — этот член слота `NoInfer`
  const openDerived = (value: Value) => probe('bareSink.openDerived', value.shape !== undefined && derivedOf.has(value.shape))

  // значение течёт в параметр колбэка собственного вызова (`b(e => e(b))`): переменную значения выводит само оно (член `& $b` у параметра), а кандидат места
  // (отрицательная позиция) вытеснил бы его (`unknown` от типа параметра получателя): место — `NoInfer`
  const receiverCallbackParam = (value: Value, slot: number): boolean => {
    const param = ownerSource(slot)
    const callback = callbacks.find((candidate) => candidate.params.some(({ variable }) => `c:${variable.id}` === param.key))
    const place = callback === undefined ? undefined : Array.from(callbacksIn.entries()).find(([, list]) => list.includes(callback))?.[0]

    return value.shape === undefined && place !== undefined && ownerSource(place) === value.source
  }

  const bareSink = (sink: number): boolean => {
    const index = sinkSlots.get(sink)
    const callback = index === undefined ? undefined : callbacks[index]

    if (callback === undefined) {
      return false
    }

    const places = Array.from(callbacksIn).filter(([, list]) => list.includes(callback)).map(([place]) => place)

    return everyone.filter((value) => value.dests.includes(sink)).every((value) => (!isCallbackParameter(value.source) || resultOnlyParameter(value)) && places.every((place) => ownerSource(place) !== value.source || selfMember(value, sink)))
  }

  // слот-результат с выводящим значением собственного вызова и поздним результатом вызова (значение уровня глубже владельца слота, `g(e => x(c)); b(c)(h)`):
  // переменную позднего значения на уровне владельца вывести нельзя (она бы осталась `unknown`), поэтому слот — `NoInfer<$свидетель> | $слот`, кандидата вносит получатель,
  // а позднее значение терпит `void` получателя, как у `bareSink` (E6)
  const laterShapeSink = (sink: number): boolean => {
    const values = everyone.filter((value) => value.dests.includes(sink))

    return sinkSlots.has(sink) && (callbacksIn.get(sink)?.length ?? 0) === 0 && !bareSink(sink) && inferSources(sink).length > 0 && values.some((value) => modeOf(value, sink) === 'plain' && value.shape !== undefined)
  }

  // тип члена слота: «переменная слота». В слоте результата колбэка, где кандидата вносит получатель (`bareSink`), член терпит `void` получателя:
  // `voidFree`; результат вызова без формы — нет (`=> void` принимает любой результат, `tolerant` = false)
  // граница собственной переменной члена (`own`) — объединение остальных членов слота: сама переменная в границе не стоит (`$3 extends … $3 …`)
  // плоское значение (`viaVariable`) имеет тип «переменная слота», остальные — текст слота
  // переменная слота общая у мест одного получателя (`slotRoot`): `void` получателя принимает кандидатом любое из них, допуск — свойство класса мест
  const voidSink = (slot: number) => Array.from(sinkSlots.keys()).filter((other) => slotRoot(other) === slotRoot(slot)).some((other) => bareSink(other) || laterShapeSink(other))

  const memberText = (slot: number, tolerant: boolean, viaVariable: boolean, own?: string): Pos => !(tolerant && voidSink(slot)) ? (viaVariable && sinkSlots.has(slot) ? label(slotLabel(slot)) : slotText(slot, own)) : voidFree(viaVariable ? label(slotLabel(slot)) : slotText(slot, own))

  const sinkParts = (callback: Callback): Array<Pos> => {
    const index = callbacks.indexOf(callback)
    const sink = Array.from(sinkSlots).find(([, found]) => found === index)?.[0]
    const parts: Array<Pos> = []

    // в результат течёт значение или лямбда (колбэк внутри колбэка): место результата печатает её форму
    const lambdaInside = sink !== undefined && (callbacksIn.get(sink)?.length ?? 0) > 0

    if (sink !== undefined && (lambdaInside || everyone.some((value) => value.dests.includes(sink)))) {
      // результат колбэка кандидата не вносит: переменная места выводится там, где объявлено значение (иначе `void`-результат получателя вытесняет её).
      // `NoInfer` оборачивает переменную места; форма вложенной лямбды печатает свои `NoInfer` внутри сама (иначе `NoInfer<((p0: …) => …)>`)
      // значение с собственной переменной (оно ещё и источник вывода в другом месте) входит в результат своей переменной: `NoInfer<$1>`;
      // граница `$1 extends слот` не нужна, а переменная слота без кандидата стала бы `unknown`
      const members = everyone.filter((value) => value.dests.includes(sink) && carriedMember(value, sink))
      const mixed = everyone.filter((value) => value.dests.includes(sink) && !members.includes(value) && mixedParameter(value))
      const others = everyone.filter((value) => value.dests.includes(sink) && !members.includes(value) && !mixed.includes(value))

      mixed.forEach((value) => parts.push(noInfer(label(mixedKey(value)))))

      unique(members.flatMap((value) => value.shape !== undefined && namesResult(value) ? [noInfer(label(resultKey(value.shape)))] : inferKeysOf(value).map((key) => noInfer(label(key))))).forEach((part) => parts.push(part))

      if (others.length > 0 || lambdaInside) {
        const text = slotText(sink)
        const infer = inferSources(sink)

        // у выводящих членов с открытой формой (`F & $own`) кандидата вносит само значение, а `void` получателя его вытеснил бы: `NoInfer` только на них
        if (!lambdaInside && bareSink(sink) && infer.some(openDerived) && selfMembers(sink).length === 0) {
          Array.from(new Set(infer.map((value) => ownLabel(value, sink)))).forEach((key) => parts.push(openDerived(infer.find((value) => ownLabel(value, sink) === key) as Value) ? noInfer(label(key)) : label(key)))

          // позднее значение — переменная самого слота, как у `slotText`
          if (others.some((value) => modeOf(value, sink) === 'plain')) {
            parts.push(label(slotLabel(sink)))
          }
        } else {
          if (laterShapeSink(sink)) {
            Array.from(new Set(infer.map((value) => ownLabel(value, sink)))).forEach((key) => parts.push(noInfer(label(key))))
            parts.push(label(slotLabel(sink)))
          } else {
            parts.push(lambdaInside || bareSink(sink) ? text : noInfer(text))
          }
        }
      }
    }

    if (callback.result.lowerBounds.some((bound) => bound.kind === 'void')) {
      parts.push(atom('void'))
    }

    if (callback.result.lowerBounds.some((bound) => bound.kind !== 'void' && bound.kind !== 'var' && !(bound.kind === 'arrow' && lambdaInside))) {
      inFragment = false
    }

    return parts
  }

  // место с колбэками: параметры (отрицательная позиция) — пересечение, результат (положительная) — union
  const callbacksText = (here: ReadonlyArray<Callback>): Pos => {
    // лямбды с разным числом параметров в одном месте: форма колбэка — максимальной арности, лямбда с меньшим числом параметров просто не использует хвост
    const arity = Math.max(...here.map((callback) => callback.params.length))

    const params = Array.from({ length: arity }, (_, j) => {
      const texts = unique(here.filter((callback) => callback.params[j] !== undefined).flatMap((callback) => textOf(baseSources.find((source) => source.key === `c:${callback.params[j].variable.id}`) as Source) ?? []))

      return { name: `p${j}`, type: inter(texts) ?? atom('unknown') }
    })

    const results = unique(here.flatMap(sinkParts))
    const asyncKinds = new Set(here.map((callback) => (callback.term as { async?: boolean }).async === true))

    // async и обычная лямбда в одном месте: результат был бы и промисом, и значением
    if (asyncKinds.size > 1) {
      inFragment = false
    }

    const result = unite(results) ?? atom('unknown')

    return arrowPos(params, asyncKinds.has(true) ? ctor('Promise', result) : result)
  }

  // в слот текут значения (не только колбэки)
  const hasValues = (slot: number): boolean => everyone.some((value) => value.dests.includes(slot))

  const ownLaterAt = (value: Value, slot: number) => (laterParameter(value) || mixedParameter(value)) && value.source.scope <= ownerSource(slot).scope

  const slotText = (slot: number, except?: string): Pos => {
    const callbacksHere = callbacksIn.get(slot) ?? []

    // колбэк вместе с другими значениями в слоте: слот — для значений, форма колбэка — отдельная перегрузка-требование получателя (как у функции, текущей в место)
    if (callbacksHere.length > 0 && !hasValues(slot)) {
      return callbacksText(callbacksHere)
    }

    const infer = inferSources(slot)

    // слот с источником вывода и позднее значение (позже владельца): слот — union переменных выводящих источников и собственной переменной слота (параметр владельца целиком),
    // позднее значение печатает этот же текст; `$1 | $2` сохраняет `$1 ≤ параметр владельца`, а вычитание `$1` при выводе `$2` восстанавливается в union
    const laterValues = everyone.filter((value) => value.dests.includes(slot) && modeOf(value, slot) === 'plain')
    const later = laterValues.length > 0
    // позднее значение со своей переменной читается тем местом, которое не раньше значения, этой переменной (`d(x)` после `x = e`): переменная слота — параметр более раннего владельца целиком,
    // и требовать от значения чтения большего, чем оно есть, нельзя (дыра 41); более раннее место — по-прежнему переменная слота
    const ownLater = (value: Value) => ownLaterAt(value, slot)
    const laterMembers = [...laterValues.filter(ownLater).map((value) => label(mixedKey(value))), ...(laterValues.some((value) => !ownLater(value)) ? [label(slotLabel(slot))] : [])]

    return infer.length >= 1 ? unite([...unique(infer.map((value) => receiverCallbackParam(value, slot) ? noInfer(label(ownLabel(value, slot))) : label(ownLabel(value, slot)))), ...selfMembers(slot).filter((value) => selfKey(value) !== except).map((value) => noInfer(label(selfKey(value)))), ...laterMembers]) as Pos : label(slotLabel(slot))
  }

  let fresh = 0

  /** Часть типа значения: куда оно течёт (без формы) */

  // значение более глубокой стрелки, присвоенное в `let`: не слагаемое union, а его верхняя граница (`extends` напечатанным типом источников `let`)
  const letsOf = new Map<number, Array<TypeVar>>()

  invisibleInputs.forEach((lets, id) => letsOf.set(id, lets))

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
  const letType = (letVar: TypeVar): Pos | undefined => {
    const members = letSources(letVar)

    if (members.some((source) => source.parent !== undefined || !needsName(source))) {
      inFragment = false

      return undefined
    }

    members.forEach(textOf)

    return unite(members.map((source) => label(namedKey(source))))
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

    texts.forEach((text) => keys.forEach((key) => limitKey(key, text)))
  }

  const carriedKeys = new Map<Value, Array<string>>()

  // допуск `void` нужен значению и тогда, когда результат вызова ещё и вызывается, несёт примитив или течёт в несколько мест (своя форма или пересечение требований):
  // `форма & void` — `never`
  const voidTolerant = (value: Value): boolean => {
    const reasons = [value.primitive !== undefined, value.dests.length > 1, sources.some((source) => source.parent === value.shape && (shapesOf.get(source)?.length ?? 0) > 0)]
    const names = ['primitive', 'manyPlaces', 'hasForm']

    reasons.forEach((reason, index) => reason && probe(`voidTolerant.${names[index]}.alone`, reasons.every((other, at) => at === index || !other)))

    return reasons.some((reason) => reason)
  }

  const flowText = (value: Value): Pos | undefined => {
    const carried: Array<string> = []
    const checks: Array<number> = []
    const plain: Array<number> = []

    for (const owner of groupOf(value)) {
      for (const slot of owner.dests) {
        const mode = modeOf(owner, slot)

        if (mode === 'infer') {
          carried.push(ownLabel(owner, slot))
        } else if (mode === 'check') {
          // член слота собственного вызова (см. `selfMember`): граница на слот не нужна
          if (selfMember(owner, slot) && !fedByReceiver(slot)) {
            continue
          }

          checks.push(slot)
        } else {
          plain.push(slot)
        }
      }
    }

    // переменная выводящего значения своя: граница `extends boolean` на неё не сужает остальных значений слота
    if (value.primitive !== undefined) {
      closedBound(carried, [value.primitive])
    }

    // примитив без собственной переменной — замкнутая форма значения (`boolean & $1`): граница на слот сузила бы остальные значения слота
    const mixed = value.primitive !== undefined && [...plain, ...checks].length > 0
    const withForm = (text: Pos | undefined) => mixed && value.primitive !== undefined && text !== undefined ? inter([value.primitive, text]) : text
    // значение без места, которое только возвращается, несёт собственную именованную переменную
    const ownName = nameOf(value.source, value)

    letBounds(value, carried.length > 0 ? Array.from(new Set(carried)) : ownName === undefined ? [] : [ownName])

    // источник вывода несёт переменную во все места; остальные места (проверка, plain) — границы этой переменной
    if (carried.length > 0) {
      Array.from(new Set(carried)).forEach((key) => bounds.set(key, [...(bounds.get(key) ?? []), ...checks.filter((slot) => !carriedMember(value, slot)), ...plain.filter((slot) => !carriedMember(value, slot))]))

      carriedKeys.set(value, Array.from(new Set(carried)))

      return inter(Array.from(new Set(carried)).map(label))
    }

    // параметр колбэка получателя течёт только в его результаты: тип параметра задаёт получатель, переменная места выводится из результата получателя;
    // параметр — отдельная переменная, ограниченная переменной места с допуском `void` (лямбда, возвращающая значение, подходит и колбэку с результатом `void`)
    if (resultOnlyParameter(value) && carried.length === 0 && checks.length === 0 && plain.every((slot) => insideOwner(value, slot))) {
      const own = ownLabel(value, plain[0])

      limitKey(own, inter(unique(plain.map((slot) => memberText(slot, true, true)))) as Pos)

      return label(own)
    }

    // параметр колбэка получателя течёт и в обычные места, и в результат: тип задаёт получатель, поэтому параметр — отдельная переменная, ограниченная обычными местами;
    // в результате получателя он член слота (`NoInfer<$слот> | $own`): значение в результате не должно ни выводить переменную слота, ни выпадать из неё
    if (groupOf(value).some((member) => mixedParameter(member) || laterParameter(member)) && carried.length === 0) {
      const own = mixedKey(value)
      const places = [...plain, ...checks].filter((slot) => !sinkSlots.has(slot) && !ownLaterAt(value, slot))

      if (places.length > 0) {
        limitKey(own, inter(unique(places.map((slot) => memberText(slot, false, true)))) as Pos)
      }

      return label(own)
    }

    // значение без своей переменной: пересечение требований мест — plain берёт переменную места, проверка — `NoInfer`
    const slotChecks = checks.filter((slot) => !sinkSlots.has(slot))

    const parts = [
      ...plain.map((slot) => isCallbackParameter(value.source) ? noInfer(memberText(slot, voidTolerant(value), true)) : memberText(slot, voidTolerant(value), true)),
      ...(slotChecks.length > 0 ? [noInfer(inter(slotChecks.map(slotText)) as Pos)] : []),
      ...checks.filter((slot) => sinkSlots.has(slot)).map((slot) => memberText(slot, voidTolerant(value), false)),
    ]

    return parts.length > 0 ? withForm(inter(unique(parts))) : value.primitive
  }

  // значение-функция: параметр или результат-функция (источник его вызовов)
  const functionOf = (value: Value): Source | undefined => {
    const fn = value.shape === undefined ? value.source : derivedOf.get(value.shape)

    return fn !== undefined && (shapesOf.get(fn)?.length ?? 0) > 0 ? fn : undefined
  }

  // форма вызовов: стрелка или конструктор с меткой (`Promise<T>`, `Iterable<T>`)
  const formText = (calls: ReadonlyArray<Call>, slots: ReadonlyArray<Pos>, result: Pos): Pos => {
    const tag = (calls[0] as Tagged).tag

    return tag === undefined ? arrowPos(slots.map((type, k) => ({ name: `p${k}`, type })), result) : ctor(tag, result)
  }

  const arityChain = (shape: Shape): string => {
    const inner = derivedOf.get(shape)
    const innerShape = inner === undefined ? undefined : shapesOf.get(inner)?.[0]

    return `${shape.slots.length}${innerShape === undefined ? '' : `>${arityChain(innerShape)}`}`
  }

  // экземпляр формы: структура по арностям, на листьях свежие переменные
  const instanceOf = (shape: Shape, id: number, path: string): Pos => {
    const params = shape.slots.map((_, j) => label(`f:${id}:${path}:${j}`))
    const inner = derivedOf.get(shape)
    const innerShape = inner === undefined ? undefined : shapesOf.get(inner)?.[0]

    return formText(shape.calls, params, innerShape === undefined ? label(`f:${id}:${path}:r`) : instanceOf(innerShape, id, `${path}>`))
  }

  const resultText = (shape: Shape): Pos => {
    const value = results.find((candidate) => candidate.shape === shape) as Value
    const derived = derivedOf.get(shape)

    // результат-функция: поток результата и его собственные формы
    if (derived !== undefined) {
      if (shape.calls.some((call) => reachesResult.has((call.result as TypeVar).id))) {
        inFragment = false
      }

      // результат-функция, который и сам член слота собственного вызова (`NoInfer<$результат>` в слоте): переменную результата выводит форма (`F & $результат`)
      if (namesResult(value)) {
        const parts = textPartsOf(derived)
        const own = named(resultKey(shape), value, parts.flow, parts.forms)

        return inter([...own.forms, own.flow])
      }

      return textOf(derived) ?? atom('unknown')
    }

    const text = flowText(value)

    if (namesResult(value)) {
      return named(resultKey(shape), value, text, []).flow
    }

    // результат формы (элемент `Iterable<…>`, результат функции), который только проверяется местом: переменную места он не выводит — `NoInfer`
    if (text !== undefined && value.dests.length > 0 && value.dests.every((slot) => modeOf(value, slot) === 'check')) {
      return value.dests.some((slot) => sinkSlots.has(slot)) && text.kind === 'var' ? voidFree(text) : noInfer(text)
    }

    // более поздний результат формы в месте-результате получателя: переменная места голая, но `void` получателя принимает любое значение
    if (text !== undefined && text.kind === 'var' && value.dests.some((slot) => sinkSlots.has(slot)) && value.dests.every((slot) => modeOf(value, slot) !== 'infer')) {
      return voidFree(text)
    }

    return text ?? atom('unknown')
  }

  // значение, которому нужно имя (возвращается): собственная переменная, ограниченная местами и замкнутой формой;
  // открытая форма остаётся пересечением — TS выводит её переменные из самого значения, но не из границы `extends`
  // замкнутая форма (без переменных) — граница переменных, которые значение несёт; возвращает остаток — открытые формы, они остаются пересечением.
  // Пересечение `Promise<unknown> & $1` не годится: TS не выводит `$1` из источника, совпавшего с формой, а `$1 extends Promise<unknown>` выводит всегда
  // замкнутая на уровне значения (`scope`): все переменные формы вносят источники более раннего уровня — они уже выведены, форма для значения как замкнутая
  // (`c: ((p0: $2) => unknown) & $4` при `$2`, выведенной глобалом: тип `c` совпадает с формой, и TS не выводит `$4` — слот `d` требовал `unknown`)
  const closedBound = (keys: ReadonlyArray<string>, forms: Array<Pos>, scope?: number): Array<Pos> => {
    const isClosedHere = (form: Pos) => isClosed(form) || (scope !== undefined && freshForms([form], scope).length === 0)
    const closed = forms.filter(isClosedHere)

    if (closed.length > 0) {
      keys.forEach((key) => closed.forEach((form) => limitKey(key, form)))
    }

    return forms.filter((form) => !isClosedHere(form))
  }

  // формы со свежими переменными: не вносимыми более ранним источником (та переменная уже зафиксирована)
  // с `scope` — только переменные значений более раннего уровня (позже вносимые переменные в границе ещё не объявлены)
  const freshForms = (forms: Array<Pos>, scope?: number): Array<Pos> => {
    const fixed = new Set(everyone.filter((other) => scope === undefined || other.scope < scope).flatMap((other) => other.dests.filter((slot) => modeOf(other, slot) === 'infer').map((slot) => ownLabel(other, slot))))

    // переменная места в форме источника более раннего уровня стоит в этой форме голой: её выводит сам источник на своём уровне (`i: Iterable<(p0: $1) => …>`)
    if (scope !== undefined) {
      const seen = new Set<Source>()
      const visit = (source: Source) => {
        if (seen.has(source)) {
          return
        }

        seen.add(source)
        ;(shapesOf.get(source) ?? []).forEach((shape) => {
          shape.slots.forEach((slot) => fixed.add(slotLabel(slot)))

          const derived = derivedOf.get(shape)

          if (derived !== undefined) {
            visit(derived)
          }
        })
      }

      everyone.filter((other) => other.source.scope < scope).forEach((other) => visit(other.source))
    }

    const kept = forms.filter((form) => variablesOf(form).some((name) => !fixed.has(name)))

    probe('freshForms.dropsFixed', kept.length < forms.length)

    if (scope !== undefined) {
      const all = new Set(everyone.flatMap((other) => other.dests.filter((slot) => modeOf(other, slot) === 'infer').map((slot) => ownLabel(other, slot))))

      probe('freshForms.scopeDecisive', forms.filter((form) => variablesOf(form).some((name) => !all.has(name))).length !== kept.length)
    }

    return kept
  }

  // открытые формы носителя переменной (`keys`): TS не выводит переменные формы из пересечения двух и более форм с голой переменной, а форма из уже выведенных
  // переменных (идентичная источнику) «съедает» его при выводе. Если свежих форм не больше одной, все формы — граница переменных, в типе остаётся свежая;
  // иначе `undefined` — формы остаются пересечением
  const boundedForms = (keys: ReadonlyArray<string>, open: Array<Pos>, scope: number): Array<Pos> | undefined => {
    const fresh = freshForms(open, scope)

    if (fresh.length > 1 || fresh.length === open.length) {
      return undefined
    }

    keys.forEach((key) => open.forEach((form) => limitKey(key, form)))

    return fresh
  }

  // две и более свежие формы рядом с переменной-носителем: голая переменная «съедает» источник, из форм не выводится ни одна (дыра 39).
  // Формы одной арности и одного вида — одна сигнатура: функция принимает аргументы всех форм (параметры — union), результат удовлетворяет всем (пересечение);
  // свежая форма одна, и голая переменная её не съедает
  const mergedUnions = new Map<string, Pos>()

  const mergedForms = (forms: Array<Pos>): Array<Pos> => {
    const merged: Array<Pos> = []
    const arrows = forms.filter((form): form is Extract<Pos, { kind: 'arrow' }> => form.kind === 'arrow')
    const arities = Array.from(new Set(arrows.map((form) => form.params.length)))

    arities.forEach((arity) => {
      const group = arrows.filter((form) => form.params.length === arity)
      const results = unique(group.map((form) => form.result)).filter((result, _, all) => all.length === 1 || !(result.kind === 'atom' && result.text === 'unknown'))

      // разные результаты (`boolean & $2`) голая переменная не выводит: такие формы остаются пересечением
      if (results.length > 1) {
        merged.push(...group)

        return
      }


      merged.push(arrowPos(Array.from({ length: arity }, (_, k) => {
        const members = unique(group.map((form) => form.params[k].type))
        const type = unite(members) as Pos

        // переменная слота перестаёт быть всем типом слота: другие её вхождения печатают объединение слитых членов (дыра 43)
        const vars = members.filter((member) => member.kind === 'var')

        if (vars.length === 1 && members.length > 1) {
          mergedUnions.set(vars[0].key, type)
        }

        return { name: `p${k}`, type }
      }), results[0]))
    })

    return [...forms.filter((form) => form.kind !== 'arrow'), ...merged]
  }

  const named = (key: string, value: Value, flow: Pos | undefined, forms: Array<Pos>): { flow: Pos, forms: Array<Pos> } => {
    if (value.primitive !== undefined && flow === value.primitive) {
      closedBound([key], [flow])
    } else if (flow !== undefined) {
      // граница собственной переменной члена нужна, только если слот — одна переменная (внешний кандидат); слот-union членов границы не имеет: он и есть объединение членов
      bounds.set(key, value.dests.filter((slot) => !selfMember(value, slot) || fedByReceiver(slot)))
    }

    // примитив значения с собственным именем — граница этой переменной и при других местах (`let x = c; g(x); if (x) { }; return x`: `$2 extends boolean & $1`)
    if (value.primitive !== undefined && flow !== value.primitive) {
      closedBound([key], [value.primitive])
    }

    const open = closedBound([key], forms, value.source.scope)

    // TS не выводит переменные формы из пересечения двух и более открытых форм с голой переменной: в типе остаётся одна форма,
    // все открытые формы — граница переменной (проба `tsc`: `форма & $3` и `$3 extends форма` выводят, `форма₁ & форма₂ & $3` нет)
    // остаётся форма с переменной, которую выводит само значение (не вносимой более ранним источником: та уже зафиксирована)
    // две формы со свежими переменными из пересечения с голой переменной TS не выведет, но и в границу их убрать нельзя: остаются пересечением
    const bounded = open.length > 1 ? boundedForms([key], open, value.source.scope) : undefined

    if (bounded !== undefined) {
      return { flow: label(key), forms: bounded }
    }

    return { flow: label(key), forms: open }
  }

  const textOf = (source: Source): Pos | undefined => {
    const { flow, forms } = textPartsOf(source)

    return inter([...forms, ...(flow === undefined ? [] : [flow])])
  }

  // параметр лямбды, которая никуда не передаётся (и результаты его вызовов): тип ему выбирает сама лямбда (пересечение требований тела), вызывающего у него нет — формы-экземпляра от него не требуется
  const unpassedParameter = (source: Source): boolean => {
    if (source.parent !== undefined) {
      return unpassedParameter(source.parent.source)
    }

    const callback = callbacks.find((candidate) => candidate.params.some(({ variable }) => `c:${variable.id}` === source.key))

    return callback !== undefined && !passedToCall(callback)
  }

  // замены места k в перегрузках формы (по порядку: сначала колбэки, затем получатели формы)
  const substitutes = (shape: Shape, source: Source): Array<{ k: number, text: Pos }> => {
    // колбэки вместе с другими значениями в одном слоте: слот заменён формой колбэка (перегрузки слота — первые, затем формы)
    const callbackForms = shape.slots.flatMap((slot, k) => {
      const callbacksHere = callbacksIn.get(slot) ?? []

      return callbacksHere.length > 0 && hasValues(slot) ? [{ k, text: callbacksText(callbacksHere) }] : []
    })

    // получатель формы: функция, текущая в место вызова позже его вывода, требует от места принимать и функции любой из её форм:
    // место заменено формой-экземпляром (структура формы источника, на листьях свежие переменные)
    const instances = shape.slots.flatMap((slot, k) => {
      const shaped = everyone.filter((candidate) => candidate.dests.includes(slot) && functionOf(candidate) !== undefined && functionOf(candidate) !== source && !unpassedParameter(functionOf(candidate) as Source) && modeOf(candidate, slot) === 'plain')

      // экземпляры с одной цепочкой арностей неразличимы: требуется выполнимость формы, а не число источников
      const seenForms = new Set<string>()

      return shaped.flatMap((candidate) => (shapesOf.get(functionOf(candidate) as Source) as Array<Shape>).flatMap((candidateShape) => {
        const form = arityChain(candidateShape)

        if (seenForms.has(form)) {
          return []
        }

        seenForms.add(form)
        fresh++

        return [{ k, text: instanceOf(candidateShape, fresh, '') }]
      }))
    })

    return [...callbackForms, ...instances]
  }

  // поток значения (места) и его формы раздельно
  const textPartsOf = (source: Source): { flow: Pos | undefined, forms: Array<Pos> } => {
    const value = source.parent === undefined ? values[source.index] : results.find((candidate) => candidate.shape === source.parent) as Value
    const parts: Array<Pos> = []
    const flow = flowText(value)

    // источник (глобал, параметр, параметр колбэка), который ещё и возвращается: течёт дальше как собственная переменная, ограниченная местами (правило 4)
    // источник вывода, текущий ещё и в результат, сам несёт переменную мест: собственная не нужна
    const ownName = nameOf(source, value)

    if (ownName !== undefined && (shapesOf.get(source)?.length ?? 0) === 0) {
      return named(ownName, value, flow, [])
    }

    for (const shape of shapesOf.get(source) ?? []) {
      const slotsText = shape.slots.map(slotText)
      const result = resultText(shape)

      parts.push(formText(shape.calls, slotsText, result))

      // остальные перегрузки — основная форма, где одно место k заменено требованием к нему: форма колбэка или форма-экземпляр
      substitutes(shape, source).forEach(({ k, text }) => parts.push(formText(shape.calls, shape.slots.map((other, j) => j === k ? text : slotText(other)), result)))
    }

    // возвращаемый глобал с формой: собственная переменная; замкнутая форма (без переменных) — её граница, открытая остаётся пересечением:
    // TS выводит переменные формы из самого значения, но не из границы `extends`
    if (ownName !== undefined && parts.length > 0) {
      return named(ownName, value, flow, parts)
    }

    // значение, несущее переменную вывода: замкнутая форма — граница этой переменной
    const carried = carriedKeys.get(value)

    // результат вызова, текущий только в место-результат колбэка (`g(e => b(c)); await b(c)`): его замкнутая форма — граница переменной этого места
    const sinkKey = carried === undefined && value.shape !== undefined && flow !== undefined && flow.kind === 'var' && value.dests.length > 0 && value.dests.every(bareSink) ? flow.key : undefined

    const open = carried !== undefined ? closedBound(carried, parts, value.source.scope) : sinkKey !== undefined ? closedBound([sinkKey], parts) : parts

    // форма только из уже выведенных переменных ничего не выводит из значения; `форма & $n` в типе проиграла бы приоритет вывода `$n`
    // прямому кандидату в контравариантной позиции (`let x = b; c(e => e(x))`): такие формы — граница переменной
    // то же для формы из уже выведенных переменных рядом со свежей (`c(b); c(d(c))`: `форма₁ & форма₂ & $3`, где `$1` выведена раньше): форма, идентичная источнику,
    // «съедает» его при выводе в пересечение, и `$2` не выводится; фиксированные формы — граница, в типе остаётся одна свежая
    const unmerged = carried !== undefined && open.length > 0 ? boundedForms(carried, open, value.scope) : undefined
    const merged = carried !== undefined && unmerged === undefined && freshForms(open, value.scope).length > 1 ? mergedForms(open) : undefined
    const bounded = merged !== undefined && merged.length < open.length ? boundedForms(carried as ReadonlyArray<string>, merged, value.scope) ?? merged : unmerged

    if (bounded !== undefined) {
      probe('textPartsOf.fixedFormsBound', bounded.length === 1)

      return { flow, forms: bounded }
    }

    // две и более открытые формы с голой проверкой (`b(g); b(b)`: `форма₁ & форма₂ & NoInfer<$2>`): TS не выводит `$2` (дыра 21),
    // значение получает собственную переменную, формы — её граница, в типе остаётся одна свежая
    if (carried === undefined && sinkKey === undefined && open.length > 1 && flow !== undefined && (flow.kind === 'noInfer' || flow.kind === 'var') && freshForms(open, value.scope).length <= 1) {
      return named(namedKey(source), value, flow, open)
    }

    return { flow, forms: open }
  }

  const computeParamText = (depth: number, index: number): Pos => {
    const param = chain[depth].params[index]
    const source = sources.find((candidate) => candidate.key === `p:${param.name}`) as Source

    return textOf(source) ?? atom('unknown')
  }

  const paramMemo = new Map<string, Pos>()
  const paramBusy = new Set<string>()

  const chainParamText = (depth: number, index: number): Pos => {
    const key = `${depth}:${index}`

    if (paramBusy.has(key)) {
      // тип параметра зависит от самого себя через колбэк: вне фрагмента
      inFragment = false

      return atom('unknown')
    }

    if (!paramMemo.has(key)) {
      paramBusy.add(key)
      paramMemo.set(key, computeParamText(depth, index))
      paramBusy.delete(key)
    }

    return paramMemo.get(key) as Pos
  }

  const rawParams = chain.map((level, depth) => level.params.map((param, index) => ({ name: param.name, type: chainParamText(depth, index) })))

  // тип результата: объединение типов возвращаемых значений (собственные переменные источников, как у `let`); результат вызова, лямбда, примитив — вне поддержанного (`undefined`)
  const resultPos = ((): Pos | undefined => {
    if (!withResult || rootShape === undefined || rootShape.result.kind !== 'var') {
      return undefined
    }

    const result = rootShape.result

    const bounds = result.lowerBounds.filter((bound) => bound.kind !== 'var')
    const origins = originSources(result.id)

    // функция без `return`: результат — `void`
    if (bounds.length > 0 && bounds.every((bound) => bound.kind === 'void') && origins.length === 0) {
      return atom('void')
    }

    if (bounds.length > 0) {
      return out(`result: ${bounds.map((bound) => `${bound.kind}${'name' in bound ? `:${bound.name}` : ''}`).join(',')}${origins.length > 0 ? ` +origins ${origins.length}` : ''}`)
    }

    if (origins.some((source) => source.parent !== undefined || !needsName(source))) {
      return out(`result: origin ${origins.map((source) => `${source.key}${source.parent !== undefined ? ':call' : ''}${needsName(source) ? '' : ':unnamed'}`).join(',')}`)
    }

    if (origins.length === 0) {
      return atom('void')
    }

    // возвращаемое значение — параметр или глобал сам (тип — его объявленный тип целиком, `форма & $переменная`) или `let` (union собственных переменных его источников)
    const parts: Array<Pos> = []

    for (const id of lowerVars.get(result.id) ?? []) {
      const source = sourceOfVar.get(id)

      // глобал: его переменная привязана заголовком `$A<…>`, рядом с подходящей формой она «съедается» (`unknown`) — результата нет
      if (source !== undefined && source.key.startsWith('g:')) {
        return out('result: global')
      }

      if (source !== undefined && source.parent === undefined) {
        parts.push(textOf(source) ?? atom('unknown'))

        continue
      }

      const members = originSources(id)

      if (members.length === 0 || members.some((member) => member.parent !== undefined || !needsName(member) || isCallbackParameter(member))) {
        return out('result: let members')
      }

      // тип `let` в результате — объединение объявленных типов его источников целиком: голая переменная несёт значение, только если форма источника её не «съедает»
      members.forEach((member) => parts.push(textOf(member) ?? atom('unknown')))
    }

    return unite(unique(parts)) as Pos
  })()

  const alias = globals.map(([name]) => ({ name, type: textOf(sources.find((source) => source.key === `g:${name}`) as Source) ?? atom('unknown') }))

  // слот, чьи члены — переменная и другие формы (`$1 | Promise<$2>`): вывод разбирает объединение, и переменная — лишь часть слота; значения, возвращаемые в слот
  // (результаты функций-параметров), обязаны быть не больше всего объединения (дыра 43)
  const slotUnions = new Map<string, Pos>()

  rawParams.forEach((params) => params.forEach((param) => singleVarUnions(param.type, slotUnions)))
  alias.forEach((entry) => singleVarUnions(entry.type, slotUnions))

  let levelParams = rawParams.map((params) => params.map((param) => ({ name: param.name, type: slotUnions.size > 0 ? substituteResults(param.type, slotUnions) : param.type })))

  if (!inFragment) {
    return out('emit')
  }

  // слой B: имена переменных, generic'и и печать
  type Generic = { key: string, limit: Array<Pos> }

  const printed = (key: string): Generic => ({ key, limit: unique([...(limits.get(key) ?? []), ...(bounds.get(key) ?? []).map((slot) => memberText(slot, true, false, key))]) })

  // переменные, упомянутые в типе псевдонима, и переменные в границах таких переменных: граница объявляется там же, где её переменная
  const mentioned = new Set(alias.flatMap((entry) => variablesOf(entry.type)))

  for (let changed = true; changed;) {
    changed = false

    for (const key of Array.from(mentioned)) {
      printed(key).limit.flatMap(variablesOf).forEach((name) => {
        if (!mentioned.has(name)) {
          mentioned.add(name)
          changed = true
        }
      })
    }
  }

  // переменная параметра входной стрелки, не встречающаяся больше нигде (ни в параметрах, ни в результате, ни в границах), — `never` (дыра 49)
  const occurrences = new Map<string, number>()
  const countIn = (pos: Pos) => variablesOf(pos).forEach((key) => occurrences.set(key, (occurrences.get(key) ?? 0) + 1))

  alias.forEach((entry) => countIn(entry.type))
  levelParams.forEach((params) => params.forEach((param) => countIn(param.type)))
  resultPos !== undefined && countIn(resultPos)
  names.forEach((key) => printed(key).limit.forEach(countIn))

  // слот, в который текут только параметры никуда не передаваемых лямбд (они лишь проверяются): ничьего значения у него нет, переменная — сирота
  const unfedKeys = new Set<string>()
  const fedKeys = new Set<string>()

  // параметр лямбды, которая никуда не передаётся и не возвращается: возвращаемая лямбда печатает свой тип, её параметры остаются значениями
  const unreturnedParameter = (source: Source): boolean => {
    if (source.parent !== undefined) {
      return unreturnedParameter(source.parent.source)
    }

    const callback = callbacks.find((candidate) => candidate.params.some(({ variable }) => `c:${variable.id}` === source.key))

    return callback !== undefined && !passedToCall(callback) && !reachesResult.has(callback.variable.id)
  }

  everyone.forEach((value) => value.dests.forEach((slot) => (unreturnedParameter(value.source) ? unfedKeys : fedKeys).add(slotLabel(slot))))

  const loneKeys = new Set(Array.from(occurrences).filter(([key, count]) => count === 1 && unfedKeys.has(key) && !fedKeys.has(key)).map(([key]) => key))

  if (loneKeys.size > 0) {
    levelParams = levelParams.map((params) => params.map((param) => ({ name: param.name, type: neverParameters(param.type, loneKeys) })))
    alias.forEach((entry) => void (entry.type = neverParameters(entry.type, loneKeys)))
  }

  const genericVars = (generic: Generic) => [generic.key, ...generic.limit.flatMap(variablesOf)]

  const allKeys = Array.from(names)
  const envKeys = allKeys.filter((key) => mentioned.has(key))

  // generic значения объявляется на стрелке, в параметрах которой он упомянут первым
  const levelOf = (key: string) => Math.max(0, levelParams.findIndex((params) => params.some((param) => variablesOf(param.type).includes(key))))
  // переменная, которой нет ни в одном параметре и ни в одной границе используемой переменной, не объявляется (иначе сирота с границей на переменную позднего уровня, дыра 48)
  const usedKeys = new Set([...levelParams.flatMap((params) => params.flatMap((param) => variablesOf(param.type))), ...(resultPos === undefined ? [] : variablesOf(resultPos))])

  for (let changed = true; changed;) {
    changed = false

    for (const key of Array.from(usedKeys)) {
      printed(key).limit.flatMap(variablesOf).forEach((name) => {
        if (!usedKeys.has(name)) {
          usedKeys.add(name)
          changed = true
        }
      })
    }
  }

  const arrowKeys = allKeys.filter((key) => !mentioned.has(key) && usedKeys.has(key))

  // нумерация переменных — по порядку первого появления в теле (псевдоним, затем параметры стрелок); только в границах — после, в порядке появления
  const numbering = new Map<string, number>()
  const scanKeys = (keys: ReadonlyArray<string>) => keys.forEach((key) => void (numbering.has(key) || numbering.set(key, numbering.size + 1)))
  const name = (key: string) => `$${numbering.get(key)}`
  const showGeneric = (generic: Generic) => generic.limit.length > 0 ? `${name(generic.key)} extends ${show(inter(generic.limit) as Pos, name)}` : name(generic.key)
  const rank = (generic: Generic) => numbering.get(generic.key) as number

  alias.forEach((entry) => scanKeys(variablesOf(entry.type)))
  levelParams.forEach((params) => params.forEach((param) => scanKeys(variablesOf(param.type))))
  resultPos !== undefined && scanKeys(variablesOf(resultPos))

  const envGenerics = envKeys.map(printed)
  const levelGenerics = chain.map((_, depth) => arrowKeys.filter((key) => levelOf(key) === depth).map(printed))

  envGenerics.forEach((generic) => scanKeys(genericVars(generic)))
  levelGenerics.forEach((generics) => generics.forEach((generic) => scanKeys(genericVars(generic))))

  const showParams = (params: ReadonlyArray<{ name: string, type: Pos }>) => params.map((param) => `${param.name}: ${show(param.type, name)}`).join(', ')

  const levels = chain.map((_, depth) => {
    const generics = levelGenerics[depth].toSorted((x, y) => rank(x) - rank(y)).map(showGeneric)

    const annotation = depth === chain.length - 1 && resultPos !== undefined ? `: ${show(resultPos, name)}` : ''

    return `${depth === chain.length - 1 && chain[depth].async ? 'async ' : ''}${generics.length > 0 ? `<${generics.join(', ')}>` : ''}(${showParams(levelParams[depth])})${annotation} => `
  }).join('')

  if (globals.length === 0) {
    return `export const $a = ${levels}{`
  }

  const sortedEnv = envGenerics.toSorted((x, y) => rank(x) - rank(y))
  const header = sortedEnv.length > 0 ? `<${sortedEnv.map(showGeneric).join(', ')}>` : ''
  const envArgs = sortedEnv.length > 0 ? `<${sortedEnv.map((generic) => name(generic.key)).join(', ')}>` : ''
  const aliasText = alias.map((entry) => `  ${entry.name}: ${show(entry.type, name)}`).join('\n')

  return `export type $A${header} = {\n${aliasText}\n}\n\nexport const $a = ${header}($: $A${envArgs}) => ${levels}{`
}
