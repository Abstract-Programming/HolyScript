import { appsOf, appTraits, cloneCompact, collectVars, createApps, mapCompact, walkCompact } from './compact.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isPositivePolarity } from '../../polarity.ts'
import type { App, Compact } from './compact.ts'
import { compact } from './compaction.ts'
import type { Root } from './roots.ts'

// MODULE App bound inlining

// SECTION Library

/**
 * Переменная v, которая негативно встречается ровно один раз рядом с применением конструктора (`$2 & Promise<$1>`, `unionInlinable`) (`$2 & Promise<$1>`),
 * а позитивно только членом union'а параметра колбэка (`$1 | $2`), заменяется самим промисом: `$1 | Promise<$1>` и `Promise<$1>`.
 * Это проще, чем `$2 extends $1`; общность теряется только для результата, который строго уже промиса.
 * Только для корней глубины 0: внешняя переменная не должна оказаться в более глубокой области.
 */
export const inlineAppBounds = (roots: ReadonlyArray<Root>): ReadonlyArray<Root> => {
  type Occurrence = { demand: boolean, group: Compact, root: Root }

  const negative = new Map<number, Array<Occurrence>>()
  const positive = new Map<number, Array<Occurrence>>()

  for (const root of roots) {
    walkCompact(root.compact, root.polarity, (group, polarity, role) => {
      const occurrences = isPositivePolarity(polarity) ? positive : negative

      // demand: позитивная группа, стоящая параметром функции (то есть спрос колбэка)
      const demand = role === 'param' && isPositivePolarity(polarity)

      for (const id of group.vars) {
        occurrences.set(id, [...(occurrences.get(id) ?? []), { demand, group, root }])
      }
    })
  }

  const dropped = new Set<number>()
  const additions = new Map<Compact, App>()

  for (const id of Array.from(negative.keys()).toSorted((x, y) => x - y)) {
    const [only, ...rest] = negative.get(id) ?? []
    const demanded = positive.get(id) ?? []

    const [shape, ...otherShapes] = O.isSome(only) ? appsOf(only.group) : []

    if (O.isNone(only) || rest.length > 0 || O.isNone(shape) || otherShapes.length > 0 || !appTraits[shape.kind].unionInlinable || only.root.depth !== 0 || demanded.length === 0) {
      continue
    }

    const fits = demanded.every(({ demand, group, root }) => demand && root.depth === 0 && group.vars.size + group.prims.size >= 2 && group.apps.size === 0 && !additions.has(group))

    const shapeVars = new Set(shape.args.flatMap((arg) => Array.from(collectVars(arg, new Set()))))

    if (!fits || shapeVars.has(id) || Array.from(shapeVars).some((w) => dropped.has(w))) {
      continue
    }

    dropped.add(id)

    for (const { group } of demanded) {
      additions.set(group, shape)
    }
  }

  if (dropped.size === 0) {
    return roots
  }

  const rewrite = (root: Compact) => mapCompact(root, (c, mapped) => {
    const addition = additions.get(c)

    return {
      apps: O.isSome(addition) ? createApps({ args: addition.args.map(cloneCompact), kind: addition.kind }) : mapped.apps,
      func: mapped.func,
      prims: c.prims,
      vars: new Set(Array.from(c.vars).filter((id) => !dropped.has(id))),
    }
  })

  return roots.map((root) => ({ ...root, compact: rewrite(root.compact) }))
}
