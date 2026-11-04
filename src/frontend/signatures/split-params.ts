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
 * Параметр должен быть чистой переменной: union с другими источниками или форма означают, что поток объединяется там же, а не просто проверяется.
 * Разделяется только переменная, которая негативно стоит исключительно как сам вход, а позитивно — только в параметрах функций других входов того же корня:
 * результат функции или let образуют цикл потоков, а вход нашей собственной стрелки (другой корень) объединяет потоки, а не пересекает.
 */
export const splitParams = (roots: ReadonlyArray<Root>): ReadonlyArray<Root> => {
  const paramOccurrences = new Map<number, Array<Occurrence>>()
  const otherPositive = new Set<number>()
  const otherNegative = new Set<number>()
  const sources = new Map<number, Set<TypeGroup>>()
  const rootsOf = new Map<number, Set<Root>>()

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
        } else if (direct.has(group) && group.variables.size === 1 && group.primitives.size === 0 && group.applications.size === 0 && O.isNone(group.function)) {
          MA.add(paramOccurrences, id, { group, slot: direct.get(group) as TypeGroup })
        } else {
          otherPositive.add(id)
        }
      }
    })
  }

  const fresh = new Map<TypeGroup, Map<number, number>>()
  const split = new Map<number, ReadonlyArray<number>>()

  let nextId = Math.max(0, ...roots.flatMap((root) => Array.from(collectVars(root.typeGroup)))) + 1

  for (const [id, occurrences] of paramOccurrences) {
    const own = sources.get(id) ?? new Set<TypeGroup>()

    // источник — сам вход (не результат функции и не let), приёмники — параметры других входов того же корня; применение входа к самому себе не разделяем
    if (otherPositive.has(id) || otherNegative.has(id) || own.size === 0 || (rootsOf.get(id)?.size ?? 0) !== 1 || new Set(occurrences.map(({ slot }) => slot)).size < 2 || occurrences.some(({ slot }) => own.has(slot))) {
      continue
    }

    const ids = occurrences.map(({ group }) => {
      const newId = nextId++

      fresh.set(group, new Map([...(fresh.get(group) ?? []), [id, newId]]))

      return newId
    })

    split.set(id, ids)
  }

  if (split.size === 0) {
    return roots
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
      } else if (O.isSome(own) && own.has(id)) {
        variables.add(own.get(id) as number)
      }
    }

    return { ...mapped, primitives: group.primitives, variables }
  }, root.polarity)

  return roots.map((root) => ({ ...root, typeGroup: rewrite(root) }))
}
