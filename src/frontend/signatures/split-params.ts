import { activeRoots, collectVars, type Root } from './roots.ts'
import { mapTypeGroup, TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { isPositivePolarity } from '../../polarities.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Split params

// SECTION Types

/** `slot` — группа-вход (глобал окружения целиком или параметр стрелки), `group` — параметр её функции */
type Occurrence = { group: TypeGroup, slot: TypeGroup }

// SECTION Library

/**
 * Двойственно `splitResults`. Значение `c`, переданное в параметры разных функций-входов (`b(c)`, `e(c)`), удовлетворяет каждому из параметров: `c ≤ π₁`, `c ≤ π₂`, то есть `c ≤ π₁ ⊓ π₂`.
 * Общая переменная заставила бы функции иметь один и тот же параметр, а они разные. Каждому такому вхождению даём свою переменную, а негативные вхождения (сам `c`) становятся пересечением всех.
 * `independent` — созданные переменные: параметры разных функций независимы, поэтому поглощать одну другой (union-слот) нельзя.
 * Параметр должен быть чистой переменной: union с другими источниками или форма означают, что поток объединяется там же, а не просто проверяется.
 * Разделяется только переменная, которая негативно стоит исключительно как сам вход, а позитивно — только в параметрах функций других входов того же корня:
 * результат функции или let образуют цикл потоков, а вход нашей собственной стрелки (другой корень) объединяет потоки, а не пересекает.
 */
export const splitParams = (roots: ReadonlyArray<Root>): { roots: ReadonlyArray<Root>, independent: ReadonlySet<number>, extended: ReadonlyMap<number, ReadonlyArray<number>> } => {
  const paramOccurrences = new Map<number, Array<Occurrence>>()
  const otherPositive = new Set<number>()
  const nonParamPositive = new Set<number>()
  const otherNegative = new Set<number>()
  const sources = new Map<number, Set<TypeGroup>>()
  const rootsOf = new Map<number, Set<Root>>()

  // переменная, которой в негативной группе соседствует форма (функция, промис, итерируемое), в параметре даёт перегрузки, а не union с ней
  const shaped = new Set<number>()
  // форма применяет саму переменную (`c(c)`): такой вход образует цикл потоков, а не просто принимает значения
  const selfApplied = new Set<number>()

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

        group.variables.forEach((member) => inner.has(member) && selfApplied.add(member))
      }
    })
  }

  for (const root of activeRoots(roots)) {
    const slots = O.toArray(root.typeGroup.function).flatMap((func) => func.params)
    const direct = new Map(slots.flatMap((slot) => O.toArray(slot.function).flatMap((func) => func.params.map((param): [TypeGroup, TypeGroup] => [param, slot]))))

    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      for (const id of group.variables) {
        rootsOf.set(id, new Set([...(rootsOf.get(id) ?? []), root]))

        if (!isPositivePolarity(polarity)) {
          if (slots.includes(group)) {
            sources.set(id, new Set([...(sources.get(id) ?? []), group]))
          } else {
            otherNegative.add(id)
          }
        } else if (direct.has(group) && group.primitives.size === 0 && group.applications.size === 0 && O.isNone(group.function) && Array.from(group.variables).every((member) => member === id || shaped.has(member))) {
          MA.add(paramOccurrences, id, { group, slot: direct.get(group) as TypeGroup })
        } else {
          otherPositive.add(id)

          if (!direct.has(group)) {
            nonParamPositive.add(id)
          }
        }
      }
    })
  }

  const fresh = new Map<TypeGroup, Map<number, number>>()
  const split = new Map<number, ReadonlyArray<number>>()
  const retained = new Set<number>()

  let nextId = Math.max(0, ...roots.flatMap((root) => Array.from(collectVars(root.typeGroup)))) + 1

  for (const [id, occurrences] of paramOccurrences) {
    const own = sources.get(id) ?? new Set<TypeGroup>()

    // источник — сам вход (не результат функции и не let), приёмники — параметры других входов того же корня; применение входа к самому себе не разделяем
    // источник течёт ещё и дальше (параметр вложенной стрелки): слоты приёмников отделяются от него, он их лишь удовлетворяет (`$4 extends $1`)
    const flowsOn = otherPositive.has(id) && !nonParamPositive.has(id) && !otherNegative.has(id) && own.size > 0 && (rootsOf.get(id)?.size ?? 0) > 1

    // в параметре функции вместе с источником стоит форма-колбэк (`d(c)`, `d(b)`): функция принимает и то, и другое, это перегрузки со слотом источника
    const withCompanion = occurrences.some(({ group }) => Array.from(group.variables).some((member) => member !== id && shaped.has(member) && !selfApplied.has(member)))

    const independentSources = !otherPositive.has(id) && !otherNegative.has(id) && own.size > 0 && (rootsOf.get(id)?.size ?? 0) === 1
    const manySlots = new Set(occurrences.map(({ slot }) => slot)).size >= 2

    if (!(flowsOn || (independentSources && (manySlots || withCompanion))) || occurrences.some(({ slot }) => own.has(slot))) {
      continue
    }

    if (flowsOn) {
      retained.add(id)
    }

    const ids = occurrences.map(({ group }) => {
      const newId = nextId++

      fresh.set(group, new Map([...(fresh.get(group) ?? []), [id, newId]]))

      return newId
    })

    split.set(id, ids)
  }

  if (split.size === 0) {
    return { independent: new Set(), roots, extended: new Map() }
  }

  const rewrite = (root: Root) => mapTypeGroup(root.typeGroup, (group, mapped, polarity) => {
    const variables = new Set<number>()
    const own = fresh.get(group)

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
      } else if (retained.has(id)) {
        variables.add(id)
      }
    }

    return { ...mapped, primitives: group.primitives, variables }
  }, root.polarity)

  return {
    independent: new Set(split.values().flatMap((ids) => ids)),
    roots: roots.map((root) => ({ ...root, typeGroup: rewrite(root) })),
    extended: new Map(Array.from(retained, (id): [number, ReadonlyArray<number>] => [id, split.get(id) as ReadonlyArray<number>])),
  }
}
