import type { ArrowBody, BasicForStatement, BlockStatement, ExpressionStatement, LetStatement, RootConstStatement, TraversableTerm } from './terms.ts'
import { serializeType, type Type, type TypeVar } from './types.ts'
import * as O from '@awerlogus/data-types/lib/option.js'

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

    case 'for-of-statement': {
      return `for (const ${term.identifier} of ${serializeTerm(term.iterable, offset)}) ${serializeTerm(term.body, offset)}`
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

    case 'for-of-statement': {
      return `for (const ${term.identifier} of ${serializeTerm(term.iterable)}) …`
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

    case 'for-of-statement': {
      return [term.iterable, term.body]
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
const buildTypeVarUsage = (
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
