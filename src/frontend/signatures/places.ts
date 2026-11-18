import { type Root, collectVars } from './roots.ts'
import { TypeGroup, walkTypeGroup } from '../../type-groups.ts'
import { flipPolarity } from '../../polarities.ts'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Places

// SECTION Types

/**
 * Места корня-стрелки: откуда в него попадают значения и куда они текут. Общая карта для проходов, которые разделяют переменные по местам.
 * - `slots` — входы: параметры стрелки корня (для глобалов окружения — глобалы целиком);
 * - `paramsOf` / `resultOf` — параметр / результат функции входа → сам вход;
 * - `nestedParams` — параметры стрелок цепочки результатов (`(b) => (c) => …`): входы собственных корней;
 * - `nestedInner` — всё, что лежит внутри этих параметров;
 * - `inputs` — все группы, достижимые из параметров корня (то, что корень принимает);
 * - `results` — группы результата корня и вложенных стрелок цепочки (то, что он отдаёт: эмитится собственным корнем).
 */
export type Places = {
  slots: ReadonlyArray<TypeGroup>
  paramsOf: ReadonlyMap<TypeGroup, TypeGroup>
  resultOf: ReadonlyMap<TypeGroup, TypeGroup>
  nestedParams: ReadonlySet<TypeGroup>
  nestedInner: ReadonlySet<TypeGroup>
  inputs: ReadonlySet<TypeGroup>
  results: ReadonlySet<TypeGroup>
}

// SECTION Library

export const placesOf = (root: Root): Places => {
  const func = root.typeGroup.function
  const slots = O.toArray(func).flatMap((shape) => shape.params)
  const nestedParams = new Set<TypeGroup>()
  const nestedInner = new Set<TypeGroup>()
  const inputs = new Set<TypeGroup>()
  const results = new Set<TypeGroup>()

  for (const param of slots) {
    walkTypeGroup(param, flipPolarity(root.polarity), (group) => inputs.add(group))
  }

  if (O.isSome(func)) {
    walkTypeGroup(func.result, root.polarity, (group) => results.add(group))
  }

  for (let inner = O.isSome(func) ? func.result.function : O.none; O.isSome(inner); inner = inner.result.function) {
    inner.params.forEach((param) => {
      nestedParams.add(param)

      walkTypeGroup(param, flipPolarity(root.polarity), (group) => nestedInner.add(group))
    })

    walkTypeGroup(inner.result, root.polarity, (group) => results.add(group))
  }

  return {
    slots,
    nestedParams,
    nestedInner,
    inputs,
    results,
    paramsOf: new Map(slots.flatMap((slot) => O.toArray(slot.function).flatMap((shape) => shape.params.map((param): [TypeGroup, TypeGroup] => [param, slot])))),
    resultOf: new Map(slots.flatMap((slot) => O.toArray(slot.function).map((shape): [TypeGroup, TypeGroup] => [shape.result, slot]))),
  }
}

/** Первый свободный номер переменной во всех корнях */
export const freshIdStart = (roots: ReadonlyArray<Root>) => Math.max(0, ...roots.flatMap((root) => Array.from(collectVars(root.typeGroup)))) + 1
