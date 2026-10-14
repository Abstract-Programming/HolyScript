import { atomId, isVarAtom, occurrenceId, occurrenceKey, varAtom } from './atoms.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { negativePolarity } from '../../polarity.ts'
import type { Cooccurrences } from './analyze.ts'
import type { Owners } from './roots.ts'
import type { Atom } from './atoms.ts'
import { rankOf } from './roots.ts'

// MODULE Bounds

// SECTION Library

export const computeBounds = (cooccurrences: Cooccurrences, owners: Owners, absorbed: ReadonlyMap<number, number> = new Map()): Map<number, ReadonlyArray<Atom>> => {
  const bounds = new Map<number, ReadonlyArray<Atom>>()
  const ids = Array.from(new Set(Array.from(cooccurrences.keys(), occurrenceId)))

  for (const id of ids) {
    const negative = cooccurrences.get(occurrenceKey(id, negativePolarity))

    if (O.isNone(negative)) {
      continue
    }

    const atoms = Array.from(negative).filter((atom) => {
      if (!isVarAtom(atom)) {
        return true
      }

      const w = atomId(atom)

      if (w === id) {
        return false
      }

      // extends возможен только на generic, объявленный строго выше; generic'и одного ранга (в том числе одного корня)
      // выводятся одновременно и независимы, их пересечение остаётся пересечением
      return rankOf(owners)(w) < rankOf(owners)(id)
    })

    const slot = absorbed.get(id)
    const all = O.isSome(slot) && !atoms.includes(varAtom(slot)) ? [...atoms, varAtom(slot)] : atoms

    if (all.length > 0) {
      bounds.set(id, all)
    }
  }

  // транзитивная редукция: `$a extends $b & $c`, если `$b extends $c`, достаточно `$a extends $b`
  const reach = (atom: Atom, seen: Set<Atom> = new Set()): Set<Atom> => {
    for (const next of isVarAtom(atom) ? bounds.get(atomId(atom)) ?? [] : []) {
      if (!seen.has(next)) {
        seen.add(next)
        reach(next, seen)
      }
    }

    return seen
  }

  const reduced = new Map<number, ReadonlyArray<Atom>>()

  for (const [id, atoms] of bounds) {
    reduced.set(id, atoms.filter((atom) => !atoms.some((other) => other !== atom && reach(other).has(atom))))
  }

  return reduced
}
