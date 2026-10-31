import type { Option } from '@awerlogus/data-types/lib/option.js'
import * as O from '@awerlogus/data-types/lib/option.js'

// MODULE Utils

// SECTION Library

export const isArray = (array: unknown): array is ReadonlyArray<unknown> => Array.isArray(array)

export const zipArraysMin = <T1, T2, R>(array1: ReadonlyArray<T1>, array2: ReadonlyArray<T2>, zipper: (a: T1, b: T2) => R): Array<R> => {
  const result: Array<R> = []

  const minLength = Math.min(array1.length, array2.length)

  for (let i = 0; i < minLength; ++i) {
    result.push(zipper(array1[i], array2[i]))
  }

  return result
}

export const zipArraysMax = <T1, T2, R>(array1: ReadonlyArray<T1>, array2: ReadonlyArray<T2>, zipper: (a: Option<T1>, b: Option<T2>) => R): Array<R> => {
  const result: Array<R> = []

  const maxLength = Math.max(array1.length, array2.length)

  for (let i = 0; i < maxLength; ++i) {
    result.push(zipper(array1[i], array2[i]))
  }

  return result
}

export const memoizeW = <P extends Record<string, unknown>, R>(func: (arg: P) => R) => {
  const cache = new WeakMap<P, R>()

  return (arg: P): R => {
    const cached = cache.get(arg)

    if (O.isSome(cached)) {
      return cached
    }

    const result = func(arg)

    cache.set(arg, result)

    return result
  }
}

export const capitalize = (string: string): string => `${string.slice(0, 1).toUpperCase()}${string.slice(1)}`
