import { applicationTypeGroup, functionTypeGroup, FunctionPart, TypeGroup, variableTypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { flipPolarity, isPositivePolarity, Polarity } from '../../polarities.ts'
import { activeRoots, collectPositiveVars, collectVars, rankOf, Root } from './roots.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as S from '@awerlogus/data-types/lib/set.js'
import { hasRole, type SlotPlan } from './slot-plan.ts'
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
  /**
   * Слоты-связки (приёмники источника с формой, построенной только из внешних переменных): приёмник получает не форму источника, а свой экземпляр её структуры со свежими переменными,
   * а источник удовлетворяет всем экземплярам и своей формой — пересечением сигнатур (`c: ((p0: $1) => $2) & ((p0: $6) => $7) & …`).
   */
  decoupled: ReadonlyMap<number, TypeGroup>
  /** свежая переменная экземпляра формы → слот-связка, чей это экземпляр (объявляет её корень слота) */
  freshOwners: ReadonlyMap<number, number>
  /** собственные реле слотов-форм, переданных в параметры разных функций */
  slotRelays: ReadonlyMap<number, SlotRelays>
}

// SECTION Library

export const computeShapeBounds = (roots: ReadonlyArray<Root>, owners: Map<number, Root>, slotRelays: ReadonlyMap<number, SlotRelays> = new Map(), plan: SlotPlan = new Map()): ShapeBounds => {
  const rank = rankOf(owners)
  const bounds = new Map<number, Array<TypeGroup>>()
  const implied = new Set<object>()

  const isInScope = (id: number, w: number) => owners.get(w) === owners.get(id) || rank(w) < rank(id) || (rank(w) === 0 && rank(id) === 0)

  const decoupled = new Map<number, TypeGroup>()
  const freshOwners = new Map<number, number>()

  // экземпляр структуры формы: свежие переменные на параметрах и результате, идентификаторы выводятся из слота и позиции
  const instantiate = (id: number, func: FunctionPart): TypeGroup => {
    const fresh = (position: number) => {
      const freshId = -(id * 1000 + position + 1)

      freshOwners.set(freshId, id)

      return variableTypeGroup(freshId)
    }

    return functionTypeGroup({ params: func.params.map((_, i) => fresh(i)), result: fresh(func.params.length) })
  }

  const tryBound = (id: number, key: object, shape: TypeGroup, own: boolean, decouple: boolean) => {
    const used = collectVars(shape, new Set())

    if ((own && used.size > 0) || used.has(id) || !S.every(used, (w) => isInScope(id, w))) {
      return
    }

    if (decouple && O.isSome(shape.function)) {
      if (!decoupled.has(id)) {
        decoupled.set(id, instantiate(id, shape.function))
      }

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

      // слоты-связки источника с формой (`b(c); d(c)`): у каждого приёмника свой экземпляр формы, а источник — пересечение перегрузок;
      // слот, чью переменную форма сама упоминает (`c(c)`), приёмником не считается: это слот самого источника
      const shapeVars = O.isSome(group.function) ? collectVars(functionTypeGroup(group.function), new Set()) : new Set<number>()
      const links = Array.from(group.variables).filter((id) => hasRole(plan, id, 'link') && !shapeVars.has(id))

      // форма повторяется на каждом внешнем generic'е группы: иначе оставшийся без границы `$x & F` снова даёт `never` у вызывающего
      for (const id of Array.from(group.variables).toSorted((x, y) => rank(x) - rank(y) || x - y)) {
        const isOwn = owners.get(id) === root

        if (O.isSome(group.function)) {
          tryBound(id, group.function, functionTypeGroup(group.function), isOwn, links.includes(id))
        }

        for (const [kind, args] of group.applications) {
          tryBound(id, args, applicationTypeGroup(kind, args), isOwn, false)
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

  return { bounds, implied, inlined, decoupled, freshOwners, slotRelays }
}
