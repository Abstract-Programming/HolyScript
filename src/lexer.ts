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

// MODULE Lexer

// SECTION Constants

const keywords = ['const', 'return']

const punctuations = ['(', ')', '{', '}', ',', '=>', '=']

// SECTION Library

const lex = (code: string): Token[] => {
  const tokens: Token[] = []
  let current = 0

  loop: while (current < code.length) {
    const char = code[current]

    for (const keyword of keywords) {
      if (code.substring(current, current + keyword.length) === keyword) {
        tokens.push(keywordToken(keyword))
        current += keyword.length
        continue loop
      }
    }

    for (const punctuation of punctuations) {
      if (code.substring(current, current + punctuation.length) === punctuation) {
        tokens.push(punctuationToken(punctuation))
        current += punctuation.length
        continue loop
      }
    }

    if (/[a-zA-Z]/.test(char)) {
      let value = char

      while (/[a-zA-Z0-9]/.test(code[current + 1])) {
        value += code[current + 1]
        current++
      }

      tokens.push(identifierToken(value))
      current++
      continue loop
    }

    if (/\s/.test(char)) {
      current++
      continue loop
    }

    throw new Error(`Unexpected character at position: ${current}: '${char}'`)
  }

  return tokens
}

// Example usage
const code = `
const z1 = (a) => {
    {
        const b = a
    }

    a(a)
    return c(a, b, d)
}

const z2 = () => {
    const a = b
    return a
}

const z3 = (a, b) => (c) => a(b)(c)

const z4 = (x, y) => {
    const m = n(x)
    const p = q(y)
    return r(m, p, s)
}
`
