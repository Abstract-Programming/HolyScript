import { activeRoots, collectVars, type Root } from './roots.ts'
import { mapTypeGroup, TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { isPositivePolarity } from '../../polarities.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Split results

// SECTION Types

/** `slot` — группа-вход (глобал окружения целиком или параметр стрелки), `group` — результат её функции */
type Occurrence = { group: TypeGroup, slot: TypeGroup }

// SECTION Library

/**
 * Общий результат нескольких функций-входов (`c: () => $1`, `d: () => $1`) заставил бы вызывающего передать функции с одинаковым результатом:
 * TS не собирает union из нескольких кандидатов. Каждому такому вхождению даём свою переменную, а позитивные вхождения становятся union'ом всех.
 * Разделяется только переменная, которая негативно стоит исключительно в результатах функций разных входов (глобал или параметр стрелки): тогда `v ≥ r₁, r₂` равносильно `r₁ ⊔ r₂`.
 */
export const splitResults = (roots: ReadonlyArray<Root>): { roots: ReadonlyArray<Root>, split: ReadonlyMap<number, ReadonlyArray<number>> } => {
  const resultOccurrences = new Map<number, Array<Occurrence>>()
  const otherNegative = new Set<number>()
  const positive = new Set<number>()

  for (const root of activeRoots(roots)) {
    // входы: глобал окружения целиком (`c: () => $1`) или параметры позитивной стрелки; вложенные в параметры колбэков результаты сюда не относятся
    const slots = O.toArray(root.typeGroup.function).flatMap((func) => func.params)

    const direct = new Map(slots.flatMap((slot) => O.toArray(slot.function).map((func): [TypeGroup, TypeGroup] => [func.result, slot])))

    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      for (const id of group.variables) {
        if (isPositivePolarity(polarity)) {
          positive.add(id)
        } else if (direct.has(group)) {
          MA.add(resultOccurrences, id, { group, slot: direct.get(group) as TypeGroup })
        } else {
          otherNegative.add(id)
        }
      }
    })
  }

  const fresh = new Map<TypeGroup, number>()
  const split = new Map<number, ReadonlyArray<number>>()

  let nextId = Math.max(0, ...roots.flatMap((root) => Array.from(collectVars(root.typeGroup)))) + 1

  for (const [id, occurrences] of resultOccurrences) {
    if (otherNegative.has(id) || !positive.has(id) || new Set(occurrences.map(({ slot }) => slot)).size < 2) {
      continue
    }

    const ids = occurrences.map(({ group }) => {
      const newId = nextId++

      fresh.set(group, newId)

      return newId
    })

    split.set(id, ids)
  }

  if (split.size === 0) {
    return { roots, split }
  }

  const rewrite = (root: Root) => mapTypeGroup(root.typeGroup, (group, mapped, polarity, key) => {
    const variables = new Set<number>()
    const own = fresh.get(key)

    for (const id of group.variables) {
      const ids = split.get(id)

      if (O.isNone(ids)) {
        variables.add(id)
      } else if (isPositivePolarity(polarity)) {
        ids.forEach((newId) => variables.add(newId))
      } else if (O.isSome(own) && ids.includes(own)) {
        variables.add(own)
      }
    }

    return { ...mapped, primitives: group.primitives, variables }
  }, root.polarity)

  return { roots: roots.map((root) => ({ ...root, typeGroup: rewrite(root) })), split }
}
