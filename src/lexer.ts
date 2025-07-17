import { allTokens } from './tokens.ts'
import { Lexer } from 'chevrotain'

// MODULE Lexer

// SECTION Library

export const getTokensFromSourceCode = (sourceCode: string) => new Lexer(allTokens).tokenize(sourceCode)
