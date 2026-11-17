import { OccurrenceKey, occurrenceId, occurrenceKey } from '../../occurrences.ts'
import { Atom, isVariableAtom, primitiveAtom, variableAtom, variableAtomId } from '../../atoms.ts'
import { negativePolarity, positivePolarity } from '../../polarities.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { walkTypeGroup } from '../../type-groups.ts'
import { activeRoots, type Root } from './roots.ts'

// MODULE Analyze

// SECTION Types

/** (id, pol) → атомы, стоящие в одной группе при КАЖДОМ вхождении. Атом: `varAtom(id)` | `primAtom(prim)`. */
export type Cooccurrences = Map<OccurrenceKey, ReadonlySet<Atom>>

// SECTION Library

const collect = (roots: ReadonlyArray<Root>): Cooccurrences => {
  const cooccurrences: Cooccurrences = new Map()

  for (const root of roots) {
    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      const atoms = new Set<Atom>([
        ...Array.from(group.variables, variableAtom),
        ...Array.from(group.primitives, primitiveAtom),
      ])

      for (const variable of group.variables) {
        const key = occurrenceKey(variable, polarity)
        const prev = cooccurrences.get(key)

        cooccurrences.set(key, O.isSome(prev) ? atoms.intersection(prev) : atoms)
      }
    })
  }

  return cooccurrences
}

/**
 * Совпадения по всем корням, с одной поправкой для неразличимых переменных. Литерал-стрелка (корень глубже) втекает в группу мелкого корня, поэтому её собственная
 * группа с одной из двух переменных ограничений не добавляет: переменные, которые во всех мелких корнях стоят строго вместе (`Promise<$1 & $2>` / `$1 | $2`)
 * и нигде там не встречаются поодиночке, считаются совпадающими и тогда, когда литералы упоминают каждую по отдельности.
 */
export const analyze = (roots: ReadonlyArray<Root>): Cooccurrences => {
  const active = activeRoots(roots)
  const full = collect(active)

  const shallowest = new Map<number, number>()

  for (const root of active) {
    walkTypeGroup(root.typeGroup, root.polarity, (group) => {
      for (const variable of group.variables) {
        shallowest.set(variable, Math.min(shallowest.get(variable) ?? root.depth, root.depth))
      }
    })
  }

  const isDeeper = (root: Root) => {
    let deeper = false

    walkTypeGroup(root.typeGroup, root.polarity, (group) => {
      deeper ||= Array.from(group.variables).some((variable) => root.depth > (shallowest.get(variable) ?? root.depth))
    })

    return deeper
  }

  if (!active.some(isDeeper)) {
    return full
  }

  const shallow = collect(active.filter((root) => !isDeeper(root)))

  const mutual = (id: number, other: number) => [positivePolarity, negativePolarity].every((polarity) => {
    const mine = shallow.get(occurrenceKey(id, polarity))
    const theirs = shallow.get(occurrenceKey(other, polarity))

    return (O.isNone(mine) || mine.has(variableAtom(other))) && (O.isNone(theirs) || theirs.has(variableAtom(id)))
  })

  const result: Cooccurrences = new Map(full)

  for (const [key, atoms] of full) {
    const base = shallow.get(key)

    if (O.isNone(base)) {
      continue
    }

    const id = occurrenceId(key)
    const extra = Array.from(base).filter((atom) => !atoms.has(atom) && isVariableAtom(atom) && mutual(id, variableAtomId(atom)))

    if (extra.length > 0) {
      result.set(key, new Set([...atoms, ...extra]))
    }
  }

  return result
}
