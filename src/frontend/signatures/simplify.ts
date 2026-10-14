import { atomId, atomPrim, isVarAtom, occurrenceId, occurrenceKey, varAtom } from './atoms.ts'
import { negativePolarity, positivePolarity } from '../../polarity.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { computeOwners, rankOf } from './roots.ts'
import type { Compact, Prim } from './compact.ts'
import type { Cooccurrences } from './analyze.ts'
import { compact } from './compaction.ts'
import { mapCompact } from './compact.ts'
import type { Root } from './roots.ts'
import { analyze } from './analyze.ts'

// MODULE Simplify

// SECTION Types

export type Substitution =
  | { id: number, kind: 'var' }
  | { kind: 'prim', prim: Prim }
  // → ⊥ в ⊔ / ⊤ в ⊓, т.е. просто выкинуть из группы
  | { kind: 'remove' }

/** Один круг упрощения: анализ совпадений → подстановки → корни после подстановок (у последнего круга подстановок нет). */
export type SimplifyRound = {
  cooccurrences: Cooccurrences
  roots: ReadonlyArray<Root>
  substitutions: ReadonlyMap<number, Substitution>
}

// SECTION Library

const decide = (cooccurrences: Cooccurrences, rank: (id: number) => number): Map<number, Substitution> => {
  const substitutions = new Map<number, Substitution>()
  const ids = Array.from(new Set(Array.from(cooccurrences.keys(), occurrenceId))).sort((a, b) => a - b)

  for (const id of ids) {
    if (substitutions.has(id)) {
      continue
    }

    const positive = cooccurrences.get(occurrenceKey(id, positivePolarity))
    const negative = cooccurrences.get(occurrenceKey(id, negativePolarity))

    // 1. polar variable removal: встречается только в одной полярности
    if (O.isNone(positive) || O.isNone(negative)) {
      substitutions.set(id, { kind: 'remove' })

      continue
    }

    // 2. «сэндвич»: один и тот же примитив рядом и в +, и в −  →  сам примитив
    const prim = Array.from(positive).find((a) => !isVarAtom(a) && negative.has(a))

    if (O.isSome(prim) && !isVarAtom(prim)) {
      substitutions.set(id, { kind: 'prim', prim: atomPrim(prim) })

      continue
    }

    // 3. v всегда рядом с w и в +, и в −: нижние границы v и так ограничены w, поэтому v можно заменить на w.
    // Взаимные пары (w тоже всегда рядом с v) предпочитаем: это неразличимые переменные.
    const candidates = Array.from(positive)
      .flatMap((atom) => isVarAtom(atom) && negative.has(atom) ? [atomId(atom)] : [])
      .filter((w) => w !== id && !substitutions.has(w) && rank(w) <= rank(id))

    const mutual = (w: number) => {
      const wPositive = cooccurrences.get(occurrenceKey(w, positivePolarity))
      const wNegative = cooccurrences.get(occurrenceKey(w, negativePolarity))
      const back = varAtom(id)

      return (O.isNone(wPositive) || wPositive.has(back)) && (O.isNone(wNegative) || wNegative.has(back))
    }

    const [target] = candidates.toSorted((x, y) => Number(mutual(y)) - Number(mutual(x)) || rank(x) - rank(y) || x - y)

    if (O.isSome(target)) {
      substitutions.set(id, { id: target, kind: 'var' })
    }
  }

  return substitutions
}

const resolve = (id: number, substitutions: ReadonlyMap<number, Substitution>): Substitution => {
  const s = substitutions.get(id)

  if (O.isNone(s)) {
    return { id, kind: 'var' }
  }

  return s.kind === 'var' ? resolve(s.id, substitutions) : s
}

const applySubstitutions = (root: Compact, substitutions: ReadonlyMap<number, Substitution>): Compact => mapCompact(root, (c, mapped) => {
  const vars = new Set<number>()
  const prims = new Set<Prim>(c.prims)

  for (const oneOfVars of c.vars) {
    const s = resolve(oneOfVars, substitutions)

    if (s.kind === 'var') {
      vars.add(s.id)
    }

    if (s.kind === 'prim') {
      prims.add(s.prim)
    }
  }

  return { ...mapped, prims, vars }
})

/** Повторять, пока что-то упрощается: подстановка открывает новые совпадения. Каждый круг убирает ≥1 переменную. */
export const simplify = (roots: ReadonlyArray<Root>, rounds: Array<SimplifyRound> = []): ReadonlyArray<Root> => {
  let current = roots

  for (; ;) {
    const cooccurrences = analyze(current)
    const substitutions = decide(cooccurrences, rankOf(computeOwners(current)))

    if (substitutions.size === 0) {
      rounds.push({ cooccurrences, roots: current, substitutions })

      return current
    }

    current = current.map((root) => ({ ...root, compact: applySubstitutions(root.compact, substitutions) }))

    rounds.push({ cooccurrences, roots: current, substitutions })
  }
}
