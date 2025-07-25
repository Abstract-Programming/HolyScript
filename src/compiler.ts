import * as E from '@awerlogus/data-types/lib/either.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { getTokensFromSourceCode } from './lexer.ts'
import { codegen, CodegenData } from './codegen.ts'
import { isAssignabilityRule } from './rules.ts'
import { parseRootCstNode } from './parser.ts'
import { unifyState } from './unification.ts'
import { analyzeTerm } from './semantic.ts'
import { isExprRef } from './references.ts'
import { parseCst } from './cst-parser.ts'
import assert from 'node:assert'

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
      return E.left(semanticData.errors)
    }

    unifyState(semanticData)

    assert(semanticData.rules.every(isAssignabilityRule))

    const refAssignability = semanticData.rules.map(rule => isExprRef(rule.left) ? <const>[rule.left.id, rule.right] : O.none)

    assert(refAssignability.every(O.isSome))

    const codegenData: CodegenData = {
      refAssignability: new Map(refAssignability),
      globalTerms: semanticData.globalTerms,
      globalRefs: semanticData.globalRefs,
      termsRefs: semanticData.termsRefs,
      instantiatedRefIds: new Set(),
    }

    return E.right(<const>[term, codegenData])
  })

  return codegen(new Map(a.filter(E.isRight).map(E.get)))
}
