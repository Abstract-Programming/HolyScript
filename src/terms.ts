import type { Option } from '@awerlogus/data-types/lib/option.js'

// MODULE Terms

// SECTION Types

export type RefExpression = Readonly<{ type: 'ref-expression', name: string }>

export type EmptyReturnStatement = Readonly<{ type: 'empty-return-statement' }>

export type Root = Readonly<{ type: 'root', statements: ReadonlyArray<RootConstStatement> }>

export type ReturnStatement = Readonly<{ type: 'return-statement', expression: Expression }>

export type AwaitExpression = Readonly<{ type: 'await-expression', expression: Expression }>

export type LetStatement = Readonly<{ type: 'let-statement', name: string, value: Expression }>

export type NegationExpression = Readonly<{ type: 'negation-expression', expression: Expression }>

export type OrExpression = Readonly<{ type: 'or-expression', left: Expression, right: Expression }>

export type ConstStatement = Readonly<{ type: 'const-statement', name: string, value: Expression }>

export type ExpressionStatement = Readonly<{ type: 'expression-statement', expression: Expression }>

export type AndExpression = Readonly<{ type: 'and-expression', left: Expression, right: Expression }>

export type BlockStatement = Readonly<{ type: 'block-statement', statements: ReadonlyArray<Statement> }>

export type WhileStatement = Readonly<{ type: 'while-statement', condition: Expression, body: Statement }>

export type RegularParameterDeclaration = Readonly<{ type: 'regular-parameter-declaration', name: string }>

export type RootConstStatement = Readonly<{ type: 'root-const-statement', name: string, value: ArrowExpression }>

export type DoWhileStatement = Readonly<{ type: 'do-while-statement', body: BlockStatement, condition: Expression }>

export type AssignmentStatement = Readonly<{ type: 'assignment-statement', target: RefExpression, value: Expression }>

export type ForOfStatement = Readonly<{ type: 'for-of-statement', identifier: string, iterable: Expression, body: Statement }>

export type FunctionCallExpression = Readonly<{ type: 'function-call-expression', func: Expression, args: ReadonlyArray<Expression> }>

export type IfStatement = Readonly<{ type: 'if-statement', condition: Expression, thenStatement: Statement, elseStatement?: Statement }>

export type ArrowExpression = Readonly<{ type: 'arrow-expression', async: boolean, params: ReadonlyArray<ParameterDeclaration>, body: ArrowBody }>

export type BasicForStatement = Readonly<{ type: 'basic-for-statement', init: Option<VarDeclaration>, condition: Option<Expression>, update: Option<AssignmentStatement | ExpressionStatement>, body: Statement }>

export type ArrowBody =
  | BlockStatement
  | Expression

export type ParameterDeclaration =
  | RegularParameterDeclaration

export type Expression =
  | FunctionCallExpression
  | NegationExpression
  | AwaitExpression
  | ArrowExpression
  | RefExpression
  | AndExpression
  | OrExpression

export type Statement =
  | EmptyReturnStatement
  | ExpressionStatement
  | AssignmentStatement
  | BasicForStatement
  | DoWhileStatement
  | ReturnStatement
  | ConstStatement
  | BlockStatement
  | WhileStatement
  | ForOfStatement
  | LetStatement
  | IfStatement

export type VarDeclaration =
  | ForOfStatement
  | ConstStatement
  | LetStatement

export type TraversableTerm =
  | RegularParameterDeclaration
  | FunctionCallExpression
  | EmptyReturnStatement
  | ExpressionStatement
  | AssignmentStatement
  | RootConstStatement
  | NegationExpression
  | BasicForStatement
  | DoWhileStatement
  | AwaitExpression
  | ArrowExpression
  | ReturnStatement
  | ConstStatement
  | BlockStatement
  | WhileStatement
  | ForOfStatement
  | RefExpression
  | AndExpression
  | LetStatement
  | OrExpression
  | IfStatement

export type Term = TraversableTerm | Root

// SECTION Constructors

export const emptyReturnStatement = <const>{ type: 'empty-return-statement' }

export const refExpression = (name: string) => <const>{ type: 'ref-expression', name }

export const root = (statements: ReadonlyArray<RootConstStatement>) => <const>{ type: 'root', statements }

export const returnStatement = (expression: Expression) => <const>{ type: 'return-statement', expression }

export const awaitExpression = (expression: Expression) => <const>{ type: 'await-expression', expression }

export const letStatement = (name: string, value: Expression) => <const>{ type: 'let-statement', name, value }

export const negationExpression = (expression: Expression) => <const>{ type: 'negation-expression', expression }

export const orExpression = (left: Expression, right: Expression) => <const>{ type: 'or-expression', left, right }

export const constStatement = (name: string, value: Expression) => <const>{ type: 'const-statement', name, value }

export const regularParameterDeclaration = (name: string) => <const>{ type: 'regular-parameter-declaration', name }

export const andExpression = (left: Expression, right: Expression) => <const>{ type: 'and-expression', left, right }

export const blockStatement = (statements: ReadonlyArray<Statement>) => <const>{ type: 'block-statement', statements }

export const expressionStatementCstNode = (expression: Expression) => <const>{ type: 'expression-statement', expression }

export const whileStatement = (condition: Expression, body: Statement) => <const>{ type: 'while-statement', condition, body }

export const rootConstStatement = (name: string, value: ArrowExpression) => <const>{ type: 'root-const-statement', name, value }

export const assignmentStatement = (target: RefExpression, value: Expression) => <const>{ type: 'assignment-statement', target, value }

export const doWhileStatement = (body: BlockStatement, condition: Expression) => <const>{ type: 'do-while-statement', body, condition }

export const functionCallExpression = (func: Expression, args: ReadonlyArray<Expression>) => <const>{ type: 'function-call-expression', func, args }

export const forOfStatement = (identifier: string, iterable: Expression, body: Statement) => <const>{ type: 'for-of-statement', identifier, iterable, body }

export const arrowExpression = (async: boolean, params: ReadonlyArray<ParameterDeclaration>, body: ArrowBody) => <const>{ type: 'arrow-expression', async, params, body }

export const ifStatement = (condition: Expression, thenStatement: Statement, elseStatement?: Statement) => <const>{ type: 'if-statement', condition, thenStatement, elseStatement }

export const basicForStatement = (init: Option<VarDeclaration>, condition: Option<Expression>, update: Option<AssignmentStatement | ExpressionStatement>, body: Statement) => <const>{ type: 'basic-for-statement', init, condition, update, body }

// SECTION Predicates

export const isRoot = (term: Term): term is Root => term.type === 'root'

export const isIfStatement = (term: Term): term is IfStatement => term.type === 'if-statement'

export const isOrExpression = (term: Term): term is OrExpression => term.type === 'or-expression'

export const isLetStatement = (term: Term): term is LetStatement => term.type === 'let-statement'

export const isRefExpression = (term: Term): term is RefExpression => term.type === 'ref-expression'

export const isAndExpression = (term: Term): term is AndExpression => term.type === 'and-expression'

export const isConstStatement = (term: Term): term is ConstStatement => term.type === 'const-statement'

export const isBlockStatement = (term: Term): term is BlockStatement => term.type === 'block-statement'

export const isWhileStatement = (term: Term): term is WhileStatement => term.type === 'while-statement'

export const isForOfStatement = (term: Term): term is ForOfStatement => term.type === 'for-of-statement'

export const isArrowExpression = (term: Term): term is ArrowExpression => term.type === 'arrow-expression'

export const isReturnStatement = (term: Term): term is ReturnStatement => term.type === 'return-statement'

export const isAwaitExpression = (term: Term): term is AwaitExpression => term.type === 'await-expression'

export const isDoWhileStatement = (term: Term): term is DoWhileStatement => term.type === 'do-while-statement'

export const isBasicForStatement = (term: Term): term is BasicForStatement => term.type === 'basic-for-statement'

export const isNegationExpression = (term: Term): term is NegationExpression => term.type === 'negation-expression'

export const isRootConstStatement = (term: Term): term is RootConstStatement => term.type === 'root-const-statement'

export const isAssignmentStatement = (term: Term): term is AssignmentStatement => term.type === 'assignment-statement'

export const isExpressionStatement = (term: Term): term is ExpressionStatement => term.type === 'expression-statement'

export const isEmptyReturnStatement = (term: Term): term is EmptyReturnStatement => term.type === 'empty-return-statement'

export const isFunctionCallExpression = (term: Term): term is FunctionCallExpression => term.type === 'function-call-expression'

export const isParameterDeclaration = (term: Term): term is ParameterDeclaration => term.type === 'regular-parameter-declaration'

export const isRegularParameterDeclaration = (term: Term): term is RegularParameterDeclaration => term.type === 'regular-parameter-declaration'

export const isExpression = (term: Term): term is Expression =>
  isFunctionCallExpression(term) ||
  isNegationExpression(term) ||
  isAwaitExpression(term) ||
  isArrowExpression(term) ||
  isRefExpression(term) ||
  isAndExpression(term) ||
  isOrExpression(term)

export const isStatement = (term: Term): term is Statement =>
  isEmptyReturnStatement(term) ||
  isExpressionStatement(term) ||
  isAssignmentStatement(term) ||
  isBasicForStatement(term) ||
  isDoWhileStatement(term) ||
  isReturnStatement(term) ||
  isConstStatement(term) ||
  isBlockStatement(term) ||
  isWhileStatement(term) ||
  isForOfStatement(term) ||
  isLetStatement(term) ||
  isIfStatement(term)

export const isVarDeclaration = (term: Term): term is VarDeclaration =>
  isConstStatement(term) ||
  isLetStatement(term) ||
  isForOfStatement(term)

export const isTraversableTerm = (term: Term): term is TraversableTerm => !isRoot(term)
