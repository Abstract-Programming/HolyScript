import { appsOf, appTraits, collectPositiveVars, collectVars, createApps, createCompact, walkCompact } from './compact.ts'
import { flipPolarity, isPositivePolarity } from '../../polarity.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import type { Compact, Func } from './compact.ts'
import type { Polarity } from '../../polarity.ts'
import type { Owners, Root } from './roots.ts'
import { rankOf } from './roots.ts'

// MODULE Shape bounds

// SECTION Types

/**
 * Границы-формы: если в негативной группе стрелки есть generic, объявленный снаружи (в env или во внешней стрелке),
 * и рядом с ним функция/промис, то форма становится `extends`-границей этого generic'а, а в группе не повторяется.
 * Тогда `d(b)` при `b: $2 & ((p0: $1) => unknown)` не даёт `never` у вызывающего: несовместимый `$2` отвергается при инстанцировании.
 */
export type ShapeBounds = {
  bounds: ReadonlyMap<number, ReadonlyArray<Compact>>
  /** Func / тело промиса, которые уже выражены через границу и не эмитятся в группе */
  implied: ReadonlySet<object>
  /** generic'и, не попадающие в результат ни одной стрелки: вместо `extends` подставляется сама форма */
  inlined: ReadonlySet<number>
}

// SECTION Library

export const computeShapeBounds = (roots: ReadonlyArray<Root>, owners: Owners): ShapeBounds => {
  const rank = rankOf(owners)
  const bounds = new Map<number, Array<Compact>>()
  const implied = new Set<object>()

  const isInScope = (id: number, w: number) => owners.get(w) === owners.get(id) || rank(w) < rank(id) || (rank(w) === 0 && rank(id) === 0)

  const tryBound = (id: number, key: object, shape: Compact) => {
    const used = collectVars(shape, new Set())

    if (used.has(id) || !Array.from(used).every((w) => isInScope(id, w))) {
      return
    }

    bounds.set(id, [...(bounds.get(id) ?? []), shape])
    implied.add(key)
  }

  const walk = (root: Root, start: Compact, startPolarity: Polarity) => {
    walkCompact(start, startPolarity, (c, polarity) => {
      if (isPositivePolarity(polarity)) {
        return
      }

      // форма повторяется на каждом внешнем generic'е группы: иначе оставшийся без границы `$x & F` снова даёт `never` у вызывающего
      for (const id of Array.from(c.vars).toSorted((x, y) => rank(x) - rank(y) || x - y)) {
        if (owners.get(id) === root) {
          continue
        }

        if (O.isSome(c.func)) {
          tryBound(id, c.func, { ...createCompact(), func: c.func })
        }

        for (const app of appsOf(c)) {
          tryBound(id, app.args, { ...createCompact(), apps: createApps(app) })
        }
      }
    })
  }

  // собственная сигнатура корня: параметры целиком, у результата только цепочка промисов (результат-стрелку эмитит её корень)
  const walkResult = (root: Root, c: Compact, polarity: Polarity) => {
    for (const { args, kind } of appsOf(c)) {
      args.forEach((arg, index) => {
        if (appTraits[kind].variances[index] === 'covariant') {
          walkResult(root, arg, polarity)
        }
      })
    }
  }

  for (const root of roots) {
    if (root.depth === 0) {
      walk(root, root.compact, root.polarity)

      continue
    }

    const { func } = root.compact

    if (O.isSome(func)) {
      for (const param of func.params) {
        walk(root, param, flipPolarity(root.polarity))
      }

      walkResult(root, func.result, root.polarity)
    }
  }

  // generic, который не встречается позитивно ни в одной стрелке, никуда не «утекает»: сужать его незачем
  const flowsOut = new Set<number>()

  for (const root of roots) {
    if (root.depth > 0) {
      collectPositiveVars(root.compact, root.polarity, flowsOut)
    }
  }

  const inlined = new Set<number>()

  const reaches = (from: Iterable<number>, target: number, seen: Set<number>): boolean => {
    for (const id of from) {
      if (id === target) {
        return true
      }

      if (inlined.has(id) && !seen.has(id)) {
        seen.add(id)

        if ((bounds.get(id) ?? []).some((shape) => reaches(collectVars(shape, new Set()), target, seen))) {
          return true
        }
      }
    }

    return false
  }

  for (const id of Array.from(bounds.keys()).toSorted((x, y) => x - y)) {
    if (!flowsOut.has(id) && !(bounds.get(id) ?? []).some((shape) => reaches(collectVars(shape, new Set()), id, new Set()))) {
      inlined.add(id)
    }
  }

  return { bounds, implied, inlined }
}
