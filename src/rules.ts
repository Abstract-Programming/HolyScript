import { Ref, replaceRef, serializeRef, serializeRefAsConstructor, serializeRefToCode } from './references.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import type { Term } from './terms.ts'

// MODULE Rules

// SECTION Types

export type EqualityRule = Readonly<{ left: Ref, type: '=', right: Ref }>

export type SubtypeRule = Readonly<{ left: Ref, type: '<:', right: Ref }>

export type AssignabilityRule = Readonly<{ left: Ref, type: ':-', right: Ref }>

export type TermTypeRule = Readonly<{ left: Term, type: ':', right: Ref }>

export type Rule = EqualityRule | SubtypeRule | AssignabilityRule | TermTypeRule

// SECTION Library

// Constructors

export const equalityRule = (left: Ref, right: Ref): EqualityRule => ({ left, type: '=', right })

export const subtypeRule = (left: Ref, right: Ref): SubtypeRule => ({ left, type: '<:', right })

export const assignabilityRule = (left: Ref, right: Ref): AssignabilityRule => ({ left, type: ':-', right })

export const termTypeRule = (left: Term, right: Ref): TermTypeRule => ({ left, type: ':', right })

// Predicates

export const isEqualityRule = (rule: Rule): rule is EqualityRule => rule.type === '='

export const isSubtypeRule = (rule: Rule): rule is SubtypeRule => rule.type === '<:'

export const isAssignabilityRule = (rule: Rule): rule is AssignabilityRule => rule.type === ':-'

export const isTermTypeRule = (rule: Rule): rule is TermTypeRule => rule.type === ':'

// Serialization

const serializeEqualityRule = (rule: EqualityRule): string => `${serializeRef(rule.left)} ${rule.type} ${serializeRef(rule.right)}`

const serializeSubtypeRule = (rule: SubtypeRule): string => `${serializeRef(rule.left)} ${rule.type} ${serializeRef(rule.right)}`

const serializeAssignabilityRule = (rule: AssignabilityRule): string => `${serializeRef(rule.left)} ${rule.type} ${serializeRef(rule.right)}`

const serializeTermTypeRule = (rule: TermTypeRule): string => `${rule.left}${rule.type} ${serializeRef(rule.right)}`

export const serializeRule = (rule: Rule): string => {
  switch (rule.type) {
    case '=': return serializeEqualityRule(rule)
    case '<:': return serializeSubtypeRule(rule)
    case ':-': return serializeAssignabilityRule(rule)
    case ':': return serializeTermTypeRule(rule)
    default: F.absurd(rule)
  }
}

const serializeEqualityRuleAsConstructor = (rule: EqualityRule): string => `equalityRule(${serializeRefAsConstructor(rule.left)}, ${serializeRefAsConstructor(rule.right)})`

const serializeSubtypeRuleAsConstructor = (rule: SubtypeRule): string => `subtypeRule(${serializeRefAsConstructor(rule.left)}, ${serializeRefAsConstructor(rule.right)})`

const serializeAssignabilityRuleAsConstructor = (rule: AssignabilityRule): string => `assignabilityRule(${serializeRefAsConstructor(rule.left)}, ${serializeRefAsConstructor(rule.right)})`

const serializeTermTypeRuleAsConstructor = (rule: TermTypeRule): string => `termTypeRule('${rule.left}', ${serializeRefAsConstructor(rule.right)})`

export const serializeRuleAsConstructor = (rule: Rule): string => {
  switch (rule.type) {
    case '=': return serializeEqualityRuleAsConstructor(rule)
    case '<:': return serializeSubtypeRuleAsConstructor(rule)
    case ':-': return serializeAssignabilityRuleAsConstructor(rule)
    case ':': return serializeTermTypeRuleAsConstructor(rule)
    default: F.absurd(rule)
  }
}

const serializeAssignabilityRuleToCode = (rule: AssignabilityRule): string => `${serializeRefToCode(rule.left)} extends ${serializeRefToCode(rule.right)}`

const serializeTermTypeRuleToCode = (rule: TermTypeRule): string => `${rule.left}: ${serializeRefToCode(rule.right)}`

export const serializeRuleToCode = (rule: Rule): string => {
  switch (rule.type) {
    case ':-': return serializeAssignabilityRuleToCode(rule)
    case ':': return serializeTermTypeRuleToCode(rule)
    default: F.never()
  }
}

// Ref replacement

const replaceRefInEqualityRule = (rule: EqualityRule, from: Ref, to: Ref): Rule => equalityRule(replaceRef(rule.left, from, to), replaceRef(rule.right, from, to))

const replaceRefInSubtypeRule = (rule: SubtypeRule, from: Ref, to: Ref): Rule => subtypeRule(replaceRef(rule.left, from, to), replaceRef(rule.right, from, to))

const replaceRefInAssignabilityRule = (rule: AssignabilityRule, from: Ref, to: Ref): Rule => assignabilityRule(replaceRef(rule.left, from, to), replaceRef(rule.right, from, to))

const replaceRefInTermTypeRule = (rule: TermTypeRule, from: Ref, to: Ref): Rule => termTypeRule(rule.left, replaceRef(rule.right, from, to))

export const replaceRefInRule = (rule: Rule, from: Ref, to: Ref): Rule => {
  switch (rule.type) {
    case '=': return replaceRefInEqualityRule(rule, from, to)
    case '<:': return replaceRefInSubtypeRule(rule, from, to)
    case ':-': return replaceRefInAssignabilityRule(rule, from, to)
    case ':': return replaceRefInTermTypeRule(rule, from, to)
    default: F.absurd(rule)
  }
}
