import { getAtomicRefs, isExprRef, isParamRef, Ref, serializeRefToCode, uniqueRefs } from './references.ts'
import { Expression, RootConstStatement, Term, TraversableTerm } from './terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { NamespaceEntry } from './frontend.ts'
import assert from 'node:assert'

// MODULE Code generator

// SECTION Types

export type CodegenData = {
  globalEntries: Map<string, NamespaceEntry>
  refAssignability: Map<number, Ref>
  instantiatedRefIds: Set<number>
  termsRefs: Map<Term, Ref>
  globalTerms: Set<Term>
}

// SECTION Library

const capitalize = (string: string) => string.charAt(0).toUpperCase() + string.slice(1)

const sortByLengthDesc = (array: Array<string>) => array.toSorted((string1, string2) => {
  const length1 = string1.length
  const length2 = string2.length

  return Number(length1 < length2) - Number(length2 < length1)
})

// SECTION Methods

export const codegen = (nodes: Map<RootConstStatement, CodegenData>) => Array.from(nodes.entries()).map(([statement, state]) => codegenStatement(statement, state)).join('\n\n')

const codegenStatement = (statement: RootConstStatement, state: CodegenData) => {
  if (state.globalEntries.size === 0) {
    return codegenBody(statement, state)
  }

  return `${codegenEnv(statement, state)}\n\n${codegenBody(statement, state)}`
}

const codegenEnv = (statement: RootConstStatement, state: CodegenData) => {
  const globalAtomicRefs = uniqueRefs(Array.from(state.globalEntries.values()).map(x => x.ref).flatMap(getAtomicRefs)).filter(ref => isExprRef(ref) || isParamRef(ref))

  for (const ref of globalAtomicRefs) {
    state.instantiatedRefIds.add(ref.id)
  }

  const refs = globalAtomicRefs.toSorted((x, y) => x.id - y.id).map(ref => {
    const refBase = `$${ref.id}`

    const assignableRef = state.refAssignability.get(ref.id)

    return O.isSome(assignableRef) ? `${refBase} extends ${serializeRefToCode(assignableRef)}` : refBase
  })

  return `export type $${capitalize(statement.name)}<${refs.join(', ')}> = {
${sortByLengthDesc(Array.from(state.globalEntries.entries()).map(([key, entry]) => `  ${key}: ${serializeRefToCode(entry.ref)},`)).join('\n')}
}`
}

const codegenBody = (statement: RootConstStatement, state: CodegenData) => codegenNode(statement, state, 0)

const shouldPutSemicolonAfterExpression = (expression: Expression): boolean => expression.type === 'arrow-expression' && (
  expression.body.type === 'block-statement' || shouldPutSemicolonAfterExpression(expression.body)
)

const codegenNode = (term: TraversableTerm, state: CodegenData, offset: number): string => {
  switch (term.type) {
    case 'root-const-statement': {
      const globalAtomicRefs = uniqueRefs(Array.from(state.globalEntries.values()).map(x => x.ref).flatMap(getAtomicRefs)).filter(ref => isExprRef(ref) || isParamRef(ref))

      const angleRefs = globalAtomicRefs.toSorted((x, y) => x.id - y.id).map(ref => {
        const refBase = `$${ref.id}`

        const assignableRef = state.refAssignability.get(ref.id)

        return O.isSome(assignableRef) ? `${refBase} extends ${serializeRefToCode(assignableRef)}` : refBase
      })

      const refs = globalAtomicRefs.toSorted((x, y) => x.id - y.id).map(ref => `$${ref.id}`)

      const context = state.globalEntries.size !== 0 ? `<${angleRefs.join(', ')}>($: $${capitalize(term.name)}<${refs.join(', ')}>) => ` : ''

      return `export const $${term.name} = ${context}${codegenNode(term.value, state, offset)}`
    }

    case 'regular-parameter-declaration': {
      const ref = state.termsRefs.get(term)

      assert(O.isSome(ref))

      return `${term.name}: ${serializeRefToCode(ref)}`
    }

    case 'arrow-expression': {
      const paramRefs = term.params.map(term => state.termsRefs.get(term))

      assert(paramRefs.every(O.isSome))

      const refs = uniqueRefs(paramRefs.flatMap(getAtomicRefs)).filter(isExprRef).filter(ref => !state.instantiatedRefIds.has(ref.id))

      for (const ref of refs) {
        state.instantiatedRefIds.add(ref.id)
      }

      const angleRefs = refs.toSorted((x, y) => x.id - y.id).map(ref => {
        const refBase = `$${ref.id}`

        const assignableRef = state.refAssignability.get(ref.id)

        return O.isSome(assignableRef) ? `${refBase} extends ${serializeRefToCode(assignableRef)}` : refBase
      })

      const angleRefsString = angleRefs.length !== 0 ? `<${angleRefs.join(', ')}>` : ''

      return `${angleRefsString}(${term.params.map(param => codegenNode(param, state, offset)).join(', ')}) => ${codegenNode(term.body, state, offset)}`
    }

    case 'function-call-expression': {
      return `${codegenNode(term.func, state, offset)}(${term.args.map(param => codegenNode(param, state, offset)).join(', ')})`
    }

    case 'ref-expression': {
      return state.globalTerms.has(term) ? `$.${term.name}` : term.name
    }

    case 'let-statement': {
      const varRef = state.termsRefs.get(term)

      assert(O.isSome(varRef))

      const typeAnnotation = serializeRefToCode(varRef)

      if (O.isSome(term.value)) {
        return `let ${term.name}: ${typeAnnotation} = ${codegenNode(term.value, state, offset)}${shouldPutSemicolonAfterExpression(term.value) ? '' : ';'}`
      } else {
        return `let ${term.name}: ${typeAnnotation};`
      }
    }

    case 'assignment-statement': {
      return `${term.target.name} = ${codegenNode(term.value, state, offset)}${shouldPutSemicolonAfterExpression(term.value) ? '' : ';'}`
    }

    case 'const-statement': {
      return `const ${term.name} = ${codegenNode(term.value, state, offset)}${shouldPutSemicolonAfterExpression(term.value) ? '' : ';'}`
    }

    case 'block-statement': {
      return '{\n' + term.statements.map(statement => `${' '.repeat(offset + 2)}${codegenNode(statement, state, offset + 2)}\n`).join('') + ' '.repeat(offset) + '}'
    }

    case 'return-statement': {
      return `return ${codegenNode(term.expression, state, offset)}${shouldPutSemicolonAfterExpression(term.expression) ? '' : ';'}`
    }

    case 'if-statement': {
      return `if (${codegenNode(term.condition, state, offset)})${term.thenStatement.type === 'block-statement' ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.thenStatement, state, offset)}${O.isSome(term.elseStatement) ? `${term.thenStatement.type === 'block-statement' ? ' else' : `\n${' '.repeat(offset)}else`}${term.elseStatement.type === 'block-statement' || term.elseStatement.type === 'if-statement' ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.elseStatement, state, offset)}` : ''}`
    }

    case 'empty-return-statement': {
      return 'return;'
    }

    case 'expression-statement': {
      return `${codegenNode(term.expression, state, offset)};`
    }

    case 'while-statement': {
      return `while (${codegenNode(term.condition, state, offset)})${term.body.type === 'block-statement' ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    case 'do-while-statement': {
      return `do ${codegenNode(term.body, state, offset)} while (${codegenNode(term.condition, state, offset)});`
    }

    case 'basic-for-statement': {
      const init = O.isSome(term.init) ? codegenNode(term.init, state, offset).replace(/;$/, '') : ''
      const condition = O.isSome(term.condition) ? codegenNode(term.condition, state, offset) : ''
      const update = O.isSome(term.update) ? codegenNode(term.update, state, offset).replace(/;$/, '') : ''

      return `for (${init};${O.isSome(term.condition) ? ' ' : ''}${condition};${O.isSome(term.update) ? ' ' : ''}${update})${term.body.type === 'block-statement' ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    default: F.absurd(term)
  }
}
