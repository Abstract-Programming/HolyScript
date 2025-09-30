import { arrowRef, booleanRef, exprRef, exprRefToParamRef, isExprRef, Ref, voidRef } from './references.ts'
import { assignabilityRule, equalityRule, Rule, subtypeRule } from './rules.ts'
import { ArrowExpression, Term, TraversableTerm } from './terms.ts'
import * as MS from '@awerlogus/data-types/lib/map-set.js'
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

export type Namespace = Map<string, Ref>

type TraverseState = {
  blocksArrows: Map<Term, Set<ArrowExpression>>
  returningEmptyStatements: Set<Term>
  returningStatements: Set<Term>
  arrowReturnRefs: Map<Ref, Ref>
  namespaces: Array<Namespace>
  errors: Array<CompileError>
  termsRefs: Map<Term, Ref>
  globalTerms: Set<Term>
  globalRefs: Namespace
  stack: Array<Term>
  rules: Array<Rule>
  nextRefId: number
}

export type TermSemanticData = {
  errors: Array<CompileError>
  termsRefs: Map<Term, Ref>
  globalTerms: Set<Term>
  globalRefs: Namespace
  rules: Array<Rule>
  nextRefId: number
}

// SECTION Utils

const pushNamespace = (state: TraverseState, namespace: Namespace) => { state.namespaces.push(namespace) }

const popNamespace = (state: TraverseState) => state.namespaces.pop()

const newNamespace = () => new Map<string, Ref>()

const addNewNamespace = (state: TraverseState) => pushNamespace(state, newNamespace())

const addNamespaceRef = (state: TraverseState, name: string, ref: Ref) => {
  const namespace = state.namespaces.at(-1)

  assert(O.isSome(namespace))

  namespace.set(name, ref)
}

const hasCurrentNamespaceName = (state: TraverseState, name: string) => {
  const namespace = state.namespaces.at(-1)

  assert(O.isSome(namespace))

  return namespace.has(name)
}

const getNameRef = (state: TraverseState, name: string) => {
  const namespaces = state.namespaces.toReversed()

  for (const namespace of namespaces) {
    const ref = namespace.get(name)

    if (O.isSome(ref)) {
      return ref
    }
  }

  return O.none
}

const getNameGlobalRef = (state: TraverseState, name: string) => state.globalRefs.get(name)

const setNameGlobalRef = (state: TraverseState, name: string, ref: Ref) => {
  assert(!state.globalRefs.has(name))

  state.globalRefs.set(name, ref)
}

const setTermRef = (state: TraverseState, term: Term, ref: Ref) => {
  assert(!state.termsRefs.has(term))

  state.termsRefs.set(term, ref)
}

const getTermRef = (state: TraverseState, term: Term) => state.termsRefs.get(term)

const addError = (state: TraverseState, error: CompileError) => { state.errors.push(error) }

const addStackTerm = (state: TraverseState, term: Term) => { state.stack.push(term) }

const popStackTerm = (state: TraverseState) => { state.stack.pop() }

const setArrowReturnRef = (state: TraverseState, arrowRef: Ref, returnRef: Ref) => { state.arrowReturnRefs.set(arrowRef, returnRef) }

const getArrowReturnRef = (state: TraverseState, arrowRef: Ref) => state.arrowReturnRefs.get(arrowRef)

const addRule = (state: TraverseState, rule: Rule) => { state.rules.push(rule) }

const newExprRef = (state: TraverseState, depth?: number) => exprRef(state.nextRefId++, depth ?? state.namespaces.length - 1)

// SECTION Methods

export const analyzeTerm = (term: TraversableTerm): TermSemanticData => {
  const state: TraverseState = {
    returningEmptyStatements: new Set(),
    returningStatements: new Set(),
    arrowReturnRefs: new Map(),
    blocksArrows: new Map(),
    globalTerms: new Set(),
    globalRefs: new Map(),
    termsRefs: new Map(),
    namespaces: [],
    nextRefId: 1,
    errors: [],
    rules: [],
    stack: [],
  }

  traverseTerm(state, term)

  return {
    rules: state.rules.toReversed(),
    globalTerms: state.globalTerms,
    globalRefs: state.globalRefs,
    termsRefs: state.termsRefs,
    nextRefId: state.nextRefId,
    errors: state.errors,
  }
}

const handleArrowTerm = (state: TraverseState, term: ArrowExpression) => {
  const funcRef = getTermRef(state, term)

  assert(O.isSome(funcRef))

  const resultRef = newExprRef(state, Number.POSITIVE_INFINITY)

  setArrowReturnRef(state, funcRef, resultRef)

  addNewNamespace(state)

  term.params.forEach(param => traverseTerm(state, param))

  const paramRefs = term.params.map(param => getTermRef(state, param)).filter(O.isSome).filter(isExprRef).map(exprRefToParamRef)

  addRule(state, equalityRule(funcRef, arrowRef(paramRefs, resultRef)))

  if (term.body.type === 'arrow-expression') {
    const bodyRef = newExprRef(state)

    setTermRef(state, term.body, bodyRef)

    addStackTerm(state, term.body)

    handleArrowTerm(state, term.body)

    popStackTerm(state)
  } else {
    traverseTerm(state, term.body)
  }

  if (term.body.type === 'block-statement') {
    if (!state.returningStatements.has(term.body) || state.returningEmptyStatements.has(term.body)) {
      addRule(state, subtypeRule(voidRef, resultRef))
    }
  } else {
    const bodyRef = getTermRef(state, term.body)

    assert(O.isSome(bodyRef))

    addRule(state, subtypeRule(bodyRef, resultRef))
  }

  popNamespace(state)
}

const traverseTerm = (state: TraverseState, term: TraversableTerm) => {
  if (state.errors.length !== 0) {
    return
  }

  addStackTerm(state, term)

  switch (term.type) {
    case 'root-const-statement': {
      addNewNamespace(state)

      traverseTerm(state, term.value)

      popNamespace(state)

      break
    }

    case 'regular-parameter-declaration': {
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

      const currentBlock = state.stack.findLast(x => x.type === 'block-statement')

      if (O.isSome(currentBlock)) {
        MS.add(state.blocksArrows, currentBlock, term)
      } else {
        handleArrowTerm(state, term)
      }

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
        state.globalTerms.add(term)

        ref = getNameGlobalRef(state, term.name)
      }

      if (O.isNone(ref)) {
        ref = newExprRef(state, 0)

        setNameGlobalRef(state, term.name, ref)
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

      const arrows = state.blocksArrows.get(term)

      if (O.isSome(arrows)) {
        for (const arrow of arrows) {
          addStackTerm(state, arrow)

          handleArrowTerm(state, arrow)

          popStackTerm(state)
        }

        state.blocksArrows.delete(term)
      }

      if (term.statements.some(statement => state.returningStatements.has(statement))) {
        state.returningStatements.add(term)
      }

      if (term.statements.some(statement => state.returningEmptyStatements.has(statement))) {
        state.returningEmptyStatements.add(term)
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

      state.returningStatements.add(term)

      break
    }

    case 'if-statement': {
      traverseTerm(state, term.condition)

      const conditionRef = getTermRef(state, term.condition)

      assert(O.isSome(conditionRef))

      addRule(state, equalityRule(conditionRef, booleanRef))

      traverseTerm(state, term.thenStatement)

      if (O.isSome(term.elseStatement)) {
        traverseTerm(state, term.elseStatement)
      }

      if (O.isSome(term.elseStatement) && state.returningStatements.has(term.thenStatement) && state.returningStatements.has(term.elseStatement)) {
        state.returningStatements.add(term)
      }

      if (state.returningEmptyStatements.has(term.thenStatement) || O.isSome(term.elseStatement) && state.returningEmptyStatements.has(term.elseStatement)) {
        state.returningEmptyStatements.add(term)
      }

      break
    }

    case 'empty-return-statement': {
      state.returningEmptyStatements.add(term)

      break
    }

    case 'while-statement': {
      traverseTerm(state, term.condition)

      const conditionRef = getTermRef(state, term.condition)

      assert(O.isSome(conditionRef))

      addRule(state, equalityRule(conditionRef, booleanRef))

      traverseTerm(state, term.body)

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

      if (state.returningEmptyStatements.has(term.body)) {
        state.returningEmptyStatements.add(term)
      }

      break
    }

    case 'do-while-statement': {
      traverseTerm(state, term.body)

      traverseTerm(state, term.condition)

      const conditionRef = getTermRef(state, term.condition)

      assert(O.isSome(conditionRef))

      addRule(state, equalityRule(conditionRef, booleanRef))

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

      if (state.returningEmptyStatements.has(term.body)) {
        state.returningEmptyStatements.add(term)
      }

      break
    }

    case 'basic-for-statement': {
      addNewNamespace(state)

      if (O.isSome(term.init)) {
        traverseTerm(state, term.init)
      }

      if (O.isSome(term.condition)) {
        traverseTerm(state, term.condition)

        const conditionRef = getTermRef(state, term.condition)

        assert(O.isSome(conditionRef))

        addRule(state, equalityRule(conditionRef, booleanRef))
      }

      if (O.isSome(term.update)) {
        traverseTerm(state, term.update)
      }

      traverseTerm(state, term.body)

      if (state.returningStatements.has(term.body)) {
        state.returningStatements.add(term)
      }

      if (state.returningEmptyStatements.has(term.body)) {
        state.returningEmptyStatements.add(term)
      }

      popNamespace(state)

      break
    }

    case 'expression-statement': {
      traverseTerm(state, term.expression)

      break
    }

    default: F.absurd(term)
  }

  popStackTerm(state)
}
