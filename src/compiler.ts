import * as E from '@awerlogus/data-types/lib/either.js'
import { getTokensFromSourceCode } from './lexer.ts'
import { parseRootCstNode } from './parser.ts'
import { unifyState } from './unification.ts'
import { analyzeTerm } from './semantic.ts'
import { parseCst } from './cst-parser.ts'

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

export const getRulesBySourceCode = (sourceCode: string) => {
  const lexerResult = getTokensFromSourceCode(sourceCode)

  const cstParseResult = parseCst(lexerResult.tokens)

  if (E.isLeft(cstParseResult)) {
    console.log(E.get(cstParseResult))

    return
  }

  const root = parseRootCstNode(E.get(cstParseResult))

  const a = root.statements.map(term => {
    const semanticData = analyzeTerm(term)

    if (semanticData.errors.length !== 0) {
      return semanticData.errors
    }

    unifyState(semanticData)

    return semanticData
  })

  return a
}
