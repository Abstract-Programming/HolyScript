import { ArrowRef, BooleanRef, ExprRef, getExprRefs, IntersectionRef, isExprRef, isUnionRef, PromiseRef, Ref, UnionRef, uniqueRefs, VoidRef } from './references.ts'
import { Expression, isBlockStatement, isIfStatement, RootConstStatement, Term, TraversableTerm } from './terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// MODULE Code generator

// SECTION Types

export type CodegenData = {
  refAssignability: ReadonlyMap<number, Ref>
  instantiatedRefIds: Map<number, number>
  globalsRefs: ReadonlyMap<string, Ref>
  termsRefs: ReadonlyMap<Term, Ref>
  refsToGlobal: ReadonlySet<Term>
  nextId: number
}

// SECTION Library

const capitalize = (string: string) => string.charAt(0).toUpperCase() + string.slice(1)

const serializeExprRefToCode = (ref: ExprRef, state: CodegenData): string => `$${getInstantiatedRefId(ref, state)}`

const serializeArrowRefToCode = (ref: ArrowRef, state: CodegenData): string => `((${ref.params.map((param, i) => `p${i}: ${serializeRefToCode(param, state)}`).join(', ')}) => ${serializeRefToCode(ref.result, state)})`

const serializeUnionRefToCode = (ref: UnionRef, state: CodegenData): string => ref.refs.map(ref => serializeRefToCode(ref, state)).join(' | ')

const serializeIntersectionRefToCode = (ref: IntersectionRef, state: CodegenData): string => ref.refs.map(ref => {
  const serialized = serializeRefToCode(ref, state)

  return isUnionRef(ref) ? `(${serialized})` : serialized
}).join(' & ')

const serializeVoidRefToCode = (_ref: VoidRef): string => 'void'

const serializeBooleanRefToCode = (_ref: BooleanRef): string => 'boolean'

const serializePromiseRefToCode = (ref: PromiseRef, state: CodegenData): string => `Promise<${serializeRefToCode(ref.ref, state)}>`

export const serializeRefToCode = (ref: Ref, state: CodegenData): string => {
  switch (ref.type) {
    case 'expr': return serializeExprRefToCode(ref, state)
    case 'arrow': return serializeArrowRefToCode(ref, state)
    case 'union': return serializeUnionRefToCode(ref, state)
    case 'intersection': return serializeIntersectionRefToCode(ref, state)
    case 'void': return serializeVoidRefToCode(ref)
    case 'boolean': return serializeBooleanRefToCode(ref)
    case 'promise': return serializePromiseRefToCode(ref, state)
    default: F.absurd(ref)
  }
}

// SECTION Utils

const getInstantiatedRefId = (ref: ExprRef, state: CodegenData) => {
  if (!state.instantiatedRefIds.has(ref.id)) {
    state.instantiatedRefIds.set(ref.id, state.nextId++)
  }

  const refId = state.instantiatedRefIds.get(ref.id)

  assert(O.isSome(refId))

  // return ref.id
  return refId
}

// SECTION Methods

export const codegen = (nodes: Map<RootConstStatement, CodegenData>) => Array.from(nodes.entries()).map(([statement, state]) => codegenStatement(statement, state)).join('\n\n')

const codegenStatement = (statement: RootConstStatement, state: CodegenData) => {
  if (state.globalsRefs.size === 0) {
    return codegenBody(statement, state)
  }

  return `${codegenEnv(statement, state)}\n\n${codegenBody(statement, state)}`
}

const codegenEnv = (statement: RootConstStatement, state: CodegenData) => {
  const globalExprRefs = uniqueRefs(Array.from(state.globalsRefs.values()).flatMap(getExprRefs))

  for (const ref of globalExprRefs) {
    getInstantiatedRefId(ref, state)
  }

  const refs = globalExprRefs.toSorted((x, y) => getInstantiatedRefId(x, state) - getInstantiatedRefId(y, state)).map(ref => {
    const refBase = serializeRefToCode(ref, state)

    const assignableRef = state.refAssignability.get(ref.id)

    return O.isSome(assignableRef) ? `${refBase} extends ${serializeRefToCode(assignableRef, state)}` : refBase
  })

  const angleRefs = refs.length !== 0 ? `<${refs.join(', ')}>` : ''

  return `export type $${capitalize(statement.name)}${angleRefs} = {
${Array.from(state.globalsRefs.entries()).map(([key, ref]) => `  ${key}: ${serializeRefToCode(ref, state)},`).join('\n')}
}`
}

const codegenBody = (statement: RootConstStatement, state: CodegenData) => codegenNode(statement, state, 0)

const shouldPutSemicolonAfterExpression = (expression: Expression): boolean => expression.type === 'arrow-expression' && (
  expression.body.type === 'block-statement' || shouldPutSemicolonAfterExpression(expression.body)
)

const codegenNode = (term: TraversableTerm, state: CodegenData, offset: number): string => {
  switch (term.type) {
    case 'root-const-statement': {
      const globalExprRefs = uniqueRefs(Array.from(state.globalsRefs.values()).flatMap(getExprRefs))

      for (const ref of globalExprRefs) {
        getInstantiatedRefId(ref, state)
      }

      const angleRefs = globalExprRefs.toSorted((x, y) => getInstantiatedRefId(x, state) - getInstantiatedRefId(y, state)).map(ref => {
        const refBase = serializeRefToCode(ref, state)

        const assignableRef = state.refAssignability.get(ref.id)

        return O.isSome(assignableRef) ? `${refBase} extends ${serializeRefToCode(assignableRef, state)}` : refBase
      })

      const refs = globalExprRefs.toSorted((x, y) => getInstantiatedRefId(x, state) - getInstantiatedRefId(y, state)).map(ref => serializeRefToCode(ref, state))

      const context = state.globalsRefs.size !== 0
        ? angleRefs.length !== 0 ? `<${angleRefs.join(', ')}>($: $${capitalize(term.name)}<${refs.join(', ')}>) => `
          : `($: $${capitalize(term.name)}) => `
        : ''

      return `export const $${term.name} = ${context}${codegenNode(term.value, state, offset)}`
    }

    case 'regular-parameter-declaration': {
      const ref = state.termsRefs.get(term)

      assert(O.isSome(ref))

      return `${term.name}: ${serializeRefToCode(ref, state)}`
    }

    case 'arrow-expression': {
      const paramRefs = term.params.map(term => state.termsRefs.get(term))

      assert(paramRefs.every(O.isSome))

      const exprRefs = uniqueRefs(paramRefs.flatMap(getExprRefs))

      const refs = exprRefs.filter(ref => !state.instantiatedRefIds.has(ref.id))

      for (const ref of exprRefs) {
        getInstantiatedRefId(ref, state)
      }

      const angleRefs = refs.toSorted((x, y) => getInstantiatedRefId(x, state) - getInstantiatedRefId(y, state)).map(ref => {
        const refBase = serializeRefToCode(ref, state)

        const assignableRef = state.refAssignability.get(ref.id)

        return O.isSome(assignableRef) ? `${refBase} extends ${serializeRefToCode(assignableRef, state)}` : refBase
      })

      const angleRefsString = angleRefs.length !== 0 ? `<${angleRefs.join(', ')}>` : ''

      return `${term.async ? 'async ' : ''}${angleRefsString}(${term.params.map(param => codegenNode(param, state, offset)).join(', ')}) => ${codegenNode(term.body, state, offset)}`
    }

    case 'function-call-expression': {
      return `${codegenNode(term.func, state, offset)}(${term.args.map(param => codegenNode(param, state, offset)).join(', ')})`
    }

    case 'ref-expression': {
      return state.refsToGlobal.has(term) ? `$.${term.name}` : term.name
    }

    case 'let-statement': {
      const varRef = state.termsRefs.get(term)

      assert(O.isSome(varRef))

      const typeAnnotation = serializeRefToCode(varRef, state)

      return `let ${term.name}: ${typeAnnotation} = ${codegenNode(term.value, state, offset)}${shouldPutSemicolonAfterExpression(term.value) ? '' : ';'}`
    }

    case 'assignment-statement': {
      return `${term.target.name} = ${codegenNode(term.value, state, offset)}${shouldPutSemicolonAfterExpression(term.value) ? '' : ';'}`
    }

    case 'const-statement': {
      return `const ${term.name} = ${codegenNode(term.value, state, offset)}${shouldPutSemicolonAfterExpression(term.value) ? '' : ';'}`
    }

    case 'block-statement': {
      return term.statements.length !== 0 ? ('{\n' + term.statements.map(statement => `${' '.repeat(offset + 2)}${codegenNode(statement, state, offset + 2)}\n`).join('') + ' '.repeat(offset) + '}') : '{ }'
    }

    case 'return-statement': {
      return `return ${codegenNode(term.expression, state, offset)}${shouldPutSemicolonAfterExpression(term.expression) ? '' : ';'}`
    }

    case 'if-statement': {
      return `if (${codegenNode(term.condition, state, offset)})${isBlockStatement(term.thenStatement) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.thenStatement, state, offset)}${O.isSome(term.elseStatement) ? `${isBlockStatement(term.thenStatement) ? ' else' : `\n${' '.repeat(offset)}else`}${isBlockStatement(term.elseStatement) || isIfStatement(term.elseStatement) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.elseStatement, state, offset)}` : ''}`
    }

    case 'empty-return-statement': {
      return 'return;'
    }

    case 'expression-statement': {
      return `${codegenNode(term.expression, state, offset)};`
    }

    case 'while-statement': {
      return `while (${codegenNode(term.condition, state, offset)})${isBlockStatement(term.body) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    case 'do-while-statement': {
      return `do ${codegenNode(term.body, state, offset)} while (${codegenNode(term.condition, state, offset)});`
    }

    case 'basic-for-statement': {
      const init = O.isSome(term.init) ? codegenNode(term.init, state, offset).replace(/;$/, '') : ''
      const condition = O.isSome(term.condition) ? codegenNode(term.condition, state, offset) : ''
      const update = O.isSome(term.update) ? codegenNode(term.update, state, offset).replace(/;$/, '') : ''

      return `for (${init};${O.isSome(term.condition) ? ' ' : ''}${condition};${O.isSome(term.update) ? ' ' : ''}${update})${isBlockStatement(term.body) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    case 'negation-expression': {
      return `!${codegenNode(term.expression, state, offset)}`
    }

    case 'and-expression': {
      return `(${codegenNode(term.left, state, offset)} && ${codegenNode(term.right, state, offset)})`
    }

    case 'or-expression': {
      return `(${codegenNode(term.left, state, offset)} || ${codegenNode(term.right, state, offset)})`
    }

    case 'await-expression': {
      return `(await ${codegenNode(term.expression, state, offset)})`
    }

    default: F.absurd(term)
  }
}
