import { computeAbsorption, dropAbsorbed } from './absorption.ts'
import { inlineAppBounds } from './inline-app-bounds.ts'
import type { EmittedSignature } from './signatures.ts'
import { computeShapeBounds } from './shape-bounds.ts'
import type { ShapeBounds } from './shape-bounds.ts'
import type { SimplifyRound } from './simplify.ts'
import { computeOwners, rankOf } from './roots.ts'
import type { Cooccurrences } from './analyze.ts'
import type { Polarity } from '../../polarity.ts'
import { splitUnions } from './split-unions.ts'
import type { Owners, Root } from './roots.ts'
import { mergeTwins } from './merge-twins.ts'
import { computeBounds } from './bounds.ts'
import type { Type } from '../../types.ts'
import { compact } from './compaction.ts'
import { simplify } from './simplify.ts'
import type { Atom } from './atoms.ts'
import { analyze } from './analyze.ts'
import { emitRoot } from './emit.ts'

// MODULE Trace

// SECTION Types

/** Промежуточные результаты всех этапов `emitSignatures` — нужны для отладочного вывода. */
export type SignaturesTrace = {
  /** поглощённая переменная → слот union'а */
  absorbed: ReadonlyMap<number, number>
  /** границы `extends` для оставшихся переменных */
  bounds: ReadonlyMap<number, ReadonlyArray<Atom>>
  /** подстановки склейки union'ов */
  collapsed: ReadonlyMap<number, ReadonlyArray<number>>
  /** круги упрощения после склейки union'ов (пусто, если склеивать было нечего) */
  collapseRounds: ReadonlyArray<SimplifyRound>
  /** корни сразу после склейки bounds, до упрощения */
  compacted: ReadonlyArray<Root>
  /** совпадения, по которым посчитаны границы */
  finalCooccurrences: Cooccurrences
  /** корни, из которых выведены сигнатуры */
  finalRoots: ReadonlyArray<Root>
  owners: Owners
  /** круги первого упрощения */
  rounds: ReadonlyArray<SimplifyRound>
  /** формы-границы функций/промисов внешних generic'ов */
  shapes: ShapeBounds
}

// SECTION Library

export const traceSignatures = (types: ReadonlyMap<Type, { depth: number, polarity: Polarity }>) => {
  const compacted: ReadonlyArray<Root> = Array.from(types, ([type, { depth, polarity }]) => ({
    compact: compact(type, polarity),
    depth,
    polarity,
    type,
  }))

  const rounds: Array<SimplifyRound> = []
  const collapseRounds: Array<SimplifyRound> = []
  const simplified = simplify(compacted, rounds)
  const inlinedRoots = inlineAppBounds(simplified)
  const preSplit = inlinedRoots === simplified ? simplified : simplify(inlinedRoots, collapseRounds)
  const { introduced: collapsed, roots: splitRoots } = splitUnions(preSplit, computeOwners(preSplit))
  const finalRoots = splitRoots === preSplit ? preSplit : simplify(splitRoots, collapseRounds)

  const finalCooccurrences = analyze(finalRoots)
  // после выкидывания из union'а переменная может оказаться объявленной глубже слота (инстанцируется позже): тогда поглощение теряет общность
  let absorbed = computeAbsorption(finalCooccurrences, computeOwners(finalRoots), finalRoots)
  let emittedRoots: ReadonlyArray<Root> = finalRoots
  let owners = computeOwners(finalRoots)

  for (let stable = false; !stable;) {
    emittedRoots = finalRoots.map((root) => ({ ...root, compact: dropAbsorbed(root.compact, root.polarity, absorbed) }))
    owners = computeOwners(emittedRoots)

    const kept = new Map(Array.from(absorbed).filter(([id, slot]) => rankOf(owners)(id) === rankOf(owners)(slot)))

    stable = kept.size === absorbed.size
    absorbed = kept
  }

  const bounds = computeBounds(finalCooccurrences, owners, absorbed)
  const shapes = computeShapeBounds(emittedRoots, owners)
  const merged = mergeTwins(emittedRoots.map((root) => emitRoot(root, owners, bounds, shapes)), emittedRoots.map((root) => root.depth))
  const signatures = new Map<Type, EmittedSignature>(emittedRoots.map((root, i) => [root.type, merged[i]]))

  const trace: SignaturesTrace = { absorbed, bounds, collapsed, collapseRounds, compacted, finalCooccurrences, finalRoots, owners, rounds, shapes }

  return { signatures, trace }
}

export const emitSignatures = (types: ReadonlyMap<Type, { depth: number, polarity: Polarity }>): Map<Type, EmittedSignature> => traceSignatures(types).signatures
