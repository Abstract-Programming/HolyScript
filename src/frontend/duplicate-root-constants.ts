import * as MA from '@awerlogus/data-types/lib/map-array.js'
import type { Root, RootConstStatement } from '../terms.ts'
import * as I from '@awerlogus/data-types/lib/iterable.js'

// SECTION Methods

export const findDuplicateRootConstants = (root: Root) => {
  const namesRootConsts = new Map<string, Array<RootConstStatement>>()

  for (const statement of root.statements) {
    MA.add(namesRootConsts, statement.name, statement)
  }

  return Array.from(I.filter(namesRootConsts.values(), (rootConsts) => rootConsts.length > 1))
}
