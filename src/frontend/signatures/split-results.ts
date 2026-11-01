import { activeRoots, collectVars, type Root } from './roots.ts'
import { mapTypeGroup, TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { isPositivePolarity } from '../../polarities.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Split results

// SECTION Types

type Occurrence = { group: TypeGroup, root: Root }

// SECTION Library

/**
 * Общий результат нескольких функций-входов (`c: () => $1`, `d: () => $1`) заставил бы вызывающего передать функции с одинаковым результатом:
 * TS не собирает union из нескольких кандидатов. Каждому такому вхождению даём свою переменную, а позитивные вхождения становятся union'ом всех.
 * Разделяется только переменная, которая негативно стоит исключительно в результатах функций разных корней: тогда `v ≥ r₁, r₂` равносильно `r₁ ⊔ r₂`.
 */
export const splitResults = (roots: ReadonlyArray<Root>): ReadonlyArray<Root> => {
  const resultOccurrences = new Map<number, Array<Occurrence>>()
  const otherNegative = new Set<number>()
  const positive = new Set<number>()

  for (const root of activeRoots(roots)) {
    // результат функции самого глобала окружения: `c: () => $1`; вложенные в параметры колбэков результаты сюда не относятся
    const direct = root.depth === 0 && !isPositivePolarity(root.polarity) ? O.toArray(root.typeGroup.function).map((func) => func.result) : []

    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      for (const id of group.variables) {
        if (isPositivePolarity(polarity)) {
          positive.add(id)
        } else if (direct.includes(group)) {
          MA.add(resultOccurrences, id, { group, root })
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
    if (otherNegative.has(id) || !positive.has(id) || new Set(occurrences.map(({ root }) => root)).size < 2) {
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
    return roots
  }

  const rewrite = (root: Root) => mapTypeGroup(root.typeGroup, (group, mapped, polarity) => {
    const variables = new Set<number>()
    const own = fresh.get(group)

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

  return roots.map((root) => ({ ...root, typeGroup: rewrite(root) }))
}
