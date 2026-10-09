import { getResolvedTypeGenerics, isResolvedUnion, isResolvedUnknown, ResolvedArrow, ResolvedBoolean, ResolvedGeneric, ResolvedIntersection, ResolvedPromise, ResolvedType, ResolvedUnion, ResolvedUnknown, ResolvedVoid, uniqueResolvedTypes } from './resolved-types.ts'
import { Expression, isBlockStatement, isIfStatement, RefExpression, RootConstStatement, Term, TraversableTerm } from './terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { emitSignatures } from './frontend/builder.ts'
import { isArray, zipArrays } from './utils.ts'
import { VarPolarity } from './polarity.ts'
import { TypeVar } from './types.ts'
import assert from 'node:assert'

// MODULE Code generator

// SECTION Types

export type CodegenData = {
  globalsTypes: ReadonlyMap<string, TypeVar>
  instantiatedGenericIds: Map<number, number>
  nextId: number
  polarities: ReadonlyMap<number, VarPolarity>
  refsToGlobal: ReadonlySet<RefExpression>
  termsTypes: ReadonlyMap<Term, TypeVar>
}

// SECTION Library

const capitalize = (string: string) => string.charAt(0).toUpperCase() + string.slice(1)

const serializeResolvedGenericToCode = (type: ResolvedGeneric, state: CodegenData): string => `$${getInstantiatedGenericId(type, state)}`

const serializeResolvedArrowToCode = (type: ResolvedArrow, state: CodegenData): string => `((${type.params.map((param, i) => `p${i}: ${serializeResolvedTypeToCode(param, state)}`).join(', ')}) => ${serializeResolvedTypeToCode(type.result, state)})`

const serializeResolvedUnionToCode = (type: ResolvedUnion, state: CodegenData): string => type.members.map((member) => serializeResolvedTypeToCode(member, state)).join(' | ')

const serializeResolvedIntersectionToCode = (type: ResolvedIntersection, state: CodegenData): string => type.members.map((member) => {
  const serialized = serializeResolvedTypeToCode(member, state)

  return isResolvedUnion(member) ? `(${serialized})` : serialized
}).join(' & ')

const serializeResolvedVoidToCode = (_type: ResolvedVoid): string => 'void'

const serializeResolvedBooleanToCode = (_type: ResolvedBoolean): string => 'boolean'

const serializeResolvedUnknownToCode = (_type: ResolvedUnknown): string => 'unknown'

const serializeResolvedPromiseToCode = (type: ResolvedPromise, state: CodegenData): string => `Promise<${serializeResolvedTypeToCode(type.inner, state)}>`

export const serializeResolvedTypeToCode = (type: ResolvedType, state: CodegenData): string => {
  switch (type.kind) {
    case 'arrow': {
      return serializeResolvedArrowToCode(type, state)
    }

    case 'boolean': {
      return serializeResolvedBooleanToCode(type)
    }

    case 'generic': {
      return serializeResolvedGenericToCode(type, state)
    }

    case 'intersection': {
      return serializeResolvedIntersectionToCode(type, state)
    }

    case 'promise': {
      return serializeResolvedPromiseToCode(type, state)
    }

    case 'union': {
      return serializeResolvedUnionToCode(type, state)
    }

    case 'unknown': {
      return serializeResolvedUnknownToCode(type)
    }

    case 'void': {
      return serializeResolvedVoidToCode(type)
    }

    default: {
      return type satisfies never
    }
  }
}

// SECTION Utils

const getInstantiatedGenericId = (type: ResolvedGeneric, state: CodegenData) => {
  if (!state.instantiatedGenericIds.has(type.id)) {
    state.instantiatedGenericIds.set(type.id, state.nextId++)
  }

  const typeId = state.instantiatedGenericIds.get(type.id)

  assert(O.isSome(typeId))

  // return type.id
  return typeId
}

// SECTION Methods

export const codegen = (nodes: Map<RootConstStatement, CodegenData>) => Array.from(nodes.entries(), ([statement, state]) => codegenStatement(statement, state)).join('\n\n')

const codegenStatement = (statement: RootConstStatement, state: CodegenData) => {
  if (state.globalsTypes.size === 0) {
    return codegenBody(statement, state)
  }

  return `${codegenEnv(statement, state)}\n\n${codegenBody(statement, state)}`
}

const codegenEnv = (statement: RootConstStatement, state: CodegenData) => {
  const emittedGlobals = Array.from(state.globalsTypes.entries()).toSorted((x, y) => x[0].localeCompare(y[0])).map(([_, type]) => emitType(type, state.polarities))
  const globalGenerics = uniqueResolvedTypes(emittedGlobals.flatMap(getResolvedTypeGenerics))

  for (const type of globalGenerics) {
    getInstantiatedGenericId(type, state)
  }

  const types = globalGenerics.toSorted((x, y) => getInstantiatedGenericId(x, state) - getInstantiatedGenericId(y, state)).map((type) => {
    const typeBase = serializeResolvedTypeToCode(type, state)

    return isResolvedUnknown(type.upperBound) ? typeBase : `${typeBase} extends ${serializeResolvedTypeToCode(type.upperBound, state)}`
  })

  const angleRefs = types.length === 0 ? '' : `<${types.join(', ')}>`

  return `export type $${capitalize(statement.name)}${angleRefs} = {
${Array.from(zipArrays(Array.from(state.globalsTypes.keys()).toSorted((x, y) => x[0].localeCompare(y[0])), emittedGlobals, (key, type) => `  ${key}: ${serializeResolvedTypeToCode(type, state)}`)).join('\n')}
}`
}

const codegenBody = (statement: RootConstStatement, state: CodegenData) => codegenNode(statement, { ...state, instantiatedGenericIds: new Map(), nextId: 1 }, 0)

const shouldPutSemicolonAfterExpression = (expression: Expression): boolean => expression.type === 'arrow-expression' && (
  expression.body.type === 'block-statement' || shouldPutSemicolonAfterExpression(expression.body)
)

const codegenNode = (term: TraversableTerm, state: CodegenData, offset: number): string => {
  switch (term.type) {
    case 'and-expression': {
      return `(${codegenNode(term.left, state, offset)} && ${codegenNode(term.right, state, offset)})`
    }

    case 'arrow-expression': {
      const paramTypes = term.params.map((param) => {
        const paramType = state.termsTypes.get(param)

        assert(O.isSome(paramType))

        return emitType(paramType, state.polarities)
      })

      const rawGenerics = uniqueResolvedTypes(paramTypes.flatMap(getResolvedTypeGenerics))
      const generics = rawGenerics.filter((ref) => !state.instantiatedGenericIds.has(ref.id))

      for (const generic of generics) {
        getInstantiatedGenericId(generic, state)
      }

      const angleTypes = generics.toSorted((x, y) => getInstantiatedGenericId(x, state) - getInstantiatedGenericId(y, state)).map((type) => {
        const typeBase = serializeResolvedTypeToCode(type, state)

        return isResolvedUnknown(type.upperBound) ? typeBase : `${typeBase} extends ${serializeResolvedTypeToCode(type.upperBound, state)}`
      })

      const angleTypesString = angleTypes.length === 0 ? '' : `<${angleTypes.join(', ')}>`

      return `${term.async ? 'async ' : ''}${angleTypesString}(${zipArrays(term.params, paramTypes, (param, type) => `${param.name}: ${serializeResolvedTypeToCode(type, state)}`).join(', ')}) => ${codegenNode(term.body, state, offset)}`
    }

    case 'assignment-expression': {
      return `${term.target.name} = ${codegenNode(term.value, state, 0)}`
    }

    case 'await-expression': {
      return `(await ${codegenNode(term.expression, state, offset)})`
    }

    case 'basic-for-statement': {
      const init = O.isSome(term.init) ? (isArray(term.init) ? term.init.map((expr) => codegenNode(expr, state, 0)).join(', ') : codegenNode(term.init, state, 0)).replace(/;$/u, '') : ''
      const condition = O.isSome(term.condition) ? codegenNode(term.condition, state, offset) : ''
      const update = O.isSome(term.update) ? term.update.map((expr) => codegenNode(expr, state, 0)).join(', ').replace(/;$/u, '') : ''

      return `for (${init};${O.isSome(term.condition) ? ' ' : ''}${condition};${O.isSome(term.update) ? ' ' : ''}${update})${isBlockStatement(term.body) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    case 'block-statement': {
      return term.statements.length > 0 ? (`{\n${term.statements.map((statement) => `${' '.repeat(offset + 2)}${codegenNode(statement, state, offset + 2)}\n`).join('')}${' '.repeat(offset)}}`) : '{ }'
    }

    case 'const-declarator': {
      return `${term.name} = ${codegenNode(term.value, state, offset)}`
    }

    case 'const-statement': {
      const lastValue = term.declarators.at(-1)?.value

      assert(O.isSome(lastValue))

      return `const ${term.declarators.map((declarator) => codegenNode(declarator, state, offset)).join(', ')}${shouldPutSemicolonAfterExpression(lastValue) ? '' : ';'}`
    }

    case 'do-while-statement': {
      return `do ${codegenNode(term.body, state, offset)} while (${codegenNode(term.condition, state, offset)});`
    }

    case 'empty-return-statement': {
      return 'return;'
    }

    case 'expression-statement': {
      return `${codegenNode(term.expression, state, offset)};`
    }

    case 'for-of-statement': {
      return term satisfies never
    }

    case 'function-call-expression': {
      return `${codegenNode(term.func, state, offset)}(${term.args.map((param) => codegenNode(param, state, offset)).join(', ')})`
    }

    case 'if-statement': {
      return `if (${codegenNode(term.condition, state, offset)})${isBlockStatement(term.thenStatement) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.thenStatement, state, offset)}${O.isSome(term.elseStatement) ? `${isBlockStatement(term.thenStatement) ? ' else' : `\n${' '.repeat(offset)}else`}${isBlockStatement(term.elseStatement) || isIfStatement(term.elseStatement) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.elseStatement, state, offset)}` : ''}`
    }

    case 'let-declarator': {
      return `${term.name} = ${codegenNode(term.value, state, offset)}`
    }

    case 'let-statement': {
      const lastValue = term.declarators.at(-1)?.value

      assert(O.isSome(lastValue))

      return `let ${term.declarators.map((declarator) => codegenNode(declarator, state, offset)).join(', ')}${shouldPutSemicolonAfterExpression(lastValue) ? '' : ';'}`
    }

    case 'negation-expression': {
      return `!${codegenNode(term.expression, state, offset)}`
    }

    case 'or-expression': {
      return `(${codegenNode(term.left, state, offset)} || ${codegenNode(term.right, state, offset)})`
    }

    case 'ref-expression': {
      return state.refsToGlobal.has(term) ? `$.${term.name}` : term.name
    }

    case 'regular-parameter-declaration': {
      return F.never()
    }

    case 'return-statement': {
      return `return ${codegenNode(term.expression, state, offset)}${shouldPutSemicolonAfterExpression(term.expression) ? '' : ';'}`
    }

    case 'root-const-statement': {
      const emittedGlobals = Array.from(state.globalsTypes.entries()).toSorted((x, y) => x[0].localeCompare(y[0])).map(([_, type]) => emitType(type, state.polarities))
      const globalGenerics = uniqueResolvedTypes(emittedGlobals.flatMap(getResolvedTypeGenerics))

      for (const type of globalGenerics) {
        getInstantiatedGenericId(type, state)
      }

      const angleTypes = globalGenerics.toSorted((x, y) => getInstantiatedGenericId(x, state) - getInstantiatedGenericId(y, state)).map((type) => {
        const typeBase = serializeResolvedTypeToCode(type, state)

        return isResolvedUnknown(type.upperBound) ? typeBase : `${typeBase} extends ${serializeResolvedTypeToCode(type.upperBound, state)}`
      })

      const refs = globalGenerics.toSorted((x, y) => getInstantiatedGenericId(x, state) - getInstantiatedGenericId(y, state)).map((type) => serializeResolvedTypeToCode(type, state))

      const context = state.globalsTypes.size > 0
        ? angleTypes.length > 0
          ? `<${angleTypes.join(', ')}>($: $${capitalize(term.name)}<${refs.join(', ')}>) => `
          : `($: $${capitalize(term.name)}) => `
        : ''

      return `export const $${term.name} = ${context}${codegenNode(term.value, state, offset)}`
    }

    case 'while-statement': {
      return `while (${codegenNode(term.condition, state, offset)})${isBlockStatement(term.body) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    default: {
      return term satisfies never
    }
  }
}
