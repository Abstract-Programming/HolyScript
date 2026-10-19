import { isPrimitiveSubstitution, isVariableSubstitution, primitiveSubstitution, removeSubstitution, Substitution, substitutionPrimitive, variableSubstitution, variableSubstitutionId } from '../../substitutions.ts'
import { isPrimitiveAtom, isVariableAtom, primitiveAtomKind, variableAtom, variableAtomId } from '../../atoms.ts'
import { negativePolarity, Polarity, positivePolarity } from '../../polarities.ts'
import { occurrenceId, occurrenceKey } from '../../occurrences.ts'
import { mapTypeGroup, TypeGroup } from '../../type-groups.ts'
import { computeOwners, rankOf, Root } from './roots.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { analyze, Cooccurrences } from './analyze.ts'
import { PrimitiveType } from '../../types.ts'

// MODULE Simplify

// SECTION Types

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
      substitutions.set(id, removeSubstitution)

      continue
    }

    const bipolar = Array.from(positive.intersection(negative))

    // 2. «сэндвич»: один и тот же примитив рядом и в +, и в −  →  сам примитив
    const prim = bipolar.find(isPrimitiveAtom)

    if (O.isSome(prim)) {
      substitutions.set(id, primitiveSubstitution(primitiveAtomKind(prim)))

      continue
    }

    // 3. id всегда рядом с id0 и в +, и в −: нижние границы id и так ограничены id0, поэтому id можно заменить на id0.
    // Взаимные пары (id0 тоже всегда рядом с id) предпочитаем: это неразличимые переменные.
    const candidates = bipolar.filter(isVariableAtom).map(variableAtomId)
      .filter((id0) => id0 !== id && !substitutions.has(id0) && rank(id0) <= rank(id))

    const mutual = (id0: number) => {
      const id0Positive = cooccurrences.get(occurrenceKey(id0, positivePolarity))
      const id0Negative = cooccurrences.get(occurrenceKey(id0, negativePolarity))
      const back = variableAtom(id)

      return (O.isNone(id0Positive) || id0Positive.has(back)) && (O.isNone(id0Negative) || id0Negative.has(back))
    }

    const [target] = candidates.toSorted((x, y) => Number(mutual(y)) - Number(mutual(x)) || rank(x) - rank(y) || x - y)

    if (O.isSome(target)) {
      substitutions.set(id, variableSubstitution(target))
    }
  }

  return substitutions
}

const resolve = (id: number, substitutions: ReadonlyMap<number, Substitution>): Substitution => {
  const substitution = substitutions.get(id)

  if (O.isNone(substitution)) {
    return variableSubstitution(id)
  }

  if (!isVariableSubstitution(substitution)) {
    return substitution
  }

  return resolve(variableSubstitutionId(substitution), substitutions)
}

const applySubstitutions = (toGroup: TypeGroup, substitutions: ReadonlyMap<number, Substitution>, polarity: Polarity): TypeGroup => mapTypeGroup(toGroup, (group, mapped) => {
  const primitives = new Set<PrimitiveType['kind']>(group.primitives)
  const variables = new Set<number>()

  for (const variable of group.variables) {
    const substitution = resolve(variable, substitutions)

    if (isVariableSubstitution(substitution)) {
      variables.add(variableSubstitutionId(substitution))
    }

    if (isPrimitiveSubstitution(substitution)) {
      primitives.add(substitutionPrimitive(substitution))
    }
  }

  return { ...mapped, primitives, variables }
}, polarity)

const applyRootSubstitutions = (root: Root, substitutions: ReadonlyMap<number, Substitution>) =>
  ({ ...root, typeGroup: applySubstitutions(root.typeGroup, substitutions, root.polarity) })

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

    current = current.map((root) => applyRootSubstitutions(root, substitutions))

    rounds.push({ cooccurrences, roots: current, substitutions })
  }
}
