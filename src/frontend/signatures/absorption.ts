import { flipPolarity, isPositivePolarity, negativePolarity, Polarity, positivePolarity } from '../../polarities.ts'
import { activeRoots, collectOwnPositiveVars, collectPositiveVars, collectVars, rankOf, Root } from './roots.ts'
import { occurrenceId, occurrenceKey } from '../../occurrences.ts'
import { mapTypeGroup, TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as MS from '@awerlogus/data-types/lib/map-set.js'
import * as I from '@awerlogus/data-types/lib/iterable.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { createDisjointSets } from './disjoint-sets.ts'
import * as S from '@awerlogus/data-types/lib/set.js'
import type { Cooccurrences } from './analyze.ts'
import { variableAtom } from '../../atoms.ts'

// MODULE Absorption

// SECTION Library

/** В позитивном union'е поглощённая переменная заменена слотом (у неё `extends` слот): убираем её оттуда, чтобы владелец считался по оставшимся вхождениям. */
export const dropAbsorbed = (root: TypeGroup, rootPolarity: Polarity, absorbed: ReadonlyMap<number, number>): TypeGroup => mapTypeGroup(root, (c, mapped, polarity) => ({
  ...mapped,
  primitives: c.primitives,
  variables: isPositivePolarity(polarity) ? S.filter(c.variables, (id) => !c.variables.has(absorbed.get(id) ?? -1)) : c.variables,
}), rootPolarity)

/**
 * Цвет переменной: класс структурной эквивалентности (уточнение цветов по окружению в корнях, как в Weisfeiler-Leman).
 * Переменные одного цвета взаимозаменяемы, поэтому поглощать одну другой нельзя: результат был бы асимметричным.
 */
const computeSymmetryColors = (roots: ReadonlyArray<Root>): Map<number, number> => {
  const rootsVars = new Map<Root, Set<number>>()

  for (const root of activeRoots(roots)) {
    const vars = new Set<number>()

    collectVars(root.typeGroup, vars)

    rootsVars.set(root, vars)
  }

  const ids = new Set(rootsVars.values().flatMap(F.id))

  let colors = new Map<number, number>()

  for (const id of ids) {
    colors.set(id, 0)
  }

  const serialize = (c: TypeGroup, focus: number): string => {
    const parts = [
      ...I.map(c.variables, (id) => id === focus ? 'X' : `c${colors.get(id) ?? -1}`),
      ...c.primitives,
      ...O.toArray(c.function).map((f) => `(${f.params.map((param) => serialize(param, focus)).join(',')})=>${serialize(f.result, focus)}`),
      ...c.applications.entries().map(([kind, args]) => `${kind}<${args.map((arg) => serialize(arg, focus)).join(',')}>`),
    ]

    parts.sort((x, y) => x.localeCompare(y))

    return `{${parts.join('|')}}`
  }

  // Порядок параметров самой стрелки не различает переменные: `(b, c, d)` и `(b, d, c)` принимают одни и те же вызовы, если c и d симметричны по использованию.
  // Параметры вложенных функций порядок сохраняют: он говорит, какой аргумент куда передан.
  const serializeRoot = (c: TypeGroup, focus: number): string => {
    if (O.isNone(c.function)) {
      return serialize(c, focus)
    }

    const params = c.function.params.map((param) => serialize(param, focus)).sort((x, y) => x.localeCompare(y))

    return `(${params.join(',')})=>${serialize(c.function.result, focus)}`
  }

  for (let { size } = new Set(colors.values()), changed = true; changed;) {
    const interned = new Map<string, number>()
    const next = new Map<number, number>()

    for (const id of ids) {
      const signature = [`own${colors.get(id) ?? ''}`, ...roots
        .filter((root) => MS.has(rootsVars, root, id))
        .map((root) => `${root.depth}${root.polarity}${serializeRoot(root.typeGroup, id)}`)
        .sort((x, y) => x.localeCompare(y))].join(';')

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
export const computeAbsorption = (cooccurrences: Cooccurrences, owners: Map<number, Root>, roots: ReadonlyArray<Root>): Map<number, number> => {
  const rank = rankOf(owners)

  // слот должен выводиться контравариантно (из параметра колбэка), иначе `c: $1, d: $2 extends $1` не соберёт union из аргументов
  // все глобалы инстанцируются одним вызовом окружения, поэтому для них подходит положительное вхождение в любом глобале
  const ownPositive = new Set<number>()

  for (const root of activeRoots(roots)) {
    for (const id of collectOwnPositiveVars(root)) {
      const owner = owners.get(id)

      if (O.isSome(owner) && owner === root) {
        ownPositive.add(id)
      }
    }
  }

  const colors = computeSymmetryColors(roots)

  const deepest = new Map<number, number>()

  for (const root of activeRoots(roots)) {
    for (const id of collectVars(root.typeGroup, new Set())) {
      deepest.set(id, Math.max(deepest.get(id) ?? 0, root.depth))
    }
  }

  const ids = Array.from(new Set(Array.from(cooccurrences.keys(), occurrenceId))).toSorted((x, y) => x - y)

  const disjointSets = createDisjointSets()

  for (const a of ids) {
    for (const b of ids) {
      // слот можно взять равным объединению, только если обе переменные инстанцируются одновременно, то есть на одной глубине
      if (a < b && colors.get(a) !== colors.get(b) && rank(a) === rank(b)) {
        const positiveA = cooccurrences.get(occurrenceKey(a, positivePolarity))
        const positiveB = cooccurrences.get(occurrenceKey(b, positivePolarity))
        const negativeA = cooccurrences.get(occurrenceKey(a, negativePolarity))
        const negativeB = cooccurrences.get(occurrenceKey(b, negativePolarity))

        if (O.isSome(positiveA) && O.isSome(positiveB) && O.isSome(negativeA) && O.isSome(negativeB) && positiveA.has(variableAtom(b)) && positiveB.has(variableAtom(a))) {
          disjointSets.union(a, b)
        }
      }
    }
  }

  const components = new Map<number, Array<number>>()

  for (const id of ids) {
    MA.add(components, disjointSets.find(id), id)
  }

  const absorbed = new Map<number, number>()

  for (const members of components.values()) {
    if (members.length < 2) {
      continue
    }

    const candidates = members.filter(S.hasCR(ownPositive))

    if (candidates.length === 0) {
      continue
    }

    // слот: самый внешний; при равенстве — тот, что встречается глубже (поглощённый остаётся на своей глубине и не отменяет поглощение),
    // затем — тот, на который приходит больше негативных вхождений
    const [slot] = candidates.toSorted((x, y) => {
      const byRank = rank(x) - rank(y)

      if (byRank !== 0) {
        return byRank
      }

      const byDeepest = (deepest.get(y) ?? 0) - (deepest.get(x) ?? 0)

      if (byDeepest !== 0) {
        return byDeepest
      }

      const negativeX = cooccurrences.get(occurrenceKey(x, negativePolarity))
      const negativeY = cooccurrences.get(occurrenceKey(y, negativePolarity))

      const bySize = (negativeY?.size ?? 0) - (negativeX?.size ?? 0)

      if (bySize !== 0) {
        return bySize
      }

      return x - y
    })

    if (O.isSome(slot)) {
      for (const id of members) {
        if (id !== slot) {
          absorbed.set(id, slot)
        }
      }
    }
  }

  return absorbed
}

/** Единственное негативное вхождение переменной, если это параметр целиком собственной стрелки владельца (или член его пересечения). */
const soleOwnParam = (id: number, owners: Map<number, Root>, roots: ReadonlyArray<Root>): TypeGroup | undefined => {
  const owner = owners.get(id)
  const groups = new Set<TypeGroup>()

  for (const root of activeRoots(roots)) {
    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      if (!isPositivePolarity(polarity) && group.variables.has(id)) {
        groups.add(group)
      }
    })
  }

  const [group] = groups

  return O.isSome(owner) && O.isSome(owner.typeGroup.function) && groups.size === 1 && O.isSome(group) && owner.typeGroup.function.params.includes(group) ? group : undefined
}

/**
 * Поглощённая переменная, которая лишь проверяется (стоит ровно в одном месте — целым параметром владельца или членом его пересечения —
 * и не попадает в позитивные места вложенных стрелок), ничего не выводит. Такое поглощение не нужно: union `$1 | $2` в параметре колбэка
 * остаётся как есть, а переменная — свободной (`c: $1, d: ((p0: $1 | $2) => unknown), e: $2`).
 * Член пересечения, чья функция упоминает слот (`$1 & ((p0: $2) => unknown)` при слоте `$2`), остаётся поглощённым: через границу из него приходит кандидат слота.
 */
export const dropSinkAbsorption = (absorbed: ReadonlyMap<number, number>, owners: Map<number, Root>, roots: ReadonlyArray<Root>, inlined: ReadonlySet<number>): Map<number, number> => {
  const flowsOut = new Set<number>()
  for (const root of activeRoots(roots)) {
    // поглощённые из union'ов уже убраны: их позитивное вхождение в колбэке — это вхождение слота
    if (root.depth > 0) {
      collectPositiveVars(dropAbsorbed(root.typeGroup, root.polarity, absorbed), root.polarity, flowsOut)
    }
  }

  const isSink = (id: number, slot: number) => {
    // слот, подставляемый формой, не generic: границей поглощённой станет форма, а не слот
    if (inlined.has(slot) || flowsOut.has(id)) {
      return false
    }

    const group = soleOwnParam(id, owners, roots)

    if (group === undefined) {
      return false
    }

    const partnerVars = new Set<number>()

    if (O.isSome(group.function)) {
      for (const param of group.function.params) {
        collectVars(param, partnerVars)
      }

      collectVars(group.function.result, partnerVars)
    }

    return !partnerVars.has(slot)
  }

  const sinks = new Set(absorbed.entries().filter(([id, slot]) => isSink(id, slot)).map(([id]) => id))

  // слот сам не должен быть свободным: его кандидат приходит из других мест
  return new Map(absorbed.entries().filter(([id, slot]) => !sinks.has(id) || sinks.has(slot)))
}

/**
 * Взаимозаменяемые переменные (один цвет), которые всегда встречаются позитивно только вместе (union `α | β` в параметре колбэка):
 * ни одну нельзя сделать слотом, не нарушив симметрию. Вводится новая переменная-слот P: в union'е она заменяет участников,
 * а каждый участник получает `extends P`. Слот выводится из колбэка, участники — из своих аргументов независимо.
 * Для участников без общего owner'а (union в окружении) слот не нужен: они и так выводятся из разных глобалов.
 */
export const introduceSlots = (cooccurrences: Cooccurrences, owners: Map<number, Root>, roots: ReadonlyArray<Root>): { roots: ReadonlyArray<Root>, slots: ReadonlyMap<number, number> } => {
  const rank = rankOf(owners)
  const colors = computeSymmetryColors(roots)
  const ids = Array.from(new Set(Array.from(cooccurrences.keys(), occurrenceId))).toSorted((x, y) => x - y)
  const disjointSets = createDisjointSets()

  for (const a of ids) {
    for (const b of ids) {
      if (a < b && colors.get(a) === colors.get(b) && rank(a) === rank(b) && owners.get(a) === owners.get(b) && (owners.get(a)?.depth ?? 0) > 0) {
        const positiveA = cooccurrences.get(occurrenceKey(a, positivePolarity))
        const positiveB = cooccurrences.get(occurrenceKey(b, positivePolarity))
        const negativeA = cooccurrences.get(occurrenceKey(a, negativePolarity))
        const negativeB = cooccurrences.get(occurrenceKey(b, negativePolarity))

        if (O.isSome(positiveA) && O.isSome(positiveB) && O.isSome(negativeA) && O.isSome(negativeB) && positiveA.has(variableAtom(b)) && positiveB.has(variableAtom(a))) {
          disjointSets.union(a, b)
        }
      }
    }
  }

  const components = new Map<number, Array<number>>()

  for (const id of ids) {
    MA.add(components, disjointSets.find(id), id)
  }

  const allIds = new Set<number>()

  for (const root of activeRoots(roots)) {
    collectVars(root.typeGroup, allIds)
  }

  let nextId = Math.max(0, ...allIds) + 1

  const slots = new Map<number, number>()
  const memberSlot = new Map<number, number>()

  // Слот имеет смысл, только если все позитивные вхождения участников — union'ы в параметрах колбэков собственной сигнатуры их владельца:
  // там слот выводится контравариантно из аргумента-колбэка. Union в результате или во вложенной стрелке остаётся как есть.
  const isSlotComponent = (members: ReadonlyArray<number>) => {
    const [first] = members
    const owner = O.isSome(first) ? owners.get(first) : O.none
    const func = O.isSome(owner) ? owner.typeGroup.function : O.none

    if (O.isNone(owner) || O.isNone(func)) {
      return false
    }

    const own = new Set<TypeGroup>()

    for (const param of func.params) {
      walkTypeGroup(param, flipPolarity(owner.polarity), (group, polarity) => {
        if (isPositivePolarity(polarity) && members.some((id) => group.variables.has(id))) {
          own.add(group)
        }
      })
    }

    if (own.size === 0) {
      return false
    }

    return activeRoots(roots).every((root) => {
      let outside = false

      walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
        if (isPositivePolarity(polarity) && !own.has(group) && members.some((id) => group.variables.has(id))) {
          outside = true
        }
      })

      return !outside
    })
  }

  for (const members of components.values()) {
    // участники, которые только проверяются (целые параметры владельца), ничего не выводят: слот им не нужен, union остаётся как есть
    if (members.length > 1 && isSlotComponent(members) && !members.every((id) => soleOwnParam(id, owners, roots) !== undefined)) {
      for (const id of members) {
        memberSlot.set(id, nextId)
        slots.set(id, nextId)
      }

      nextId += 1
    }
  }

  if (slots.size === 0) {
    return { roots, slots }
  }

  const rewrite = (root: Root) => mapTypeGroup(root.typeGroup, (group, mapped, polarity) => {
    const variables = new Set(group.variables)

    if (isPositivePolarity(polarity)) {
      for (const id of group.variables) {
        const slot = memberSlot.get(id)

        if (O.isSome(slot)) {
          variables.add(slot)
        }
      }
    }

    return { ...mapped, primitives: group.primitives, variables }
  }, root.polarity)

  return { roots: roots.map((root) => ({ ...root, typeGroup: rewrite(root) })), slots }
}
