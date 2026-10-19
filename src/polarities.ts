// MODULE Polarity

// SECTION Types

export type Polarity = '-' | '+'

// SECTION Constants

export const negativePolarity = '-'

export const positivePolarity = '+'

// SECTION Predicates

export const isNegativePolarity = (polarity: Polarity) => polarity === negativePolarity

export const isPositivePolarity = (polarity: Polarity) => polarity === positivePolarity

// SECTION Library

export const flipPolarity = (polarity: Polarity): Polarity => {
  switch (polarity) {
    case negativePolarity: {
      return positivePolarity
    }

    case positivePolarity: {
      return negativePolarity
    }

    default: {
      return polarity satisfies never
    }
  }
}
