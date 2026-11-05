import { activeRoots, collectVars, computeOwners, type Root } from './roots.ts'
import { mapTypeGroup, TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { isPositivePolarity } from '../../polarities.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Split relays

// SECTION Types

/** Собственные переменные слота: по одной на параметр колбэка и на результат */
export type SlotRelays = { params: ReadonlyArray<number>, result: number }

export type RelaySplit = {
  /** созданные переменные: параметры разных функций независимы */
  independent: ReadonlySet<number>
  roots: ReadonlyArray<Root>
  slots: ReadonlyMap<number, SlotRelays>
}

// SECTION Library

/**
 * Значение-функция `b` передано в параметры разных функций-входов (`d(b)`, `e(b)`): каждая подаёт в `b` своё значение и ожидает свой результат,
 * поэтому у каждого слота (`$11`, `$13`) свои переменные-реле: `d: (p0: (p0: X₁) => R₁)`, `e: (p0: (p0: X₂) => R₂)`.
 * Сама `b` принимает объединение подаваемого (`X₁ | X₂`) и обязана вернуть пересечение ожидаемого (`R₁ & R₂`).
 * Слоты — переменные группы, которые стоят позитивно в параметрах функций другого корня (приёмники); общее реле слотов заменяется на реле каждого слота.
 */
export const splitRelays = (roots: ReadonlyArray<Root>): RelaySplit => {
  const owners = computeOwners(roots)
  const sinkSlots = new Map<number, Array<TypeGroup>>()
  const positiveOnly = new Set<number>()
  const negative = new Set<number>()

  for (const root of activeRoots(roots)) {
    const slots = O.toArray(root.typeGroup.function).flatMap((func) => func.params)
    const direct = new Map(slots.flatMap((slot) => O.toArray(slot.function).flatMap((func) => func.params.map((param): [TypeGroup, TypeGroup] => [param, slot]))))

    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      for (const id of group.variables) {
        if (!isPositivePolarity(polarity)) {
          negative.add(id)
        } else {
          positiveOnly.add(id)

          const sink = direct.get(group)

          // слот-приёмник сам функция: реле нужны только когда в слот передают функцию, которую вызовут с разными аргументами
          // приёмники объявляет поставщик (корень окружения): приёмник более глубокой стрелки — наш собственный параметр, он принимает union
          if (root.depth === 0 && sink !== undefined && O.isSome(sink.function)) {
            MA.add(sinkSlots, id, sink)
          }
        }
      }
    })
  }

  const replacements = new Map<TypeGroup, TypeGroup>()
  const slots = new Map<number, SlotRelays>()
  const independent = new Set<number>()

  let nextId = Math.max(0, ...roots.flatMap((root) => Array.from(collectVars(root.typeGroup)))) + 1

  for (const root of activeRoots(roots)) {
    if (root.depth === 0) {
      continue
    }

    walkTypeGroup(root.typeGroup, root.polarity, (group, polarity) => {
      if (isPositivePolarity(polarity) || O.isNone(group.function) || replacements.has(group)) {
        return
      }

      // слот, чей приёмник — сама группа, это самоприменение (`c(c)`): реле тут не нужны
      const sinksOf = (id: number) => (sinkSlots.get(id) ?? []).filter((sink) => sink !== group)
      const slotIds = Array.from(group.variables).filter((id) => sinksOf(id).length > 0 && owners.get(id) !== root)
      const sinks = new Set(slotIds.flatMap(sinksOf))

      if (slotIds.length < 2 || sinks.size < 2) {
        return
      }

      const func = group.function
      const fresh = slotIds.map((id) => {
        const relays: SlotRelays = { params: func.params.map(() => nextId++), result: nextId++ }

        slots.set(id, relays)
        relays.params.forEach((relay) => independent.add(relay))
        independent.add(relays.result)

        return relays
      })

      replacements.set(group, {
        ...group,
        function: {
          params: func.params.map((param, k) => ({
            ...param,
            // общее реле (позитивное, без негативных вхождений) заменяется на реле слотов
            variables: new Set([...Array.from(param.variables).filter((id) => negative.has(id) || !positiveOnly.has(id)), ...fresh.map((relays) => relays.params[k] as number)]),
          })),
          result: { ...func.result, variables: new Set(fresh.map((relays) => relays.result)) },
        },
      })
    })
  }

  if (replacements.size === 0) {
    return { independent, roots, slots }
  }

  return {
    independent,
    roots: roots.map((root) => (root.passenger ? root : { ...root, typeGroup: mapTypeGroup(root.typeGroup, (group, mapped) => replacements.get(group) ?? { ...mapped, primitives: group.primitives, variables: group.variables }, root.polarity) })),
    slots,
  }
}
