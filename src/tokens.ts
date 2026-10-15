import { createToken, Lexer } from 'chevrotain'

// MODULE Tokens

// SECTION Constants

export const constToken = createToken({ name: 'const', pattern: /const/u })

export const letToken = createToken({ name: 'let', pattern: /let/u })

export const returnToken = createToken({ name: 'return', pattern: /return/u })

export const ifToken = createToken({ name: 'if', pattern: /if/u })

export const elseToken = createToken({ name: 'else', pattern: /else/u })

export const doToken = createToken({ name: 'do', pattern: /do/u })

export const whileToken = createToken({ name: 'while', pattern: /while/u })

export const forToken = createToken({ name: 'for', pattern: /for/u })

export const ofToken = createToken({ name: 'of', pattern: /of/u })

export const asyncToken = createToken({ name: 'async', pattern: /async/u })

export const awaitToken = createToken({ name: 'await', pattern: /await/u })

export const identifierToken = createToken({ name: 'identifier', pattern: /[a-zA-Z][a-zA-Z0-9]*/u })

export const leftParenToken = createToken({ name: 'left-paren', pattern: /\(/u })

export const rightParenToken = createToken({ name: 'right-paren', pattern: /\)/u })

export const leftCurlyToken = createToken({ name: 'left-curly', pattern: /\{/u })

export const rightCurlyToken = createToken({ name: 'right-curly', pattern: /\}/u })

export const arrowToken = createToken({ name: 'arrow', pattern: /=>/u })

export const equalsToken = createToken({ name: 'equals', pattern: /=/u })

export const negationToken = createToken({ name: 'negation', pattern: /!/u })

export const andToken = createToken({ name: 'and', pattern: /&&/u })

export const orToken = createToken({ name: 'or', pattern: /\|\|/u })

export const commaToken = createToken({ name: 'comma', pattern: /,/u })

export const semicolonToken = createToken({ name: 'semicolon', pattern: /;/u })

export const whiteSpaceToken = createToken({ group: Lexer.SKIPPED, name: 'whitespace', pattern: /[ \t\r\n]+/u })

// eslint-disable-next-line security/detect-unsafe-regex -- ok here
export const numberToken = createToken({ name: 'number', pattern: /-?\d+(?:\.\d+)?/u })

export const allTokens = [
  whiteSpaceToken,
  constToken,
  letToken,
  returnToken,
  ifToken,
  elseToken,
  doToken,
  whileToken,
  forToken,
  ofToken,
  asyncToken,
  awaitToken,
  arrowToken,
  equalsToken,
  negationToken,
  andToken,
  orToken,
  commaToken,
  semicolonToken,
  leftCurlyToken,
  rightCurlyToken,
  leftParenToken,
  rightParenToken,
  identifierToken,
  numberToken,
]
