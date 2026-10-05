import type { Option } from '@awerlogus/data-types/lib/option.js'

// MODULE Terms

// SECTION Basic Types

export type AndExpression = Readonly<{ left: Expression, right: Expression, type: 'and-expression' }>

export type ArrowExpression = Readonly<{ async: boolean, body: ArrowBody, params: ReadonlyArray<ParameterDeclaration>, type: 'arrow-expression' }>

export type AssignmentExpression = Readonly<{ target: RefExpression, type: 'assignment-expression', value: Expression }>

export type AwaitExpression = Readonly<{ expression: Expression, type: 'await-expression' }>

export type BasicForStatement = Readonly<{ body: Statement, condition: Option<Expression>, init: Option<LetStatement | ReadonlyArray<ExpressionStatement>>, type: 'basic-for-statement', update: ReadonlyArray<ExpressionStatement> }>

export type BlockStatement = Readonly<{ statements: ReadonlyArray<Statement>, type: 'block-statement' }>

export type ConstDeclarator = Readonly<{ name: string, type: 'const-declarator', value: Expression }>

export type ConstStatement = Readonly<{ declarators: ReadonlyArray<ConstDeclarator>, type: 'const-statement' }>

export type DoWhileStatement = Readonly<{ body: BlockStatement, condition: Expression, type: 'do-while-statement' }>

export type EmptyReturnStatement = Readonly<{ type: 'empty-return-statement' }>

export type ExpressionStatement = Readonly<{ expression: Expression, type: 'expression-statement' }>

export type ForOfStatement = Readonly<{ body: Statement, identifier: string, iterable: Expression, type: 'for-of-statement' }>

export type FunctionCallExpression = Readonly<{ args: ReadonlyArray<Expression>, func: Expression, type: 'function-call-expression' }>

export type IfStatement = Readonly<{ condition: Expression, elseStatement?: Statement, thenStatement: Statement, type: 'if-statement' }>

export type LetDeclarator = Readonly<{ name: string, type: 'let-declarator', value: Expression }>

export type LetStatement = Readonly<{ declarators: ReadonlyArray<LetDeclarator>, type: 'let-statement' }>

export type NegationExpression = Readonly<{ expression: Expression, type: 'negation-expression' }>

export type OrExpression = Readonly<{ left: Expression, right: Expression, type: 'or-expression' }>

export type RefExpression = Readonly<{ name: string, type: 'ref-expression' }>

export type RegularParameterDeclaration = Readonly<{ name: string, type: 'regular-parameter-declaration' }>

export type ReturnStatement = Readonly<{ expression: Expression, type: 'return-statement' }>

export type Root = Readonly<{ statements: ReadonlyArray<RootConstStatement>, type: 'root' }>

export type RootConstStatement = Readonly<{ name: string, type: 'root-const-statement', value: ArrowExpression }>

export type WhileStatement = Readonly<{ body: Statement, condition: Expression, type: 'while-statement' }>

// SECTION Composite types

export type ArrowBody =
  | BlockStatement
  | Expression

export type Expression =
  | AndExpression
  | ArrowExpression
  | AssignmentExpression
  | AwaitExpression
  | FunctionCallExpression
  | NegationExpression
  | OrExpression
  | RefExpression

export type ParameterDeclaration =
  | RegularParameterDeclaration

export type Statement =
  | BasicForStatement
  | BlockStatement
  | ConstStatement
  | DoWhileStatement
  | EmptyReturnStatement
  | ExpressionStatement
  | ForOfStatement
  | IfStatement
  | LetStatement
  | ReturnStatement
  | WhileStatement

export type Term =
  | Root
  | TraversableTerm

export type TraversableTerm =
  | AndExpression
  | ArrowExpression
  | AssignmentExpression
  | AwaitExpression
  | BasicForStatement
  | BlockStatement
  | ConstDeclarator
  | ConstStatement
  | DoWhileStatement
  | EmptyReturnStatement
  | ExpressionStatement
  | ForOfStatement
  | FunctionCallExpression
  | IfStatement
  | LetDeclarator
  | LetStatement
  | NegationExpression
  | OrExpression
  | RefExpression
  | RegularParameterDeclaration
  | ReturnStatement
  | RootConstStatement
  | WhileStatement

export type VarDeclaration =
  | ConstStatement
  | LetStatement

export type VarDeclarator =
  | ConstDeclarator
  | LetDeclarator

// SECTION Constructors

export const andExpression = (left: Expression, right: Expression): AndExpression => ({ left, right, type: 'and-expression' })

export const arrowExpression = (async: boolean, params: ReadonlyArray<ParameterDeclaration>, body: ArrowBody): ArrowExpression => ({ async, body, params, type: 'arrow-expression' })

export const assignmentExpression = (target: RefExpression, value: Expression): AssignmentExpression => ({ target, type: 'assignment-expression', value })

export const awaitExpression = (expression: Expression): AwaitExpression => ({ expression, type: 'await-expression' })

export const basicForStatement = (init: Option<LetStatement | ReadonlyArray<ExpressionStatement>>, condition: Option<Expression>, update: ReadonlyArray<ExpressionStatement>, body: Statement): BasicForStatement => ({ body, condition, init, type: 'basic-for-statement', update })

export const blockStatement = (statements: ReadonlyArray<Statement>): BlockStatement => ({ statements, type: 'block-statement' })

export const constDeclarator = (name: string, value: Expression): ConstDeclarator => ({ name, type: 'const-declarator', value })

export const constStatement = (declarators: ReadonlyArray<ConstDeclarator>): ConstStatement => ({ declarators, type: 'const-statement' })

export const doWhileStatement = (body: BlockStatement, condition: Expression): DoWhileStatement => ({ body, condition, type: 'do-while-statement' })

export const emptyReturnStatement: EmptyReturnStatement = { type: 'empty-return-statement' }

export const expressionStatementCstNode = (expression: Expression): ExpressionStatement => ({ expression, type: 'expression-statement' })

export const forOfStatement = (identifier: string, iterable: Expression, body: Statement): ForOfStatement => ({ body, identifier, iterable, type: 'for-of-statement' })

export const functionCallExpression = (func: Expression, args: ReadonlyArray<Expression>): FunctionCallExpression => ({ args, func, type: 'function-call-expression' })

export const ifStatement = (condition: Expression, thenStatement: Statement, elseStatement?: Statement): IfStatement => ({ condition, elseStatement, thenStatement, type: 'if-statement' })

export const letDeclarator = (name: string, value: Expression): LetDeclarator => ({ name, type: 'let-declarator', value })

export const letStatement = (declarators: ReadonlyArray<LetDeclarator>): LetStatement => ({ declarators, type: 'let-statement' })

export const negationExpression = (expression: Expression): NegationExpression => ({ expression, type: 'negation-expression' })

export const orExpression = (left: Expression, right: Expression): OrExpression => ({ left, right, type: 'or-expression' })

export const refExpression = (name: string): RefExpression => ({ name, type: 'ref-expression' })

export const regularParameterDeclaration = (name: string): RegularParameterDeclaration => ({ name, type: 'regular-parameter-declaration' })

export const returnStatement = (expression: Expression): ReturnStatement => ({ expression, type: 'return-statement' })

export const root = (statements: ReadonlyArray<RootConstStatement>): Root => ({ statements, type: 'root' })

export const rootConstStatement = (name: string, value: ArrowExpression): RootConstStatement => ({ name, type: 'root-const-statement', value })

export const whileStatement = (condition: Expression, body: Statement): WhileStatement => ({ body, condition, type: 'while-statement' })

// SECTION Basic predicates

export const isAndExpression = (term: Term): term is AndExpression => term.type === 'and-expression'

export const isArrowExpression = (term: Term): term is ArrowExpression => term.type === 'arrow-expression'

export const isAssignmentExpression = (term: Term): term is AssignmentExpression => term.type === 'assignment-expression'

export const isAwaitExpression = (term: Term): term is AwaitExpression => term.type === 'await-expression'

export const isBasicForStatement = (term: Term): term is BasicForStatement => term.type === 'basic-for-statement'

export const isBlockStatement = (term: Term): term is BlockStatement => term.type === 'block-statement'

export const isConstDeclarator = (term: Term): term is ConstDeclarator => term.type === 'const-declarator'

export const isConstStatement = (term: Term): term is ConstStatement => term.type === 'const-statement'

export const isDoWhileStatement = (term: Term): term is DoWhileStatement => term.type === 'do-while-statement'

export const isEmptyReturnStatement = (term: Term): term is EmptyReturnStatement => term.type === 'empty-return-statement'

export const isExpressionStatement = (term: Term): term is ExpressionStatement => term.type === 'expression-statement'

export const isForOfStatement = (term: Term): term is ForOfStatement => term.type === 'for-of-statement'

export const isFunctionCallExpression = (term: Term): term is FunctionCallExpression => term.type === 'function-call-expression'

export const isIfStatement = (term: Term): term is IfStatement => term.type === 'if-statement'

export const isLetDeclarator = (term: Term): term is LetDeclarator => term.type === 'let-declarator'

export const isLetStatement = (term: Term): term is LetStatement => term.type === 'let-statement'

export const isNegationExpression = (term: Term): term is NegationExpression => term.type === 'negation-expression'

export const isOrExpression = (term: Term): term is OrExpression => term.type === 'or-expression'

export const isParameterDeclaration = (term: Term): term is ParameterDeclaration => term.type === 'regular-parameter-declaration'

export const isRefExpression = (term: Term): term is RefExpression => term.type === 'ref-expression'

export const isRegularParameterDeclaration = (term: Term): term is RegularParameterDeclaration => term.type === 'regular-parameter-declaration'

export const isReturnStatement = (term: Term): term is ReturnStatement => term.type === 'return-statement'

export const isRoot = (term: Term): term is Root => term.type === 'root'

export const isRootConstStatement = (term: Term): term is RootConstStatement => term.type === 'root-const-statement'

export const isWhileStatement = (term: Term): term is WhileStatement => term.type === 'while-statement'

// SECTION Composite predicates

export const isExpression = (term: Term): term is Expression =>
  isFunctionCallExpression(term) ||
  isAssignmentExpression(term) ||
  isNegationExpression(term) ||
  isAwaitExpression(term) ||
  isArrowExpression(term) ||
  isRefExpression(term) ||
  isAndExpression(term) ||
  isOrExpression(term)

export const isStatement = (term: Term): term is Statement =>
  isEmptyReturnStatement(term) ||
  isExpressionStatement(term) ||
  isBasicForStatement(term) ||
  isDoWhileStatement(term) ||
  isReturnStatement(term) ||
  isConstStatement(term) ||
  isBlockStatement(term) ||
  isWhileStatement(term) ||
  isForOfStatement(term) ||
  isLetStatement(term) ||
  isIfStatement(term)

export const isTraversableTerm = (term: Term): term is TraversableTerm => !isRoot(term)

export const isVarDeclaration = (term: Term): term is VarDeclaration =>
  isConstStatement(term) ||
  isLetStatement(term)

export const isVarDeclarator = (term: Term): term is VarDeclarator =>
  isConstDeclarator(term) ||
  isLetDeclarator(term)
