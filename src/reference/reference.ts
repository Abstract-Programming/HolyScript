import type { Term } from '../terms.ts'
import type { Type, TypeVar } from '../types.ts'

// MODULE Reference signatures

/**
 * Эталонная реализация теории сигнатур для простого фрагмента: единственная стрелка, глобалы-функции и значения, потоки между ними.
 * Вычисляет сигнатуру прямо из графа ограничений после обхода, без упрощений и проходов конвейера: три правила (см. docs/signature-theory.md).
 *   1. Место — одна переменная: вызовы одной функции окружения сливаются в одну сигнатуру (общие места параметров и результата).
 *   2. Поток `α ≤ β` в место β: вход — параметр стрелки, результат функции окружения или сама функция окружения.
 *   3. Ориентация: параметр стрелки — пересечение мест, в которые он течёт; результат функции окружения и она сама как значение — `NoInfer` мест, в которые они текут.
 * Фрагмент: поддерживаются потоки в параметры вызываемых глобалов; всё остальное (формы, `let`, вложенные стрелки, `await`) возвращает `undefined`.
 */
export const referenceSignature = (raw: { globalsTypes: ReadonlyMap<string, TypeVar>, termsTypes: ReadonlyMap<Term, TypeVar> }): string | undefined => {
  const arrows = Array.from(raw.termsTypes.keys()).filter((term) => term.type === 'arrow-expression')

  if (arrows.length !== 1 || raw.globalsTypes.size === 0) {
    return (process.env.REFDBG && console.error('out: return1'), undefined)
  }

  const params = arrows[0].params.map((param) => raw.termsTypes.get(param as unknown as Term) as TypeVar)

  if (params.some((param) => param === undefined)) {
    return (process.env.REFDBG && console.error('out: return2'), undefined)
  }

  // вне фрагмента: любые границы, кроме переменных и стрелок вызова; соединения (let); результат корневой стрелки не void-пустой
  const rootArrow = raw.termsTypes.get(arrows[0]) as TypeVar
  const scanned = new Set<number>()

  if (Array.from(raw.termsTypes.keys()).some((term) => (term.type as string) === 'let-declarator')) {
    return (process.env.REFDBG && console.error('out: return3'), undefined)
  }

  let inFragment = true
  const reason = (why: string) => { if (process.env.REFDBG) console.error('out:', why); inFragment = false }

  const scan = (variable: TypeVar) => {
    if (scanned.has(variable.id)) {
      return
    }

    scanned.add(variable.id)

    if (variable.settled) {
      reason(`settled ${variable.id}`)
    }

    for (const bound of [...variable.lowerBounds, ...variable.upperBounds]) {
      if (bound.kind === 'var') {
        scan(bound)
      } else if (bound.kind === 'arrow') {
        [...bound.params, bound.result].forEach((part) => part.kind === 'var' ? scan(part) : reason(`arrow part ${part.kind}`))
      } else if (bound.kind !== 'void') {
        reason(`bound ${bound.kind} on ${variable.id}`)
      }
    }
  }

  for (const variable of raw.termsTypes.values()) {
    if (variable !== rootArrow) {
      scan(variable)
    }
  }

  raw.globalsTypes.forEach(scan)

  if (!inFragment) {
    return (process.env.REFDBG && console.error('out: return4'), undefined)
  }

  // что течёт в результат корневой стрелки (`return b`, `return g(…)`)
  const rootShape = rootArrow.lowerBounds.find((bound): bound is Extract<Type, { kind: 'arrow' }> => bound.kind === 'arrow')
  const reachesResult = new Set<number>()

  const reach = (variable: TypeVar) => {
    for (const bound of variable.lowerBounds) {
      if (bound.kind === 'var' && !reachesResult.has(bound.id)) {
        reachesResult.add(bound.id)
        reach(bound)
      }
    }
  }

  if (rootShape && rootShape.result.kind === 'var') {
    reach(rootShape.result)
  }

  // union-find по переменным мест
  const parent = new Map<number, number>()
  const find = (id: number): number => parent.get(id) === undefined || parent.get(id) === id ? id : (parent.set(id, find(parent.get(id) as number)), parent.get(id) as number)
  const union = (a: number, b: number) => void parent.set(find(a), find(b))

  const globals = Array.from(raw.globalsTypes).toSorted(([x], [y]) => x.localeCompare(y))
  const shapes = new Map<string, { arity: number, params: Array<TypeVar>, results: Array<TypeVar> }>()
  const valueFlows = new Map<string, Array<TypeVar>>()
  let supported = true

  for (const [name, global] of globals) {
    const calls = global.upperBounds.filter((bound): bound is Extract<Type, { kind: 'arrow' }> => bound.kind === 'arrow')
    const flows = global.upperBounds.filter((bound): bound is TypeVar => bound.kind === 'var')

    if (global.lowerBounds.length > 0 || global.upperBounds.length !== calls.length + flows.length) {
      supported = false
    }

    valueFlows.set(name, flows)

    if (calls.length > 0) {
      const arity = calls[0].params.length

      if (calls.some((call) => call.params.length !== arity || call.params.some((param) => param.kind !== 'var') || call.result.kind !== 'var')) {
        supported = false
        continue
      }

      const slots = Array.from({ length: arity }, (_, k) => calls.map((call) => call.params[k] as TypeVar))
      const results = calls.map((call) => call.result as TypeVar)

      slots.forEach((slot) => slot.forEach((member) => union(member.id, slot[0].id)))
      results.forEach((member) => union(member.id, results[0].id))
      shapes.set(name, { arity, params: slots.map((slot) => slot[0]), results: [results[0]] })
    }
  }

  if (!supported) {
    return (process.env.REFDBG && console.error('out: return5'), undefined)
  }

  const slotClasses = new Set(Array.from(shapes.values()).flatMap((shape) => shape.params.map((param) => find(param.id))))
  const resultClass = (name: string) => find((shapes.get(name) as { results: Array<TypeVar> }).results[0].id)

  /** Места, куда течёт значение переменной (через цепочки неклассовых переменных) */
  const targets = (start: TypeVar): Array<number> => {
    const seen = new Set<number>()
    const out = new Set<number>()

    const visit = (variable: TypeVar) => {
      for (const next of variable.upperBounds) {
        if (next.kind !== 'var') {
          if (next.kind === 'arrow') {
            supported = false
          }

          continue
        }

        const root = find(next.id)

        if (slotClasses.has(root)) {
          out.add(root)
        }

        if (!seen.has(next.id)) {
          seen.add(next.id)
          visit(next)
        }
      }
    }

    visit(start)

    return Array.from(out)
  }

  // результат функции окружения течёт в места через границы переменных-результатов: нижние границы получателей
  const resultTargets = (name: string): Array<number> => {
    const klass = resultClass(name)
    const out = new Set<number>()

    for (const slot of slotClasses) {
      void slot
    }

    const members = Array.from(raw.globalsTypes.values()).flatMap((global) => global.upperBounds).flatMap((bound) => bound.kind === 'arrow' ? [bound.result] : [])

    for (const result of members) {
      if (result.kind === 'var' && find(result.id) === klass) {
        targets(result).forEach((target) => out.add(target))
      }
    }

    return Array.from(out)
  }

  // порядок мест: по имени функции окружения и номеру параметра
  const order = new Map<number, number>()

  globals.forEach(([name]) => (shapes.get(name)?.params ?? []).forEach((param) => order.set(find(param.id), order.size)))

  const sorted = (classes: ReadonlyArray<number>) => classes.toSorted((x, y) => (order.get(x) ?? 0) - (order.get(y) ?? 0))

  const names = new Map<number, string>()
  const label = (klass: number) => {
    if (!names.has(klass)) {
      names.set(klass, `$${names.size + 1}`)
    }

    return names.get(klass) as string
  }

  const member = (name: string, global: TypeVar): string => {
    const shape = shapes.get(name)
    const valueTargets = (valueFlows.get(name) ?? []).flatMap((flow) => [find(flow.id)].filter((klass) => slotClasses.has(klass)))
    const parts: Array<string> = []

    if (valueTargets.length > 0) {
      parts.push(`NoInfer<${sorted(valueTargets).map(label).join(' & ')}>`)
    }

    if (shape) {
      const result = resultTargets(name)
      const returned = (raw.globalsTypes.get(name) as TypeVar).upperBounds.some((bound) => bound.kind === 'arrow' && bound.result.kind === 'var' && reachesResult.has(bound.result.id))
      const parameters = shape.params.map((param, k) => `p${k}: ${label(find(param.id))}`).join(', ')

      parts.push(`((${parameters}) => ${result.length > 0 ? `NoInfer<${sorted(result).map(label).join(' & ')}>` : returned ? label(resultClass(name)) : 'unknown'})`)
    }

    void global

    return parts.join(' & ')
  }

  const alias = globals.map(([name, global]) => `  ${name}: ${member(name, global)}`)

  const own: Array<string> = []

  const paramTexts = arrows[0].params.map((param, index) => {
    const placed = targets(params[index])
    const constraint = placed.length > 0 ? sorted(placed).map(label).join(' & ') : undefined

    // источник, который ещё и возвращается, течёт дальше как собственная переменная, ограниченная местами
    if (reachesResult.has(params[index].id)) {
      const generic = `$${names.size + own.length + 1}`

      own.push(constraint === undefined ? generic : `${generic} extends ${constraint}`)

      return `${param.name}: ${generic}`
    }

    return `${param.name}: ${constraint ?? 'unknown'}`
  })

  if (!supported) {
    return (process.env.REFDBG && console.error('out: return6'), undefined)
  }

  const generics = Array.from(names.values())
  const header = generics.length > 0 ? `<${generics.join(', ')}>` : ''

  const inner = own.length > 0 ? `<${own.join(', ')}>` : ''

  return `export type $A${header} = {\n${alias.join('\n')}\n}\n\nexport const $a = ${header}($: $A${header}) => ${inner}(${paramTexts.join(', ')}) => {`
}
