import { RootConstStatement } from './terms.ts'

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
