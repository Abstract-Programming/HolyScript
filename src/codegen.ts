import { getResolvedTypeGenerics, getUniqueResolvedTypeGenerics, isResolvedUnion, isResolvedUnknown, ResolvedArrow, ResolvedBoolean, ResolvedGeneric, ResolvedIntersection, ResolvedPromise, ResolvedType, ResolvedUnion, ResolvedUnknown, ResolvedVoid, uniqueResolvedTypes } from './resolved-types.ts'
import { Expression, isBlockStatement, isIfStatement, RefExpression, RootConstStatement, Term, TraversableTerm } from './terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { emitType } from './frontend/builder.ts'
import { VarPolarity } from './polarity.ts'
import { zipArrays } from './utils.ts'
import { TypeVar } from './types.ts'
import assert from 'node:assert'

// MODULE Code generator

// SECTION Types

export type CodegenData = {
  polarities: ReadonlyMap<number, VarPolarity>
  instantiatedGenericIds: Map<number, number>
  globalsTypes: ReadonlyMap<string, TypeVar>
  refsToGlobal: ReadonlySet<RefExpression>
  termsTypes: ReadonlyMap<Term, TypeVar>
  inlinedGenerics: Set<number>
  nextId: number
}

// SECTION Library

const capitalize = (string: string) => string.charAt(0).toUpperCase() + string.slice(1)

const serializeResolvedGenericToCode = (type: ResolvedGeneric, state: CodegenData): string => state.instantiatedGenericIds.has(type.id) ? `$${getInstantiatedGenericId(type, state)}` : serializeResolvedTypeToCode(type.upperBound, state)

const serializeResolvedArrowToCode = (type: ResolvedArrow, state: CodegenData): string => `((${type.params.map((param, i) => `p${i}: ${serializeResolvedTypeToCode(param, state)}`).join(', ')}) => ${serializeResolvedTypeToCode(type.result, state)})`

const serializeResolvedUnionToCode = (type: ResolvedUnion, state: CodegenData): string => type.members.map(type => serializeResolvedTypeToCode(type, state)).join(' | ')

const serializeResolvedIntersectionToCode = (type: ResolvedIntersection, state: CodegenData): string => type.members.map(type => {
  const serialized = serializeResolvedTypeToCode(type, state)

  return isResolvedUnion(type) ? `(${serialized})` : serialized
}).join(' & ')

const serializeResolvedVoidToCode = (_type: ResolvedVoid): string => 'void'

const serializeResolvedBooleanToCode = (_type: ResolvedBoolean): string => 'boolean'

const serializeResolvedUnknownToCode = (_type: ResolvedUnknown): string => 'unknown'

const serializeResolvedPromiseToCode = (type: ResolvedPromise, state: CodegenData): string => `Promise<${serializeResolvedTypeToCode(type.inner, state)}>`

export const serializeResolvedTypeToCode = (type: ResolvedType, state: CodegenData): string => {
  switch (type.kind) {
    case 'generic': return serializeResolvedGenericToCode(type, state)
    case 'arrow': return serializeResolvedArrowToCode(type, state)
    case 'union': return serializeResolvedUnionToCode(type, state)
    case 'intersection': return serializeResolvedIntersectionToCode(type, state)
    case 'void': return serializeResolvedVoidToCode(type)
    case 'boolean': return serializeResolvedBooleanToCode(type)
    case 'unknown': return serializeResolvedUnknownToCode(type)
    case 'promise': return serializeResolvedPromiseToCode(type, state)
    default: F.absurd(type)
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

const getGenericsToKeep = (state: CodegenData, generics: ReadonlyArray<ResolvedGeneric>) => {
  const genericsToHandle = Array.from(generics)
  const genericsToKeep = new Set<ResolvedGeneric>()
  const knownGenerics = new Set([
    ...genericsToHandle.map(generic => generic.id),
    ...state.instantiatedGenericIds.keys(),
  ])

  for (const generic of genericsToHandle) {
    if (state.inlinedGenerics.has(generic.id)) {
      continue
    }

    const innerGenerics = getUniqueResolvedTypeGenerics(generic.upperBound)
    const unknownGenerics = innerGenerics.filter(generic => !knownGenerics.has(generic.id))

    unknownGenerics.reverse()

    const genericIndex = genericsToHandle.indexOf(generic)

    for (const generic of unknownGenerics) {
      genericsToHandle.splice(genericIndex + 1, 0, generic)
      knownGenerics.add(generic.id)
    }

    if (unknownGenerics.length === 0) {
      genericsToKeep.add(generic)
    } else {
      state.inlinedGenerics.add(generic.id)
    }
  }

  return Array.from(genericsToKeep)
}

// SECTION Methods

export const codegen = (nodes: Map<RootConstStatement, CodegenData>) => Array.from(nodes.entries()).map(([statement, state]) => codegenStatement(statement, state)).join('\n\n')

const codegenStatement = (statement: RootConstStatement, state: CodegenData) => {
  if (state.globalsTypes.size === 0) {
    return codegenBody(statement, state)
  }

  return `${codegenEnv(statement, state)}\n\n${codegenBody(statement, state)}`
}

const codegenEnv = (statement: RootConstStatement, state: CodegenData) => {
  const emittedGlobals = Array.from(state.globalsTypes.entries()).toSorted().map(([_, type]) => emitType(type, state.polarities))
  const rawGenerics = uniqueResolvedTypes(emittedGlobals.flatMap(getResolvedTypeGenerics))

  const globalGenerics = getGenericsToKeep(state, rawGenerics)

  for (const type of globalGenerics) {
    getInstantiatedGenericId(type, state)
  }

  const types = globalGenerics.toSorted((x, y) => getInstantiatedGenericId(x, state) - getInstantiatedGenericId(y, state)).map(type => {
    const typeBase = serializeResolvedTypeToCode(type, state)

    return isResolvedUnknown(type.upperBound) ? typeBase : `${typeBase} extends ${serializeResolvedTypeToCode(type.upperBound, state)}`
  })

  const angleRefs = types.length !== 0 ? `<${types.join(', ')}>` : ''

  return `export type $${capitalize(statement.name)}${angleRefs} = {
${Array.from(zipArrays(Array.from(state.globalsTypes.keys()).toSorted(), emittedGlobals, (key, type) => `  ${key}: ${serializeResolvedTypeToCode(type, state)},`)).join('\n')}
}`
}

const codegenBody = (statement: RootConstStatement, state: CodegenData) => codegenNode(statement, { ...state, instantiatedGenericIds: new Map(), inlinedGenerics: new Set(), nextId: 1 }, 0)

const shouldPutSemicolonAfterExpression = (expression: Expression): boolean => expression.type === 'arrow-expression' && (
  expression.body.type === 'block-statement' || shouldPutSemicolonAfterExpression(expression.body)
)

const codegenNode = (term: TraversableTerm, state: CodegenData, offset: number): string => {
  switch (term.type) {
    case 'root-const-statement': {
      const emittedGlobals = Array.from(state.globalsTypes.entries()).toSorted().map(([_, type]) => emitType(type, state.polarities))
      const rawGenerics = uniqueResolvedTypes(emittedGlobals.flatMap(getResolvedTypeGenerics))

      const globalGenerics = getGenericsToKeep(state, rawGenerics)

      for (const type of globalGenerics) {
        getInstantiatedGenericId(type, state)
      }

      const angleTypes = globalGenerics.toSorted((x, y) => getInstantiatedGenericId(x, state) - getInstantiatedGenericId(y, state)).map(type => {
        const typeBase = serializeResolvedTypeToCode(type, state)

        return isResolvedUnknown(type.upperBound) ? typeBase : `${typeBase} extends ${serializeResolvedTypeToCode(type.upperBound, state)}`
      })

      const refs = globalGenerics.toSorted((x, y) => getInstantiatedGenericId(x, state) - getInstantiatedGenericId(y, state)).map(type => serializeResolvedTypeToCode(type, state))

      const context = state.globalsTypes.size !== 0
        ? angleTypes.length !== 0 ? `<${angleTypes.join(', ')}>($: $${capitalize(term.name)}<${refs.join(', ')}>) => `
          : `($: $${capitalize(term.name)}) => `
        : ''

      return `export const $${term.name} = ${context}${codegenNode(term.value, state, offset)}`
    }

    case 'regular-parameter-declaration': {
      F.never()
    }

    case 'arrow-expression': {
      const paramTypes = term.params.map(term => {
        const paramType = state.termsTypes.get(term)

        assert(O.isSome(paramType))

        return emitType(paramType, state.polarities)
      })

      const rawGenerics = uniqueResolvedTypes(paramTypes.flatMap(getResolvedTypeGenerics))
      const generics = getGenericsToKeep(state, rawGenerics.filter(ref => !state.instantiatedGenericIds.has(ref.id)))

      for (const generic of generics) {
        getInstantiatedGenericId(generic, state)
      }

      const angleTypes = generics.toSorted((x, y) => getInstantiatedGenericId(x, state) - getInstantiatedGenericId(y, state)).map(type => {
        const typeBase = serializeResolvedTypeToCode(type, state)

        return isResolvedUnknown(type.upperBound) ? typeBase : `${typeBase} extends ${serializeResolvedTypeToCode(type.upperBound, state)}`
      })

      const angleTypesString = angleTypes.length !== 0 ? `<${angleTypes.join(', ')}>` : ''

      return `${term.async ? 'async ' : ''}${angleTypesString}(${zipArrays(term.params, paramTypes, (param, type) => `${param.name}: ${serializeResolvedTypeToCode(type, state)}`).join(', ')}) => ${codegenNode(term.body, state, offset)}`
    }

    case 'function-call-expression': {
      return `${codegenNode(term.func, state, offset)}(${term.args.map(param => codegenNode(param, state, offset)).join(', ')})`
    }

    case 'ref-expression': {
      return state.refsToGlobal.has(term) ? `$.${term.name}` : term.name
    }

    case 'let-statement': {
      const type = state.termsTypes.get(term)

      assert(O.isSome(type))

      const emittedType = emitType(type, state.polarities)

      const typeAnnotation = serializeResolvedTypeToCode(emittedType, state)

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
