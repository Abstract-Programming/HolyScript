import { applicationTypeGroup, functionTypeGroup, TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { flipPolarity, isPositivePolarity, Polarity } from '../../polarities.ts'
import { activeRoots, collectPositiveVars, collectVars, rankOf, Root } from './roots.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as S from '@awerlogus/data-types/lib/set.js'
import type { SlotRelays } from './split-relays.ts'

// MODULE Shape bounds

// SECTION Types

/**
 * Границы-формы: если в негативной группе стрелки есть generic, объявленный снаружи (в env или во внешней стрелке),
 * и рядом с ним функция/промис, то форма становится `extends`-границей этого generic'а, а в группе не повторяется.
 * Тогда `d(b)` при `b: $2 & ((p0: $1) => unknown)` не даёт `never` у вызывающего: несовместимый `$2` отвергается при инстанцировании.
 */
export type ShapeBounds = {
  bounds: ReadonlyMap<number, ReadonlyArray<TypeGroup>>
  /** Func / тело промиса, которые уже выражены через границу и не эмитятся в группе */
  implied: ReadonlySet<object>
  /** generic'и, не попадающие в результат ни одной стрелки: вместо `extends` подставляется сама форма */
  inlined: ReadonlySet<number>
  /** собственные реле слотов-форм, переданных в параметры разных функций */
  slotRelays: ReadonlyMap<number, SlotRelays>
}

// SECTION Library

export const computeShapeBounds = (roots: ReadonlyArray<Root>, owners: Map<number, Root>, slotRelays: ReadonlyMap<number, SlotRelays> = new Map()): ShapeBounds => {
  const rank = rankOf(owners)
  const bounds = new Map<number, Array<TypeGroup>>()
  const implied = new Set<object>()

  const isInScope = (id: number, w: number) => owners.get(w) === owners.get(id) || rank(w) < rank(id) || (rank(w) === 0 && rank(id) === 0)

  const tryBound = (id: number, key: object, shape: TypeGroup, own: boolean) => {
    const used = collectVars(shape, new Set())

    if ((own && used.size > 0) || used.has(id) || !S.every(used, (w) => isInScope(id, w))) {
      return
    }

    MA.add(bounds, id, shape)
    implied.add(key)
  }

  const walk = (root: Root, start: TypeGroup, startPolarity: Polarity) => {
    walkTypeGroup(start, startPolarity, (group, polarity) => {
      if (isPositivePolarity(polarity)) {
        return
      }

      // форма повторяется на каждом внешнем generic'е группы: иначе оставшийся без границы `$x & F` снова даёт `never` у вызывающего
      for (const id of Array.from(group.variables).toSorted((x, y) => rank(x) - rank(y) || x - y)) {
        const isOwn = owners.get(id) === root

        if (O.isSome(group.function)) {
          tryBound(id, group.function, functionTypeGroup(group.function), isOwn)
        }

        for (const [kind, args] of group.applications) {
          tryBound(id, args, applicationTypeGroup(kind, args), isOwn)
        }
      }
    })
  }

  // собственная сигнатура корня: параметры целиком, у результата только цепочка промисов (результат-стрелку эмитит её корень)
  const walkResult = (root: Root, group: TypeGroup, polarity: Polarity) => {
    for (const args of group.applications.values()) {
      for (const arg of args) {
        walkResult(root, arg, polarity)
      }
    }
  }

  for (const root of activeRoots(roots)) {
    const func = root.typeGroup.function

    if (O.isSome(func)) {
      for (const param of func.params) {
        walk(root, param, flipPolarity(root.polarity))
      }

      walkResult(root, func.result, root.polarity)
    }
  }

  // generic, который не встречается позитивно ни в одной стрелке, никуда не «утекает»: сужать его незачем
  const flowsOut = new Set<number>()

  for (const root of activeRoots(roots)) {
    if (root.depth > 0) {
      collectPositiveVars(root.typeGroup, root.polarity, flowsOut)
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

  return { bounds, implied, inlined, slotRelays }
}
