import type { ArrowExpression, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclarator } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray } from '../utils.ts'
import assert from 'node:assert'

// MODULE Namespaces frontend

// SECTION Types

type Namespace = Map<string, ParameterDeclaration | VarDeclarator>

type TraverseState = {
  readonly arrowsNamespaces: Map<ArrowExpression, ReadonlyArray<Namespace>>
  readonly namespaces: ReadonlyArray<Namespace>
  readonly refsDeclarations: Map<RefExpression, Nullable<ParameterDeclaration | VarDeclarator>>
}

// SECTION Utils

const withNamespaces = (state: TraverseState, namespaces: ReadonlyArray<Namespace>) => ({ ...state, namespaces })

const withNewNamespace = (state: TraverseState) => withNamespaces(state, addNewNamespace(state.namespaces))

const newNamespace = () => new Map<string, ParameterDeclaration | VarDeclarator>()

const addNewNamespace = (namespaces: ReadonlyArray<Namespace>) => [...namespaces, newNamespace()]

const addNamespaceEntry = (namespaces: ReadonlyArray<Namespace>, name: string, declaration: ParameterDeclaration | VarDeclarator) => {
  const namespace = namespaces.at(-1)

  assert(O.isSome(namespace))

  namespace.set(name, declaration)
}

const getNameEntry = (namespaces: ReadonlyArray<Namespace>, name: string) => {
  const reversed = namespaces.toReversed()

  for (const namespace of reversed) {
    const entry = namespace.get(name)

    if (O.isSome(entry)) {
      return entry
    }
  }

  return O.none
}

// SECTION Methods

export const getRefsDeclarations = (term: RootConstStatement) => {
  const arrowsNamespaces = new Map<ArrowExpression, Array<Namespace>>()
  const refsDeclarations = new Map<RefExpression, Nullable<ParameterDeclaration | VarDeclarator>>()

  traverseTerm({
    arrowsNamespaces,
    namespaces: [],
    refsDeclarations,
  }, term)

  while (arrowsNamespaces.size > 0) {
    const [[arrow, namespaces]] = arrowsNamespaces.entries()

    arrowsNamespaces.delete(arrow)

    const newNamespaces = addNewNamespace(namespaces)

    for (const param of arrow.params) {
      addNamespaceEntry(newNamespaces, param.name, param)
    }

    traverseTerm({
      arrowsNamespaces,
      namespaces: newNamespaces,
      refsDeclarations,
    }, arrow.body)
  }

  return refsDeclarations
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'arrow-expression': {
      state.arrowsNamespaces.set(term, state.namespaces)

      break
    }

    case 'assignment-expression': {
      traverseTerm(state, term.target)
      traverseTerm(state, term.value)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)

      break
    }

    case 'basic-for-statement': {
      const newState = withNewNamespace(state)

      if (O.isSome(term.init)) {
        if (isArray(term.init)) {
          for (const statement of term.init) {
            traverseTerm(newState, statement)
          }
        } else {
          traverseTerm(newState, term.init)
        }
      }

      if (O.isSome(term.condition)) {
        traverseTerm(newState, term.condition)
      }

      for (const statement of term.update) {
        traverseTerm(newState, statement)
      }

      traverseTerm(newState, term.body)

      break
    }

    case 'block-statement': {
      const newState = withNewNamespace(state)

      for (const statement of term.statements) {
        traverseTerm(newState, statement)
      }

      break
    }

    case 'const-declarator': {
      addNamespaceEntry(state.namespaces, term.name, term)

      traverseTerm(state, term.value)

      break
    }

    case 'const-statement': {
      for (const declarator of term.declarators) {
        traverseTerm(state, declarator)
      }

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'empty-return-statement': {
      break
    }

    case 'expression-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'for-of-declarator': {
      return F.never()
    }

    case 'for-await-of-statement':
    case 'for-of-statement': {
      traverseTerm(state, term.iterable)

      const newState = withNewNamespace(state)

      addNamespaceEntry(newState.namespaces, term.declarator.name, term.declarator)

      traverseTerm(newState, term.body)

      break
    }

    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      break
    }

    case 'if-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.thenStatement)

      if (O.isSome(term.elseStatement)) {
        traverseTerm(state, term.elseStatement)
      }

      break
    }

    case 'let-declarator': {
      addNamespaceEntry(state.namespaces, term.name, term)

      traverseTerm(state, term.value)

      break
    }

    case 'let-statement': {
      for (const declarator of term.declarators) {
        traverseTerm(state, declarator)
      }

      break
    }

    case 'negation-expression': {
      traverseTerm(state, term.expression)

      break
    }

    case 'or-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'ref-expression': {
      state.refsDeclarations.set(term, getNameEntry(state.namespaces, term.name) ?? null)

      break
    }

    case 'regular-parameter-declaration': {
      return F.never()
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'while-statement': {
      traverseTerm(state, term.body)
      traverseTerm(state, term.condition)

      break
    }

    default: {
      return term satisfies never
    }
  }
}
