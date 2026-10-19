import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Disjoint sets

// SECTION Library

/** Система непересекающихся множеств переменных: `union(into, from)` присоединяет множество `from` к множеству `into` (возвращает, было ли слияние), `find` возвращает представителя. */
export const createDisjointSets = () => {
  const parent = new Map<number, number>()

  const find = (id: number): number => {
    const next = parent.get(id)

    if (O.isSome(next)) {
      const root = find(next)

      parent.set(id, root)

      return root
    }

    return id
  }

  const union = (into: number, from: number) => {
    const target = find(into)
    const source = find(from)

    if (target === source) {
      return false
    }

    parent.set(source, target)

    return true
  }

  return { find, union }
}
