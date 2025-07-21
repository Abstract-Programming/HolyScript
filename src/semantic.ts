import { arrowRef, exprRef, exprRefToParamRef, isExprRef, Ref, resultRef } from './references.ts'
import { RefExpression, Term, TraversableTerm } from './terms.ts'
import { assignabilityRule, equalityRule, termTypeRule, Rule, subtypeRule } from './rules.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import assert from 'node:assert'

// MODULE Compile errors

// SECTION Types

type ErrorData =
  | { $type: 'bad-parameters-count' }
  | { $type: 'duplicate-root-const-statement' }
  | { $type: 'duplicate-identifier', identifier: string }

type CompileError = ErrorData & { term: Term }

// SECTION Library

const duplicateIdentifier = (term: Term, identifier: string): CompileError => ({ $type: 'duplicate-identifier', term, identifier })

// MODULE Language compilation

// SECTION Types

type Namespace = Map<string, Ref>

type SemanticState = {
  nextId: number
  rules: Array<Rule>
  stack: Array<Term>
  globalRefs: Namespace
  termsRefs: Map<Term, Ref>
  errors: Array<CompileError>
  namespaces: Array<Namespace>
  arrowReturnRefs: Map<Ref, Ref>
  globalRefTerms: Set<RefExpression>
}

// SECTION Utils

const pushNamespace = (state: SemanticState, namespace: Namespace) => { state.namespaces.push(namespace) }

const popNamespace = (state: SemanticState) => state.namespaces.pop()

const newNamespace = () => new Map<string, Ref>()

const addNewNamespace = (state: SemanticState) => pushNamespace(state, newNamespace())

const addNamespaceRef = (state: SemanticState, name: string, ref: Ref) => {
  const namespace = state.namespaces.at(-1)

  assert(O.isSome(namespace))

  namespace.set(name, ref)
}

const hasCurrentNamespaceName = (state: SemanticState, name: string) => {
  const namespace = state.namespaces.at(-1)

  assert(O.isSome(namespace))

  return namespace.has(name)
}

const getNameRef = (state: SemanticState, name: string) => {
  const namespaces = state.namespaces.toReversed()

  for (const namespace of namespaces) {
    const ref = namespace.get(name)

    if (O.isSome(ref)) {
      return ref
    }
  }

  return O.none
}

const getNameGlobalRef = (state: SemanticState, name: string) => state.globalRefs.get(name)

const setNameGlobalRef = (state: SemanticState, name: string, ref: Ref) => {
  assert(!state.globalRefs.has(name))

  state.globalRefs.set(name, ref)
}

const setTermRef = (state: SemanticState, term: Term, ref: Ref) => {
  assert(!state.termsRefs.has(term))

  state.termsRefs.set(term, ref)

  addRule(state, termTypeRule(term, ref))
}

const getTermRef = (state: SemanticState, term: Term) => state.termsRefs.get(term)

const addError = (state: SemanticState, error: CompileError) => { state.errors.push(error) }

const addStackTerm = (state: SemanticState, term: Term) => { state.stack.push(term) }

const popStackTerm = (state: SemanticState) => { state.stack.pop() }

const setArrowReturnRef = (state: SemanticState, arrowRef: Ref, returnRef: Ref) => { state.arrowReturnRefs.set(arrowRef, returnRef) }

const getArrowReturnRef = (state: SemanticState, arrowRef: Ref) => state.arrowReturnRefs.get(arrowRef)

const addRule = (state: SemanticState, rule: Rule) => { state.rules.push(rule) }

const newExprRef = (state: SemanticState, depth?: number) => exprRef(state.nextId++, depth ?? state.namespaces.length - 1)

const newResultRef = (state: SemanticState) => resultRef(state.nextId++)

// SECTION Methods

export const traverseTerm = (state: SemanticState, term: TraversableTerm): SemanticState => {
  if (state.errors.length !== 0) {
    return state
  }

  addStackTerm(state, term)

  switch (term.type) {
    case 'root-const-statement': {
      addNewNamespace(state)

      traverseTerm(state, term.value)

      popNamespace(state)

      break
    }

    case 'single-parameter-declaration': {
      if (hasCurrentNamespaceName(state, term.name)) {
        addError(state, duplicateIdentifier(term, term.name))

        break
      }

      const ref = newExprRef(state)

      setTermRef(state, term, ref)
      addNamespaceRef(state, term.name, ref)

      break
    }

    case 'arrow-expression': {
      const funcRef = newExprRef(state)

      setTermRef(state, term, funcRef)

      const returnRef = newResultRef(state)

      setArrowReturnRef(state, funcRef, returnRef)

      addNewNamespace(state)

      term.params.forEach(param => traverseTerm(state, param))

      const paramRefs = term.params.map(param => getTermRef(state, param)).filter(O.isSome).filter(isExprRef).map(exprRefToParamRef)

      addRule(state, equalityRule(funcRef, arrowRef(paramRefs, returnRef)))

      traverseTerm(state, term.body)

      popNamespace(state)

      break
    }

    case 'function-call-expression': {
      traverseTerm(state, term.func)

      for (const param of term.args) {
        traverseTerm(state, param)
      }

      const funcRef = getTermRef(state, term.func)

      assert(O.isSome(funcRef))
      assert(isExprRef(funcRef))

      const paramRefs = term.args.map(term => {
        const termRef = getTermRef(state, term)

        assert(O.isSome(termRef))

        const paramRef = newExprRef(state, funcRef.depth)

        addRule(state, assignabilityRule(termRef, paramRef))

        return paramRef
      })

      const resultRef = newExprRef(state, funcRef.depth)

      addRule(state, equalityRule(funcRef, arrowRef(paramRefs, resultRef)))

      setTermRef(state, term, resultRef)

      break
    }

    case 'ref-expression': {
      let ref = getNameRef(state, term.name)

      if (O.isNone(ref)) {
        ref = getNameGlobalRef(state, term.name)
      }

      if (O.isNone(ref)) {
        ref = newExprRef(state, 0)

        setNameGlobalRef(state, term.name, ref)

        state.globalRefTerms.add(term)
      }

      setTermRef(state, term, ref)

      break
    }

    case 'const-statement': {
      const ref = newExprRef(state)

      if (hasCurrentNamespaceName(state, term.name)) {
        addError(state, duplicateIdentifier(term, term.name))

        break
      }

      setTermRef(state, term, ref)
      addNamespaceRef(state, term.name, ref)

      traverseTerm(state, term.value)

      const valRef = getTermRef(state, term.value)

      assert(O.isSome(valRef))

      addRule(state, equalityRule(ref, valRef))

      break
    }

    case 'block-statement': {
      addNewNamespace(state)

      for (const statement of term.statements) {
        traverseTerm(state, statement)
      }

      popNamespace(state)

      break
    }

    case 'return-statement': {
      traverseTerm(state, term.expression)

      const topFunction = state.stack.findLast(elem => elem.type === 'arrow-expression')

      assert(O.isSome(topFunction))

      const funcRef = getTermRef(state, topFunction)

      assert(O.isSome(funcRef))

      const returnRef = getArrowReturnRef(state, funcRef)

      assert(O.isSome(returnRef))

      const exprRef = getTermRef(state, term.expression)

      assert(O.isSome(exprRef))

      addRule(state, subtypeRule(exprRef, returnRef))

      break
    }

    default: F.absurd(term)
  }

  popStackTerm(state)

  return state
}
