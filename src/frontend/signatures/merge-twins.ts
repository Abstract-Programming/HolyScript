import { getUniqueResolvedTypeGenerics, isResolvedUnknown, resolvedArrow, resolvedGeneric, resolvedAsyncIterable, resolvedAwaited, resolvedIntersection, resolvedIterable, resolvedPromise, ResolvedType, resolvedTypesEqual, resolvedUnion } from '../../resolved-types.ts'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as MS from '@awerlogus/data-types/lib/map-set.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import type { EmittedSignature } from './signatures.ts'

// MODULE Merge twins

// SECTION Library

export const substituteGenerics = (type: ResolvedType, replacements: ReadonlyMap<number, number>): ResolvedType => {
  switch (type.kind) {
    case 'arrow': {
      return resolvedArrow(type.params.map((param) => substituteGenerics(param, replacements)), substituteGenerics(type.result, replacements))
    }

    case 'boolean':
    case 'never':
    case 'unknown':
    case 'void': {
      return type
    }

    case 'generic': {
      return resolvedGeneric(replacements.get(type.id) ?? type.id)
    }
    case 'intersection': {
      return resolvedIntersection(type.members.map((member) => substituteGenerics(member, replacements)))
    }
    case 'async-iterable': {
      return resolvedAsyncIterable(substituteGenerics(type.inner, replacements))
    }
    case 'iterable': {
      return resolvedIterable(substituteGenerics(type.inner, replacements))
    }
    case 'promise': {
      return resolvedPromise(substituteGenerics(type.inner, replacements))
    }
    case 'awaited': {
      return resolvedAwaited(substituteGenerics(type.inner, replacements))
    }
    case 'union': {
      return resolvedUnion(type.members.map((member) => substituteGenerics(member, replacements)))
    }

    default: {
      return type satisfies never
    }
  }
}

/**
 * Лишние generic'и: α стрелки, который везде стоит только членом пересечений, где есть и β той же стрелки (`α & β`), и не ограничивает ничего сверх β
 * (границы нет или она равна границе β). Пересечение даёт каждому члену весь кандидат, поэтому `α & β` равно β, и α заменяем на β везде.
 */
export const mergeTwins = (signatures: ReadonlyArray<EmittedSignature>, depths: ReadonlyArray<number>, passengers: ReadonlyArray<boolean>): ReadonlyArray<EmittedSignature> => {
  // id → номера пересечений, в которые generic входит напрямую; -1 — любое другое вхождение
  const places = new Map<number, Array<number>>()

  let nextNode = 0

  const nodeMembers = new Map<number, Set<number>>()

  const place = (id: number, node: number) => {
    MS.add(nodeMembers, node, id)
    MA.add(places, id, node)
  }

  const walk = (t: ResolvedType): void => {
    switch (t.kind) {
      case 'arrow': {
        t.params.forEach(walk)
        walk(t.result)

        return
      }

      case 'boolean':
      case 'never':
      case 'unknown':
      case 'void': {
        return
      }

      case 'generic': {
        place(t.id, -1)

        return
      }
      case 'intersection': {
        const node = nextNode++

        for (const member of t.members) {
          if (member.kind === 'generic') {
            place(member.id, node)
          } else {
            walk(member)
          }
        }

        return
      }
      case 'async-iterable':
      case 'awaited':
      case 'iterable':
      case 'promise': {
        walk(t.inner)

        return
      }
      case 'union': {
        t.members.forEach(walk)

        return
      }

      default: {
        return t satisfies never
      }
    }
  }

  // результат стрелки (глубина ≥ 1) не источник вывода: его считает TS по телу, поэтому там α безопасно заменяется на β
  signatures.forEach((signature, i) => {
    if (passengers[i] === true) {
      return
    }

    if ((depths[i] ?? 0) > 0 && signature.type.kind === 'arrow') {
      signature.type.params.forEach(walk)
    } else {
      walk(signature.type)
    }
  })

  const inBounds = new Set(signatures.flatMap((signature) => signature.generics.flatMap((generic) => getUniqueResolvedTypeGenerics(generic.upperBound).map((g) => g.id))))
  const replacements = new Map<number, number>()

  for (const signature of signatures) {
    const dropped = new Set<number>()

    for (const generic of signature.generics) {
      const mine = places.get(generic.id) ?? []

      if (mine.length === 0 || mine.includes(-1) || inBounds.has(generic.id)) {
        continue
      }

      const dominant = signature.generics.find((other) => other.id !== generic.id && !dropped.has(other.id) && mine.every((node) => Boolean(nodeMembers.get(node)?.has(other.id))) && (isResolvedUnknown(generic.upperBound) || resolvedTypesEqual(generic.upperBound, other.upperBound)))

      if (O.isSome(dominant)) {
        replacements.set(generic.id, dominant.id)
        dropped.add(generic.id)
      }
    }
  }

  if (replacements.size === 0) {
    return signatures
  }

  // цепочки α → β → γ сворачиваем до конечного generic'а
  const final = (id: number): number => {
    const next = replacements.get(id)

    return O.isSome(next) ? final(next) : id
  }

  replacements.forEach((_, id) => { replacements.set(id, final(id)) })

  return signatures.map((signature) => ({
    generics: signature.generics.filter((generic) => !replacements.has(generic.id)).map((generic) => ({ id: generic.id, upperBound: substituteGenerics(generic.upperBound, replacements) })),
    type: substituteGenerics(signature.type, replacements),
  }))
}
