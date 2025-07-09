// MODULE Tokens

// SECTION Types

export type KeywordToken = ReturnType<typeof keywordToken>

export type IdentifierToken = ReturnType<typeof identifierToken>

export type PunctuationToken = ReturnType<typeof punctuationToken>

export type Token =
  | KeywordToken
  | IdentifierToken
  | PunctuationToken

export type TokenType = Token['type']

// SECTION Constructors

export const keywordToken = (value: string) => <const>{ type: 'keyword', value }

export const identifierToken = (value: string) => <const>{ type: 'identifier', value }

export const punctuationToken = (value: string) => <const>{ type: 'punctuation', value }

// SECTION Predicates

export const isKeywordToken = (token: Token) => token.type === 'keyword'

export const isIdentifierToken = (token: Token) => token.type === 'identifier'

export const isPunctuationToken = (token: Token) => token.type === 'punctuation'
