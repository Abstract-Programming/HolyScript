import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Position polarity

// SECTION Types

export type PosPolarity = '+' | '-'

// SECTION Constants

export const positivePolarity = '+'

export const negativePolarity = '-'

// SECTION Library

export const isPositivePolarity = (posPolarity: PosPolarity) => posPolarity === positivePolarity

export const isNegativePolarity = (posPolarity: PosPolarity) => posPolarity === negativePolarity

export const flipPolarity = (posPolarity: PosPolarity) => posPolarity === positivePolarity ? negativePolarity : positivePolarity

// MODULE Variable polarity

// SECTION Types

export type VarPolarity = 'positive' | 'negative' | 'bipolar'

// SECTION Constants

export const positive = 'positive'

export const negative = 'negative'

export const bipolar = 'bipolar'

// SECTION predicates

export const isPositive = (varPolarity: VarPolarity) => varPolarity === positive

export const isNegative = (varPolarity: VarPolarity) => varPolarity === negative

export const isBipolar = (varPolarity: VarPolarity) => varPolarity === bipolar

// SECTION Constants

export const polarityOf = (polarity: PosPolarity): VarPolarity => isPositivePolarity(polarity) ? positive : negative

export const mergePolarities = (existing: Option<VarPolarity>, incoming: PosPolarity): VarPolarity => {
  const incomingPolarity = polarityOf(incoming)

  if (O.isNone(existing)) {
    return incomingPolarity
  }

  if (existing === incomingPolarity) {
    return incomingPolarity
  }

  return bipolar
}
