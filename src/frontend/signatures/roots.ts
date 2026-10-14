import { collectPositiveVars, collectResultVars, collectVars } from './compact.ts'
import { flipPolarity, isPositivePolarity } from '../../polarity.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import type { Polarity } from '../../polarity.ts'
import type { Compact } from './compact.ts'
import type { Type } from '../../types.ts'
import { compact } from './compaction.ts'

// MODULE Roots

// SECTION Types

export type Root = {
  compact: Compact
  /** глубина арроу-терма из вашей Map; у глобалов 0 */
  depth: number
  polarity: Polarity
  type: Type
}

/** id переменной → корень (стрелка), который объявляет для неё generic */
export type Owners = ReadonlyMap<number, Root>

// SECTION Library

const collectOwnVars = (root: Compact): Set<number> => {
  const own = new Set<number>(root.vars)

  if (O.isSome(root.func)) {
    for (const param of root.func.params) {
      collectVars(param, own)
    }

    collectResultVars(root.func.result, own)
  }

  return own
}

/**
 * Переменные, которые стоят позитивно в собственной сигнатуре стрелки-владельца (в параметрах колбэков, которые принимает стрелка).
 * Только по таким позициям TS выводит переменную контравариантно и собирает union из аргументов.
 */
export const collectOwnPositiveVars = (root: Root): Set<number> => {
  const found = new Set<number>()

  if (root.depth === 0) {
    collectPositiveVars(root.compact, root.polarity, found)
  } else if (O.isSome(root.compact.func)) {
    root.compact.func.params.forEach((param) => collectPositiveVars(param, flipPolarity(root.polarity), found))

    // результат-стрелку эмитит собственный корень
    if (isPositivePolarity(root.polarity)) {
      root.compact.func.result.vars.forEach((id) => found.add(id))
    }
  }

  return found
}

export const computeOwners = (roots: ReadonlyArray<Root>): Owners => {
  const owners = new Map<number, Root>()

  for (const root of roots) {
    // Корни глубины 0 — глобалы окружения. Вложенных стрелок-корней у них нет, поэтому их сигнатура — весь тип целиком.
    const ownVars = root.depth === 0 ? collectVars(root.compact, new Set()) : collectOwnVars(root.compact)

    for (const id of ownVars) {
      const current = owners.get(id)

      if (O.isNone(current) || root.depth < current.depth) {
        owners.set(id, root)
      }
    }
  }

  return owners
}

export const rankOf = (owners: Owners) => (id: number): number => owners.get(id)?.depth ?? -1
