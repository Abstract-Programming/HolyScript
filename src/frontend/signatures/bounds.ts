import { Atom, isVariableAtom, variableAtom, variableAtomId } from '../../atoms.ts'
import { occurrenceId, occurrenceKey } from '../../occurrences.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { negativePolarity } from '../../polarities.ts'
import type { Cooccurrences } from './analyze.ts'
import { rankOf, Root } from './roots.ts'

// MODULE Bounds

// SECTION Library

export const computeBounds = (cooccurrences: Cooccurrences, owners: Map<number, Root>, absorbed: ReadonlyMap<number, number> = new Map(), extended: ReadonlyMap<number, ReadonlyArray<number>> = new Map(), independent: ReadonlySet<number> = new Set(), inlined: ReadonlySet<number> = new Set()): Map<number, ReadonlyArray<Atom>> => {
  const ids = Array.from(new Set(Array.from(cooccurrences.keys(), occurrenceId)))
  const bounds = new Map<number, ReadonlyArray<Atom>>()

  const rank = rankOf(owners)

  for (const id of ids) {
    const negative = cooccurrences.get(occurrenceKey(id, negativePolarity))

    if (O.isNone(negative)) {
      continue
    }

    // слот приёмника не ограничивается внешним generic'ом: пересечение с ним остаётся в самом источнике (`c: $1 & NoInfer<$2 & $3>`)
    const atoms = Array.from(negative).filter((atom) => {
      if (!isVariableAtom(atom)) {
        return true
      }

      const w = variableAtomId(atom)

      if (w === id) {
        return false
      }

      // extends возможен только на generic, объявленный строго выше; generic'и одного ранга (в том числе одного корня)
      // выводятся одновременно и независимы, их пересечение остаётся пересечением
      // заменённый формой generic объявить нельзя, он остаётся границей даже у слота
      return (!independent.has(id) || inlined.has(w)) && rank(w) < rank(id)
    })

    const slot = absorbed.get(id)
    const slots = [...(O.isSome(slot) && !atoms.includes(variableAtom(slot)) ? [variableAtom(slot)] : []), ...(extended.get(id) ?? []).map(variableAtom).filter((atom) => !atoms.includes(atom))]
    const all = [...atoms, ...slots]

    if (all.length > 0) {
      bounds.set(id, all)
    }
  }

  // транзитивная редукция: `$a extends $b & $c`, если `$b extends $c`, достаточно `$a extends $b`
  const reach = (atom: Atom, seen: Set<Atom> = new Set()): Set<Atom> => {
    for (const next of isVariableAtom(atom) ? bounds.get(variableAtomId(atom)) ?? [] : []) {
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
