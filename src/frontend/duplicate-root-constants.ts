import * as MA from '@awerlogus/data-types/lib/map-array.js'
import type { Root, RootConstStatement } from '../terms.ts'

// SECTION Types

export type DuplicateRootConstants = readonly [name: string, rootConsts: ReadonlyArray<RootConstStatement>]

// SECTION Library

const duplicateRootConstants = (name: string, rootConsts: ReadonlyArray<RootConstStatement>) => <const>[name, rootConsts]

// SECTION Methods

export const findDuplicateRootConstants = (root: Root) => {
  const namesRootConsts = new Map<string, Array<RootConstStatement>>()

  for (const statement of root.statements) {
    MA.add(namesRootConsts, statement.name, statement)
  }

  const result: Array<DuplicateRootConstants> = []

  for (const [name, rootConsts] of namesRootConsts) {
    if (rootConsts.length > 1) {
      result.push(duplicateRootConstants(name, rootConsts))
    }
  }

  return result
}
