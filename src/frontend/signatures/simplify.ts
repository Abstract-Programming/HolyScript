import { isPrimitiveSubstitution, isRemoveSubstitution, isVariableSubstitution, primitiveSubstitution, removeSubstitution, Substitution, substitutionPrimitive, variableSubstitution, variableSubstitutionId } from '../../substitutions.ts'
import { isPrimitiveAtom, isVariableAtom, primitiveAtomKind, variableAtom, variableAtomId } from '../../atoms.ts'
import { isPositivePolarity, negativePolarity, Polarity, positivePolarity } from '../../polarities.ts'
import { occurrenceId, occurrenceKey } from '../../occurrences.ts'
import { mapTypeGroup, TypeGroup } from '../../type-groups.ts'
import { activeRoots, collectVars, computeBornOwners, computeSharedVars, rankOf, Root } from './roots.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { analyze, Cooccurrences } from './analyze.ts'
import { isTypeVar, PrimitiveType } from '../../types.ts'

// MODULE Simplify

// SECTION Types

/** Один круг упрощения: анализ совпадений → подстановки → корни после подстановок (у последнего круга подстановок нет). */
export type SimplifyRound = {
  cooccurrences: Cooccurrences
  roots: ReadonlyArray<Root>
  substitutions: ReadonlyMap<number, Substitution>
}

// SECTION Library

const decide = (cooccurrences: Cooccurrences, owners: Map<number, Root>, shared: ReadonlySet<number>, joins: ReadonlySet<number>, sourcedJoins: ReadonlySet<number>): Map<number, Substitution> => {
  const rank = rankOf(owners)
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
      // Разделяемая уровнями переменная (см. computeSharedVars) остаётся: положительная — как параметр колбэка (допустимо и большее значение, чем течёт в неё),
      // отрицательная — как результат колбэка (поставщик входа сам решает, что колбэк должен вернуть). Из цепочки положительных промежуточных переменных
      // (аргумент вызова перед параметром) остаётся наименьшая.
      // Более глубокий вход соединения `let` (b ≤ тип c) остаётся своей переменной с границей: `b: $2 extends $1 & F`, а не повтором `$1`
      if (O.isNone(positive) && O.isSome(negative) && Array.from(negative).some((atom) => isVariableAtom(atom) && variableAtomId(atom) !== id && joins.has(variableAtomId(atom)))) {
        continue
      }

      if (sourcedJoins.has(id) && O.isNone(positive)) {
        continue
      }

      if (shared.has(id)) {
        const intermediate = O.isSome(positive) && O.isNone(negative) && Array.from(positive).some((atom) => isVariableAtom(atom)
          && variableAtomId(atom) < id && shared.has(variableAtomId(atom)) && O.isNone(cooccurrences.get(occurrenceKey(variableAtomId(atom), negativePolarity))))

        if (!intermediate) {
          continue
        }
      }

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
      // источник нельзя заменить его же соединением (`let`): соединение само равно объединению источников, а не наоборот
      .filter((id0) => id0 !== id && !substitutions.has(id0) && rank(id0) <= rank(id) && (joins.has(id) || !joins.has(id0)))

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

/**
 * Переменная, убранная из-за одной (негативной) полярности, равна пересечению группы, где стоит. Пассажиру (позитивное вхождение) подходит любой член
 * этой группы: значение ≤ переменной ≤ члену. Берём внешнего по рангу. Если члена нет, переменная остаётся без владельца и эмитится как `unknown`.
 */
const passengerSubstitutions = (substitutions: ReadonlyMap<number, Substitution>, cooccurrences: Cooccurrences, rank: (id: number) => number): ReadonlyMap<number, Substitution> => {
  const result = new Map<number, Substitution>()

  for (const [id, substitution] of substitutions) {
    if (!isRemoveSubstitution(substitution)) {
      result.set(id, substitution)

      continue
    }

    const positive = cooccurrences.get(occurrenceKey(id, positivePolarity))
    const negative = cooccurrences.get(occurrenceKey(id, negativePolarity))

    // односторонне позитивная переменная — сама только объединение своих границ, которые уже в группе: выбрасывается как в сигнатурах
    if (O.isNone(negative)) {
      result.set(id, substitution)

      continue
    }

    if (O.isSome(positive)) {
      continue
    }

    const [target] = Array.from(negative).filter(isVariableAtom).map(variableAtomId)
      .filter((other) => other !== id && !isRemoveSubstitution(substitutions.get(other) ?? variableSubstitution(other)))
      .toSorted((x, y) => rank(x) - rank(y) || x - y)

    if (O.isSome(target)) {
      result.set(id, variableSubstitution(target))
    }
  }

  return result
}

/** Повторять, пока что-то упрощается: подстановка открывает новые совпадения. Каждый круг убирает ≥1 переменную. */
export const simplify = (roots: ReadonlyArray<Root>, rounds: Array<SimplifyRound> = []): ReadonlyArray<Root> => {
  let current = roots

  for (; ;) {
    const cooccurrences = analyze(current)
    const joins = new Set(current.flatMap((root) => isTypeVar(root.type) && root.type.join ? [root.type.id] : []))
    // соединение с источниками в отрицательной группе нельзя убирать как однополярное: это требование «не шире объединения источников»
    const activeVars = new Set(activeRoots(current).flatMap((root) => Array.from(collectVars(root.typeGroup))))
    const sourcedJoins = new Set(current.flatMap((root) => root.passenger && isPositivePolarity(root.polarity) && isTypeVar(root.type) && Array.from(collectVars(root.typeGroup)).some((id) => activeVars.has(id)) ? [root.type.id] : []))
    const substitutions = decide(cooccurrences, computeBornOwners(current), computeSharedVars(current), joins, sourcedJoins)

    if (substitutions.size === 0) {
      rounds.push({ cooccurrences, roots: current, substitutions })

      return current
    }

    const passengerSubs = passengerSubstitutions(substitutions, cooccurrences, rankOf(computeBornOwners(current)))

    current = current.map((root) => ({ ...root, typeGroup: applySubstitutions(root.typeGroup, root.passenger && isPositivePolarity(root.polarity) ? passengerSubs : substitutions, root.polarity) }))

    rounds.push({ cooccurrences, roots: current, substitutions })
  }
}
