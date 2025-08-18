import { isUnionRef, Ref, refsEqual, replaceRef, serializeRef, serializeRefAsConstructor, serializeRefToCode, unionRef } from './references.ts'
import * as F from '@awerlogus/data-types/lib/function.js'

// MODULE Rules

// SECTION Types

export type EqualityRule = Readonly<{ left: Ref, type: '=', right: Ref }>

export type SubtypeRule = Readonly<{ left: Ref, type: '|=', right: Ref }>

export type AssignabilityRule = Readonly<{ left: Ref, type: '<:', right: Ref }>

export type Rule = EqualityRule | SubtypeRule | AssignabilityRule

// SECTION Library

// Constructors

export const equalityRule = (left: Ref, right: Ref): EqualityRule => {
  if (isUnionRef(left)) {
    return _equalityRule(unionRef(left.refs.filter(ref => !refsEqual(ref, right))), right)
  }

  if (isUnionRef(right)) {
    return _equalityRule(left, unionRef(right.refs.filter(ref => !refsEqual(ref, left))))
  }

  return _equalityRule(left, right)
}

const _equalityRule = (left: Ref, right: Ref): EqualityRule => ({ left, type: '=', right })

export const subtypeRule = (left: Ref, right: Ref): SubtypeRule => {
  if (isUnionRef(left)) {
    return _subtypeRule(unionRef(left.refs.filter(ref => !refsEqual(ref, right))), right)
  }

  return _subtypeRule(left, right)
}

const _subtypeRule = (left: Ref, right: Ref): SubtypeRule => ({ left, type: '|=', right })

export const assignabilityRule = (left: Ref, right: Ref): AssignabilityRule => {
  if (isUnionRef(left)) {
    return _assignabilityRule(unionRef(left.refs.filter(ref => !refsEqual(ref, right))), right)
  }

  if (isUnionRef(right)) {
    return _assignabilityRule(left, unionRef(right.refs.filter(ref => !refsEqual(ref, left))))
  }

  return _assignabilityRule(left, right)
}

const _assignabilityRule = (left: Ref, right: Ref): AssignabilityRule => ({ left, type: '<:', right })

// Predicates

export const isEqualityRule = (rule: Rule): rule is EqualityRule => rule.type === '='

export const isSubtypeRule = (rule: Rule): rule is SubtypeRule => rule.type === '|='

export const isAssignabilityRule = (rule: Rule): rule is AssignabilityRule => rule.type === '<:'

// Serialization

const serializeEqualityRule = (rule: EqualityRule): string => `${serializeRef(rule.left)} ${rule.type} ${serializeRef(rule.right)}`

const serializeSubtypeRule = (rule: SubtypeRule): string => `${serializeRef(rule.left)} ${rule.type} ${serializeRef(rule.right)}`

const serializeAssignabilityRule = (rule: AssignabilityRule): string => `${serializeRef(rule.left)} ${rule.type} ${serializeRef(rule.right)}`

export const serializeRule = (rule: Rule): string => {
  switch (rule.type) {
    case '=': return serializeEqualityRule(rule)
    case '|=': return serializeSubtypeRule(rule)
    case '<:': return serializeAssignabilityRule(rule)
    default: F.absurd(rule)
  }
}

const serializeEqualityRuleAsConstructor = (rule: EqualityRule): string => `equalityRule(${serializeRefAsConstructor(rule.left)}, ${serializeRefAsConstructor(rule.right)})`

const serializeSubtypeRuleAsConstructor = (rule: SubtypeRule): string => `subtypeRule(${serializeRefAsConstructor(rule.left)}, ${serializeRefAsConstructor(rule.right)})`

const serializeAssignabilityRuleAsConstructor = (rule: AssignabilityRule): string => `assignabilityRule(${serializeRefAsConstructor(rule.left)}, ${serializeRefAsConstructor(rule.right)})`

export const serializeRuleAsConstructor = (rule: Rule): string => {
  switch (rule.type) {
    case '=': return serializeEqualityRuleAsConstructor(rule)
    case '|=': return serializeSubtypeRuleAsConstructor(rule)
    case '<:': return serializeAssignabilityRuleAsConstructor(rule)
    default: F.absurd(rule)
  }
}

const serializeAssignabilityRuleToCode = (rule: AssignabilityRule): string => `${serializeRefToCode(rule.left)} extends ${serializeRefToCode(rule.right)}`

export const serializeRuleToCode = (rule: Rule): string => {
  switch (rule.type) {
    case '<:': return serializeAssignabilityRuleToCode(rule)
    default: F.never()
  }
}

export const ruleName = (rule: Rule): string => {
  switch (rule.type) {
    case '<:': return 'assignability'
    case '|=': return 'subtype'
    case '=': return 'equality'
    default: F.absurd(rule)
  }
}

// Ref replacement

const replaceRefInEqualityRule = (rule: EqualityRule, from: Ref, to: Ref): Rule => equalityRule(replaceRef(rule.left, from, to), replaceRef(rule.right, from, to))

const replaceRefInSubtypeRule = (rule: SubtypeRule, from: Ref, to: Ref): Rule => subtypeRule(replaceRef(rule.left, from, to), replaceRef(rule.right, from, to))

const replaceRefInAssignabilityRule = (rule: AssignabilityRule, from: Ref, to: Ref): Rule => assignabilityRule(replaceRef(rule.left, from, to), replaceRef(rule.right, from, to))

export const replaceRefInRule = (rule: Rule, from: Ref, to: Ref): Rule => {
  switch (rule.type) {
    case '=': return replaceRefInEqualityRule(rule, from, to)
    case '|=': return replaceRefInSubtypeRule(rule, from, to)
    case '<:': return replaceRefInAssignabilityRule(rule, from, to)
    default: F.absurd(rule)
  }
}
