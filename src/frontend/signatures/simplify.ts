import { isPrimitiveSubstitution, isRemoveSubstitution, isVariableSubstitution, primitiveSubstitution, removeSubstitution, Substitution, substitutionPrimitive, variableSubstitution, variableSubstitutionId } from '../../substitutions.ts'
import { isPrimitiveAtom, isVariableAtom, primitiveAtomKind, variableAtom, variableAtomId } from '../../atoms.ts'
import { isPositivePolarity, negativePolarity, Polarity, positivePolarity } from '../../polarities.ts'
import { occurrenceId, occurrenceKey } from '../../occurrences.ts'
import { mapTypeGroup, TypeGroup } from '../../type-groups.ts'
import { activeRoots, computeOwners, rankOf, Root } from './roots.ts'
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

const decide = (cooccurrences: Cooccurrences, owners: Map<number, Root>, extruded: Map<number, Root>): Map<number, Substitution> => {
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
      // Положительная переменная, форма-граница которой выносится на более мелкий уровень (параметр колбэка внешней переменной), не равна своей нижней границе:
      // допустимо и большее значение, поэтому подстановка границы вместо неё сузила бы тип до равенства. Решает только относительная глубина:
      // уровень, куда переменная выносится, мельче уровня, где она объявлена.
      const born = owners.get(id)?.depth
      const placed = extruded.get(id)?.depth

      // Среди таких переменных одного уровня остаётся одна (наименьшая): остальные — её промежуточные границы (аргумент вызова перед параметром).
      const sibling = (atom: unknown) => isVariableAtom(atom as never) && variableAtomId(atom as never) < id
        && extruded.get(variableAtomId(atom as never))?.depth === placed && O.isNone(cooccurrences.get(occurrenceKey(variableAtomId(atom as never), negativePolarity)))
        && (owners.get(variableAtomId(atom as never))?.depth ?? -1) > (placed ?? Infinity)

      // и нижняя граница лежит мельче: граница того же уровня подставляется без потерь (параметр внутренней функции равен тому, что в неё передают)
      const shallowerBound = (atom: unknown) => isVariableAtom(atom as never) && (owners.get(variableAtomId(atom as never))?.depth ?? Infinity) < (born ?? -Infinity)

      if (O.isSome(positive) && O.isNone(negative) && born !== undefined && placed !== undefined && placed < born && Array.from(positive).some(shallowerBound) && !Array.from(positive).some(sibling)) {
        continue
      }

      // Отрицательная переменная, вынесенная на более мелкий уровень, — результат колбэка, который принимает вход этого уровня (`c: (p0: (p0: $1) => $3) => $2`):
      // `unknown` вместо неё сузил бы то, что может требовать от колбэка поставщик входа.
      if (O.isNone(positive) && O.isSome(negative) && born !== undefined && placed !== undefined && placed < born) {
        continue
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
    const substitutions = decide(cooccurrences, computeOwners(current, false), computeOwners(current))

    if (substitutions.size === 0) {
      rounds.push({ cooccurrences, roots: current, substitutions })

      return current
    }

    const passengerSubs = passengerSubstitutions(substitutions, cooccurrences, rankOf(computeOwners(current, false)))

    current = current.map((root) => ({ ...root, typeGroup: applySubstitutions(root.typeGroup, root.passenger && isPositivePolarity(root.polarity) ? passengerSubs : substitutions, root.polarity) }))

    rounds.push({ cooccurrences, roots: current, substitutions })
  }
}
