import { createToken, Lexer } from 'chevrotain'

// MODULE Tokens

// SECTION Constants

export const constToken = createToken({ name: 'const', pattern: /const/ })

export const letToken = createToken({ name: 'let', pattern: /let/ })

export const returnToken = createToken({ name: 'return', pattern: /return/ })

export const ifToken = createToken({ name: 'if', pattern: /if/ })

export const elseToken = createToken({ name: 'else', pattern: /else/ })

export const doToken = createToken({ name: 'do', pattern: /do/ })

export const whileToken = createToken({ name: 'while', pattern: /while/ })

export const forToken = createToken({ name: 'for', pattern: /for/ })

export const ofToken = createToken({ name: 'of', pattern: /of/ })

export const asyncToken = createToken({ name: 'async', pattern: /async/ })

export const awaitToken = createToken({ name: 'await', pattern: /await/ })

export const identifierToken = createToken({ name: 'identifier', pattern: /[a-zA-Z][a-zA-Z0-9]*/ })

export const leftParenToken = createToken({ name: 'left-paren', pattern: /\(/ })

export const rightParenToken = createToken({ name: 'right-paren', pattern: /\)/ })

export const leftCurlyToken = createToken({ name: 'left-curly', pattern: /\{/ })

export const rightCurlyToken = createToken({ name: 'right-curly', pattern: /\}/ })

export const arrowToken = createToken({ name: 'arrow', pattern: /=>/ })

export const equalsToken = createToken({ name: 'equals', pattern: /=/ })

export const negationToken = createToken({ name: 'negation', pattern: /!/ })

export const andToken = createToken({ name: 'and', pattern: /&&/ })

export const orToken = createToken({ name: 'or', pattern: /\|\|/ })

export const commaToken = createToken({ name: 'comma', pattern: /,/ })

export const semicolonToken = createToken({ name: 'semicolon', pattern: /;/ })

export const whiteSpaceToken = createToken({ name: 'whitespace', pattern: /[ \t\r\n]+/, group: Lexer.SKIPPED })

export const numberToken = createToken({ name: 'number', pattern: /-?\d+([.]\d+)?/ })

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
