import type { Polarity } from './polarities'

// MODULE Occurrences

// SECTION Types

export type OccurrenceKey = `${Polarity}${number}`

// SECTION Constructors

export const occurrenceKey = (id: number, polarity: Polarity): OccurrenceKey => `${polarity}${id}`

// SECTION Extractors

export const occurrenceId = (key: OccurrenceKey): number => Number(key.slice(1))

export const occurrencePolarity = (key: OccurrenceKey) => key.slice(0, 1) as Polarity
