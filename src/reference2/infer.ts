import type { ArrowExpression, Expression, ParameterDeclaration, RefExpression, RootConstStatement, Statement, TraversableTerm, VarDeclarator } from '../terms.ts'
import type { ArrowTotality } from '../frontend/arrows-totality.ts'
import type { Nullable } from '@awerlogus/data-types/lib/nullable.js'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import { arrow, awaitInto, booleanType, constrain, constrainResult, form, newGraph, newVar, voidType } from './graph.ts'
import { getRefsDeclarations } from '../frontend/refs-declarations.ts'
import { getArrowsTotalities } from '../frontend/arrows-totality.ts'
import type { Graph, Type, TypeVar } from './graph.ts'
import { getTermsDepths } from '../frontend/terms-depths.ts'
import * as N from '@awerlogus/data-types/lib/nullable.js'
import * as M from '@awerlogus/data-types/lib/map.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray } from '../utils.ts'
import assert from 'node:assert'

// SECTION Types

type Declaration = ParameterDeclaration | VarDeclarator

type InferState = {
  readonly arrowsTotalities: ReadonlyMap<ArrowExpression, ArrowTotality>
  readonly declarationsTypes: Map<Declaration, Type>
  readonly globals: Map<string, TypeVar>
  readonly graph: Graph
  readonly level: number
  readonly refsDeclarations: ReadonlyMap<RefExpression, Nullable<Declaration>>
  readonly result: Option<TypeVar>
  readonly termsDepths: ReadonlyMap<TraversableTerm, number>
  readonly termsTypes: Map<TraversableTerm, Type>
}

export type Inferred = {
  readonly globals: ReadonlyMap<string, TypeVar>
  readonly graph: Graph
  readonly termsTypes: ReadonlyMap<TraversableTerm, Type>
  readonly type: Type
}

// SECTION Methods

const depthOf = (state: InferState, term: TraversableTerm) => {
  const depth = M.get(state.termsDepths, term)

  assert(O.isSome(depth), 'Term depth must exist')

  return depth
}

const declarationType = (state: InferState, declaration: Declaration) => {
  const type = M.get(state.declarationsTypes, declaration)

  assert(O.isSome(type), 'Declaration must be inferred before its usage')

  return type
}

const globalType = (state: InferState, name: string) => {
  const known = M.get(state.globals, name)

  if (O.isSome(known)) {
    return known
  }

  const fresh = newVar(state.graph, 0)

  state.globals.set(name, fresh)

  return fresh
}

const inferArrow = (state: InferState, expression: ArrowExpression): Type => {
  const level = state.level + 1

  const params = expression.params.map((param) => {
    assert(depthOf(state, param) === level, 'Parameter depth must equal arrow level')

    const type = newVar(state.graph, level)

    state.declarationsTypes.set(param, type)
    state.termsTypes.set(param, type)

    return type
  })

  const result = newVar(state.graph, level)
  const bodyState = { ...state, level, result }

  if (expression.body.type === 'block-statement') {
    inferStatement(bodyState, expression.body)
  } else {
    constrainResult(state.graph, inferExpression(bodyState, expression.body), result)
  }

  if (M.get(state.arrowsTotalities, expression) === 'empty') {
    constrain(state.graph, voidType, result)
  }

  if (!expression.async) {
    return arrow(params, result)
  }

  const awaited = newVar(state.graph, result.level)

  awaitInto(state.graph, result, awaited)

  return arrow(params, form('promise', awaited))
}

const inferExpression = (state: InferState, expression: Expression): Type => {
  const type = inferExpressionType(state, expression)

  state.termsTypes.set(expression, type)

  return type
}

const inferExpressionType = (state: InferState, expression: Expression): Type => {
  switch (expression.type) {
    case 'and-expression':
    case 'or-expression': {
      constrain(state.graph, inferExpression(state, expression.left), booleanType)
      constrain(state.graph, inferExpression(state, expression.right), booleanType)

      return booleanType
    }

    case 'arrow-expression': {
      return inferArrow(state, expression)
    }

    case 'assignment-expression': {
      const target = inferExpression(state, expression.target)

      constrain(state.graph, inferExpression(state, expression.value), target)

      return target
    }

    case 'await-expression': {
      const result = newVar(state.graph, depthOf(state, expression))

      awaitInto(state.graph, inferExpression(state, expression.expression), result)

      return result
    }

    case 'function-call-expression': {
      const func = inferExpression(state, expression.func)
      const args = expression.args.map((arg) => inferExpression(state, arg))
      const result = newVar(state.graph, depthOf(state, expression))

      constrain(state.graph, func, arrow(args, result))

      return result
    }

    case 'negation-expression': {
      constrain(state.graph, inferExpression(state, expression.expression), booleanType)

      return booleanType
    }

    case 'ref-expression': {
      const declaration = M.getUnsafe(state.refsDeclarations, expression)

      return N.isSome(declaration) ? declarationType(state, declaration) : globalType(state, expression.name)
    }

    default: {
      expression satisfies never

      throw new Error('Unreachable')
    }
  }
}

const inferCondition = (state: InferState, condition: Expression) => {
  constrain(state.graph, inferExpression(state, condition), booleanType)
}

const inferStatement = (state: InferState, statement: Statement): void => {
  switch (statement.type) {
    case 'basic-for-statement': {
      if (O.isSome(statement.init)) {
        const init = statement.init

        if (isArray(init)) {
          init.forEach((item) => {
            inferStatement(state, item)
          })
        } else {
          inferStatement(state, init)
        }
      }

      if (O.isSome(statement.condition)) {
        inferCondition(state, statement.condition)
      }

      statement.update.forEach((item) => {
        inferStatement(state, item)
      })

      inferStatement(state, statement.body)

      break
    }

    case 'block-statement': {
      statement.statements.forEach((item) => {
        inferStatement(state, item)
      })

      break
    }

    case 'const-statement': {
      statement.declarators.forEach((declarator) => {
        const type = inferExpression(state, declarator.value)

        state.declarationsTypes.set(declarator, type)
        state.termsTypes.set(declarator, type)
      })

      break
    }

    case 'do-while-statement': {
      inferStatement(state, statement.body)
      inferCondition(state, statement.condition)

      break
    }

    case 'empty-return-statement': {
      assert(O.isSome(state.result), 'Return must be inside arrow')

      constrain(state.graph, voidType, state.result)

      break
    }

    case 'expression-statement': {
      inferExpression(state, statement.expression)

      break
    }

    case 'for-await-of-statement':
    case 'for-of-statement': {
      const iterable = inferExpression(state, statement.iterable)
      const item = newVar(state.graph, depthOf(state, statement.declarator))

      constrain(state.graph, iterable, form(statement.type === 'for-of-statement' ? 'iterable' : 'async-iterable', item))

      state.declarationsTypes.set(statement.declarator, item)
      state.termsTypes.set(statement.declarator, item)

      inferStatement(state, statement.body)

      break
    }

    case 'if-statement': {
      inferCondition(state, statement.condition)
      inferStatement(state, statement.thenStatement)

      if (O.isSome(statement.elseStatement)) {
        inferStatement(state, statement.elseStatement)
      }

      break
    }

    case 'let-statement': {
      statement.declarators.forEach((declarator) => {
        const variable = newVar(state.graph, depthOf(state, declarator))

        constrain(state.graph, inferExpression(state, declarator.value), variable)

        state.declarationsTypes.set(declarator, variable)
        state.termsTypes.set(declarator, variable)
      })

      break
    }

    case 'return-statement': {
      assert(O.isSome(state.result), 'Return must be inside arrow')

      constrainResult(state.graph, inferExpression(state, statement.expression), state.result)

      break
    }

    case 'while-statement': {
      inferCondition(state, statement.condition)
      inferStatement(state, statement.body)

      break
    }

    default: {
      statement satisfies never

      throw new Error('Unreachable')
    }
  }
}

// D1–D6: граф ограничений для одного корневого `const`; разбор, привязка имён, глубины и полнота стрелок переиспользованы из frontend (аудит: docs/reference2-plan.md)
export const inferRootConst = (rootConst: RootConstStatement): Inferred => {
  const refsDeclarations = getRefsDeclarations(rootConst)

  const state: InferState = {
    arrowsTotalities: getArrowsTotalities(rootConst),
    declarationsTypes: new Map(),
    globals: new Map(),
    graph: newGraph(),
    level: 1,
    refsDeclarations,
    result: O.none,
    termsDepths: getTermsDepths(refsDeclarations, rootConst),
    termsTypes: new Map(),
  }

  const type = inferArrow(state, rootConst.value)

  state.termsTypes.set(rootConst.value, type)

  return { globals: state.globals, graph: state.graph, termsTypes: state.termsTypes, type }
}
