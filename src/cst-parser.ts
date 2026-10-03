import { allTokens, andToken, arrowToken, asyncToken, awaitToken, commaToken, constToken, doToken, elseToken, equalsToken, forToken, identifierToken, ifToken, leftCurlyToken, leftParenToken, letToken, negationToken, ofToken, orToken, returnToken, rightCurlyToken, rightParenToken, semicolonToken, whileToken } from './tokens.ts'
import { CstNode, CstParser, IRecognitionException, IToken, TokenType } from 'chevrotain'
import type { Either } from '@awerlogus/data-types/lib/either.js'
import * as E from '@awerlogus/data-types/lib/either.js'

// SECTION Types

export type RootCstNode = {
  children: {
    'root-const-statement': Array<RootConstStatementCstNode>
  }
  name: 'root'
} & CstNode

export type RootConstStatementCstNode = {
  children: {
    'arrow-function': [ArrowFunctionCstNode]
    'identifier': [IdentifierCstNode]
  }
  name: 'root-const-statement'
} & CstNode

export type IdentifierCstNode = { image: string, tokenType: { name: 'identifier' } } & TokenType

export type InnerArrowFunctionCstNode = {
  children: {
    'async'?: [IToken]
    'parameter-list': [ParameterListCstNode]
  } & (
    | {
      'block-statement': [BlockStatementCstNode]
    }
    | {
      'expression-2': [Expression2CstNode]
    }
  )
  name: 'inner-arrow-function'
} & CstNode

export type ArrowFunctionCstNode = {
  children: {
    'inner-arrow-function': [InnerArrowFunctionCstNode]
  }
  name: 'arrow-function'
} & CstNode

export type ParameterListCstNode = {
  children: {
    'identifier'?: Array<IdentifierCstNode>
  }
  name: 'parameter-list'
} & CstNode

export type Expression1CstNode = {
  children: (
    | {
      'arrow-function': [ArrowFunctionCstNode]
    }
    | {
      'identifier': [IdentifierCstNode]
    }
  )
  name: 'expression-1'
} & CstNode

export type ExpressionCallCstNode = {
  children: {
    'argument-list': Array<ArgumentListCstNode>
    'expression-1': [Expression1CstNode]
  }
  name: 'expression-call'
} & CstNode

export type UnaryOperatorCstNode = {
  children: (
    | { 'await': [IToken] }
    | { 'negation': [IToken] }
  )
  name: 'unary-operator'
} & CstNode

export type ExpressionUnaryCstNode = {
  children: {
    'expression-call': [ExpressionCallCstNode]
    'unary-operator'?: Array<UnaryOperatorCstNode>
  }
  name: 'expression-unary'
} & CstNode

export type ExpressionAndCstNode = {
  children: {
    'expression-unary': Array<ExpressionUnaryCstNode>
  }
  name: 'expression-and'
} & CstNode

export type ExpressionOrCstNode = {
  children: {
    'expression-and': Array<ExpressionAndCstNode>
  }
  name: 'expression-or'
} & CstNode

export type Expression2CstNode = {
  children: {
    'expression-or': [ExpressionOrCstNode]
  }
  name: 'expression-2'
} & CstNode

export type BlockStatementCstNode = {
  children: {
    'statement'?: Array<StatementCstNode>
  }
  name: 'block-statement'
} & CstNode

export type StatementCstNode = {
  children: (
    | {
      'assignment-statement': [AssignmentStatementCstNode]
    }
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
  )
  name: 'statement'
} & CstNode

export type ReturnStatementCstNode = {
  children: {
    'expression-2'?: [Expression2CstNode]
  }
  name: 'return-statement'
} & CstNode

export type ConstStatementCstNode = {
  children: {
    'expression-2': [Expression2CstNode]
    'identifier': [IdentifierCstNode]
  }
  name: 'const-statement'
} & CstNode

export type LetStatementCstNode = {
  children: {
    'expression-2': [Expression2CstNode]
    'identifier': [IdentifierCstNode]
  }
  name: 'let-statement'
} & CstNode

export type AssignmentStatementCstNode = {
  children: {
    'expression-2': [Expression2CstNode]
    'identifier': [IdentifierCstNode]
  }
  name: 'assignment-statement'
} & CstNode

export type VarDeclarationStatementCstNode = {
  children: (
    | {
      'const-statement': [ConstStatementCstNode]
    }
    | {
      'let-statement': [LetStatementCstNode]
    }
  )
  name: 'var-declaration-statement'
} & CstNode

export type ArgumentListCstNode = {
  children: {
    'expression-2'?: Array<Expression2CstNode>
  }
  name: 'argument-list'
} & CstNode

export type IfStatementCstNode = {
  children: {
    'expression-2': [Expression2CstNode]
    'statement': [StatementCstNode, StatementCstNode] | [StatementCstNode]
  }
  name: 'if-statement'
} & CstNode

export type WhileStatementCstNode = {
  children: {
    'expression-2': [Expression2CstNode]
    'statement': [StatementCstNode]
  }
  name: 'while-statement'
} & CstNode

export type DoWhileStatementCstNode = {
  children: {
    'block-statement': [BlockStatementCstNode]
    'expression-2': [Expression2CstNode]
  }
  name: 'do-while-statement'
} & CstNode

export type BasicForStatementCstNode = {
  children: {
    'basic-for-statement-update'?: [BasicForStatementUpdateCstNode]
    'expression-2'?: [Expression2CstNode]
    'let-statement'?: [LetStatementCstNode]
    'statement': [StatementCstNode]
  }
  name: 'basic-for-statement'
} & CstNode

export type BasicForStatementUpdateCstNode = {
  children: (
    | {
      'assignment-statement': [AssignmentStatementCstNode]
    }
    | {
      'expression-statement': [ExpressionStatementCstNode]
    }
  )
  name: 'basic-for-statement-update'
} & CstNode

export type ForOfStatementCstNode = {
  children: {
    'expression-2': [Expression2CstNode]
    'identifier': [IdentifierCstNode]
    'statement': [StatementCstNode]
  }
  name: 'for-of-statement'
} & CstNode

export type ExpressionStatementCstNode = {
  children: {
    'expression-2': [Expression2CstNode]
  }
  name: 'expression-statement'
} & CstNode

// SECTION Constants

class HolyScriptCstParser extends CstParser {
  public constructor() {
    super(allTokens)

    this.RULE('root', () => {
      this.MANY(() => {
        this.SUBRULE(rootConstStatement)
      })
    })

    const rootConstStatement = this.RULE('root-const-statement', () => {
      this.CONSUME(constToken)
      this.CONSUME(identifierToken)
      this.CONSUME(equalsToken)
      this.SUBRULE(arrowFunction)
    })

    const arrowFunction = this.RULE('arrow-function', () => {
      this.OR([
        { ALT: () => this.SUBRULE(innerArrowFunction) },
        {
          ALT: () => {
            this.CONSUME(leftParenToken)
            this.SUBRULE2(innerArrowFunction)
            this.CONSUME(rightParenToken)
          },
        },
      ])
    })

    const innerArrowFunction = this.RULE('inner-arrow-function', () => {
      this.OPTION(() => {
        this.CONSUME(asyncToken)
      })
      this.SUBRULE(parameterList)
      this.CONSUME(arrowToken)
      this.OR([
        { ALT: () => this.SUBRULE(expression2) },
        { ALT: () => this.SUBRULE(blockStatement) },
      ])
    })

    const parameterList = this.RULE('parameter-list', () => {
      this.CONSUME(leftParenToken)
      this.OPTION(() => {
        this.CONSUME(identifierToken)
        this.MANY(() => {
          this.CONSUME(commaToken)
          this.CONSUME2(identifierToken)
        })
      })
      this.CONSUME(rightParenToken)
    })

    const expression1 = this.RULE('expression-1', () => {
      this.OR([
        { ALT: () => this.SUBRULE(arrowFunction) },
        { ALT: () => this.CONSUME(identifierToken) },
      ])
    })

    const expressionCall = this.RULE('expression-call', () => {
      this.SUBRULE(expression1)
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

    const expressionUnary = this.RULE('expression-unary', () => {
      this.MANY(() => {
        this.SUBRULE(unaryOperator)
      })
      this.SUBRULE(expressionCall)
    })

    const expressionAnd = this.RULE('expression-and', () => {
      this.SUBRULE(expressionUnary)
      this.MANY(() => {
        this.CONSUME(andToken)
        this.SUBRULE2(expressionUnary)
      })
    })

    const expressionOr = this.RULE('expression-or', () => {
      this.SUBRULE(expressionAnd)
      this.MANY(() => {
        this.CONSUME(orToken)
        this.SUBRULE2(expressionAnd)
      })
    })

    const expression2 = this.RULE('expression-2', () => {
      this.SUBRULE(expressionOr)
    })

    const blockStatement = this.RULE('block-statement', () => {
      this.CONSUME(leftCurlyToken)
      this.MANY(() => {
        this.SUBRULE(statement)
      })
      this.CONSUME(rightCurlyToken)
    })

    const expressionStatement = this.RULE('expression-statement', () => {
      this.SUBRULE(expression2)
    })

    const statement = this.RULE('statement', () => {
      this.OR([
        { ALT: () => this.SUBRULE(returnStatement) },
        { ALT: () => this.SUBRULE(ifStatement) },
        { ALT: () => this.SUBRULE(whileStatement) },
        { ALT: () => this.SUBRULE(doWhileStatement) },
        { ALT: () => this.SUBRULE(forOfStatement), GATE: this.BACKTRACK(forOfStatement) },
        { ALT: () => this.SUBRULE(basicForStatement) },
        { ALT: () => this.SUBRULE(blockStatement) },
        { ALT: () => this.SUBRULE(varDeclarationStatement) },
        { ALT: () => this.SUBRULE(assignmentStatement) },
        { ALT: () => this.SUBRULE(expressionStatement) },
      ])
      this.MANY(() => {
        this.CONSUME(semicolonToken)
      })
    })

    const argumentList = this.RULE('argument-list', () => {
      this.CONSUME(leftParenToken)
      this.OPTION(() => {
        this.SUBRULE(expression2)
        this.MANY(() => {
          this.CONSUME(commaToken)
          this.SUBRULE2(expression2)
        })
      })
      this.CONSUME(rightParenToken)
    })

    const constStatement = this.RULE('const-statement', () => {
      this.CONSUME(constToken)
      this.CONSUME(identifierToken)
      this.CONSUME(equalsToken)
      this.SUBRULE(expression2)
    })

    const letStatement = this.RULE('let-statement', () => {
      this.CONSUME(letToken)
      this.CONSUME(identifierToken)
      this.CONSUME(equalsToken)
      this.SUBRULE(expression2)
    })

    const assignmentStatement = this.RULE('assignment-statement', () => {
      this.CONSUME(identifierToken)
      this.CONSUME(equalsToken)
      this.SUBRULE(expression2)
    })

    const varDeclarationStatement = this.RULE('var-declaration-statement', () => {
      this.OR([
        { ALT: () => this.SUBRULE(constStatement) },
        { ALT: () => this.SUBRULE(letStatement) },
      ])
    })

    const returnStatement = this.RULE('return-statement', () => {
      this.CONSUME(returnToken)
      this.OPTION(() => {
        this.SUBRULE(expression2)
      })
    })

    const ifStatement = this.RULE('if-statement', () => {
      this.CONSUME(ifToken)
      this.CONSUME(leftParenToken)
      this.SUBRULE(expression2)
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
      this.SUBRULE(expression2)
      this.CONSUME(rightParenToken)
      this.SUBRULE(statement)
    })

    const doWhileStatement = this.RULE('do-while-statement', () => {
      this.CONSUME(doToken)
      this.SUBRULE(blockStatement)
      this.CONSUME(whileToken)
      this.CONSUME(leftParenToken)
      this.SUBRULE(expression2)
      this.CONSUME(rightParenToken)
    })

    const forOfStatement = this.RULE('for-of-statement', () => {
      this.CONSUME(forToken)
      this.CONSUME(leftParenToken)
      this.CONSUME(constToken)
      this.CONSUME(identifierToken)
      this.CONSUME(ofToken)
      this.SUBRULE(expression2)
      this.CONSUME(rightParenToken)
      this.SUBRULE(statement)
    })

    const basicForStatement = this.RULE('basic-for-statement', () => {
      this.CONSUME(forToken)
      this.CONSUME(leftParenToken)
      this.OPTION(() => {
        this.SUBRULE(letStatement)
      })
      this.CONSUME(semicolonToken)
      this.OPTION2(() => {
        this.SUBRULE(expression2)
      })
      this.CONSUME2(semicolonToken)
      this.OPTION3(() => {
        this.SUBRULE(basicForStatementUpdate)
      })
      this.CONSUME(rightParenToken)
      this.SUBRULE(statement)
    })

    const basicForStatementUpdate = this.RULE('basic-for-statement-update', () => {
      this.OR([
        { ALT: () => this.SUBRULE(assignmentStatement) },
        { ALT: () => this.SUBRULE(expressionStatement) },
      ])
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
