import type { Either } from '@awerlogus/data-types/lib/either'
import * as MA from '@awerlogus/data-types/lib/map-array.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as E from '@awerlogus/data-types/lib/either.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// MODULE Language AST

// SECTION Types

type Node =
  | RootConstStatement
  | ParameterDeclaration
  | Statement

type Root = { $type: 'root', statements: ReadonlyArray<RootConstStatement> }

type RootConstStatement = { $type: 'root-const-statement', name: string, value: ArrowExpression }

type ConstStatement = { $type: 'const-statement', name: string, value: Expression }

type BlockStatement = { $type: 'block-statement', statements: ReadonlyArray<Statement> }

type ArrowExpression = { $type: 'arrow-expression', params: ReadonlyArray<ParameterDeclaration>, body: Expression | BlockStatement }

type ParameterDeclaration = SingleParameterDeclaration

type SingleParameterDeclaration = { $type: 'single-parameter-declaration', name: string }

type FunctionCallExpression = { $type: 'function-call-expression', func: Expression, args: ReadonlyArray<Expression> }

type RefExpression = { $type: 'ref-expression', name: string }

// TODO make empty return
type ReturnStatement = { $type: 'return-statement', expression: Expression }

type Statement = Expression | ConstStatement | BlockStatement | ReturnStatement

type Expression = ArrowExpression | FunctionCallExpression | RefExpression

// SECTION Methods

export const root = (statements: ReadonlyArray<RootConstStatement>): Root => ({ $type: 'root', statements })

export const rootConstStatement = (name: string, value: ArrowExpression): RootConstStatement => ({ $type: 'root-const-statement', name, value })

export const constStatement = (name: string, value: Expression): ConstStatement => ({ $type: 'const-statement', name, value })

export const blockStatement = (statements: ReadonlyArray<Statement>): BlockStatement => ({ $type: 'block-statement', statements })

export const returnStatement = (expression: Expression): ReturnStatement => ({ $type: 'return-statement', expression })

export const arrowExpression = (params: ReadonlyArray<ParameterDeclaration>, body: Expression | BlockStatement): ArrowExpression => ({ $type: 'arrow-expression', params, body })

export const singleParameterDeclaration = (name: string): SingleParameterDeclaration => ({ $type: 'single-parameter-declaration', name })

export const functionCallExpression = (func: Expression, args: ReadonlyArray<Expression>): FunctionCallExpression => ({ $type: 'function-call-expression', func, args })

export const refExpression = (name: string): RefExpression => ({ $type: 'ref-expression', name })

// MODULE Compile errors

// SECTION Types

type ErrorData =
  | { $type: 'bad-parameters-count' }
  | { $type: 'duplicate-root-const-statement' }
  | { $type: 'duplicate-identifier', identifier: string }

type CompileError = ErrorData & { node: Node }

// SECTION Library

const duplicateRootConstStatement = (node: Node): CompileError => ({ $type: 'duplicate-root-const-statement', node })

const duplicateIdentifier = (node: Node, identifier: string): CompileError => ({ $type: 'duplicate-identifier', node, identifier })

const badParametersCount = (node: Node): CompileError => ({ $type: 'bad-parameters-count', node })

// MODULE Language compilation

// SECTION Types

type RefType = | 'internal' | 'external' | 'return'

type Ref =
  | { id: number, type: RefType }
  | { type: 'many', elements: Array<Ref> }
  | { type: 'arrow', params: Array<Ref>, result: Ref }

type Namespace = Map<string, Ref>

type CovariantSubtypeRule = { $type: 'covariant-subtype', subtype: Ref, type: Ref }

type ContravariantSubtypeRule = { $type: 'contravariant-subtype', subtype: Ref, type: Ref }

type Rule = CovariantSubtypeRule | ContravariantSubtypeRule

type State = {
  nextId: number
  rules: Array<Rule>
  stack: Array<Node>
  globalRefs: Namespace
  nodesRefs: Map<Node, Ref>
  errors: Array<CompileError>
  namespaces: Array<Namespace>
  arrowReturnRefs: Map<Ref, Ref>
  globalRefNodes: Set<RefExpression>
}

// SECTION Library

const arrowRef = (params: Array<Ref>, result: Ref): Ref => ({ type: 'arrow', params, result })

const manyRef = (elements: Array<Ref>): Ref => ({ type: 'many', elements })

const covariantSubtypeRule = (subtype: Ref, type: Ref): CovariantSubtypeRule => ({ $type: 'covariant-subtype', subtype, type })

const contravariantSubtypeRule = (subtype: Ref, type: Ref): ContravariantSubtypeRule => ({ $type: 'contravariant-subtype', subtype, type })

// SECTION Utils

const pushNamespace = (state: State, namespace: Namespace) => { state.namespaces.push(namespace) }

const popNamespace = (state: State) => state.namespaces.pop()

const newNamespace = () => new Map<string, Ref>()

const addNewNamespace = (state: State) => pushNamespace(state, newNamespace())

const addNamespaceRef = (state: State, name: string, ref: Ref) => {
  const namespace = state.namespaces.at(-1)

  assert(O.isSome(namespace))

  namespace.set(name, ref)
}

const newRef = (state: State, type: RefType) => {
  const ref: Ref = { id: state.nextId, type }

  state.nextId += 1

  return ref
}

const hasCurrentNamespaceName = (state: State, name: string) => {
  const namespace = state.namespaces.at(-1)

  assert(O.isSome(namespace))

  return namespace.has(name)
}

const getNameRef = (state: State, name: string) => {
  const namespaces = state.namespaces.toReversed()

  for (const namespace of namespaces) {
    const ref = namespace.get(name)

    if (O.isSome(ref)) {
      return ref
    }
  }

  return O.none
}

const getNameGlobalRef = (state: State, name: string) => state.globalRefs.get(name)

const setNameGlobalRef = (state: State, name: string, ref: Ref) => {
  assert(!state.globalRefs.has(name))

  state.globalRefs.set(name, ref)
}

const setNodeRef = (state: State, node: Node, ref: Ref) => {
  assert(!state.nodesRefs.has(node))

  state.nodesRefs.set(node, ref)
}

const getNodeRef = (state: State, node: Node) => state.nodesRefs.get(node)

const addError = (state: State, error: CompileError) => { state.errors.push(error) }

const addStackNode = (state: State, node: Node) => { state.stack.push(node) }

const popStackNode = (state: State) => { state.stack.pop() }

const setArrowReturnRef = (state: State, arrowRef: Ref, returnRef: Ref) => { state.arrowReturnRefs.set(arrowRef, returnRef) }

const getArrowReturnRef = (state: State, arrowRef: Ref) => state.arrowReturnRefs.get(arrowRef)

const addRule = (state: State, rule: Rule) => { state.rules.push(rule) }

const replaceRef = (ref: Ref, from: Ref, to: Ref) => {
  switch (ref.type) {
    case 'internal':
    case 'external':
    case 'return': {
      return ref === from ? to : ref
    }

    case 'many': {
      ref.elements = ref.elements.map(element => replaceRef(element, from, to))

      return ref
    }

    case 'arrow': {
      ref.params = ref.params.map(param => replaceRef(param, from, to))
      ref.result = replaceRef(ref.result, from, to)

      return ref
    }

    default: F.absurd(ref)
  }
}

const replaceRuleRef = (rule: Rule, from: Ref, to: Ref) => {
  switch (rule.$type) {
    case 'covariant-subtype': {
      return covariantSubtypeRule(replaceRef(rule.subtype, from, to), replaceRef(rule.type, from, to))
    }
    case 'contravariant-subtype': {
      return contravariantSubtypeRule(replaceRef(rule.subtype, from, to), replaceRef(rule.type, from, to))
    }

    default: F.absurd(rule)
  }
}

const extractBasicRefs = (ref: Ref): Array<Ref & { type: Exclude<Ref['type'], 'arrow' | 'many'> }> => {
  switch (ref.type) {
    case 'internal':
    case 'external':
    case 'return': {
      return [ref]
    }

    case 'many': {
      return ref.elements.flatMap(extractBasicRefs)
    }
    case 'arrow': {
      const result = ref.result.type !== 'return' ? [ref.result] : []

      return [...ref.params, ...result].flatMap(extractBasicRefs)
    }

    default: F.absurd(ref)
  }
}

const replaceAllRefOccurrences = (state: State, from: Ref, to: Ref) => {
  state.arrowReturnRefs = new Map(Array.from(state.arrowReturnRefs.entries()).map(([ref1, ref2]) => <const>[replaceRef(ref1, from, to), replaceRef(ref2, from, to)]))
  state.namespaces = state.namespaces.map(namespace => new Map(Array.from(namespace.entries()).map(([name, ref]) => <const>[name, replaceRef(ref, from, to)])))
  state.globalRefs = new Map(Array.from(state.globalRefs.entries()).map(([name, ref]) => <const>[name, replaceRef(ref, from, to)]))
  state.nodesRefs = new Map(Array.from(state.nodesRefs.entries()).map(([node, ref]) => <const>[node, replaceRef(ref, from, to)]))
  state.rules = state.rules.map(rule => replaceRuleRef(rule, from, to))
}

// SECTION Methods

const traverseInfoCrawl = (state: State, node: Node): State => {
  if (state.errors.length !== 0) {
    return state
  }

  addStackNode(state, node)

  switch (node.$type) {
    case 'root-const-statement': {
      addNewNamespace(state)

      traverseInfoCrawl(state, node.value)

      popNamespace(state)

      break
    }

    case 'single-parameter-declaration': {
      if (hasCurrentNamespaceName(state, node.name)) {
        addError(state, duplicateIdentifier(node, node.name))

        break
      }

      const ref = newRef(state, 'internal')

      setNodeRef(state, node, ref)
      addNamespaceRef(state, node.name, ref)

      break
    }

    case 'arrow-expression': {
      const funcRef = newRef(state, 'internal')

      setNodeRef(state, node, funcRef)

      const returnRef = newRef(state, 'return')

      setArrowReturnRef(state, funcRef, returnRef)

      addNewNamespace(state)

      node.params.forEach(param => traverseInfoCrawl(state, param))

      const paramRefs = node.params.map(param => getNodeRef(state, param)).filter(O.isSome)

      addRule(state, covariantSubtypeRule(arrowRef(paramRefs, returnRef), funcRef))

      traverseInfoCrawl(state, node.body)

      popNamespace(state)

      break
    }

    case 'function-call-expression': {
      traverseInfoCrawl(state, node.func)

      for (const param of node.args) {
        traverseInfoCrawl(state, param)
      }

      const funcRef = getNodeRef(state, node.func)

      assert(O.isSome(funcRef))

      const arrowReturnRef = getArrowReturnRef(state, funcRef)

      if (O.isSome(arrowReturnRef)) {
        setNodeRef(state, node, arrowReturnRef)
      } else {
        const paramRefs = node.args.map(param => getNodeRef(state, param)).filter(O.isSome)

        const returnRef = newRef(state, 'internal')

        addRule(state, covariantSubtypeRule(arrowRef(paramRefs, returnRef), funcRef))

        setNodeRef(state, node, returnRef)
      }

      break
    }

    case 'ref-expression': {
      let ref = getNameRef(state, node.name)

      if (O.isNone(ref)) {
        ref = getNameGlobalRef(state, node.name)
      }

      if (O.isNone(ref)) {
        ref = newRef(state, 'external')

        setNameGlobalRef(state, node.name, ref)
        state.globalRefNodes.add(node)
      }

      setNodeRef(state, node, ref)

      break
    }

    case 'const-statement': {
      const ref = newRef(state, 'internal')

      if (hasCurrentNamespaceName(state, node.name)) {
        addError(state, duplicateIdentifier(node, node.name))

        break
      }

      setNodeRef(state, node, ref)
      addNamespaceRef(state, node.name, ref)

      traverseInfoCrawl(state, node.value)

      const valRef = getNodeRef(state, node.value)

      assert(O.isSome(valRef))

      state.rules.push({ $type: 'covariant-subtype', subtype: valRef, type: ref })

      break
    }

    case 'block-statement': {
      addNewNamespace(state)

      for (const statement of node.statements) {
        traverseInfoCrawl(state, statement)
      }

      popNamespace(state)

      break
    }

    case 'return-statement': {
      traverseInfoCrawl(state, node.expression)

      const topFunction = state.stack.findLast(elem => elem.$type === 'arrow-expression')

      assert(O.isSome(topFunction))

      const funcRef = getNodeRef(state, topFunction)

      assert(O.isSome(funcRef))

      const returnRef = getArrowReturnRef(state, funcRef)

      assert(O.isSome(returnRef))

      const exprRef = getNodeRef(state, node.expression)

      assert(O.isSome(exprRef))

      addRule(state, covariantSubtypeRule(exprRef, returnRef))

      break
    }

    default: F.absurd(node)
  }

  popStackNode(state)

  return state
}

const normalizeSubtypeRules = (state: State): Array<Rule> => {
  const result1: Array<CovariantSubtypeRule> = []

  const set = new Set<Ref>

  for (const rule of state.rules) {
    if (rule.$type === 'contravariant-subtype') {
      result1.push(covariantSubtypeRule(rule.subtype, rule.type))
      set.add(rule.type)
    } else {
      result1.push(rule)
    }
  }

  for (const type of set) {
    result1.push(covariantSubtypeRule(newRef(state, 'internal'), type))
  }

  const result: Array<Rule> = []

  const map = new Map<Ref, Array<Ref>>()

  for (const rule of result1) {
    MA.add(map, rule.type, rule.subtype)
  }

  for (const [type, subtypes] of map) {
    const normalizedSubtypes = subtypes.flatMap(subtype => subtype.type === 'many' ? subtype.elements : [subtype])

    result.push(covariantSubtypeRule(normalizedSubtypes.length > 1 ? manyRef(normalizedSubtypes) : normalizedSubtypes[0], type))
  }

  return result
}

const applyRules = (state: State) => {
  state.rules = normalizeSubtypeRules(state)

  while (state.rules.length !== 0) {
    for (const rule of state.rules) {
      // console.dir(rule, { depth: 10 })
      replaceAllRefOccurrences(state, rule.type, rule.subtype)
    }

    state.rules = state.rules.filter(rule => rule.subtype !== rule.type)
  }
}

const getBasicRefs = (state: State) => Array.from(new Set([...state.globalRefs.values(), ...state.nodesRefs.values()].flatMap(extractBasicRefs)))

const normalizeRefs = (state: State) => {
  const refs = getBasicRefs(state)

  refs.forEach((ref, index) => {
    ref.id = index + 1
  })
}

const getDuplicateRootConstStatementErrors = (root: Root) => {
  const errors: Array<CompileError> = []
  const names = new Set<string>()

  for (const statement of root.statements) {
    if (names.has(statement.name)) {
      errors.push(duplicateRootConstStatement(statement))
    }

    names.add(statement.name)
  }

  return errors
}

// TODO: Change any to something
export const compile = (root: Root): Either<Array<CompileError>, Map<RootConstStatement, State>> => {
  const duplicateRootConstStatementErrors = getDuplicateRootConstStatementErrors(root)

  const compiledRoots = root.statements.map(node => <const>[node, traverseInfoCrawl({
    rules: [],
    stack: [],
    nextId: 0,
    errors: [],
    namespaces: [],
    nodesRefs: new Map(),
    globalRefs: new Map(),
    globalRefNodes: new Set(),
    arrowReturnRefs: new Map(),
  }, node)])
  const compiledRootsErrors = compiledRoots.map(data => data[1]).flatMap(state => state.errors)
  const errors = [...duplicateRootConstStatementErrors, ...compiledRootsErrors]

  if (errors.length !== 0) {
    return E.left(errors)
  }

  for (const [_, state] of compiledRoots) {
    applyRules(state)

    normalizeRefs(state)
  }

  return E.right(new Map(compiledRoots))
}

// MODULE Code generator

// SECTION Library

const capitalize = (string: string) => string.charAt(0).toUpperCase() + string.slice(1)

const sortByLengthDesc = (array: Array<string>) => array.toSorted((string1, string2) => {
  const length1 = string1.length
  const length2 = string2.length

  return Number(length1 < length2) - Number(length2 < length1)
})

// SECTION Methods

export const codegen = (nodes: Map<RootConstStatement, State>) => Array.from(nodes.entries()).map(([statement, state]) => codegenStatement(statement, state)).join('\n\n')

const codegenStatement = (statement: RootConstStatement, state: State) => {
  if (state.globalRefs.size === 0) {
    return codegenBody(statement, state)
  }

  return `${codegenType(statement, state)}\n\n${codegenBody(statement, state)}`
}

const codegenType = (statement: RootConstStatement, state: State) => {
  const refs = getBasicRefs(state).map(ref => `$${ref.id}`).toSorted()
  return `type $${capitalize(statement.name)}<${refs.join(', ')}> = {
${sortByLengthDesc(Array.from(state.globalRefs.entries()).map(([key, ref]) => `  ${key}: ${codegenRef(ref)},`)).join('\n')}
}`
}

const codegenRef = (ref: Ref): string => {
  switch (ref.type) {
    case 'internal':
    case 'external':
    case 'return': {
      return `$${ref.id}`
    }
    case 'many': {
      const separator = ref.elements.some(element => element.type === 'arrow') ? '&' : '|'

      return ref.elements.map(codegenRef).join(` ${separator} `)
    }

    case 'arrow': {
      const params = ref.params.length !== 1 ?
        ref.params.map((param, index) => `p${index + 1}: ${codegenRef(param)}`).join(', ')
        : `p: ${codegenRef(ref.params.at(0)!)}`

      return `(${params}) => ${codegenRef(ref.result)}`
    }

    default: F.absurd(ref)
  }
}

const codegenBody = (statement: RootConstStatement, state: State) => codegenNode(statement, state, 0)

const codegenNode = (node: Node, state: State, offset: number): string => {
  switch (node.$type) {
    case 'root-const-statement': {
      const refs = getBasicRefs(state).map(ref => `$${ref.id}`).toSorted()
      const context = state.globalRefs.size !== 0 ? `($: $${capitalize(node.name)}<${refs.join(', ')}>) => ` : ''

      return `const ${node.name} = <${refs.join(', ')}>${context}${codegenNode(node.value, state, offset)}`
    }

    case 'single-parameter-declaration': {
      const ref = getNodeRef(state, node)

      assert(O.isSome(ref))

      return `${node.name}: ${codegenRef(ref)}`
    }

    case 'arrow-expression': {
      return `(${node.params.map(param => codegenNode(param, state, offset)).join(', ')}) => ${codegenNode(node.body, state, offset)}`
    }

    case 'function-call-expression': {
      return `${codegenNode(node.func, state, offset)}(${node.args.map(param => codegenNode(param, state, offset)).join(', ')})`
    }

    case 'ref-expression': {
      return state.globalRefNodes.has(node) ? `$.${node.name}` : node.name
    }

    case 'const-statement': {
      return `const ${node.name} = ${codegenNode(node.value, state, offset)}`
    }

    case 'block-statement': {
      return '{\n' + node.statements.map(statement => `${' '.repeat(offset + 2)}${codegenNode(statement, state, offset + 2)}\n`).join('') + ' '.repeat(offset) + '}'
    }

    case 'return-statement': {
      return `return ${codegenNode(node.expression, state, offset)}`
    }

    default: F.absurd(node)
  }
}
