import { flipPolarity, isPositivePolarity, negativePolarity, Polarity, positivePolarity } from '../../polarities.ts'
import { collectVars, computeOwners, type Root } from './roots.ts'
import { mapTypeGroup, TypeGroup } from '../../type-groups.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as MS from '@awerlogus/data-types/lib/map-set.js'
import * as MM from '@awerlogus/data-types/lib/map-map.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { createDisjointSets } from './disjoint-sets.ts'
import * as S from '@awerlogus/data-types/lib/set.js'
import { occurrenceKey } from '../../occurrences.ts'
import { variableAtom } from '../../atoms.ts'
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

type Candidate = { group: TypeGroup, ids: ReadonlyArray<number>, sameDepth: boolean }

// SECTION Library

export const splitUnions = (roots: ReadonlyArray<Root>): UnionSplit => {
  const owners = computeOwners(roots)
  const candidates: Array<Candidate> = []
  const positiveGroups = new Map<number, Set<TypeGroup>>()
  // группы с промисом: переменные группы и переменные внутри промиса
  const shapedGroups: Array<{ shape: ReadonlySet<number>, vars: ReadonlySet<number> }> = []

  // depth — глубина стрелки, в чьей собственной сигнатуре лежит группа; split нужен, только если владелец переменных — эта же стрелка
  const collectGroupCandidates = (group: TypeGroup, depth: number) => {
    const byOwner = new Map<Root, Array<number>>()

    for (const id of group.variables) {
      const owner = owners.get(id)

      if (O.isSome(owner)) {
        MA.add(byOwner, owner, id)
      }
    }

    for (const [owner, ids] of byOwner) {
      if (ids.length > 1) {
        candidates.push({ group, ids: ids.toSorted((x, y) => x - y), sameDepth: owner.depth === depth })
      }
    }
  }

  const visit = (group: TypeGroup, polarity: Polarity, depth: number, spine: boolean) => {
    if (isPositivePolarity(polarity)) {
      for (const id of group.variables) {
        MS.add(positiveGroups, id, group)
      }
    }

    for (const [, args] of group.applications) {
      const shape = new Set<number>()

      for (const arg of args) {
        collectVars(arg, shape)
      }

      shapedGroups.push({ shape, vars: group.variables })
    }

    if (O.isSome(group.function)) {
      for (const param of group.function.params) {
        if (!isPositivePolarity(polarity)) {
          collectGroupCandidates(param, depth)
        }

        visit(param, flipPolarity(polarity), depth, false)
      }

      // результат-стрелка лежит на уровень глубже
      visit(group.function.result, polarity, depth + Number(spine && isPositivePolarity(polarity)), spine)
    }

    for (const [kind, args] of group.applications) {
      // TODO: fix after promise is not only app
      const _ = kind satisfies 'promise'

      for (const arg of args) {
        visit(arg, positivePolarity, depth, spine)
      }
    }
  }

  for (const root of roots) {
    visit(root.typeGroup, root.polarity, root.depth, root.depth > 0)
  }

  // Участник исчезает только если все его позитивные вхождения — в разделяемых группах; иначе группа склеивается в одну переменную.
  // Участники, чья группа несёт промис со ссылкой на участника (`$2 & Promise<$1>` при union `$1 | $2`), не разделяются:
  // замена на общую переменную дала бы `$3 & Promise<$3>`, т.е. фактически never (для стрелок `$1 & (($1) => $1)` выполнимо).
  const interdependent = ({ ids }: Candidate) => shapedGroups.some(({ shape, vars }) => ids.some((id) => vars.has(id)) && ids.some((id) => shape.has(id)))

  let eligible = new Set(candidates.filter((candidate) => candidate.sameDepth && !interdependent(candidate)))

  for (let changed = true; changed;) {
    const next = S.filter(eligible, ({ ids }) => ids.every((id) =>
      S.every(positiveGroups.get(id) ?? new Set<TypeGroup>(), (group) =>
        S.some(eligible, (candidate) =>
          candidate.group === group && candidate.ids.includes(id)))))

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

    return O.isNone(negative) || ids.every((other) => negative.has(variableAtom(other)))
  })

  for (const { ids } of candidates.filter((candidate) => !eligible.has(candidate) && indistinguishable(candidate.ids))) {
    const [head, ...tail] = ids

    for (const id of tail) {
      merged ||= disjointSets.union(head, id)
    }
  }

  const allIds = new Set<number>()

  for (const root of roots) {
    collectVars(root.typeGroup, allIds)
  }

  let nextId = Math.max(0, ...allIds) + 1

  const introduced = new Map<number, ReadonlyArray<number>>()
  const groupMembers = new Map<TypeGroup, Map<number, number>>()
  const memberCovers = new Map<number, Set<number>>()

  // одна и та же позиция присутствует в компактах нескольких корней (вложенная стрелка), поэтому покрытие ключуется составом union'а
  const coverByMembers = new Map<string, number>()

  for (const { group, ids } of eligible) {
    const key = ids.join(',')
    const cover = coverByMembers.get(key) ?? nextId

    if (!coverByMembers.has(key)) {
      coverByMembers.set(key, cover)
      introduced.set(cover, ids)
      nextId += 1
    }

    for (const id of ids) {
      MM.insert(groupMembers, group, id, cover)
      MS.add(memberCovers, id, cover)
    }
  }

  if (introduced.size === 0 && !merged) {
    return { introduced, roots }
  }

  const rewrite = (root: Root) => mapTypeGroup(root.typeGroup, (group, mapped, polarity) => {
    const members = groupMembers.get(group)
    const variables = new Set<number>()

    for (const id of group.variables) {
      variables.add(members?.get(id) ?? disjointSets.find(id))

      if (!isPositivePolarity(polarity)) {
        for (const cover of memberCovers.get(id) ?? []) {
          variables.add(cover)
        }
      }
    }

    return { ...mapped, primitives: group.primitives, variables }
  }, root.polarity)

  return { introduced, roots: roots.map((root) => ({ ...root, typeGroup: rewrite(root) })) }
}
