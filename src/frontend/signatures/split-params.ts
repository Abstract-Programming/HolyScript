import { activeRoots, collectVars, computeOwners, rewriteVariables, type Root } from './roots.ts'
import { collectSources } from './sources.ts'
import { freshIdStart, placesOf } from './places.ts'
import { TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { isPositivePolarity } from '../../polarities.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Split params

// SECTION Types

/** `slot` — группа-вход (глобал окружения целиком или параметр стрелки), `group` — параметр её функции */
type Occurrence = { group: TypeGroup, slot: TypeGroup, depth: number }

// SECTION Library

/**
 * Признаки переменной, которая стоит в параметрах функций других входов (приёмниках).
 * - `hasSource`: переменная — сам вход (параметр стрелки), а не результат функции или let;
 * - `sourceDepth` / `deepest`: глубина стрелки источника / наибольшая глубина стрелки, где он стоит входом;
 * - `positiveDepth`: наибольшая глубина стрелки, в чьих позитивных вхождениях (приёмниках) переменная встречается;
 * - `otherPositive` / `nonParamPositive`: позитивные вхождения не в чистых параметрах приёмников / вне параметров функций входов;
 * - `otherNegative`: негативные вхождения не в качестве входа;
 * - `rootCount`: в скольких корнях переменная стоит;
 * - `manySlots`: приёмники — параметры разных функций;
 * - `withCompanion`: в параметре вместе с источником стоит форма-колбэк (`d(c)`, `d(b)`), функция принимает и то, и другое.
 */
export type ParamFlowFacts = {
  deepest: number
  hasSource: boolean
  manySlots: boolean
  nonParamPositive: boolean
  otherNegative: boolean
  otherPositive: boolean
  positiveDepth: number
  rootCount: number
  sourceDepth: number
  withCompanion: boolean
}

/**
 * Таблица ролей источника, чьё значение передано в параметры приёмников (проход действует, если `flowsOn` и есть приёмники не глубже источника, либо `independent`):
 * - `flowsOn`: источник течёт ещё и дальше (возвращается из стрелки, параметр вложенной стрелки): остаётся своей переменной (`$3 extends $1 & $2`), приёмникам — копии.
 *   Если источник — ещё и вход более глубокой стрелки (`(e) => …`), так нельзя: слот приёмника получил бы форму вызова, а источник стал бы обязан быть вызываемым;
 * - `independent`: источник нигде больше не стоит; копии нужны, если приёмников несколько (`manySlots`) или рядом форма-колбэк (`withCompanion`);
 * - иначе остаётся общая переменная.
 * `link` — переменная чистая связка источника с параметрами приёмников (в том числе с собственным: `c(c)`): она и есть слот, внешние generic'и остаются пересечением в источнике.
 */
export const classifyParamFlow = (facts: ParamFlowFacts): { flowsOn: boolean, independent: boolean, link: boolean } => {
  const { deepest, hasSource, manySlots, nonParamPositive, otherNegative, otherPositive, positiveDepth, rootCount, sourceDepth, withCompanion } = facts

  const flowsOn = positiveDepth > sourceDepth && (!nonParamPositive || deepest === sourceDepth) && !otherNegative && hasSource
  const independent = !otherPositive && !otherNegative && hasSource && rootCount === 1 && (manySlots || withCompanion)

  return {
    flowsOn,
    independent,
    link: !flowsOn && hasSource && !otherPositive && !nonParamPositive && !otherNegative,
  }
}

/**
 * Двойственно `splitResults`. Значение `c`, переданное в параметры разных функций-входов (`b(c)`, `e(c)`), удовлетворяет каждому из параметров: `c ≤ π₁`, `c ≤ π₂`, то есть `c ≤ π₁ ⊓ π₂`.
 * Общая переменная заставила бы функции иметь один и тот же параметр, а они разные. Каждому такому вхождению даём свою переменную, а негативные вхождения (сам `c`) становятся пересечением всех.
 * Созданные переменные получают в плане роль `receiver`: параметры разных функций независимы, поэтому поглощать одну другой (union-слот) нельзя.
 * Параметр должен быть чистой переменной: union с другими источниками или форма означают, что поток объединяется там же, а не просто проверяется.
 * Разделяется только переменная, которая негативно стоит исключительно как сам вход, а позитивно — только в параметрах функций других входов того же корня:
 * результат функции или let образуют цикл потоков, а вход нашей собственной стрелки (другой корень) объединяет потоки, а не пересекает.
 */
export const splitParams = (roots: ReadonlyArray<Root>): { roots: ReadonlyArray<Root>, slotLinks: ReadonlySet<number>, extended: ReadonlyMap<number, ReadonlyArray<number>>, split: ReadonlyMap<number, ReadonlyArray<number>> } => {

  const paramOccurrences = new Map<number, Array<Occurrence>>()
  const otherPositive = new Set<number>()
  const nonParamPositive = new Set<number>()
  const otherNegative = new Set<number>()
  const owners = computeOwners(roots)
  const sources = collectSources(roots, (id) => owners.get(id)?.depth ?? -1)
  const rootsOf = new Map<number, Set<Root>>()
  const resultGroups = new Set(activeRoots(roots).flatMap((root) => O.toArray(root.typeGroup.function).flatMap((func) => func.params.flatMap((slot) => O.toArray(slot.function).map((shape) => shape.result)))))
  // наибольшая глубина стрелки, в чьих позитивных вхождениях переменная встречается
  const positiveDepth = new Map<number, number>()

  // переменная, которой в негативной группе соседствует форма (функция, промис, итерируемое), в параметре даёт перегрузки, а не union с ней
  const shaped = new Set<number>()
  // форма применяет саму переменную (`c(c)`): такой вход образует цикл потоков, а не просто принимает значения
  const selfApplied = new Set<number>()
  // группы внутри собственной формы переменной (`c(c)(c)`)
  const selfScope = new Map<number, Set<TypeGroup>>()

  for (const root of activeRoots(roots)) {
    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      if (!isPositivePolarity(polarity) && (O.isSome(group.function) || group.applications.size > 0)) {
        group.variables.forEach((member) => shaped.add(member))
      }

      if (!isPositivePolarity(polarity) && O.isSome(group.function)) {
        const inner = new Set<number>()

        for (const part of [...group.function.params, group.function.result]) {
          collectVars(part, inner)
        }

        group.variables.forEach((member) => {
          if (inner.has(member)) {
            selfApplied.add(member)
          }
        })

        // всё, что лежит внутри формы самой переменной, — её собственные вхождения (`c(c)(c)`): они не утекают в чужие места
        const inside = new Set<TypeGroup>()

        for (const part of [...group.function.params, group.function.result]) {
          walkTypeGroup(part, polarity, (nested) => inside.add(nested))
        }

        group.variables.forEach((member) => selfScope.set(member, new Set([...(selfScope.get(member) ?? []), ...inside])))
      }
    })
  }

  for (const root of activeRoots(roots)) {
    // входы корня — параметры его стрелки; вложенные в результат стрелки (`(b) => (c) => …`) — отдельные корни, их не обходим повторно
    // параметры вложенных стрелок цепочки результатов — входы собственных корней, там они учтены как источники
    const { slots, nestedParams: nested, nestedInner, paramsOf: direct, resultOf } = placesOf(root)
    const slotDepth = new Map(slots.map((slot): [TypeGroup, number] => [slot, root.depth]))
    const resultSlots = new Set(resultOf.keys())

    // позитивное вхождение (приёмник): глубина стрелки, чьей функции-входа оно параметр, иначе глубина корня
    const trackDepth = (id: number, group: TypeGroup): boolean => {
      if (!(selfScope.get(id)?.has(group) ?? false)) {
        const slot = direct.get(group)

        positiveDepth.set(id, Math.max(positiveDepth.get(id) ?? 0, O.isSome(slot) ? slotDepth.get(slot) as number : root.depth))
      }

      return true
    }

    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      // вхождения внутри параметров вложенных стрелок учитывает их собственный корень
      if (nestedInner.has(group)) {
        return
      }

      for (const id of group.variables) {
        rootsOf.set(id, new Set([...(rootsOf.get(id) ?? []), root]))

        if (!isPositivePolarity(polarity)) {
          // сам вход (свой или вложенной стрелки) источник, а не «прочее»
          if (!slots.includes(group) && !nested.has(group) && !resultSlots.has(group)) {
            otherNegative.add(id)
          }
        } else if (trackDepth(id, group) && direct.has(group) && group.primitives.size === 0 && group.applications.size === 0 && O.isNone(group.function) && Array.from(group.variables).every((member) => member === id || shaped.has(member) || sources.has(member))) {
          MA.add(paramOccurrences, id, { group, slot: direct.get(group) as TypeGroup, depth: slotDepth.get(direct.get(group) as TypeGroup) as number })
        } else {
          if (!(selfScope.get(id)?.has(group) ?? false)) {
            otherPositive.add(id)

            if (!direct.has(group)) {
              nonParamPositive.add(id)
            }
          }
        }
      }
    })
  }

  const fresh = new Map<TypeGroup, Map<number, number>>()
  const split = new Map<number, ReadonlyArray<number>>()
  const retained = new Set<number>()
  const selfSlots = new Set<number>()
  // слот собственного параметра входа: вложенные в его форму вхождения (`c(c)(c)`) — тот же параметр
  const selfFresh = new Map<number, number>()

  let nextId = freshIdStart(roots)

  for (const [id, occurrences] of paramOccurrences) {
    const own = sources.get(id)?.slots ?? new Set<TypeGroup>()
    const sourceDepth = sources.get(id)?.depth ?? 0

    const { flowsOn, independent, link } = classifyParamFlow({
      deepest: sources.get(id)?.deepest ?? 0,
      hasSource: own.size > 0,
      manySlots: new Set(occurrences.map(({ slot }) => slot)).size >= 2,
      nonParamPositive: nonParamPositive.has(id),
      otherNegative: otherNegative.has(id),
      otherPositive: otherPositive.has(id),
      positiveDepth: positiveDepth.get(id) ?? 0,
      rootCount: rootsOf.get(id)?.size ?? 0,
      sourceDepth,
      withCompanion: occurrences.some(({ group }) => Array.from(group.variables).some((member) => member !== id && shaped.has(member) && !selfApplied.has(member))),
    })

    const receivers = occurrences.filter(({ depth }) => depth <= sourceDepth)

    if (link) {
      selfSlots.add(id)
    }

    if (!((flowsOn && receivers.length > 0) || independent)) {
      continue
    }

    if (flowsOn) {
      retained.add(id)
    }

    const ids = (flowsOn ? receivers : occurrences).map(({ group, slot }) => {
      const newId = nextId++

      if (own.has(slot)) {
        selfFresh.set(id, newId)
      }

      fresh.set(group, new Map([...(fresh.get(group) ?? []), [id, newId]]))

      return newId
    })

    split.set(id, ids)
  }

  if (split.size === 0) {
    return { slotLinks: selfSlots, roots, extended: new Map(), split }
  }

  const rewritten = rewriteVariables(roots, (group, key, polarity) => {
    const variables = new Set<number>()
    const own = fresh.get(key)

    for (const id of group.variables) {
      const ids = split.get(id)

      if (O.isNone(ids)) {
        variables.add(id)
      } else if (!isPositivePolarity(polarity)) {
        ids.forEach((newId) => variables.add(newId))

        if (retained.has(id)) {
          variables.add(id)
        }
      } else if (O.isSome(own) && own.has(id)) {
        variables.add(own.get(id) as number)
      } else if (selfFresh.has(id) && (selfScope.get(id)?.has(key) ?? false)) {
        variables.add(selfFresh.get(id) as number)
      } else if (retained.has(id)) {
        variables.add(id)
      }
    }

    return variables
  })

  return {
    slotLinks: selfSlots,
    split,
    roots: rewritten,
    extended: new Map(Array.from(retained, (id): [number, ReadonlyArray<number>] => [id, split.get(id) as ReadonlyArray<number>])),
  }
}
