type TokenType =
  | 'keyword'
  | 'identifier'
  | 'punctuation'
  | 'whitespace'

type Token = { type: TokenType, value: string }

const keywords = ['const', 'return']

const punctuations = ['(', ')', '{', '}', ',', '=>', '=']

const lex = (code: string): Token[] => {
  const tokens: Token[] = []
  let current = 0

  loop: while (current < code.length) {
    const char = code[current]

    for (const keyword of keywords) {
      if (code.substring(current, current + keyword.length) === keyword) {
        tokens.push({ type: 'keyword', value: keyword })
        current += keyword.length
        continue loop
      }
    }

    for (const punctuation of punctuations) {
      if (code.substring(current, current + punctuation.length) === punctuation) {
        tokens.push(({ type: 'punctuation', value: punctuation }))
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

      tokens.push({ type: 'identifier', value })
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

const tokens = lex(code)

console.log(tokens)
