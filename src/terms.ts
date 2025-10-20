import type { Option } from '@awerlogus/data-types/lib/option.js'

// MODULE Terms

// SECTION Types

export type RefExpression = Readonly<{ type: 'ref-expression', name: string }>

export type EmptyReturnStatement = Readonly<{ type: 'empty-return-statement' }>

export type Root = Readonly<{ type: 'root', statements: ReadonlyArray<RootConstStatement> }>

export type ReturnStatement = Readonly<{ type: 'return-statement', expression: Expression }>

export type ConstStatement = Readonly<{ type: 'const-statement', name: string, value: Expression }>

export type ExpressionStatement = Readonly<{ type: 'expression-statement', expression: Expression }>

export type LetStatement = Readonly<{ type: 'let-statement', name: string, value: Option<Expression> }>

export type BlockStatement = Readonly<{ type: 'block-statement', statements: ReadonlyArray<Statement> }>

export type WhileStatement = Readonly<{ type: 'while-statement', condition: Expression, body: Statement }>

export type RegularParameterDeclaration = Readonly<{ type: 'regular-parameter-declaration', name: string }>

export type AssignmentStatement = Readonly<{ type: 'assignment-statement', target: string, value: Expression }>

export type RootConstStatement = Readonly<{ type: 'root-const-statement', name: string, value: ArrowExpression }>

export type DoWhileStatement = Readonly<{ type: 'do-while-statement', body: BlockStatement, condition: Expression }>

export type ArrowExpression = Readonly<{ type: 'arrow-expression', params: ReadonlyArray<ParameterDeclaration>, body: ArrowBody }>

export type FunctionCallExpression = Readonly<{ type: 'function-call-expression', func: Expression, args: ReadonlyArray<Expression> }>

export type IfStatement = Readonly<{ type: 'if-statement', condition: Expression, thenStatement: Statement, elseStatement?: Statement }>

export type BasicForStatement = Readonly<{ type: 'basic-for-statement', init: Option<VarDeclaration>, condition: Option<Expression>, update: Option<ExpressionStatement>, body: Statement }>

export type ArrowBody =
  | BlockStatement
  | Expression

export type ParameterDeclaration =
  | RegularParameterDeclaration

export type Expression =
  | FunctionCallExpression
  | ArrowExpression
  | RefExpression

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
  | LetStatement
  | IfStatement

export type VarDeclaration =
  | ConstStatement
  | LetStatement

export type TraversableTerm =
  | RegularParameterDeclaration
  | FunctionCallExpression
  | EmptyReturnStatement
  | ExpressionStatement
  | AssignmentStatement
  | RootConstStatement
  | BasicForStatement
  | DoWhileStatement
  | ArrowExpression
  | ReturnStatement
  | ConstStatement
  | BlockStatement
  | WhileStatement
  | RefExpression
  | LetStatement
  | IfStatement

export type Term = TraversableTerm | Root

export type TermType = Term['type']

// SECTION Constructors

export const emptyReturnStatement = <const>{ type: 'empty-return-statement' }

export const refExpression = (name: string) => <const>{ type: 'ref-expression', name }

export const root = (statements: ReadonlyArray<RootConstStatement>) => <const>{ type: 'root', statements }

export const returnStatement = (expression: Expression) => <const>{ type: 'return-statement', expression }

export const constStatement = (name: string, value: Expression) => <const>{ type: 'const-statement', name, value }

export const regularParameterDeclaration = (name: string) => <const>{ type: 'regular-parameter-declaration', name }

export const letStatement = (name: string, value: Option<Expression>) => <const>{ type: 'let-statement', name, value }

export const blockStatement = (statements: ReadonlyArray<Statement>) => <const>{ type: 'block-statement', statements }

export const expressionStatementCstNode = (expression: Expression) => <const>{ type: 'expression-statement', expression }

export const whileStatement = (condition: Expression, body: Statement) => <const>{ type: 'while-statement', condition, body }

export const rootConstStatement = (name: string, value: ArrowExpression) => <const>{ type: 'root-const-statement', name, value }

export const assignmentStatement = (target: string, value: Expression) => <const>{ type: 'assignment-statement', target, value }

export const doWhileStatement = (body: BlockStatement, condition: Expression) => <const>{ type: 'do-while-statement', body, condition }

export const arrowExpression = (params: ReadonlyArray<ParameterDeclaration>, body: ArrowBody) => <const>{ type: 'arrow-expression', params, body }

export const functionCallExpression = (func: Expression, args: ReadonlyArray<Expression>) => <const>{ type: 'function-call-expression', func, args }

export const ifStatement = (condition: Expression, thenStatement: Statement, elseStatement?: Statement) => <const>{ type: 'if-statement', condition, thenStatement, elseStatement }

export const basicForStatement = (init: Option<VarDeclaration>, condition: Option<Expression>, update: Option<ExpressionStatement>, body: Statement) => <const>{ type: 'basic-for-statement', init, condition, update, body }
