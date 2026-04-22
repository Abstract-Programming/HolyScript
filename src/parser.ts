import type { ArrowFunctionCstNode, AssignmentStatementCstNode, BasicForStatementCstNode, BasicForStatementUpdateCstNode, BlockStatementCstNode, ConstStatementCstNode, DoWhileStatementCstNode, Expression1CstNode, Expression2CstNode, ExpressionAndCstNode, ExpressionCallCstNode, ExpressionOrCstNode, ExpressionStatementCstNode, ExpressionUnaryCstNode, ForOfStatementCstNode, IfStatementCstNode, InnerArrowFunctionCstNode, LetStatementCstNode, ParameterListCstNode, ReturnStatementCstNode, RootConstStatementCstNode, RootCstNode, StatementCstNode, UnaryOperatorCstNode, VarDeclarationStatementCstNode, WhileStatementCstNode } from './cst-parser.ts'
import { root, rootConstStatement, arrowExpression, regularParameterDeclaration, blockStatement, returnStatement, constStatement, letStatement, assignmentStatement, refExpression, functionCallExpression, Expression, Statement, ifStatement, emptyReturnStatement, expressionStatementCstNode, whileStatement, doWhileStatement, basicForStatement, forOfStatement, andExpression, orExpression, negationExpression, awaitExpression } from './terms.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Parser

// SECTION Library

export const parseRootCstNode = (node: RootCstNode) => root(node.children['root-const-statement'].map(parseRootConstCstNode))

const parseRootConstCstNode = (node: RootConstStatementCstNode) => rootConstStatement(node.children.identifier[0].image, parseArrowFunctionCstNode(node.children['arrow-function'][0]))

const parseInnerArrowFunctionCstNode = (node: InnerArrowFunctionCstNode) => arrowExpression(O.isSome(node.children.async), parseParameterListCstNode(node.children['parameter-list'][0]), (() => {
  if ('block-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseBlockStatementCstNode(node.children['block-statement'][0])
  }

  if ('expression-2' in node.children) {
    return parseExpression2CstNode(node.children['expression-2'][0])
  }

  F.absurd(node.children)
})())

const parseArrowFunctionCstNode = (node: ArrowFunctionCstNode) => parseInnerArrowFunctionCstNode(node.children['inner-arrow-function'][0])

const parseParameterListCstNode = (node: ParameterListCstNode) => node.children.identifier?.map(identifier => regularParameterDeclaration(identifier.image)) ?? []

const parseBlockStatementCstNode = (node: BlockStatementCstNode) => blockStatement(node.children.statement?.map(parseStatementCstNode) ?? [])

const parseIfStatementCstNode = (node: IfStatementCstNode) => ifStatement(parseExpression2CstNode(node.children['expression-2'][0]), parseStatementCstNode(node.children['statement'][0]), O.map(node.children['statement'][1], parseStatementCstNode))

const parseWhileStatementCstNode = (node: WhileStatementCstNode) => whileStatement(parseExpression2CstNode(node.children['expression-2'][0]), parseStatementCstNode(node.children['statement'][0]))

const parseDoWhileStatementCstNode = (node: DoWhileStatementCstNode) => doWhileStatement(parseBlockStatementCstNode(node.children['block-statement'][0]), parseExpression2CstNode(node.children['expression-2'][0]))

const parseBasicForStatementCstNode = (node: BasicForStatementCstNode) => basicForStatement(
  O.map(node.children['var-declaration-statement']?.[0], parseVarDeclarationStatementCstNode),
  O.map(node.children['expression-2']?.[0], parseExpression2CstNode),
  O.map(node.children['basic-for-statement-update']?.[0], parseBasicForStatementUpdateCstNode),
  parseStatementCstNode(node.children['statement'][0])
)

const parseForOfStatementCstNode = (node: ForOfStatementCstNode) => forOfStatement(node.children['identifier'][0].image, parseExpression2CstNode(node.children['expression-2'][0]), parseStatementCstNode(node.children['statement'][0]))

const parseBasicForStatementUpdateCstNode = (node: BasicForStatementUpdateCstNode) => {
  if ('expression-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseExpressionStatementCstNode(node.children['expression-statement'][0])
  }

  if ('assignment-statement' in node.children) {
    return parseAssignmentStatementCstNode(node.children['assignment-statement'][0])
  }

  F.absurd(node.children)
}

const parseExpressionStatementCstNode = (node: ExpressionStatementCstNode) => expressionStatementCstNode(parseExpression2CstNode(node.children['expression-2'][0]))

const parseStatementCstNode = (node: StatementCstNode): Statement => {
  if ('expression-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseExpressionStatementCstNode(node.children['expression-statement'][0])
  }

  if ('return-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseReturnStatementCstNode(node.children['return-statement'][0])
  }

  if ('block-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseBlockStatementCstNode(node.children['block-statement'][0])
  }

  if ('var-declaration-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseVarDeclarationStatementCstNode(node.children['var-declaration-statement'][0])
  }

  if ('assignment-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseAssignmentStatementCstNode(node.children['assignment-statement'][0])
  }

  if ('if-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseIfStatementCstNode(node.children['if-statement'][0])
  }

  if ('while-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseWhileStatementCstNode(node.children['while-statement'][0])
  }

  if ('do-while-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseDoWhileStatementCstNode(node.children['do-while-statement'][0])
  }

  if ('basic-for-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseBasicForStatementCstNode(node.children['basic-for-statement'][0])
  }

  if ('for-of-statement' in node.children) {
    return parseForOfStatementCstNode(node.children['for-of-statement'][0])
  }

  F.absurd(node.children)
}

const parseExpression1CstNode = (node: Expression1CstNode) => {
  if ('arrow-function' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseArrowFunctionCstNode(node.children['arrow-function'][0])
  }

  if ('identifier' in node.children) {
    return refExpression(node.children.identifier[0].image)
  }

  F.absurd(node.children)
}

const parseExpressionCallCstNode = (node: ExpressionCallCstNode): Expression => {
  let result: Expression = parseExpression1CstNode(node.children['expression-1'][0])

  if (O.isNone(node.children['argument-list'])) {
    return result
  }

  for (const argumentListNode of node.children['argument-list']) {
    result = functionCallExpression(result, argumentListNode.children['expression-2']?.map(parseExpression2CstNode) ?? [])
  }

  return result
}

const parseUnaryOperator = (expression: Expression, unary: UnaryOperatorCstNode) => {
  if ('negation' in unary.children) {
    return negationExpression(expression)
  }

  if ('await' in unary.children) {
    return awaitExpression(expression)
  }

  F.absurd(unary.children)
}

const parseExpressionUnaryCstNode = (node: ExpressionUnaryCstNode): Expression => {
  const inner = parseExpressionCallCstNode(node.children['expression-call'][0])
  const unaries = node.children['unary-operator']

  if (O.isNone(unaries)) {
    return inner
  }

  return unaries.reduce(parseUnaryOperator, inner)
}

const parseExpressionAndCstNode = (node: ExpressionAndCstNode): Expression => {
  return node.children['expression-unary'].map(parseExpressionUnaryCstNode).reduce(andExpression)
}

const parseExpressionOrCstNode = (node: ExpressionOrCstNode): Expression => {
  return node.children['expression-and'].map(parseExpressionAndCstNode).reduce(orExpression)
}

const parseExpression2CstNode = (node: Expression2CstNode): Expression => {
  return parseExpressionOrCstNode(node.children['expression-or'][0])
}

const parseReturnStatementCstNode = (node: ReturnStatementCstNode) => {
  const expression = node.children['expression-2']

  if (O.isSome(expression)) {
    return returnStatement(parseExpression2CstNode(expression[0]))
  }

  return emptyReturnStatement
}

const parseConstStatementCstNode = (node: ConstStatementCstNode) => constStatement(node.children.identifier[0].image, parseExpression2CstNode(node.children['expression-2'][0]))

const parseLetStatementCstNode = (node: LetStatementCstNode) => letStatement(node.children.identifier[0].image, parseExpression2CstNode(node.children['expression-2'][0]))

const parseAssignmentStatementCstNode = (node: AssignmentStatementCstNode) => assignmentStatement(refExpression(node.children.identifier[0].image), parseExpression2CstNode(node.children['expression-2'][0]))

const parseVarDeclarationStatementCstNode = (node: VarDeclarationStatementCstNode) => {
  if ('const-statement' in node.children) {
    // @ts-ignore buggy typescript -_-
    return parseConstStatementCstNode(node.children['const-statement'][0])
  }

  if ('let-statement' in node.children) {
    return parseLetStatementCstNode(node.children['let-statement'][0])
  }

  F.absurd(node.children)
}
