import { isPositivePolarity, negativePolarity, positivePolarity } from '../../polarity.ts'
import { occurrenceId, occurrenceKey, varAtom } from './atoms.ts'
import { appsOf, collectVars, mapCompact } from './compact.ts'
import { collectOwnPositiveVars, rankOf } from './roots.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { createDisjointSets } from './disjoint-sets.ts'
import type { Cooccurrences } from './analyze.ts'
import type { Polarity } from '../../polarity.ts'
import type { Owners, Root } from './roots.ts'
import type { Compact } from './compact.ts'

// MODULE Absorption

// SECTION Library

/** В позитивном union'е поглощённая переменная заменена слотом (у неё `extends` слот): убираем её оттуда, чтобы владелец считался по оставшимся вхождениям. */
export const dropAbsorbed = (root: Compact, rootPolarity: Polarity, absorbed: ReadonlyMap<number, number>): Compact => mapCompact(root, (c, mapped, polarity) => ({
  ...mapped,
  prims: c.prims,
  vars: isPositivePolarity(polarity) ? new Set(Array.from(c.vars).filter((id) => !c.vars.has(absorbed.get(id) ?? -1))) : c.vars,
}), rootPolarity)

/**
 * Цвет переменной: класс структурной эквивалентности (уточнение цветов по окружению в корнях, как в Weisfeiler-Leman).
 * Переменные одного цвета взаимозаменяемы, поэтому поглощать одну другой нельзя: результат был бы асимметричным.
 */
const computeSymmetryColors = (roots: ReadonlyArray<Root>): Map<number, number> => {
  const rootsVars = roots.map((root) => collectVars(root.compact, new Set()))
  const ids = new Set(rootsVars.flatMap((vars) => Array.from(vars)))

  let colors = new Map<number, number>(Array.from(ids, (id) => [id, 0]))

  const serialize = (c: Compact, focus: number): string => {
    const parts = [
      ...Array.from(c.vars, (id) => id === focus ? 'X' : `c${colors.get(id) ?? -1}`),
      ...c.prims,
      ...Array.from(O.isSome(c.func) ? [c.func] : [], (f) => `(${f.params.map((param) => serialize(param, focus)).join(',')})=>${serialize(f.result, focus)}`),
      ...appsOf(c).map(({ args, kind }) => `${kind}<${args.map((arg) => serialize(arg, focus)).join(',')}>`),
    ]

    return `{${parts.toSorted().join('|')}}`
  }

  for (let size = new Set(colors.values()).size, changed = true; changed;) {
    const interned = new Map<string, number>()
    const next = new Map<number, number>()

    for (const id of ids) {
      const signature = [`own${colors.get(id)}`, ...roots.filter((_, index) => rootsVars[index]?.has(id) === true).map((root) => `${root.depth}${root.polarity}${serialize(root.compact, id)}`).toSorted()].join(';')

      next.set(id, interned.get(signature) ?? interned.set(signature, interned.size).size - 1)
    }

    colors = next
    changed = interned.size > size
    size = interned.size
  }

  return colors
}

/**
 * Переменные, которые всегда встречаются позитивно только вместе (один union `α | β` в позиции параметра):
 * такой union — один «слот». Слотом остаётся самая внешняя переменная, остальные уходят из union'а и получают `extends` слота.
 * Без потерь: слот можно взять равным объединению.
 */
export const computeAbsorption = (cooccurrences: Cooccurrences, owners: Owners, roots: ReadonlyArray<Root>): Map<number, number> => {
  const rank = rankOf(owners)

  // слот должен выводиться контравариантно (из параметра колбэка), иначе `c: $1, d: $2 extends $1` не соберёт union из аргументов
  // все глобалы инстанцируются одним вызовом окружения, поэтому для них подходит положительное вхождение в любом глобале
  const ownPositive = new Set(roots.flatMap((root) => Array.from(collectOwnPositiveVars(root)).filter((id) => {
    const owner = owners.get(id)

    return O.isSome(owner) && (owner === root || (owner.depth === 0 && root.depth === 0))
  })))
  const colors = computeSymmetryColors(roots)

  const deepest = new Map<number, number>()

  for (const root of roots) {
    for (const id of collectVars(root.compact, new Set())) {
      deepest.set(id, Math.max(deepest.get(id) ?? 0, root.depth))
    }
  }
  const positive = (id: number) => cooccurrences.get(occurrenceKey(id, positivePolarity))
  const negative = (id: number) => cooccurrences.get(occurrenceKey(id, negativePolarity))
  const ids = Array.from(new Set(Array.from(cooccurrences.keys(), occurrenceId))).toSorted((x, y) => x - y)
  const disjointSets = createDisjointSets()

  for (const a of ids) {
    for (const b of ids) {
      // слот можно взять равным объединению, только если обе переменные инстанцируются одновременно, то есть на одной глубине
      if (a < b && colors.get(a) !== colors.get(b) && rank(a) === rank(b) && positive(a)?.has(varAtom(b)) === true && positive(b)?.has(varAtom(a)) === true && O.isSome(negative(a)) && O.isSome(negative(b))) {
        disjointSets.union(a, b)
      }
    }
  }

  const components = new Map<number, Array<number>>()

  for (const id of ids) {
    components.set(disjointSets.find(id), [...(components.get(disjointSets.find(id)) ?? []), id])
  }

  const absorbed = new Map<number, number>()

  for (const members of components.values()) {
    if (members.length < 2) {
      continue
    }

    const candidates = members.filter((id) => ownPositive.has(id))

    if (candidates.length === 0) {
      continue
    }

    // слот: самый внешний; при равенстве — тот, что встречается глубже (поглощённый остаётся на своей глубине и не отменяет поглощение),
    // затем — тот, на который приходит больше негативных вхождений
    const [slot] = candidates.toSorted((x, y) => rank(x) - rank(y) || (deepest.get(y) ?? 0) - (deepest.get(x) ?? 0) || (negative(y)?.size ?? 0) - (negative(x)?.size ?? 0) || x - y)

    for (const id of members) {
      if (O.isSome(slot) && id !== slot) {
        absorbed.set(id, slot)
      }
    }
  }

  return absorbed
}
