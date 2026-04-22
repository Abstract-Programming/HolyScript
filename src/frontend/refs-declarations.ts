import type { ArrowExpression, ParameterDeclaration, RefExpression, RootConstStatement, TraversableTerm, VarDeclaration } from '../terms.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// MODULE Namespaces frontend

// SECTION Types

type Namespace = Map<string, VarDeclaration | ParameterDeclaration>

type TraverseState = {
  readonly namespaces: ReadonlyArray<Namespace>
  readonly arrowsNamespaces: Map<ArrowExpression, ReadonlyArray<Namespace>>
  readonly refsDeclarations: Map<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>
}

// SECTION Utils

const withNamespaces = (state: TraverseState, namespaces: ReadonlyArray<Namespace>) => ({ ...state, namespaces })

const newNamespace = () => new Map<string, VarDeclaration | ParameterDeclaration>()

const addNewNamespace = (namespaces: ReadonlyArray<Namespace>) => [...namespaces, newNamespace()]

const addNamespaceEntry = (namespaces: ReadonlyArray<Namespace>, name: string, declaration: VarDeclaration | ParameterDeclaration) => {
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
  const refsDeclarations = new Map<RefExpression, Nullable<VarDeclaration | ParameterDeclaration>>()

  traverseTerm({
    arrowsNamespaces,
    refsDeclarations,
    namespaces: []
  }, term)

  while (arrowsNamespaces.size !== 0) {
    const [[arrow, namespaces]] = arrowsNamespaces.entries()

    arrowsNamespaces.delete(arrow)

    const newNamespaces = addNewNamespace(namespaces)

    for (const param of arrow.params) {
      addNamespaceEntry(newNamespaces, param.name, param)
    }

    traverseTerm({
      arrowsNamespaces,
      refsDeclarations,
      namespaces: newNamespaces,
    }, arrow.body)
  }

  return refsDeclarations
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  switch (term.type) {
    case 'empty-return-statement': {
      break
    }

    case 'regular-parameter-declaration': {
      F.never()
    }

    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const arg of term.args) {
        traverseTerm(state, arg)
      }

      break
    }

    case 'expression-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'assignment-statement': {
      traverseTerm(state, term.target)
      traverseTerm(state, term.value)

      break
    }

    case 'root-const-statement': {
      traverseTerm(state, term.value)

      break
    }

    case 'basic-for-statement': {
      const newNamespaces = addNewNamespace(state.namespaces)
      const newState = withNamespaces(state, newNamespaces)

      if (O.isSome(term.init)) {
        traverseTerm(newState, term.init)
      }

      if (O.isSome(term.condition)) {
        traverseTerm(newState, term.condition)
      }

      if (O.isSome(term.update)) {
        traverseTerm(newState, term.update)
      }

      traverseTerm(newState, term.body)

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.condition)
      traverseTerm(state, term.body)

      break
    }

    case 'arrow-expression': {
      state.arrowsNamespaces.set(term, state.namespaces)

      break
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      break
    }

    case 'const-statement': {
      addNamespaceEntry(state.namespaces, term.name, term)

      traverseTerm(state, term.value)

      break
    }

    case 'block-statement': {
      const newNamespaces = addNewNamespace(state.namespaces)
      const newState = withNamespaces(state, newNamespaces)

      for (const statement of term.statements) {
        traverseTerm(newState, statement)
      }

      break
    }

    case 'while-statement': {
      traverseTerm(state, term.body)
      traverseTerm(state, term.condition)

      break
    }

    case 'ref-expression': {
      state.refsDeclarations.set(term, getNameEntry(state.namespaces, term.name) ?? null)

      break
    }

    case 'let-statement': {
      addNamespaceEntry(state.namespaces, term.name, term)

      traverseTerm(state, term.value)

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

    case 'negation-expression': {
      traverseTerm(state, term.expression)

      break
    }

    case 'and-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'or-expression': {
      traverseTerm(state, term.left)
      traverseTerm(state, term.right)

      break
    }

    case 'await-expression': {
      traverseTerm(state, term.expression)

      break
    }

    default: {
      F.absurd(term)
    }
  }
}
