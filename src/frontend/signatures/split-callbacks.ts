import { activeRoots, collectVars, type Root } from './roots.ts'
import { mapTypeGroup, TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { flipPolarity, isPositivePolarity } from '../../polarities.ts'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Split callbacks

// SECTION Library

/**
 * Параметр стрелки `c = (d) => …`, который возвращается из неё (`$3 extends …`), но при этом стоит ещё и в форме колбэка внутри параметра чужого входа (`e(c)`), —
 * собственная переменная стрелки: она `extends` слотам требований, а не совпадает с ними. Вход получает требуемые формой слоты (копию переменной),
 * сама переменная остаётся только в корне стрелки и ограничена ими через пересечение в её параметре.
 * Копия получает роль `receiver`, исходная переменная — `source`.
 */
export const splitCallbacks = (roots: ReadonlyArray<Root>): { roots: ReadonlyArray<Root>, split: ReadonlyMap<number, ReadonlyArray<number>> } => {
  const active = activeRoots(roots)
  const split = new Map<number, number>()
  const sourceRoots = new Map<number, Root>()
  let nextId = Math.max(0, ...roots.flatMap((root) => Array.from(collectVars(root.typeGroup)))) + 1

  const inputGroups = (root: Root): Set<TypeGroup> => {
    const inputs = new Set<TypeGroup>()

    for (const param of O.toArray(root.typeGroup.function).flatMap((func) => func.params)) {
      walkTypeGroup(param, flipPolarity(root.polarity), (group) => inputs.add(group))
    }

    return inputs
  }

  // вхождения переменной вне собственного корня: только внутри функций, вложенных в параметры входов
  const outsideInputs = (id: number, own: Root): boolean => active.every((root) => {
    if (root === own) {
      return true
    }

    const inputs = inputGroups(root)

    // результат-стрелку (цепочку результатов) эмитит её собственный корень, она не требует ничего от переменной
    const results = new Set<TypeGroup>()

    for (let inner = root.typeGroup.function; O.isSome(inner); inner = inner.result.function) {
      walkTypeGroup(inner.result, root.polarity, (group) => results.add(group))
    }

    let ok = true

    walkTypeGroup(root.typeGroup, root.polarity, (group) => {
      if (group.variables.has(id) && !inputs.has(group) && !results.has(group)) {
        ok = false
      }
    })

    return ok
  })

  for (const root of active) {
    const func = root.typeGroup.function

    if (O.isNone(func) || !isPositivePolarity(root.polarity) || root.depth === 0) {
      continue
    }

    for (const param of func.params) {
      if (O.isSome(param.function) || param.primitives.size > 0 || param.applications.size > 0 || param.variables.size < 2) {
        continue
      }

      for (const id of param.variables) {
        if (!func.result.variables.has(id) || split.has(id)) {
          continue
        }

        const elsewhere = active.some((other) => other !== root && collectVars(other.typeGroup).has(id))

        if (elsewhere && outsideInputs(id, root)) {
          split.set(id, nextId++)
          sourceRoots.set(id, root)
        }
      }
    }
  }

  if (split.size === 0) {
    return { roots, split: new Map() }
  }

  const rewritten = roots.map((root): Root => {
    if (root.passenger) {
      return root
    }

    const inputs = inputGroups(root)

    return { ...root, typeGroup: mapTypeGroup(root.typeGroup, (group, mapped) => {
      const variables = new Set(group.variables)

      for (const [id, copy] of split) {
        if (!group.variables.has(id)) {
          continue
        }

        if (sourceRoots.get(id) === root) {
          if (O.toArray(root.typeGroup.function).some((func) => func.params.includes(group))) {
            variables.add(copy)
          }
        } else if (inputs.has(group)) {
          variables.delete(id)
          variables.add(copy)
        }
      }

      return { ...group, ...mapped, variables }
    }, root.polarity) }
  })

  return { roots: rewritten, split: new Map(Array.from(split, ([id, copy]): [number, ReadonlyArray<number>] => [id, [copy]])) }
}
