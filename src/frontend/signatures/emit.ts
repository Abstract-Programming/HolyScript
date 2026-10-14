import { getResolvedTypeGenerics, isResolvedUnknown, resolvedArrow, resolvedBoolean, resolvedGeneric, resolvedIntersection, resolvedPromise, resolvedTypesEqual, resolvedUnion, resolvedUnknown, resolvedVoid } from '../../resolved-types.ts'
import { flipPolarity, isPositivePolarity, negativePolarity } from '../../polarity.ts'
import { appsOf, argPolarity, collectVars, createCompact } from './compact.ts'
import { atomId, atomPrim, isVarAtom, primAtom, varAtom } from './atoms.ts'
import type { ResolvedType } from '../../resolved-types.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import type { AppKind, Compact, Func } from './compact.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import type { EmittedSignature } from './signatures.ts'
import type { ShapeBounds } from './shape-bounds.ts'
import type { Polarity } from '../../polarity.ts'
import type { Owners, Root } from './roots.ts'
import type { Atom } from './atoms.ts'

// MODULE Emit

// SECTION Types

type EmitState = {
  bounds: ReadonlyMap<number, ReadonlyArray<Atom>>
  shapes: ShapeBounds
  generics: Map<number, ResolvedType>
  owners: Owners
  root: Root
}

// SECTION Library

const emitAtom = (state: EmitState, atom: Atom): ResolvedType => {
  if (!isVarAtom(atom)) {
    return atomPrim(atom) === 'boolean' ? resolvedBoolean : resolvedVoid
  }

  return emitVar(state, atomId(atom))
}

const emitVar = (state: EmitState, id: number): ResolvedType => {
  if (state.shapes.inlined.has(id) && !(state.bounds.get(id) ?? []).length) {
    return resolvedIntersection((state.shapes.bounds.get(id) ?? []).map((shape) => emitGroup(state, shape, negativePolarity, true)))
  }

  // объявляем только то, что принадлежит этой стрелке; иначе это ссылка на generic внешней стрелки
  if (state.owners.get(id) === state.root && !state.generics.has(id)) {
    state.generics.set(id, resolvedUnknown)

    // eslint-disable-next-line sonarjs/no-element-overwrite -- used in computation
    state.generics.set(id, resolvedIntersection([
      ...(state.bounds.get(id) ?? []).map((atom) => emitAtom(state, atom)),
      ...(state.shapes.bounds.get(id) ?? []).map((shape) => emitGroup(state, shape, negativePolarity, true)),
    ]))
  }

  return resolvedGeneric(id, resolvedUnknown)
}

/**
 * Параметр-union, где вместе стоят generic'и этой стрелки (выводятся из аргумента) и всё остальное (уже зафиксировано внешним вызовом),
 * TS при выводе сокращает на совпавших членах: `(p0: $1 | $3)` при `$1 = string` даёт `$3` только остаток аргумента.
 * Поэтому такой параметр разделяем на две части и пишем функцию пересечением стрелок: `(A | B) => R` ≡ `(A) => R & (B) => R`.
 */
const splitParam = (state: EmitState, param: Compact, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<ResolvedType> => {
  // глобалы окружения инстанцируются одним вызовом; переменная, стоящая в той же группе сама по себе (`$4 & (p0: $4 | ..)`), выводится из всего аргумента
  const isOwn = (id: number) => {
    const owner = state.owners.get(id)

    return O.isSome(owner) && (owner === state.root || (owner.depth === 0 && state.root.depth === 0))
  }

  const own = Array.from(param.vars).filter((id) => isOwn(id) && !naked.has(id) && !state.shapes.inlined.has(id))
  const rest = Array.from(param.vars).filter((id) => !own.includes(id))

  // `$1 | Promise<$1>`: TS сначала сопоставляет промис с `Promise<$1>`, остаток достаётся самой переменной, поэтому разделение не нужно.
  // Переменная, заменённая своей формой-промисом, в группе тоже выглядит как `Promise<$1>`.
  const inlinedRest = rest.filter((id) => state.shapes.inlined.has(id))
  const shapes = inlinedRest.flatMap((id) => state.shapes.bounds.get(id) ?? [])
  const apps = [...appsOf(param), ...shapes.flatMap(appsOf)]

  const selfPromise = rest.length === inlinedRest.length
    && param.prims.size === 0
    && O.isNone(param.func)
    && shapes.every((shape) => O.isNone(shape.func))
    && own.every((id) => apps.some(({ args }) => args.some((arg) => collectVars(arg, new Set()).has(id))))

  if (!isPositivePolarity(polarity) || own.length === 0 || selfPromise || (rest.length === 0 && param.prims.size === 0 && O.isNone(param.func) && param.apps.size === 0)) {
    return [emitGroup(state, param, polarity)]
  }

  return [
    emitGroup(state, { ...createCompact(), vars: new Set(own) }, polarity),
    emitGroup(state, { ...param, vars: new Set(rest) }, polarity),
  ]
}

const emitArrows = (state: EmitState, f: Func, polarity: Polarity, naked: ReadonlySet<number>): ReadonlyArray<ResolvedType> => {
  const result = emitGroup(state, f.result, polarity)

  // в негативной группе функция — вход, её параметры позитивны: их union'ы и надо раскладывать
  const options = f.params.map((param) => isPositivePolarity(polarity) ? [emitGroup(state, param, flipPolarity(polarity))] : splitParam(state, param, flipPolarity(polarity), naked))

  const combinations = options.reduce<ReadonlyArray<ReadonlyArray<ResolvedType>>>((acc, choices) => acc.flatMap((prefix) => choices.map((choice) => [...prefix, choice])), [[]])

  return combinations.map((params) => resolvedArrow(params, result))
}

/** Как собрать итоговый тип из применения конструктора. */
const appResolvers: Record<AppKind, (args: ReadonlyArray<ResolvedType>) => ResolvedType> = {
  promise: ([inner]) => resolvedPromise(inner ?? resolvedUnknown),
}

const emitApp = (state: EmitState, kind: AppKind, args: ReadonlyArray<Compact>, polarity: Polarity) => appResolvers[kind](args.map((arg, index) => emitGroup(state, arg, argPolarity(kind, index, polarity))))

const emitGroup = (state: EmitState, c: Compact, polarity: Polarity, keepImplied = false): ResolvedType => {
  // `V extends X` уже влечёт `V & X`, поэтому X в негативной группе с V не повторяем
  const implied = new Set<Atom>()

  if (!isPositivePolarity(polarity)) {
    for (const id of c.vars) {
      for (const atom of state.bounds.get(id) ?? []) {
        implied.add(atom)
      }
    }
  }

  const vars = Array.from(c.vars).filter((id) => !implied.has(varAtom(id))).toSorted((x, y) => Number(state.shapes.inlined.has(x)) - Number(state.shapes.inlined.has(y))).map((id) => emitVar(state, id))

  const prims = Array.from(c.prims)
    .filter((p) => !implied.has(primAtom(p)))
    .map((p) => (p === 'boolean' ? resolvedBoolean : resolvedVoid))

  const func = O.toArray(O.map(O.isSome(c.func) && !keepImplied && state.shapes.implied.has(c.func) ? O.none : c.func, (f) => emitArrows(state, f, polarity, c.vars))).flat()

  const apps = appsOf(c)
    .filter(({ args }) => keepImplied || !state.shapes.implied.has(args))
    .map(({ args, kind }) => emitApp(state, kind, args, polarity))

  // `V extends F` уже влечёт `V & F`: форму, равную границе-форме переменной этой группы, не повторяем
  const boundShapes = isPositivePolarity(polarity) || keepImplied
    ? []
    : Array.from(c.vars).filter((id) => !state.shapes.inlined.has(id)).flatMap((id) => state.shapes.bounds.get(id) ?? []).map((shape) => emitGroup(state, shape, negativePolarity, true))

  const notImplied = (type: ResolvedType) => !boundShapes.some((shape) => resolvedTypesEqual(shape, type))

  const members: Array<ResolvedType> = [...vars, ...prims, ...func.filter(notImplied), ...apps.filter(notImplied)]

  return isPositivePolarity(polarity) ? resolvedUnion(members) : resolvedIntersection(members)
}

const substituteGenerics = (type: ResolvedType, replacements: ReadonlyMap<number, number>): ResolvedType => {
  switch (type.kind) {
    case 'arrow': {
      return resolvedArrow(type.params.map((param) => substituteGenerics(param, replacements)), substituteGenerics(type.result, replacements))
    }

    case 'generic': {
      return resolvedGeneric(replacements.get(type.id) ?? type.id, type.upperBound)
    }

    case 'intersection': {
      return resolvedIntersection(type.members.map((member) => substituteGenerics(member, replacements)))
    }

    case 'promise': {
      return resolvedPromise(substituteGenerics(type.inner, replacements))
    }

    case 'union': {
      return resolvedUnion(type.members.map((member) => substituteGenerics(member, replacements)))
    }

    case 'boolean':
    case 'never':
    case 'unknown':
    case 'void': {
      return type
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
export const mergeTwins = (signatures: ReadonlyArray<EmittedSignature>, depths: ReadonlyArray<number>): ReadonlyArray<EmittedSignature> => {
  // id → номера пересечений, в которые generic входит напрямую; -1 — любое другое вхождение
  const places = new Map<number, Array<number>>()
  let nextNode = 0

  const nodeMembers = new Map<number, Set<number>>()

  const place = (id: number, node: number) => {
    places.set(id, [...(places.get(id) ?? []), node])
    nodeMembers.set(node, new Set([...(nodeMembers.get(node) ?? []), id]))
  }

  const walk = (t: ResolvedType): void => {
    switch (t.kind) {
      case 'arrow': {
        t.params.forEach(walk)
        walk(t.result)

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

      case 'promise': {
        walk(t.inner)

        return
      }

      case 'union': {
        t.members.forEach(walk)

        return
      }

      case 'boolean':
      case 'never':
      case 'unknown':
      case 'void': {
        return
      }

      default: {
        return t satisfies never
      }
    }
  }

  // результат стрелки (глубина ≥ 1) не источник вывода: его считает TS по телу, поэтому там α безопасно заменяется на β
  signatures.forEach((signature, i) => {
    if ((depths[i] ?? 0) > 0 && signature.type.kind === 'arrow') {
      signature.type.params.forEach(walk)
    } else {
      walk(signature.type)
    }
  })

  const inBounds = new Set(signatures.flatMap((signature) => signature.generics.flatMap((generic) => getResolvedTypeGenerics(generic.upperBound).map((g) => g.id))))
  const replacements = new Map<number, number>()

  for (const signature of signatures) {
    const dropped = new Set<number>()

    for (const generic of signature.generics) {
      const mine = places.get(generic.id) ?? []

      if (mine.length === 0 || mine.includes(-1) || inBounds.has(generic.id)) {
        continue
      }

      const dominant = signature.generics.find((other) => other.id !== generic.id && !dropped.has(other.id) && mine.every((node) => nodeMembers.get(node)?.has(other.id) === true) && (isResolvedUnknown(generic.upperBound) || resolvedTypesEqual(generic.upperBound, other.upperBound)))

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

  replacements.forEach((_, id) => replacements.set(id, final(id)))

  return signatures.map((signature) => ({
    generics: signature.generics.filter((generic) => !replacements.has(generic.id)).map((generic) => ({ id: generic.id, upperBound: substituteGenerics(generic.upperBound, replacements) })),
    type: substituteGenerics(signature.type, replacements),
  }))
}

/** Для стрелки, чьё тело — другая стрелка, читайте только params: result вложенной стрелки эмитит её собственный корень. */
export const emitRoot = (root: Root, owners: Owners, bounds: ReadonlyMap<number, ReadonlyArray<Atom>>, shapes: ShapeBounds): EmittedSignature => {
  const state: EmitState = { bounds, generics: new Map(), owners, root, shapes }

  const type = emitGroup(state, root.compact, root.polarity)

  const generics = Array.from(state.generics, ([id, upperBound]) => ({ id, upperBound })).sort((a, b) => a.id - b.id)

  return { generics, type }
}
