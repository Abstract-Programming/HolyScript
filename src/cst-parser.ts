import { allTokens, andToken, arrowToken, asyncToken, awaitToken, commaToken, constToken, doToken, elseToken, equalsToken, forToken, identifierToken, ifToken, leftCurlyToken, leftParenToken, letToken, negationToken, ofToken, orToken, returnToken, rightCurlyToken, rightParenToken, semicolonToken, whileToken } from './tokens.ts'
import { CstNode, CstParser, EOF, IRecognitionException, IToken, TokenType } from 'chevrotain'
import type { Either } from '@awerlogus/data-types/lib/either.js'
import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as E from '@awerlogus/data-types/lib/either.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// SECTION Types

type Cst<Name extends string, Children> = { children: Children, name: Name } & Omit<CstNode, 'children'>

export type RootCstNode = Cst<'root', {
  'root-const-statement': Array<RootConstStatementCstNode>
}>

export type RootConstStatementCstNode = Cst<'root-const-statement', {
  'arrow-function': [ArrowFunctionCstNode]
  'identifier': [IdentifierCstNode]
}>

export type IdentifierCstNode = { image: string, tokenType: { name: 'identifier' } } & TokenType

export type ArrowFunctionCstNode = Cst<'arrow-function', {
  'async'?: [IToken]
  'parameter-list': [ParameterListCstNode]
} & (
  | {
    'block-statement': [BlockStatementCstNode]
  }
  | {
    'expression': [ExpressionCstNode]
  }
)>

export type ParameterListCstNode = Cst<'parameter-list', {
  'identifier'?: Array<IdentifierCstNode>
}>

export type PrimaryExpressionCstNode = Cst<'primary-expression', (
  | {
    'arrow-function': [ArrowFunctionCstNode]
  }
  | {
    'identifier': [IdentifierCstNode]
  }
  | {
    'parenthesized-expression': [ParenthesizedExpressionCstNode]
  }
)>

export type ParenthesizedExpressionCstNode = Cst<'parenthesized-expression', {
  'expression': [ExpressionCstNode]
}>

export type CallExpressionCstNode = Cst<'call-expression', {
  'argument-list': Array<ArgumentListCstNode>
  'primary-expression': [PrimaryExpressionCstNode]
}>

export type UnaryOperatorCstNode = Cst<'unary-operator', (
  | { 'await': [IToken] }
  | { 'negation': [IToken] }
)>

export type UnaryExpressionCstNode = Cst<'unary-expression', {
  'call-expression': [CallExpressionCstNode]
  'unary-operator'?: Array<UnaryOperatorCstNode>
}>

export type AndExpressionCstNode = Cst<'and-expression', {
  'unary-expression': Array<UnaryExpressionCstNode>
}>

export type OrExpressionCstNode = Cst<'or-expression', {
  'and-expression': Array<AndExpressionCstNode>
}>

export type ExpressionCstNode = Cst<'expression', {
  'assignment-expression': [AssignmentExpressionCstNode]
}>

export type BlockStatementCstNode = Cst<'block-statement', {
  'statement'?: Array<StatementCstNode>
}>

export type StatementCstNode = Cst<'statement', (
  | {
    'basic-for-statement': [BasicForStatementCstNode]
  }
  | {
    'block-statement': [BlockStatementCstNode]
  }
  | {
    'do-while-statement': [DoWhileStatementCstNode]
  }
  | {
    'expression-statement': [ExpressionStatementCstNode]
  }
  | {
    'for-await-of-statement': [ForAwaitOfStatementCstNode]
  }
  | {
    'for-of-statement': [ForOfStatementCstNode]
  }
  | {
    'if-statement': [IfStatementCstNode]
  }
  | {
    'return-statement': [ReturnStatementCstNode]
  }
  | {
    'var-declaration-statement': [VarDeclarationStatementCstNode]
  }
  | {
    'while-statement': [WhileStatementCstNode]
  }
)>

export type ReturnStatementCstNode = Cst<'return-statement', {
  'expression'?: [ExpressionCstNode]
}>

export type VarDeclaratorCstNode = Cst<'var-declarator', {
  'expression': [ExpressionCstNode]
  'identifier': [IdentifierCstNode]
}>

export type ConstStatementCstNode = Cst<'const-statement', {
  'var-declarator': Array<VarDeclaratorCstNode>
}>

export type LetStatementCstNode = Cst<'let-statement', {
  'var-declarator': Array<VarDeclaratorCstNode>
}>

export type AssignmentExpressionCstNode = Cst<'assignment-expression', (
  | {
    'assignment-expression': [AssignmentExpressionCstNode]
    'identifier': [IdentifierCstNode]
  }
  | {
    'or-expression': [OrExpressionCstNode]
  }
)>

export type VarDeclarationStatementCstNode = Cst<'var-declaration-statement', (
  | {
    'const-statement': [ConstStatementCstNode]
  }
  | {
    'let-statement': [LetStatementCstNode]
  }
)>

export type ArgumentListCstNode = Cst<'argument-list', {
  'expression'?: Array<ExpressionCstNode>
}>

export type IfStatementCstNode = Cst<'if-statement', {
  'expression': [ExpressionCstNode]
  'statement': [StatementCstNode, StatementCstNode] | [StatementCstNode]
}>

export type WhileStatementCstNode = Cst<'while-statement', {
  'expression': [ExpressionCstNode]
  'statement': [StatementCstNode]
}>

export type DoWhileStatementCstNode = Cst<'do-while-statement', {
  'block-statement': [BlockStatementCstNode]
  'expression': [ExpressionCstNode]
}>

export type ForInitStatementsCstNode = Cst<'for-init-statements', {
  'expression-statement': Array<ExpressionStatementCstNode>
}>

export type ForUpdateStatementsCstNode = Cst<'for-update-statements', {
  'expression-statement': Array<ExpressionStatementCstNode>
}>

export type BasicForStatementCstNode = Cst<'basic-for-statement', {
  'expression'?: [ExpressionCstNode]
  'for-init-statements'?: [ForInitStatementsCstNode]
  'for-update-statements'?: [ForUpdateStatementsCstNode]
  'let-statement'?: [LetStatementCstNode]
  'statement': [StatementCstNode]
}>

export type ForAwaitOfStatementCstNode = Cst<'for-await-of-statement', {
  'expression': [ExpressionCstNode]
  'identifier': [IdentifierCstNode]
  'statement': [StatementCstNode]
}>

export type ForOfStatementCstNode = Cst<'for-of-statement', {
  'expression': [ExpressionCstNode]
  'identifier': [IdentifierCstNode]
  'statement': [StatementCstNode]
}>

export type ExpressionStatementCstNode = Cst<'expression-statement', {
  'expression': [ExpressionCstNode]
}>

// SECTION Constants

class HolyScriptCstParser extends CstParser {
  public constructor() {
    super(allTokens, { maxLookahead: 5 })

    // eslint-disable-next-line unicorn/consistent-function-scoping -- Using this
    const commaSeparatedParens = (name: string, first: () => void, rest: () => void) => this.RULE(name, () => {
      this.CONSUME(leftParenToken)
      this.OPTION(() => {
        first()
        this.MANY(() => {
          this.CONSUME(commaToken)
          rest()
        })
      })
      this.CONSUME(rightParenToken)
    })

    const varDeclaration = (name: string, token: typeof constToken) => this.RULE(name, () => {
      this.CONSUME(token)
      this.SUBRULE(varDeclarator)
      this.MANY(() => {
        this.CONSUME(commaToken)
        this.SUBRULE2(varDeclarator)
      })
    })

    // eslint-disable-next-line unicorn/consistent-function-scoping -- Using this
    const hasLineBreakBefore = () => {
      const previous = this.LA(0)

      if (O.isNone(previous) || previous.tokenType === EOF) {
        return true
      }

      return (this.LA(1).startLine ?? 0) > (previous.endLine ?? 0)
    }

    const onNewLine = () => this.LA(1).tokenType !== EOF && hasLineBreakBefore()

    const canStartStatement = () => {
      const next = this.LA(1)

      if (next.tokenType === EOF || next.tokenType === rightCurlyToken) {
        return false
      }

      const previous = this.LA(0)

      return (O.isSome(previous) && (previous.tokenType === leftCurlyToken || previous.tokenType === semicolonToken || previous.tokenType === rightCurlyToken)) || hasLineBreakBefore()
    }

    this.RULE('root', () => {
      this.MANY({
        DEF: () => {
          this.SUBRULE(rootConstStatement)
        },
        GATE: onNewLine,
      })
      this.CONSUME(EOF)
    })

    const rootConstStatement = this.RULE('root-const-statement', () => {
      this.CONSUME(constToken)
      this.CONSUME(identifierToken)
      this.CONSUME(equalsToken)
      this.SUBRULE(arrowFunction)
    })

    const arrowFunction = this.RULE('arrow-function', () => {
      this.OPTION(() => {
        this.CONSUME(asyncToken)
      })
      this.SUBRULE(parameterList)
      this.CONSUME(arrowToken)
      this.OR([
        { ALT: () => this.SUBRULE(blockStatement) },
        { ALT: () => this.SUBRULE(expression) },
      ])
    })

    const parameterList = commaSeparatedParens('parameter-list',
      () => this.CONSUME(identifierToken),
      () => this.CONSUME2(identifierToken))

    const primaryExpression = this.RULE('primary-expression', () => {
      this.OR([
        { ALT: () => this.SUBRULE(arrowFunction) },
        { ALT: () => this.SUBRULE(parenthesizedExpression) },
        { ALT: () => this.CONSUME(identifierToken) },
      ])
    })

    const parenthesizedExpression = this.RULE('parenthesized-expression', () => {
      this.CONSUME(leftParenToken)
      this.SUBRULE(expression)
      this.CONSUME(rightParenToken)
    })

    const argumentList = commaSeparatedParens('argument-list',
      () => this.SUBRULE(expression),
      () => this.SUBRULE2(expression))

    const callExpression = this.RULE('call-expression', () => {
      this.SUBRULE(primaryExpression)
      this.MANY(() => {
        this.SUBRULE(argumentList)
      })
    })

    const unaryOperator = this.RULE('unary-operator', () => {
      this.OR([
        { ALT: () => this.CONSUME(negationToken) },
        { ALT: () => this.CONSUME(awaitToken) },
      ])
    })

    const unaryExpression = this.RULE('unary-expression', () => {
      this.MANY(() => {
        this.SUBRULE(unaryOperator)
      })
      this.SUBRULE(callExpression)
    })

    const andExpression = this.RULE('and-expression', () => {
      this.SUBRULE(unaryExpression)
      this.MANY(() => {
        this.CONSUME(andToken)
        this.SUBRULE2(unaryExpression)
      })
    })

    const orExpression = this.RULE('or-expression', () => {
      this.SUBRULE(andExpression)
      this.MANY(() => {
        this.CONSUME(orToken)
        this.SUBRULE2(andExpression)
      })
    })

    const assignmentExpression = this.RULE('assignment-expression', () => {
      this.OR([
        {
          ALT: () => {
            this.CONSUME(identifierToken)
            this.CONSUME(equalsToken)
            this.SUBRULE(assignmentExpression)
          },
        },
        { ALT: () => this.SUBRULE(orExpression) },
      ])
    })

    const expression = this.RULE('expression', () => {
      this.SUBRULE(assignmentExpression)
    })

    const blockStatement = this.RULE('block-statement', () => {
      this.CONSUME(leftCurlyToken)
      this.MANY({
        DEF: () => {
          this.SUBRULE(statement)
        },
        GATE: canStartStatement,
      })
      this.CONSUME(rightCurlyToken)
    })

    const expressionStatement = this.RULE('expression-statement', () => {
      this.SUBRULE(expression)
    })

    const statement = this.RULE('statement', () => {
      this.OR([
        { ALT: () => this.SUBRULE(returnStatement) },
        { ALT: () => this.SUBRULE(ifStatement) },
        { ALT: () => this.SUBRULE(whileStatement) },
        { ALT: () => this.SUBRULE(doWhileStatement) },
        { ALT: () => this.SUBRULE(forAwaitOfStatement) },
        { ALT: () => this.SUBRULE(forOfStatement) },
        { ALT: () => this.SUBRULE(basicForStatement) },
        { ALT: () => this.SUBRULE(blockStatement) },
        { ALT: () => this.SUBRULE(varDeclarationStatement) },
        { ALT: () => this.SUBRULE(expressionStatement) },
      ])
      this.MANY(() => {
        this.CONSUME(semicolonToken)
      })
    })

    const varDeclarator = this.RULE('var-declarator', () => {
      this.CONSUME(identifierToken)
      this.CONSUME(equalsToken)
      this.SUBRULE(expression)
    })

    const constStatement = varDeclaration('const-statement', constToken)

    const letStatement = varDeclaration('let-statement', letToken)

    const varDeclarationStatement = this.RULE('var-declaration-statement', () => {
      this.OR([
        { ALT: () => this.SUBRULE(constStatement) },
        { ALT: () => this.SUBRULE(letStatement) },
      ])
    })

    const returnStatement = this.RULE('return-statement', () => {
      this.CONSUME(returnToken)
      this.OPTION({
        DEF: () => {
          this.SUBRULE(expression)
        },
        GATE: () => {
          const next = this.LA(1)
          const previous = this.LA(0) as Option<IToken>

          return next.tokenType !== EOF
            && next.tokenType !== rightCurlyToken
            && next.tokenType !== semicolonToken
            && (next.startLine ?? 0) === (previous?.endLine ?? 0)
        },
      })
    })

    const ifStatement = this.RULE('if-statement', () => {
      this.CONSUME(ifToken)
      this.CONSUME(leftParenToken)
      this.SUBRULE(expression)
      this.CONSUME(rightParenToken)
      this.SUBRULE(statement)
      this.OPTION(() => {
        this.CONSUME(elseToken)
        this.SUBRULE2(statement)
      })
    })

    const whileStatement = this.RULE('while-statement', () => {
      this.CONSUME(whileToken)
      this.CONSUME(leftParenToken)
      this.SUBRULE(expression)
      this.CONSUME(rightParenToken)
      this.SUBRULE(statement)
    })

    const doWhileStatement = this.RULE('do-while-statement', () => {
      this.CONSUME(doToken)
      this.SUBRULE(blockStatement)
      this.CONSUME(whileToken)
      this.CONSUME(leftParenToken)
      this.SUBRULE(expression)
      this.CONSUME(rightParenToken)
    })

    const forAwaitOfStatement = this.RULE('for-await-of-statement', () => {
      this.CONSUME(forToken)
      this.CONSUME(awaitToken)
      this.CONSUME(leftParenToken)
      this.CONSUME(constToken)
      this.CONSUME(identifierToken)
      this.CONSUME(ofToken)
      this.SUBRULE(expression)
      this.CONSUME(rightParenToken)
      this.SUBRULE(statement)
    })

    const forOfStatement = this.RULE('for-of-statement', () => {
      this.CONSUME(forToken)
      this.CONSUME(leftParenToken)
      this.CONSUME(constToken)
      this.CONSUME(identifierToken)
      this.CONSUME(ofToken)
      this.SUBRULE(expression)
      this.CONSUME(rightParenToken)
      this.SUBRULE(statement)
    })

    const expressionStatementList = (name: string) => this.RULE(name, () => {
      this.SUBRULE(expressionStatement)
      this.MANY(() => {
        this.CONSUME(commaToken)
        this.SUBRULE2(expressionStatement)
      })
    })

    const forInitStatements = expressionStatementList('for-init-statements')

    const forUpdateStatements = expressionStatementList('for-update-statements')

    const basicForStatement = this.RULE('basic-for-statement', () => {
      this.CONSUME(forToken)
      this.CONSUME(leftParenToken)
      this.OPTION(() => {
        this.OR([
          { ALT: () => this.SUBRULE(letStatement) },
          { ALT: () => this.SUBRULE(forInitStatements) },
        ])
      })
      this.CONSUME(semicolonToken)
      this.OPTION2(() => {
        this.SUBRULE(expression)
      })
      this.CONSUME2(semicolonToken)
      this.OPTION3(() => {
        this.SUBRULE(forUpdateStatements)
      })
      this.CONSUME(rightParenToken)
      this.SUBRULE(statement)
    })

    this.performSelfAnalysis()
  }
}

// SECTION Library

export const parseCst = (tokens: Array<IToken>): Either<Array<IRecognitionException>, RootCstNode> => {
  const parser = new HolyScriptCstParser()

  parser.input = tokens

  // @ts-ignore
  const cst = parser.root() as RootCstNode

  if (parser.errors.length === 0) {
    return E.right(cst)
  }

  return E.left(parser.errors)
}
