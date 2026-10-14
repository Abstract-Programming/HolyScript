import { occurrenceKey, primAtom, varAtom } from './atoms.ts'
import { walkCompact } from './compact.ts'
import type { Atom } from './atoms.ts'
import type { Root } from './roots.ts'

// MODULE Analyze

// SECTION Types

/** (id, pol) → атомы, стоящие в одной группе при КАЖДОМ вхождении. Атом: `varAtom(id)` | `primAtom(prim)`. */
export type Cooccurrences = Map<string, Set<Atom>>

// SECTION Library

export const analyze = (roots: ReadonlyArray<Root>): Cooccurrences => {
  const cooccurrences: Cooccurrences = new Map()

  for (const root of roots) {
    walkCompact(root.compact, root.polarity, (c, polarity) => {
      const atoms: Array<Atom> = [
        ...Array.from(c.vars, varAtom),
        ...Array.from(c.prims, primAtom),
      ]

      for (const v of c.vars) {
        const k = occurrenceKey(v, polarity)
        const prev = cooccurrences.get(k)

        cooccurrences.set(k, prev ? new Set(atoms.filter((a) => prev.has(a))) : new Set(atoms))
      }
    })
  }

  return cooccurrences
}
