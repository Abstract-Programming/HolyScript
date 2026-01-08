import type { Root, RootConstStatement } from '../terms.ts'
import * as MS from '@awerlogus/data-types/lib/map-set.js'

// SECTION Types

export type DuplicateRootConstants = readonly [name: string, rootConsts: ReadonlySet<RootConstStatement>]

// SECTION Library

const duplicateRootConstants = (name: string, rootConsts: ReadonlySet<RootConstStatement>) => <const>[name, rootConsts]

// SECTION Methods

export const findDuplicateRootConstants = (root: Root) => {
  const namesRootConsts = new Map<string, Set<RootConstStatement>>()

  for (const statement of root.statements) {
    MS.add(namesRootConsts, statement.name, statement)
  }

  const result: Array<DuplicateRootConstants> = []

  for (const [name, rootConsts] of namesRootConsts) {
    if (rootConsts.size > 1) {
      result.push(duplicateRootConstants(name, rootConsts))
    }
  }

  return result
}
