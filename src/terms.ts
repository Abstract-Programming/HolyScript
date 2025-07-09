// MODULE Terms

// SECTION Types

export type Root = Readonly<{ type: 'root', statements: ReadonlyArray<RootConstStatement> }>

export type RootConstStatement = Readonly<{ type: 'root-const-statement', name: string, value: ArrowExpression }>

export type ConstStatement = Readonly<{ type: 'const-statement', name: string, value: Expression }>

export type BlockStatement = Readonly<{ type: 'block-statement', statements: ReadonlyArray<Statement> }>

export type ArrowExpression = Readonly<{ type: 'arrow-expression', params: ReadonlyArray<ParameterDeclaration>, body: Expression | BlockStatement }>

export type SingleParameterDeclaration = Readonly<{ type: 'single-parameter-declaration', name: string }>

export type FunctionCallExpression = Readonly<{ type: 'function-call-expression', func: Expression, args: ReadonlyArray<Expression> }>

export type RefExpression = Readonly<{ type: 'ref-expression', name: string }>

export type ReturnStatement = Readonly<{ type: 'return-statement', expression: Expression }>

// export type EmptyReturnStatement = Readonly<{ type: 'empty-return-statement' }>

export type ParameterDeclaration = SingleParameterDeclaration

export type Statement = Expression | ConstStatement | BlockStatement | ReturnStatement /* | EmptyReturnStatement */

export type Expression = ArrowExpression | FunctionCallExpression | RefExpression

export type Term =
  | Root
  | RootConstStatement
  | ConstStatement
  | BlockStatement
  | ArrowExpression
  | SingleParameterDeclaration
  | FunctionCallExpression
  | RefExpression
  | ReturnStatement
  // | EmptyReturnStatement

// SECTION Constructors

export const root = (statements: ReadonlyArray<RootConstStatement>) => <const>{ type: 'root', statements }

export const rootConstStatement = (name: string, value: ArrowExpression) => <const>{ type: 'root-const-statement', name, value }

export const constStatement = (name: string, value: Expression) => <const>{ type: 'const-statement', name, value }

export const blockStatement = (statements: ReadonlyArray<Statement>) => <const>{ type: 'block-statement', statements }

export const returnStatement = (expression: Expression) => <const>{ type: 'return-statement', expression }

export const arrowExpression = (params: ReadonlyArray<ParameterDeclaration>, body: Expression | BlockStatement) => <const>{ type: 'arrow-expression', params, body }

export const singleParameterDeclaration = (name: string) => <const>{ type: 'single-parameter-declaration', name }

export const functionCallExpression = (func: Expression, args: ReadonlyArray<Expression>) => <const>{ type: 'function-call-expression', func, args }

export const refExpression = (name: string) => <const>{ type: 'ref-expression', name }
