// MODULE Utils

// SECTION Types

export type Equal<T> = (x: T, y: T) => boolean

// SECTION Library

export const mutMap = <T>(array: Array<T>, func: (elem: T) => T) => {
  const length = array.length

  for (let i = 0; i < length; ++i) {
    array[i] = func(array[i])
  }
}

export const zipArrays = <T1, T2, R>(array1: ReadonlyArray<T1>, array2: ReadonlyArray<T2>, zipper: (a: T1, b: T2) => R): Array<R> => {
  const result: Array<R> = []

  const minLength = Math.min(array1.length, array2.length)

  for (let i = 0; i < minLength; ++i) {
    result.push(zipper(array1[i], array2[i]))
  }

  return result
}

export const diffArrays = <T>(array1: ReadonlyArray<T>, array2: ReadonlyArray<T>): Array<T> => {
  const set = new Set(array2)

  return array1.filter(el => !set.has(el))
}

export const intersectArrays = <T>(array1: ReadonlyArray<T>, array2: ReadonlyArray<T>, eq: Equal<T>): Array<T> => {
  const result: Array<T> = []

  for (const item1 of array1) {
    for (const item2 of array2) {
      if (eq(item1, item2)) {
        result.push(item1)
      }
    }
  }

  return result
}

export const concat2 = <T>(array1: ReadonlyArray<T>, array2: ReadonlyArray<T>) => [...array1, ...array2]

export const concat = <T>(...arrays: ReadonlyArray<ReadonlyArray<T>>) => arrays.reduce<Array<T>>(concat2, [])

export const mergeMaps = <K, V>(...maps: ReadonlyArray<ReadonlyMap<K, V>>) => {
  const result = new Map<K, V>()

  for (const map of maps) {
    for (const [key, value] of map) {
      result.set(key, value)
    }
  }

  return result
}
