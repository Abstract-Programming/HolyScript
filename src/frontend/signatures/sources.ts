import { activeRoots, collectVars, type Root } from './roots.ts'
import { TypeGroup } from '../../type-groups.ts'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Sources

// SECTION Types

/** Переменная как сам вход (параметр стрелки или глобал окружения) */
export type SourceInfo = {
  /** Глубина стрелки, чьим входом (или членом пересечения входа) она является: наименьшая из таких */
  depth: number
  /** глубина самой глубокой стрелки, где переменная тоже вход */
  deepest: number
  /** Группы-входы, в которых она стоит негативно */
  slots: ReadonlySet<TypeGroup>
  /** Глубина самой глубокой переменной формы входа; `Infinity`, если формы нет или она применяет саму переменную (`c(c)`): форма принадлежит источнику, а не получателю */
  shapeDepth: number
}

// SECTION Library

/**
 * Единый источник ответа на вопросы «где объявлен вход» и «чья у него форма», которые нужны разным проходам (`splitParams`, `splitUnions`).
 * Вложенные в результат стрелки — отдельные корни со своей глубиной, поэтому входами считаются только параметры стрелки самого корня.
 */
export const collectSources = (roots: ReadonlyArray<Root>, ownerDepth: (id: number) => number): Map<number, SourceInfo> => {
  const result = new Map<number, { depth: number, deepest: number, slots: Set<TypeGroup>, shapeDepth: number }>()

  for (const root of activeRoots(roots)) {
    for (const slot of O.toArray(root.typeGroup.function).flatMap((func) => func.params)) {
      const inner = new Set<number>()

      for (const shape of O.toArray(slot.function)) {
        for (const part of [...shape.params, shape.result]) {
          collectVars(part, inner)
        }
      }

      const selfShape = Array.from(slot.variables).some((id) => inner.has(id))
      const deepest = Math.max(-1, ...Array.from(inner, ownerDepth))

      // результат входа-функции (`c: () => $3`): значение, которое вход отдаёт, — тот же источник; его группа и есть «слот» источника
      for (const id of O.isSome(slot.function) ? slot.function.result.variables : []) {
        const info = result.get(id) ?? { depth: Infinity, deepest: -Infinity, slots: new Set<TypeGroup>(), shapeDepth: Infinity }

        info.depth = Math.min(info.depth, root.depth)
        info.deepest = Math.max(info.deepest, root.depth)
        info.slots.add((slot.function as { result: TypeGroup }).result)

        result.set(id, info)
      }

      for (const id of slot.variables) {
        const info = result.get(id) ?? { depth: Infinity, deepest: -Infinity, slots: new Set<TypeGroup>(), shapeDepth: Infinity }

        info.depth = Math.min(info.depth, root.depth)
        info.deepest = Math.max(info.deepest, root.depth)
        info.slots.add(slot)
        info.shapeDepth = O.isNone(slot.function) || selfShape ? info.shapeDepth : Math.min(info.shapeDepth, deepest)

        result.set(id, info)
      }
    }
  }

  return result
}
