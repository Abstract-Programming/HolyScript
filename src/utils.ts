// MODULE Utils

// SECTION Library

export const zipArrays = <T1, T2, R>(array1: ReadonlyArray<T1>, array2: ReadonlyArray<T2>, zipper: (a: T1, b: T2) => R): Array<R> => {
  const result: Array<R> = []

  const minLength = Math.min(array1.length, array2.length)

  for (let i = 0; i < minLength; ++i) {
    result.push(zipper(array1[i], array2[i]))
  }

  return result
}
