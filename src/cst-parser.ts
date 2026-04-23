import { allTokens, arrowToken, commaToken, constToken, letToken, doToken, equalsToken, identifierToken, leftCurlyToken, leftParenToken, rightCurlyToken, returnToken, rightParenToken, semicolonToken, ifToken, elseToken, whileToken, forToken, negationToken, andToken, orToken, asyncToken, awaitToken, ofToken } from './tokens.ts'
import { CstNode, CstParser, IRecognitionException, IToken, TokenType } from 'chevrotain'
import type { Either } from '@awerlogus/data-types/lib/either.js'
import * as E from '@awerlogus/data-types/lib/either.js'

// SECTION Types

export type RootCstNode = CstNode & {
  name: 'root'
  children: {
    'root-const-statement': Array<RootConstStatementCstNode>
  }
}

export type RootConstStatementCstNode = CstNode & {
  name: 'root-const-statement'
  children: {
    'identifier': [IdentifierCstNode]
    'arrow-function': [ArrowFunctionCstNode]
  }
}

export type IdentifierCstNode = TokenType & { tokenType: { name: 'identifier' }, image: string }

export type InnerArrowFunctionCstNode = CstNode & {
  name: 'inner-arrow-function'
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
}

export type ArrowFunctionCstNode = CstNode & {
  name: 'arrow-function'
  children: {
    'inner-arrow-function': [InnerArrowFunctionCstNode]
  }
}

export type ParameterListCstNode = CstNode & {
  name: 'parameter-list'
  children: {
    'identifier': Array<IdentifierCstNode>
  }
}

export type Expression1CstNode = CstNode & {
  name: 'expression-1'
  children: (
    | {
      'arrow-function': [ArrowFunctionCstNode]
    }
    | {
      'identifier': [IdentifierCstNode]
    }
  )
}

export type ExpressionCallCstNode = CstNode & {
  name: 'expression-call'
  children: {
    'expression-1': [Expression1CstNode]
    'argument-list': Array<ArgumentListCstNode>
  }
}

export type UnaryOperatorCstNode = CstNode & {
  name: 'unary-operator'
  children: (
    | { 'negation': [IToken] }
    | { 'await': [IToken] }
  )
}

export type ExpressionUnaryCstNode = CstNode & {
  name: 'expression-unary'
  children: {
    'unary-operator'?: Array<UnaryOperatorCstNode>
    'expression-call': [ExpressionCallCstNode]
  }
}

export type ExpressionAndCstNode = CstNode & {
  name: 'expression-and'
  children: {
    'expression-unary': Array<ExpressionUnaryCstNode>
  }
}

export type ExpressionOrCstNode = CstNode & {
  name: 'expression-or'
  children: {
    'expression-and': Array<ExpressionAndCstNode>
  }
}

export type Expression2CstNode = CstNode & {
  name: 'expression-2'
  children: {
    'expression-or': [ExpressionOrCstNode]
  }
}

export type BlockStatementCstNode = CstNode & {
  name: 'block-statement'
  children: {
    'statement': Array<StatementCstNode>
  }
}

export type StatementCstNode = CstNode & {
  name: 'statement'
  children: (
    | {
      'expression-statement': [ExpressionStatementCstNode]
    }
    | {
      'return-statement': [ReturnStatementCstNode]
    }
    | {
      'block-statement': [BlockStatementCstNode]
    }
    | {
      'var-declaration-statement': [VarDeclarationStatementCstNode]
    }
    | {
      'assignment-statement': [AssignmentStatementCstNode]
    }
    | {
      'if-statement': [IfStatementCstNode]
    }
    | {
      'while-statement': [WhileStatementCstNode]
    }
    | {
      'do-while-statement': [DoWhileStatementCstNode]
    }
    | {
      'basic-for-statement': [BasicForStatementCstNode]
    }
    | {
      'for-of-statement': [ForOfStatementCstNode]
    }
  )
}

export type ReturnStatementCstNode = CstNode & {
  name: 'return-statement'
  children: {
    'expression-2'?: [Expression2CstNode]
  }
}

export type ConstStatementCstNode = CstNode & {
  name: 'const-statement'
  children: {
    'identifier': [IdentifierCstNode]
    'expression-2': [Expression2CstNode]
  }
}

export type LetStatementCstNode = CstNode & {
  name: 'let-statement'
  children: {
    'identifier': [IdentifierCstNode]
    'expression-2': [Expression2CstNode]
  }
}

export type AssignmentStatementCstNode = CstNode & {
  name: 'assignment-statement'
  children: {
    'identifier': [IdentifierCstNode]
    'expression-2': [Expression2CstNode]
  }
}

export type VarDeclarationStatementCstNode = CstNode & {
  name: 'var-declaration-statement'
  children: (
    | {
      'const-statement': [ConstStatementCstNode]
    }
    | {
      'let-statement': [LetStatementCstNode]
    }
  )
}

export type ArgumentListCstNode = CstNode & {
  name: 'argument-list'
  children: {
    'expression-2': Array<Expression2CstNode>
  }
}

export type IfStatementCstNode = CstNode & {
  name: 'if-statement'
  children: {
    'expression-2': [Expression2CstNode]
    'statement': [StatementCstNode] | [StatementCstNode, StatementCstNode]
  }
}

export type WhileStatementCstNode = CstNode & {
  name: 'while-statement'
  children: {
    'expression-2': [Expression2CstNode]
    'statement': [StatementCstNode]
  }
}

export type DoWhileStatementCstNode = CstNode & {
  name: 'do-while-statement'
  children: {
    'block-statement': [BlockStatementCstNode]
    'expression-2': [Expression2CstNode]
  }
}

export type BasicForStatementCstNode = CstNode & {
  name: 'basic-for-statement'
  children: {
    'var-declaration-statement'?: [VarDeclarationStatementCstNode]
    'basic-for-statement-update'?: [BasicForStatementUpdateCstNode]
    'expression-2'?: [Expression2CstNode]
    'statement': [StatementCstNode]
  }
}

export type BasicForStatementUpdateCstNode = CstNode & {
  name: 'basic-for-statement-update'
  children: (
    | {
      'assignment-statement': [AssignmentStatementCstNode]
    }
    | {
      'expression-statement': [ExpressionStatementCstNode]
    }
  )
}

export type ForOfStatementCstNode = CstNode & {
  name: 'for-of-statement'
  children: {
    'identifier': [IdentifierCstNode]
    'expression-2': [Expression2CstNode]
    'statement': [StatementCstNode]
  }
}

export type ExpressionStatementCstNode = CstNode & {
  name: 'expression-statement'
  children: {
    'expression-2': [Expression2CstNode]
  }
}

// SECTION Constants

class HolyScriptCstParser extends CstParser {
  constructor() {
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
          }
        }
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
        { GATE: this.BACKTRACK(forOfStatement), ALT: () => this.SUBRULE(forOfStatement) },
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
        this.SUBRULE(varDeclarationStatement)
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
  const cst = parser.root()

  if (parser.errors.length === 0) {
    return E.right(cst)
  }

  return E.left(parser.errors)
}
