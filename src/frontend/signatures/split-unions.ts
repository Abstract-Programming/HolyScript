import { flipPolarity, isPositivePolarity, negativePolarity } from '../../polarity.ts'
import { appsOf, argPolarity, collectVars, mapCompact } from './compact.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { createDisjointSets } from './disjoint-sets.ts'
import { occurrenceKey, varAtom } from './atoms.ts'
import type { Polarity } from '../../polarity.ts'
import type { Owners, Root } from './roots.ts'
import type { Compact } from './compact.ts'
import { compact } from './compaction.ts'
import { analyze } from './analyze.ts'

// MODULE Union split

// SECTION Types

/**
 * Для каждой группы-параметра колбэка и каждого владельца с ≥2 переменными вводится новая переменная P ⊒ x (по одной на позицию).
 * В union группы участники заменяются на P, а в негативных вхождениях участника добавляется `& P`.
 * После упрощения участники исчезают (остаются только негативно), и остаются переменные по позициям: `c: $1 & $2`.
 */
export type UnionSplit = {
  /** новая переменная → участники union'а, которые она покрывает */
  introduced: ReadonlyMap<number, ReadonlyArray<number>>
  roots: ReadonlyArray<Root>
}

// SECTION Library

export const splitUnions = (roots: ReadonlyArray<Root>, owners: Owners): UnionSplit => {
  type Candidate = { group: Compact, ids: ReadonlyArray<number>, sameDepth: boolean }

  const candidates: Array<Candidate> = []
  const positiveGroups = new Map<number, Set<Compact>>()
  // группы с промисом: переменные группы и переменные внутри промиса
  const shapedGroups: Array<{ shape: ReadonlySet<number>, vars: ReadonlySet<number> }> = []

  // depth — глубина стрелки, в чьей собственной сигнатуре лежит группа; split нужен, только если владелец переменных — эта же стрелка
  const collect = (group: Compact, depth: number) => {
    const byOwner = new Map<Root, Array<number>>()

    for (const id of group.vars) {
      const owner = owners.get(id)

      if (O.isSome(owner)) {
        byOwner.set(owner, [...(byOwner.get(owner) ?? []), id])
      }
    }

    for (const [owner, ids] of byOwner) {
      if (ids.length >= 2) {
        candidates.push({ group, ids: ids.toSorted((x, y) => x - y), sameDepth: owner.depth === depth })
      }
    }
  }

  const visit = (c: Compact, polarity: Polarity, depth: number, spine: boolean) => {
    if (isPositivePolarity(polarity)) {
      for (const id of c.vars) {
        positiveGroups.set(id, (positiveGroups.get(id) ?? new Set()).add(c))
      }
    }

    for (const { args } of appsOf(c)) {
      shapedGroups.push({ shape: new Set(args.flatMap((arg) => Array.from(collectVars(arg, new Set())))), vars: c.vars })
    }

    if (O.isSome(c.func)) {
      for (const param of c.func.params) {
        if (!isPositivePolarity(polarity)) {
          collect(param, depth)
        }

        visit(param, flipPolarity(polarity), depth, false)
      }

      // результат-стрелка лежит на уровень глубже
      visit(c.func.result, polarity, spine && isPositivePolarity(polarity) ? depth + 1 : depth, spine)
    }

    for (const { args, kind } of appsOf(c)) {
      args.forEach((arg, index) => {
        visit(arg, argPolarity(kind, index, polarity), depth, spine)
      })
    }
  }

  for (const root of roots) {
    visit(root.compact, root.polarity, root.depth, root.depth > 0)
  }

  // Участник исчезает только если все его позитивные вхождения — в разделяемых группах; иначе группа склеивается в одну переменную.
  // Участники, чья группа несёт промис со ссылкой на участника (`$2 & Promise<$1>` при union `$1 | $2`), не разделяются:
  // замена на общую переменную дала бы `$3 & Promise<$3>`, т.е. фактически never (для стрелок `$1 & (($1) => $1)` выполнимо).
  const interdependent = ({ ids }: Candidate) => shapedGroups.some(({ shape, vars }) => ids.some((id) => vars.has(id)) && ids.some((id) => shape.has(id)))

  let eligible = new Set(candidates.filter((candidate) => candidate.sameDepth && !interdependent(candidate)))

  for (let changed = true; changed;) {
    const next = new Set(Array.from(eligible).filter(({ ids }) => ids.every((id) => Array.from(positiveGroups.get(id) ?? []).every((group) => Array.from(eligible).some((candidate) => candidate.group === group && candidate.ids.includes(id))))))

    changed = next.size !== eligible.size
    eligible = next
  }

  const disjointSets = createDisjointSets()

  let merged = false

  // Склейка без потери общности возможна, только если участники неразличимы по негативным вхождениям (всегда в одном ⊓: приходят из одного аргумента).
  // Иначе (`c: $1, d: $2` и union `$1 | $2` глубже) переменные принимают разные типы, и union остаётся как есть.
  const cooccurrences = analyze(roots)

  const indistinguishable = (ids: ReadonlyArray<number>) => ids.every((id) => {
    const negative = cooccurrences.get(occurrenceKey(id, negativePolarity))

    return O.isNone(negative) || ids.every((other) => negative.has(varAtom(other)))
  })

  for (const { ids } of candidates.filter((candidate) => !eligible.has(candidate) && indistinguishable(candidate.ids))) {
    const [head, ...tail] = ids

    for (const id of tail) {
      merged = disjointSets.union(head ?? id, id) || merged
    }
  }

  let nextId = Math.max(0, ...roots.flatMap((root) => Array.from(collectVars(root.compact, new Set())))) + 1

  const introduced = new Map<number, ReadonlyArray<number>>()
  const groupMembers = new Map<Compact, Map<number, number>>()
  const memberCovers = new Map<number, Set<number>>()

  // одна и та же позиция присутствует в компактах нескольких корней (вложенная стрелка), поэтому покрытие ключуется составом union'а
  const coverByMembers = new Map<string, number>()

  for (const { group, ids } of eligible) {
    const key = ids.join(',')
    const cover = coverByMembers.get(key) ?? nextId

    if (!coverByMembers.has(key)) {
      coverByMembers.set(key, cover)
      nextId += 1
      introduced.set(cover, ids)
    }

    const members = groupMembers.get(group) ?? new Map<number, number>()

    groupMembers.set(group, members)

    for (const id of ids) {
      members.set(id, cover)
      memberCovers.set(id, new Set([...(memberCovers.get(id) ?? []), cover]))
    }
  }

  if (introduced.size === 0 && !merged) {
    return { introduced, roots }
  }

  const rewrite = (root: Root) => mapCompact(root.compact, (c, mapped, polarity) => {
    const members = groupMembers.get(c)
    const vars = new Set<number>()

    for (const id of c.vars) {
      vars.add(members?.get(id) ?? disjointSets.find(id))

      if (!isPositivePolarity(polarity)) {
        for (const cover of memberCovers.get(id) ?? []) {
          vars.add(cover)
        }
      }
    }

    return { ...mapped, prims: c.prims, vars }
  }, root.polarity)

  return { introduced, roots: roots.map((root) => ({ ...root, compact: rewrite(root) })) }
}
