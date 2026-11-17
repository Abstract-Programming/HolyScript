import { isPrimitiveSubstitution, isRemoveSubstitution, isVariableSubstitution, Substitution, substitutionPrimitive, variableSubstitutionId } from './substitutions.ts'
import { describeRole, type SlotPlan } from './frontend/signatures/slot-plan.ts'
import type { ArrowBody, BasicForStatement, BlockStatement, ExpressionStatement, LetStatement, RootConstStatement, TraversableTerm } from './terms.ts'
import { flipPolarity, isPositivePolarity, type Polarity, positivePolarity } from './polarities.ts'
import { Atom, isVariableAtom, primitiveAtomKind, variableAtomId } from './atoms.ts'
import { EmittedSignature, Generic } from './frontend/signatures/signatures.ts'
import { applicationArgPolarity, TypeGroup } from './type-groups.ts'
import { occurrenceId, occurrencePolarity } from './occurrences.ts'
import { serializeType, type Type, type TypeVar } from './types.ts'
import { SimplifyRound } from './frontend/signatures/simplify.ts'
import { Cooccurrences } from './frontend/signatures/analyze.ts'
import * as O from '@awerlogus/data-types/lib/option.js'
import type { ResolvedType } from './resolved-types.ts'
import { Root } from './frontend/signatures/roots.ts'

// MODULE Debug

// SECTION HolyScript source serialization

const indent = (offset: number) => ' '.repeat(offset)

const serializeBlock = (block: BlockStatement, offset: number): string =>
  block.statements.length === 0
    ? '{ }'
    : `{\n${block.statements.map((s) => `${indent(offset + 2)}${serializeTerm(s, offset + 2)}\n`).join('')}${indent(offset)}}`

const serializeArrowBody = (body: ArrowBody, offset: number): string =>
  body.type === 'block-statement' ? serializeBlock(body, offset) : serializeTerm(body, offset)

const serializeExpressionStatements = (statements: ReadonlyArray<ExpressionStatement>, offset: number): string =>
  statements.map((s) => serializeTerm(s, offset)).join(', ')

const serializeForInit = (init: LetStatement | ReadonlyArray<ExpressionStatement>, offset: number): string =>
  'declarators' in init ? serializeTerm(init, offset) : serializeExpressionStatements(init, offset)

const serializeBasicFor = (term: BasicForStatement, offset: number): string => {
  const init = O.isSome(term.init) ? serializeForInit(term.init, offset) : ''
  const condition = O.isSome(term.condition) ? serializeTerm(term.condition, offset) : ''
  const update = serializeExpressionStatements(term.update, offset)

  return `for (${init}; ${condition}; ${update}) ${serializeTerm(term.body, offset)}`
}

export const atomLabel = (atom: Atom) => isVariableAtom(atom) ? `$${variableAtomId(atom)}` : primitiveAtomKind(atom)

const serializeTerm = (term: TraversableTerm, offset = 0): string => {
  switch (term.type) {
    case 'and-expression': {
      return `(${serializeTerm(term.left, offset)} && ${serializeTerm(term.right, offset)})`
    }

    case 'arrow-expression': {
      const head = `${term.async ? 'async ' : ''}(${term.params.map((p) => serializeTerm(p, offset)).join(', ')}) =>`

      return `${head} ${serializeArrowBody(term.body, offset)}`
    }

    case 'assignment-expression': {
      return `${term.target.name} = ${serializeTerm(term.value, offset)}`
    }

    case 'await-expression': {
      return `(await ${serializeTerm(term.expression, offset)})`
    }

    case 'basic-for-statement': {
      return serializeBasicFor(term, offset)
    }

    case 'block-statement': {
      return serializeBlock(term, offset)
    }

    case 'const-declarator': {
      return `${term.name} = ${serializeTerm(term.value, offset)}`
    }

    case 'const-statement': {
      return `const ${term.declarators.map((d) => serializeTerm(d, offset)).join(', ')}`
    }

    case 'do-while-statement': {
      return `do ${serializeBlock(term.body, offset)} while (${serializeTerm(term.condition, offset)})`
    }

    case 'empty-return-statement': {
      return 'return'
    }

    case 'expression-statement': {
      return serializeTerm(term.expression, offset)
    }

    case 'for-of-declarator': {
      return term.name
    }

    case 'for-await-of-statement': {
      return `for await (const ${serializeTerm(term.declarator)} of ${serializeTerm(term.iterable, offset)}) ${serializeTerm(term.body, offset)}`
    }

    case 'for-of-statement': {
      return `for (const ${serializeTerm(term.declarator)} of ${serializeTerm(term.iterable, offset)}) ${serializeTerm(term.body, offset)}`
    }

    case 'function-call-expression': {
      return `${serializeTerm(term.func, offset)}(${term.args.map((a) => serializeTerm(a, offset)).join(', ')})`
    }

    case 'if-statement': {
      const alternative = O.isSome(term.elseStatement) ? ` else ${serializeTerm(term.elseStatement, offset)}` : ''

      return `if (${serializeTerm(term.condition, offset)}) ${serializeTerm(term.thenStatement, offset)}${alternative}`
    }

    case 'let-declarator': {
      return `${term.name} = ${serializeTerm(term.value, offset)}`
    }

    case 'let-statement': {
      return `let ${term.declarators.map((d) => serializeTerm(d, offset)).join(', ')}`
    }

    case 'negation-expression': {
      return `!${serializeTerm(term.expression, offset)}`
    }

    case 'or-expression': {
      return `(${serializeTerm(term.left, offset)} || ${serializeTerm(term.right, offset)})`
    }

    case 'ref-expression': {
      return term.name
    }

    case 'regular-parameter-declaration': {
      return term.name
    }

    case 'return-statement': {
      return `return ${serializeTerm(term.expression, offset)}`
    }

    case 'root-const-statement': {
      return `const ${term.name} = ${serializeTerm(term.value, offset)}`
    }

    case 'while-statement': {
      return `while (${serializeTerm(term.condition, offset)}) ${serializeTerm(term.body, offset)}`
    }

    default: {
      return term satisfies never
    }
  }
}

// SECTION Term tree dump with types

// Single-line summary used in tree view and TypeVar usage list.
const summarizeTermLine = (term: TraversableTerm): string => {
  switch (term.type) {
    case 'and-expression': {
      return `(${serializeTerm(term.left)} && ${serializeTerm(term.right)})`
    }

    case 'arrow-expression': {
      return `${term.async ? 'async ' : ''}(${term.params.map((p) => p.name).join(', ')}) => …`
    }

    case 'assignment-expression': {
      return `${term.target.name} = ${serializeTerm(term.value)}`
    }

    case 'await-expression': {
      return `(await ${serializeTerm(term.expression)})`
    }

    case 'basic-for-statement': {
      return 'for (…) …'
    }

    case 'block-statement': {
      return term.statements.length === 0 ? '{ }' : '{ … }'
    }

    case 'const-declarator': {
      return `const ${term.name} = ${serializeTerm(term.value)}`
    }

    case 'const-statement': {
      return `const ${term.declarators.map((d) => serializeTerm(d)).join(', ')}`
    }

    case 'do-while-statement': {
      return `do { … } while (${serializeTerm(term.condition)})`
    }

    case 'empty-return-statement': {
      return 'return'
    }

    case 'expression-statement': {
      return serializeTerm(term.expression)
    }

    case 'for-of-declarator': {
      return term.name
    }

    case 'for-await-of-statement': {
      return `for await (const ${serializeTerm(term.declarator)} of ${serializeTerm(term.iterable)}) …`
    }

    case 'for-of-statement': {
      return `for (const ${serializeTerm(term.declarator)} of ${serializeTerm(term.iterable)}) …`
    }

    case 'function-call-expression': {
      return `${serializeTerm(term.func)}(${term.args.map((a) => serializeTerm(a)).join(', ')})`
    }

    case 'if-statement': {
      return `if (${serializeTerm(term.condition)}) …`
    }

    case 'let-declarator': {
      return `let ${term.name} = ${serializeTerm(term.value)}`
    }

    case 'let-statement': {
      return `let ${term.declarators.map((d) => serializeTerm(d)).join(', ')}`
    }

    case 'negation-expression': {
      return `!${serializeTerm(term.expression)}`
    }

    case 'or-expression': {
      return `(${serializeTerm(term.left)} || ${serializeTerm(term.right)})`
    }

    case 'ref-expression': {
      return term.name
    }

    case 'regular-parameter-declaration': {
      return `param ${term.name}`
    }

    case 'return-statement': {
      return `return ${serializeTerm(term.expression)}`
    }

    case 'root-const-statement': {
      return `const ${term.name} = …`
    }

    case 'while-statement': {
      return `while (${serializeTerm(term.condition)}) …`
    }

    default: {
      return term satisfies never
    }
  }
}

// Children that participate in typing — used for the recursive tree dump.
const childTerms = (term: TraversableTerm): ReadonlyArray<TraversableTerm> => {
  switch (term.type) {
    case 'and-expression': {
      return [term.left, term.right]
    }

    case 'arrow-expression': {
      return [...term.params, term.body]
    }

    case 'assignment-expression': {
      return [term.target, term.value]
    }

    case 'await-expression': {
      return [term.expression]
    }

    case 'basic-for-statement': {
      return [
        ...(O.isSome(term.init) ? ('declarators' in term.init ? [term.init] : term.init) : []),
        ...(O.isSome(term.condition) ? [term.condition] : []),
        ...term.update,
        term.body,
      ]
    }

    case 'block-statement': {
      return Array.from(term.statements)
    }

    case 'const-declarator':
    case 'empty-return-statement':
    case 'for-of-declarator':
    case 'let-declarator':
    case 'ref-expression':
    case 'regular-parameter-declaration': {
      return []
    }

    case 'const-statement': {
      return Array.from(term.declarators)
    }

    case 'do-while-statement': {
      return [term.body, term.condition]
    }

    case 'expression-statement': {
      return [term.expression]
    }

    case 'for-await-of-statement':
    case 'for-of-statement': {
      return [term.declarator, term.iterable, term.body]
    }

    case 'function-call-expression': {
      return [term.func, ...term.args]
    }

    case 'if-statement': {
      return O.isSome(term.elseStatement)
        ? [term.condition, term.thenStatement, term.elseStatement]
        : [term.condition, term.thenStatement]
    }

    case 'let-statement': {
      return Array.from(term.declarators)
    }

    case 'negation-expression': {
      return [term.expression]
    }

    case 'or-expression': {
      return [term.left, term.right]
    }

    case 'return-statement': {
      return [term.expression]
    }

    case 'root-const-statement': {
      return [term.value]
    }

    case 'while-statement': {
      return [term.condition, term.body]
    }

    default: {
      return term satisfies never
    }
  }
}

const TYPE_HEADER = 'TYPE'

const typeLabel = (term: TraversableTerm, termsTypes: ReadonlyMap<TraversableTerm, TypeVar>): string => {
  const type = termsTypes.get(term)

  return O.isSome(type) ? `[${serializeType(type)}]` : '[—]'
}

const typeColumnWidth = (termsTypes: ReadonlyMap<TraversableTerm, TypeVar>): number => {
  let width = TYPE_HEADER.length

  for (const term of termsTypes.keys()) {
    width = Math.max(width, typeLabel(term, termsTypes).length)
  }

  return width
}

const dumpTermTree = (
  term: TraversableTerm,
  termsTypes: ReadonlyMap<TraversableTerm, TypeVar>,
  width: number,
  offset: number,
): string => {
  const line = `${typeLabel(term, termsTypes).padEnd(width)} ${indent(offset)}${summarizeTermLine(term)}`
  const children = childTerms(term)

  return children.length === 0
    ? line
    : `${line}\n${children.map((c) => dumpTermTree(c, termsTypes, width, offset + 2)).join('\n')}`
}

// SECTION TypeVar summary

// Collect every TypeVar reachable from termsTypes/globalsTypes via bounds.
const collectReachableTypeVars = (
  termsTypes: ReadonlyMap<TraversableTerm, TypeVar>,
  globalsTypes: ReadonlyMap<string, TypeVar>,
): Map<number, TypeVar> => {
  const reachable = new Map<number, TypeVar>()

  const walk = (type: Type): void => {
    switch (type.kind) {
      case 'arrow': {
        type.params.forEach(walk)
        walk(type.result)

        return
      }

      case 'boolean':
      case 'void': {
        return
      }

      case 'async-iterable':
      case 'awaited':
      case 'iterable':
      case 'promise': {
        walk(type.inner)

        return
      }

      case 'var': {
        if (reachable.has(type.id)) {
          return
        }

        reachable.set(type.id, type)

        for (const bound of type.upperBounds) {
          walk(bound)
        }

        for (const bound of type.lowerBounds) {
          walk(bound)
        }

        return
      }

      default: {
        return type satisfies never
      }
    }
  }

  for (const typeVar of termsTypes.values()) {
    walk(typeVar)
  }

  for (const typeVar of globalsTypes.values()) {
    walk(typeVar)
  }

  return reachable
}

// Map TypeVar id → list of human-readable usage labels.
export const buildTypeVarUsage = (
  termsTypes: ReadonlyMap<TraversableTerm, TypeVar>,
  globalsTypes: ReadonlyMap<string, TypeVar>,
): Map<number, Array<string>> => {
  const usage = new Map<number, Array<string>>()

  const push = (id: number, label: string) => {
    const labels = usage.get(id) ?? []

    labels.push(label)
    usage.set(id, labels)
  }

  for (const [name, typeVar] of globalsTypes.entries()) {
    push(typeVar.id, `global '${name}'`)
  }

  for (const [term, typeVar] of termsTypes.entries()) {
    push(typeVar.id, summarizeTermLine(term))
  }

  return usage
}

const formatBoundsList = (bounds: ReadonlyArray<Type>): string =>
  bounds.length === 0 ? '∅' : bounds.map(serializeType).join(', ')

const dumpTypeVarEntry = (typeVar: TypeVar, usages: ReadonlyArray<string>): string => {
  const head = serializeType(typeVar)
  const usageLine = usages.length === 0 ? '(no direct term)' : usages.join('  •  ')
  const lowerBounds = formatBoundsList(typeVar.lowerBounds)
  const upperBounds = formatBoundsList(typeVar.upperBounds)

  return [
    `${head}  — ${usageLine}`,
    `${indent(2)}lower: [ ${lowerBounds} ]`,
    `${indent(2)}upper: [ ${upperBounds} ]`,
  ].join('\n')
}

// SECTION Entry point

export type DebugInput = {
  globalsTypes: ReadonlyMap<string, TypeVar>
  root: RootConstStatement
  termsTypes: ReadonlyMap<TraversableTerm, TypeVar>
}

export const dumpDebug = ({ globalsTypes, root, termsTypes }: DebugInput): string => {
  const width = typeColumnWidth(termsTypes)
  const sections: Array<string> = []

  sections.push(
    '=== SOURCE ===',
    serializeTerm(root, 0),
    '',
    '=== INTERPRETATION ===',
    globalsTypes.size === 0
      ? '(no globals)'
      : `const ${root.name} = (${Array.from(globalsTypes.keys()).join(', ')}) => ${serializeTerm(root.value, 0)}`,
    '',
    '=== TERMS WITH TYPES ===',
    `${TYPE_HEADER.padEnd(width)} TERM`,
    dumpTermTree(root, termsTypes, width, 0),
    '',
    '=== GLOBALS ===',
  )

  if (globalsTypes.size === 0) {
    sections.push('(none)')
  } else {
    let nameWidth = 0

    for (const name of globalsTypes.keys()) {
      nameWidth = Math.max(nameWidth, name.length)
    }

    for (const [name, typeVar] of globalsTypes.entries()) {
      sections.push(`  ${name.padEnd(nameWidth)} → ${serializeType(typeVar)}`)
    }
  }

  sections.push('', '=== TYPEVAR BOUNDS ===')

  const reachable = collectReachableTypeVars(termsTypes, globalsTypes)
  const usage = buildTypeVarUsage(termsTypes, globalsTypes)
  const sorted = Array.from(reachable.values()).sort((a, b) => a.id - b.id)

  for (const typeVar of sorted) {
    sections.push(dumpTypeVarEntry(typeVar, usage.get(typeVar.id) ?? []))
  }

  return sections.join('\n')
}

// SECTION Pipeline dump

// Всё, что идёт после построения bounds: склейка → упрощение → владельцы → границы → сигнатуры → код.
// Каждая секция печатается сразу, как только данные для неё готовы, — накопление промежуточных результатов не нужно.

export type Usage = ReadonlyMap<number, ReadonlyArray<string>>

const sortById = <T>(entries: Iterable<readonly [number, T]>) => Array.from(entries).sort(([x], [y]) => x - y)

const serializeTypeGroup = (typeGroup: TypeGroup, polarity: Polarity): string => {
  const members = [
    ...Array.from(typeGroup.variables).sort((x, y) => x - y).map((id) => `$${id}`),
    ...Array.from(typeGroup.primitives).sort((x, y) => x.localeCompare(y)),
    ...O.toArray(O.map(typeGroup.function, (func) => `((${func.params.map((param) => serializeTypeGroup(param, flipPolarity(polarity))).join(', ')}) => ${serializeTypeGroup(func.result, polarity)})`)),
    ...Array.from(typeGroup.applications, ([kind, args]) => `${kind}<${args.map((arg) => serializeTypeGroup(arg, applicationArgPolarity(kind, polarity))).join(', ')}>`),
  ]

  if (members.length === 0) {
    return isPositivePolarity(polarity) ? '⊥' : '⊤'
  }

  return members.join(isPositivePolarity(polarity) ? ' ⊔ ' : ' ⊓ ')
}

const serializeResolved = (type: ResolvedType): string => {
  switch (type.kind) {
    case 'arrow': {
      return `((${type.params.map(serializeResolved).join(', ')}) => ${serializeResolved(type.result)})`
    }

    case 'boolean':
    case 'never':
    case 'unknown':
    case 'void': {
      return type.kind
    }

    case 'generic': {
      return `$${type.id}`
    }

    case 'intersection': {
      return type.members.map((member) => member.kind === 'union' ? `(${serializeResolved(member)})` : serializeResolved(member)).join(' & ')
    }

    case 'async-iterable': {
      return `AsyncIterable<${serializeResolved(type.inner)}>`
    }

    case 'iterable': {
      return `Iterable<${serializeResolved(type.inner)}>`
    }

    case 'promise': {
      return `Promise<${serializeResolved(type.inner)}>`
    }

    case 'awaited': {
      return `Awaited<${serializeResolved(type.inner)}>`
    }

    case 'union': {
      return type.members.map(serializeResolved).join(' | ')
    }

    default: {
      return type satisfies never
    }
  }
}

const describeSubstitution = (substitution: Substitution): string => {
  if (isPrimitiveSubstitution(substitution)) {
    return substitutionPrimitive(substitution)
  }

  if (isRemoveSubstitution(substitution)) {
    return 'removed'
  }

  if (isVariableSubstitution(substitution)) {
    return `$${variableSubstitutionId(substitution)}`
  }

  return substitution satisfies never
}

const typeVarLabel = (type: Type, usage: Usage): string => {
  const names = type.kind === 'var' ? usage.get(type.id) ?? [] : []

  return `[${serializeType(type)}] ${names.length === 0 ? '(no direct term)' : names.join('  •  ')}`
}

const rootLabel = (root: Root, usage: Usage) => `${typeVarLabel(root.type, usage)}  (depth ${root.depth}, polarity ${root.polarity})`

const dumpRoots = (roots: ReadonlyArray<Root>, usage: Usage): ReadonlyArray<string> => roots.flatMap((root) => [
  `  ${rootLabel(root, usage)}`,
  `    = ${serializeTypeGroup(root.typeGroup, root.polarity)}`,
])

const dumpCooccurrences = (cooccurrences: Cooccurrences): ReadonlyArray<string> => {
  const rows = Array.from(cooccurrences, ([key, atoms]) => ({
    atoms: Array.from(atoms, atomLabel),
    id: occurrenceId(key),
    polarity: occurrencePolarity(key),
  })).sort((x, y) => x.id - y.id || x.polarity.localeCompare(y.polarity))

  return rows.length === 0 ? ['  (none)'] : rows.map((row) => `  $${row.id} ${row.polarity}  { ${row.atoms.join(', ')} }`)
}

const dumpSubstitutions = (substitutions: ReadonlyMap<number, Substitution>): ReadonlyArray<string> =>
  sortById(substitutions).map(([id, substitution]) => `  $${id} → ${describeSubstitution(substitution)}`)

const dumpRounds = (title: string, rounds: ReadonlyArray<SimplifyRound>, usage: Usage): ReadonlyArray<string> => rounds.flatMap((round, index) => {
  const isFixpoint = round.substitutions.size === 0

  return [
    `--- ${title} round ${index + 1}${isFixpoint ? ' (fixpoint)' : ''} ---`,
    'co-occurrence:',
    ...dumpCooccurrences(round.cooccurrences),
    'substitutions:',
    ...(isFixpoint ? ['  (none)'] : dumpSubstitutions(round.substitutions)),
    isFixpoint ? 'roots (unchanged):' : 'roots after substitutions:',
    ...dumpRoots(round.roots, usage),
    '',
  ]
})

const polarityWord = (polarities: ReadonlySet<string>) => {
  if (polarities.size === 2) {
    return 'bipolar'
  }

  return polarities.has(positivePolarity) ? 'positive' : 'negative'
}

// Полярности, вытекающие из корней после склейки (в старом выводе их давал отдельный обход).
const dumpPolarities = (cooccurrences: Cooccurrences): ReadonlyArray<string> => {
  const polarities = new Map<number, Set<string>>()

  for (const key of cooccurrences.keys()) {
    const id = occurrenceId(key)
    const set = polarities.get(id) ?? new Set<string>()

    set.add(occurrencePolarity(key))
    polarities.set(id, set)
  }

  return polarities.size === 0 ? ['  (none)'] : sortById(polarities).map(([id, set]) => `  $${id}  ${polarityWord(set)}`)
}

const dumpOwners = (owners: ReadonlyMap<number, Root>, usage: Usage): ReadonlyArray<string> =>
  owners.size === 0 ? ['  (none)'] : sortById(owners).map(([id, root]) => `  $${id} → ${rootLabel(root, usage)}`)

const dumpBounds = (bounds: ReadonlyMap<number, ReadonlyArray<Atom>>): ReadonlyArray<string> =>
  bounds.size === 0 ? ['  (none)'] : sortById(bounds).map(([id, atoms]) => `  $${id} extends ${atoms.map(atomLabel).join(' & ')}`)

const dumpGeneric = (generic: Generic) =>
  generic.upperBound.kind === 'unknown' ? `$${generic.id}` : `$${generic.id} extends ${serializeResolved(generic.upperBound)}`

const dumpSignatures = (signatures: ReadonlyMap<Type, EmittedSignature>, usage: Usage): ReadonlyArray<string> => Array.from(signatures).flatMap(([type, signature]) => [
  typeVarLabel(type, usage),
  `  generics: ${signature.generics.length === 0 ? '∅' : signature.generics.map(dumpGeneric).join(', ')}`,
  `  type: ${serializeResolved(signature.type)}`,
])

const generateCodeSafely = (generate: () => string) => {
  try {
    return generate()
  } catch (error: unknown) {
    return `CODEGEN FAILED: ${error instanceof Error ? error.message : String(error)}`
  }
}

const section = (title: string, body: ReadonlyArray<string>) => [`=== ${title} ===`, ...body].join('\n')

export const dumpCompactedSection = (usage: Usage, compacted: ReadonlyArray<Root>) =>
  section('COMPACT (roots after bounds coalescing)', dumpRoots(compacted, usage))

export const dumpPolaritiesSection = (rounds: ReadonlyArray<SimplifyRound>) => {
  const [firstRound] = rounds

  return section('VARIABLE POLARITIES (derived from compacted roots)', O.isSome(firstRound) ? dumpPolarities(firstRound.cooccurrences) : ['  (none)'])
}

export const dumpSimplifySection = (usage: Usage, rounds: ReadonlyArray<SimplifyRound>) =>
  section('SIMPLIFY', dumpRounds('simplify', rounds, usage))

export const dumpUnionSplitSection = (
  usage: Usage,
  collapsed: ReadonlyMap<number, ReadonlyArray<number>>,
  collapseRounds: ReadonlyArray<SimplifyRound>,
) => section('UNION SPLIT (new variable per callback parameter position)', collapsed.size === 0
  ? ['  (nothing to split)']
  : [
      ...Array.from(collapsed, ([cover, members]) => `  $${cover} ⊒ ${members.map((id) => `$${id}`).join(' ⊔ ')}`),
      '',
      ...dumpRounds('post-collapse simplify', collapseRounds, usage),
    ])

export const dumpOwnersSection = (usage: Usage, owners: ReadonlyMap<number, Root>) =>
  section('OWNERS (var → root that declares its generic)', dumpOwners(owners, usage))

export const dumpCooccurrencesSection = (cooccurrences: Cooccurrences) =>
  section('CO-OCCURRENCE (final)', dumpCooccurrences(cooccurrences))

export const dumpAbsorbedSection = (absorbed: ReadonlyMap<number, number>) =>
  section('UNION SLOTS (absorbed var → slot)', absorbed.size === 0
    ? ['  (none)']
    : Array.from(absorbed, ([id, slot]) => `  $${id} → $${slot}`))

export const dumpSlotPlanSection = (plan: SlotPlan) =>
  section('SLOT PLAN (roles of variables)', plan.size === 0
    ? ['  (none)']
    : Array.from(plan).toSorted(([x], [y]) => x - y).map(([id, roles]) => `  $${id}: ${roles.map(describeRole).join('; ')}`))

export const dumpBoundsSection = (bounds: ReadonlyMap<number, ReadonlyArray<Atom>>) =>
  section('EXTENDS BOUNDS', dumpBounds(bounds))

export const dumpSignaturesSection = (usage: Usage, signatures: ReadonlyMap<Type, EmittedSignature>) =>
  section('SIGNATURES', dumpSignatures(signatures, usage))

export const dumpGeneratedCodeSection = (generateCode: () => string) =>
  section('GENERATED CODE', [generateCodeSafely(generateCode)])
