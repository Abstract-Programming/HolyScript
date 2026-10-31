import { flipPolarity, isPositivePolarity, Polarity, positivePolarity } from '../../polarities.ts'
import { TypeGroup, walkTypeGroup } from '../../type-groups.ts'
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
export const collectOwnPositiveVars = ({ depth, polarity, typeGroup }: Root): Set<number> => {
  const found = new Set<number>()

  if (depth === 0) {
    collectPositiveVars(typeGroup, polarity, found)

    return found
  }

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

export const computeOwners = (roots: ReadonlyArray<Root>): Map<number, Root> => {
  const owners = new Map<number, Root>()

  for (const root of activeRoots(roots)) {
    // Корни глубины 0 — глобалы окружения. Вложенных стрелок-корней у них нет, поэтому их сигнатура — весь тип целиком.
    const ownVars = root.depth === 0
      ? collectVars(root.typeGroup)
      : collectOwnVars(root.typeGroup)

    for (const id of ownVars) {
      const current = owners.get(id)

      if (O.isNone(current) || root.depth < current.depth) {
        owners.set(id, root)
      }
    }
  }

  return owners
}

export const rankOf = (owners: Map<number, Root>) => (id: number): number => {
  const result = owners.get(id)?.depth //?? -1

  assert(O.isSome(result))

  return result
}
