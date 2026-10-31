import { OccurrenceKey, occurrenceKey } from '../../occurrences.ts'
import { Atom, primitiveAtom, variableAtom } from '../../atoms.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { walkTypeGroup } from '../../type-groups.ts'
import { activeRoots, type Root } from './roots.ts'

// MODULE Analyze

// SECTION Types

/** (id, pol) → атомы, стоящие в одной группе при КАЖДОМ вхождении. Атом: `varAtom(id)` | `primAtom(prim)`. */
export type Cooccurrences = Map<OccurrenceKey, ReadonlySet<Atom>>

// SECTION Library

export const analyze = (roots: ReadonlyArray<Root>): Cooccurrences => {
  const cooccurrences: Cooccurrences = new Map()

  for (const root of activeRoots(roots)) {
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
