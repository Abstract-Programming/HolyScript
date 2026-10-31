import { isUnionInlineableApplication, mapTypeGroup, TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { isPositivePolarity, Polarity } from '../../polarities.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as S from '@awerlogus/data-types/lib/set.js'
import { activeRoots, collectVars, type Root } from './roots.ts'

// MODULE App bound inlining

// SECTION Types

type Occurrence = { demand: boolean, group: TypeGroup, root: Root }

// SECTION Library

/**
 * Переменная v, которая негативно встречается ровно один раз рядом с применением конструктора (`$2 & Promise<$1>`, `unionInlinable`) (`$2 & Promise<$1>`),
 * а позитивно только членом union'а параметра колбэка (`$1 | $2`), заменяется самим промисом: `$1 | Promise<$1>` и `Promise<$1>`.
 * Это проще, чем `$2 extends $1`; общность теряется только для результата, который строго уже промиса.
 * Только для корней глубины 0: внешняя переменная не должна оказаться в более глубокой области.
 */
export const inlineAppBounds = (roots: ReadonlyArray<Root>): ReadonlyArray<Root> => {
  const negative = new Map<number, Array<Occurrence>>()
  const positive = new Map<number, Array<Occurrence>>()

  for (const root of activeRoots(roots)) {
    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity, role) => {
      const occurrences = isPositivePolarity(polarity) ? positive : negative

      // demand: позитивная группа, стоящая параметром функции (то есть спрос колбэка)
      const demand = role === 'param' && isPositivePolarity(polarity)

      for (const id of group.variables) {
        MA.add(occurrences, id, { demand, group, root })
      }
    })
  }

  const dropped = new Set<number>()
  const additions = new Map<TypeGroup, TypeGroup['applications']>()

  for (const id of Array.from(negative.keys()).sort((x, y) => x - y)) {
    const negativeOccurrences = negative.get(id)

    if (O.isNone(negativeOccurrences) || negativeOccurrences.length !== 1) {
      continue
    }

    const [only] = negativeOccurrences

    if (only.root.depth !== 0 || only.group.applications.size !== 1) {
      continue
    }

    const [[shapeKind, shapeArgs]] = only.group.applications

    if (!isUnionInlineableApplication(shapeKind)) {
      continue
    }

    const demanded = positive.get(id)

    if (O.isNone(demanded) || demanded.length === 0) {
      continue
    }

    const fits = demanded.every(({ demand, group, root }) => !additions.has(group)
      && group.variables.size + group.primitives.size >= 2
      && group.applications.size === 0
      && root.depth === 0
      && demand,
    )

    const shapeVars = new Set<number>()

    for (const shapeArg of shapeArgs) {
      collectVars(shapeArg, shapeVars)
    }

    if (!fits || shapeVars.has(id) || S.some(shapeVars, S.hasCR(dropped))) {
      continue
    }

    dropped.add(id)

    for (const { group } of demanded) {
      additions.set(group, new Map([[shapeKind, shapeArgs]]))
    }
  }

  if (dropped.size === 0) {
    return roots
  }

  const rewrite = (root: TypeGroup, polarity: Polarity) => mapTypeGroup(root, (c, mapped) => {
    const addition = additions.get(c)

    return {
      applications: addition ?? mapped.applications,
      function: mapped.function,
      primitives: c.primitives,
      variables: c.variables.difference(dropped),
    }
  }, polarity)

  return roots.map((root) => ({ ...root, typeGroup: rewrite(root.typeGroup, root.polarity) }))
}
