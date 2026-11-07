import { flipPolarity, isPositivePolarity, Polarity, positivePolarity } from '../../polarities.ts'
import { mapTypeGroup, TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import type { Type } from '../../types.ts'
import assert from 'node:assert'

// MODULE Roots

// SECTION Types

export type Root = {
  depth: number
  /** Пассажир (тип `let`): преобразуется вместе со всеми, но не участвует в анализе вхождений и не владеет generic'ами. */
  passenger: boolean
  polarity: Polarity
  type: Type
  typeGroup: TypeGroup
}

// SECTION Library

export const activeRoots = (roots: ReadonlyArray<Root>): ReadonlyArray<Root> => roots.filter((root) => !root.passenger)

/**
 * Общая часть проходов, меняющих переменные: у каждой группы множество переменных заменяется результатом `variablesOf`.
 * `key` — группа, по которой проход хранит решения (для групп внутри вызовов это соответствующая группа объединённой функции).
 */
export const rewriteVariables = (roots: ReadonlyArray<Root>, variablesOf: (group: TypeGroup, key: TypeGroup, polarity: Polarity) => ReadonlySet<number>): ReadonlyArray<Root> => roots.map((root) => ({
  ...root,
  typeGroup: mapTypeGroup(root.typeGroup, (group, mapped, polarity, key) => ({ ...mapped, primitives: group.primitives, variables: variablesOf(group, key, polarity) }), root.polarity),
}))

export const collectVars = (group: TypeGroup, into = new Set<number>()): Set<number> => {
  walkTypeGroup(group, positivePolarity, (inner) => {
    for (const id of inner.variables) {
      into.add(id)
    }
  })

  return into
}

export const collectPositiveVars = (group: TypeGroup, startPolarity: Polarity, into = new Set<number>()): Set<number> => {
  walkTypeGroup(group, startPolarity, (inner, polarity) => {
    if (isPositivePolarity(polarity)) {
      for (const id of inner.variables) {
        into.add(id)
      }
    }
  })

  return into
}

export const collectResultVars = (group: TypeGroup, into = new Set<number>()): Set<number> => {
  for (const variable of group.variables) {
    into.add(variable)
  }

  // результат стрелки вместе с ковариантными аргументами конструкторов (`Promise<$1>`)
  for (const args of group.applications.values()) {
    for (const arg of args) {
      collectResultVars(arg, into)
    }
  }

  return into
}

export const collectOwnVars = (group: TypeGroup, into = new Set<number>()): Set<number> => {
  for (const variable of group.variables) {
    into.add(variable)
  }

  if (O.isSome(group.function)) {
    for (const param of group.function.params) {
      collectVars(param, into)
    }

    collectResultVars(group.function.result, into)
  }

  return into
}

/**
 * Переменные, которые стоят позитивно в собственной сигнатуре стрелки-владельца (в параметрах колбэков, которые принимает стрелка).
 * Только по таким позициям TS выводит переменную контравариантно и собирает union из аргументов.
 */
export const collectOwnPositiveVars = ({ polarity, typeGroup }: Root): Set<number> => {
  const found = new Set<number>()

  if (O.isSome(typeGroup.function)) {
    for (const param of typeGroup.function.params) {
      collectPositiveVars(param, flipPolarity(polarity), found)
    }

    // результат-стрелку эмитит собственный корень
    if (isPositivePolarity(polarity) && O.isSome(typeGroup.function.result.function)) {
      for (const id of typeGroup.function.result.variables) {
        found.add(id)
      }
    }
  }

  return found
}

/** Где переменная родилась: корень наименьшей глубины, в чьей собственной сигнатуре она стоит. */
export const computeBornOwners = (roots: ReadonlyArray<Root>): Map<number, Root> => {
  const owners = new Map<number, Root>()

  for (const root of activeRoots(roots)) {
    for (const id of collectOwnVars(root.typeGroup)) {
      const current = owners.get(id)

      if (O.isNone(current) || root.depth < current.depth) {
        owners.set(id, root)
      }
    }
  }

  return owners
}

/**
 * Где generic переменной объявляется: там, где она родилась, кроме переменных внутри формы-границы. Форма внешней переменной
 * (функция в одной группе с переменной более мелкого владельца) встраивается в тип входа этого владельца целиком, поэтому её переменные объявляются там же.
 * Встраивание невозможно, если внешняя переменная утекает в позитивные места стрелок (форма остаётся пересечением во внутренней стрелке)
 * или в форме есть настоящий внутренний параметр (переменная с обеими полярностями, её generic объявляет внутренняя стрелка).
 */
export const computeOwners = (roots: ReadonlyArray<Root>): Map<number, Root> => {
  const owners = computeBornOwners(roots)
  const flowsOut = new Set<number>()
  const hasNegative = new Set<number>()
  const hasPositive = new Set<number>()

  for (const root of activeRoots(roots)) {
    if (root.depth > 0) {
      collectPositiveVars(root.typeGroup, root.polarity, flowsOut)
    }

    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      for (const id of group.variables) {
        (isPositivePolarity(polarity) ? hasPositive : hasNegative).add(id)
      }
    })
  }

  for (let changed = true; changed;) {
    changed = false

    for (const root of activeRoots(roots)) {
      walkTypeGroup(root.typeGroup, root.polarity, (group) => {
        if (O.isNone(group.function)) {
          return
        }

        const [outer] = Array.from(group.variables).filter((id) => !flowsOut.has(id)).flatMap((id) => owners.get(id) ?? []).filter((owner) => owner.depth < root.depth).toSorted((x, y) => x.depth - y.depth)

        if (outer === undefined) {
          return
        }

        const inside = new Set<number>()

        for (const param of group.function.params) {
          collectVars(param, inside)
        }

        collectVars(group.function.result, inside)

        if (Array.from(inside).some((id) => hasNegative.has(id) && hasPositive.has(id) && (owners.get(id)?.depth ?? -1) > outer.depth)) {
          return
        }

        for (const id of inside) {
          const current = owners.get(id)

          if (current !== undefined && current.depth > outer.depth) {
            owners.set(id, outer)
            changed = true
          }
        }
      })
    }
  }

  return owners
}

/**
 * Переменные, разделяемые уровнями: форма-граница, в которой они стоят, встраивается в тип входа более мелкого владельца, поэтому их generic объявляется
 * на мелком уровне, хотя родились они глубже (параметр колбэка, результат колбэка). Такая переменная — точка инстанцирования, а не промежуточная:
 * polar removal (подстановка границ вместо переменной) к ней неприменим, иначе параметр колбэка склеивается с тем, что в него течёт,
 * и поставщик входа теряет право выбирать его независимо.
 */
export const computeSharedVars = (roots: ReadonlyArray<Root>): Set<number> => {
  const born = computeBornOwners(roots)
  const declared = computeOwners(roots)

  return new Set(Array.from(declared.keys()).filter((id) => (declared.get(id)?.depth ?? 0) < (born.get(id)?.depth ?? 0)))
}

export const rankOf = (owners: Map<number, Root>) => (id: number): number => {
  const result = owners.get(id)?.depth //?? -1

  assert(O.isSome(result))

  return result
}
