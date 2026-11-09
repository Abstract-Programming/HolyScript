import { applicationTypeGroup, functionTypeGroup, FunctionPart, TypeGroup, variableTypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { flipPolarity, isPositivePolarity, Polarity } from '../../polarities.ts'
import { activeRoots, collectPositiveVars, collectVars, rankOf, Root } from './roots.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import * as S from '@awerlogus/data-types/lib/set.js'
import { hasRole, rolesOf, type SlotPlan } from './slot-plan.ts'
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
  /**
   * Слоты-связки источника, форма которого использует переменные, объявленные глубже получателя (`c(c)`): слот остаётся переменной (весь тип параметра приёмника, выводится из реального вызова),
   * а экземпляр формы — отдельное требование к приёмнику (перегрузка «параметр — функция такой структуры»); на источник экземпляр не копируется.
   */
  demanded: ReadonlyMap<number, TypeGroup>
  /** собственные реле слотов-форм, переданных в параметры разных функций */
  slotRelays: ReadonlyMap<number, SlotRelays>
}

// SECTION Library

export const computeShapeBounds = (roots: ReadonlyArray<Root>, owners: Map<number, Root>, slotRelays: ReadonlyMap<number, SlotRelays> = new Map(), plan: SlotPlan = new Map()): ShapeBounds => {
  const rank = rankOf(owners)
  const bounds = new Map<number, Array<TypeGroup>>()
  const implied = new Set<object>()

  const isInScope = (id: number, w: number) => owners.get(w) === owners.get(id) || rank(w) < rank(id) || (rank(w) === 0 && rank(id) === 0)

  // слот-связка; покрытие union'а, в которое вошла связка, — тоже связка
  const isLink = (id: number) => hasRole(plan, id, 'link') || rolesOf(plan, id, 'cover').some(({ members }) => members.some((member) => hasRole(plan, member, 'link')))

  const decoupled = new Map<number, TypeGroup>()
  const freshOwners = new Map<number, number>()

  const demanded = new Map<number, TypeGroup>()

  // экземпляр формы: структура копируется вглубь по стрелкам, на листьях свежие переменные; идентификаторы выводятся из слота и позиции листа
  const instantiate = (id: number, func: FunctionPart): TypeGroup => {
    let position = 0

    const leaf = (group: TypeGroup): TypeGroup => {
      const isPureFunction = O.isSome(group.function) && group.variables.size === 0 && group.primitives.size === 0 && group.applications.size === 0

      if (isPureFunction) {
        return functionTypeGroup(copy(group.function as FunctionPart))
      }

      const freshId = -(id * 1000 + position + 1)

      position += 1
      freshOwners.set(freshId, id)

      return variableTypeGroup(freshId)
    }

    const copy = (part: FunctionPart): FunctionPart => ({ params: part.params.map(leaf), result: leaf(part.result) })

    return functionTypeGroup(copy(func))
  }

  const tryBound = (id: number, key: object, shape: TypeGroup, own: boolean, decouple: boolean) => {
    const used = collectVars(shape, new Set())

    if ((own && used.size > 0) || used.has(id)) {
      return
    }

    if (decouple && O.isSome(shape.function)) {
      // форма из видимых получателю переменных описывается его экземпляром; из более глубоких (`c(c)`) описать нельзя: экземпляр лишь требование к приёмнику
      const target = S.every(used, (w) => isInScope(id, w)) ? decoupled : demanded

      if (!decoupled.has(id) && !demanded.has(id)) {
        target.set(id, instantiate(id, shape.function))
      }

      return
    }

    if (!S.every(used, (w) => isInScope(id, w))) {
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
      // собственный слот источника (`c(c)`) — такой же приёмник
      const links = Array.from(group.variables).filter(isLink)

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

  return { bounds, implied, inlined, decoupled, demanded, freshOwners, slotRelays }
}
