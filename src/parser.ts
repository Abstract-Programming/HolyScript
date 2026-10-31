import type { AndExpressionCstNode, ArrowFunctionCstNode, AssignmentExpressionCstNode, BasicForStatementCstNode, BlockStatementCstNode, CallExpressionCstNode, ConstStatementCstNode, DoWhileStatementCstNode, ExpressionCstNode, ExpressionStatementCstNode, ForInitStatementsCstNode, ForAwaitOfStatementCstNode, ForOfStatementCstNode, ForUpdateStatementsCstNode, IfStatementCstNode, LetStatementCstNode, OrExpressionCstNode, ParameterListCstNode, ParenthesizedExpressionCstNode, PrimaryExpressionCstNode, ReturnStatementCstNode, RootConstStatementCstNode, RootCstNode, StatementCstNode, UnaryExpressionCstNode, UnaryOperatorCstNode, VarDeclarationStatementCstNode, VarDeclaratorCstNode, WhileStatementCstNode } from './cst-parser.ts'
import { andExpression, arrowExpression, assignmentExpression, awaitExpression, basicForStatement, blockStatement, constDeclarator, constStatement, doWhileStatement, emptyReturnStatement, Expression, expressionStatementCstNode, forAwaitOfStatement, forOfDeclarator, forOfStatement, functionCallExpression, ifStatement, letDeclarator, letStatement, negationExpression, orExpression, refExpression, regularParameterDeclaration, returnStatement, root, rootConstStatement, Statement, whileStatement } from './terms.ts'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Parser

// SECTION Library

export const parseRootCstNode = (node: RootCstNode) => root(node.children['root-const-statement'].map(parseRootConstCstNode))

const parseRootConstCstNode = (node: RootConstStatementCstNode) => rootConstStatement(node.children.identifier[0].image, parseArrowFunctionCstNode(node.children['arrow-function'][0]))

const parseArrowFunctionCstNode = (node: ArrowFunctionCstNode) => arrowExpression(O.isSome(node.children.async), parseParameterListCstNode(node.children['parameter-list'][0]), (() => {
  if ('block-statement' in node.children) {
    return parseBlockStatementCstNode(node.children['block-statement'][0])
  }

  if ('expression' in node.children) {
    return parseExpressionCstNode(node.children.expression[0])
  }

  return node.children satisfies never
})())

const parseParameterListCstNode = (node: ParameterListCstNode) => node.children.identifier?.map((identifier) => regularParameterDeclaration(identifier.image)) ?? []

const parseBlockStatementCstNode = (node: BlockStatementCstNode) => blockStatement(node.children.statement?.map(parseStatementCstNode) ?? [])

const parseIfStatementCstNode = (node: IfStatementCstNode) => ifStatement(parseExpressionCstNode(node.children.expression[0]), parseStatementCstNode(node.children.statement[0]), O.map(node.children.statement[1], parseStatementCstNode))

const parseWhileStatementCstNode = (node: WhileStatementCstNode) => whileStatement(parseExpressionCstNode(node.children.expression[0]), parseStatementCstNode(node.children.statement[0]))

const parseDoWhileStatementCstNode = (node: DoWhileStatementCstNode) => doWhileStatement(parseBlockStatementCstNode(node.children['block-statement'][0]), parseExpressionCstNode(node.children.expression[0]))

const parseBasicForStatementCstNode = (node: BasicForStatementCstNode) => basicForStatement(
  O.map(node.children['let-statement']?.[0], parseLetStatementCstNode) ??
    parseForExpressionStatements(node.children['for-init-statements']?.[0]),
  O.map(node.children.expression?.[0], parseExpressionCstNode),
  parseForExpressionStatements(node.children['for-update-statements']?.[0]),
  parseStatementCstNode(node.children.statement[0]),
)

const parseForAwaitOfStatementCstNode = (node: ForAwaitOfStatementCstNode) => forAwaitOfStatement(forOfDeclarator(node.children.identifier[0].image), parseExpressionCstNode(node.children.expression[0]), parseStatementCstNode(node.children.statement[0]))

const parseForOfStatementCstNode = (node: ForOfStatementCstNode) => forOfStatement(forOfDeclarator(node.children.identifier[0].image), parseExpressionCstNode(node.children.expression[0]), parseStatementCstNode(node.children.statement[0]))

const parseForExpressionStatements = (node: Option<ForInitStatementsCstNode | ForUpdateStatementsCstNode>) => O.isSome(node) ? node.children['expression-statement'].map(parseExpressionStatementCstNode) : []

const parseExpressionStatementCstNode = (node: ExpressionStatementCstNode) => expressionStatementCstNode(parseExpressionCstNode(node.children.expression[0]))

const parseStatementCstNode = (node: StatementCstNode): Statement => {
  if ('expression-statement' in node.children) {
    return parseExpressionStatementCstNode(node.children['expression-statement'][0])
  }

  if ('return-statement' in node.children) {
    return parseReturnStatementCstNode(node.children['return-statement'][0])
  }

  if ('block-statement' in node.children) {
    return parseBlockStatementCstNode(node.children['block-statement'][0])
  }

  if ('var-declaration-statement' in node.children) {
    return parseVarDeclarationStatementCstNode(node.children['var-declaration-statement'][0])
  }

  if ('if-statement' in node.children) {
    return parseIfStatementCstNode(node.children['if-statement'][0])
  }

  if ('while-statement' in node.children) {
    return parseWhileStatementCstNode(node.children['while-statement'][0])
  }

  if ('do-while-statement' in node.children) {
    return parseDoWhileStatementCstNode(node.children['do-while-statement'][0])
  }

  if ('basic-for-statement' in node.children) {
    return parseBasicForStatementCstNode(node.children['basic-for-statement'][0])
  }

  if ('for-await-of-statement' in node.children) {
    return parseForAwaitOfStatementCstNode(node.children['for-await-of-statement'][0])
  }

  if ('for-of-statement' in node.children) {
    return parseForOfStatementCstNode(node.children['for-of-statement'][0])
  }

  return node.children satisfies never
}

const parsePrimaryExpressionCstNode = (node: PrimaryExpressionCstNode): Expression => {
  if ('arrow-function' in node.children) {
    return parseArrowFunctionCstNode(node.children['arrow-function'][0])
  }

  if ('parenthesized-expression' in node.children) {
    return parseParenthesizedExpressionCstNode(node.children['parenthesized-expression'][0])
  }

  if ('identifier' in node.children) {
    return refExpression(node.children.identifier[0].image)
  }

  return node.children satisfies never
}

const parseParenthesizedExpressionCstNode = (node: ParenthesizedExpressionCstNode): Expression => parseExpressionCstNode(node.children.expression[0])

const parseCallExpressionCstNode = (node: CallExpressionCstNode): Expression => {
  let result: Expression = parsePrimaryExpressionCstNode(node.children['primary-expression'][0])

  if (O.isNone(node.children['argument-list'])) {
    return result
  }

  for (const argumentListNode of node.children['argument-list']) {
    result = functionCallExpression(result, argumentListNode.children.expression?.map(parseExpressionCstNode) ?? [])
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

  return unary.children satisfies never
}

const parseUnaryExpressionCstNode = (node: UnaryExpressionCstNode): Expression => {
  const inner = parseCallExpressionCstNode(node.children['call-expression'][0])
  const unaries = node.children['unary-operator']

  if (O.isNone(unaries)) {
    return inner
  }

  return unaries.reduce(parseUnaryOperator, inner)
}

const parseAndExpressionCstNode = (node: AndExpressionCstNode): Expression => node.children['unary-expression'].map(parseUnaryExpressionCstNode).reduce(andExpression)

const parseOrExpressionCstNode = (node: OrExpressionCstNode): Expression => node.children['and-expression'].map(parseAndExpressionCstNode).reduce(orExpression)

const parseExpressionCstNode = (node: ExpressionCstNode): Expression => parseAssignmentExpressionCstNode(node.children['assignment-expression'][0])

const parseAssignmentExpressionCstNode = (node: AssignmentExpressionCstNode): Expression => {
  if ('assignment-expression' in node.children) {
    return assignmentExpression(refExpression(node.children.identifier[0].image), parseAssignmentExpressionCstNode(node.children['assignment-expression'][0]))
  }

  if ('or-expression' in node.children) {
    return parseOrExpressionCstNode(node.children['or-expression'][0])
  }

  return node.children satisfies never
}

const parseReturnStatementCstNode = (node: ReturnStatementCstNode) => {
  const { expression } = node.children

  if (O.isSome(expression)) {
    return returnStatement(parseExpressionCstNode(expression[0]))
  }

  return emptyReturnStatement
}

const parseConstStatementCstNode = (node: ConstStatementCstNode) => constStatement(node.children['var-declarator'].map(parseConstDeclaratorCstNode))

const parseLetStatementCstNode = (node: LetStatementCstNode) => letStatement(node.children['var-declarator'].map(parseLetDeclaratorCstNode))

const parseConstDeclaratorCstNode = (node: VarDeclaratorCstNode) => constDeclarator(node.children.identifier[0].image, parseExpressionCstNode(node.children.expression[0]))

const parseLetDeclaratorCstNode = (node: VarDeclaratorCstNode) => letDeclarator(node.children.identifier[0].image, parseExpressionCstNode(node.children.expression[0]))

const parseVarDeclarationStatementCstNode = (node: VarDeclarationStatementCstNode) => {
  if ('const-statement' in node.children) {
    return parseConstStatementCstNode(node.children['const-statement'][0])
  }

  if ('let-statement' in node.children) {
    return parseLetStatementCstNode(node.children['let-statement'][0])
  }

  return node.children satisfies never
}
