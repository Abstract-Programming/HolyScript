import { exec } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import fs from 'node:fs'

// SECTION Library

const execPromise = promisify(exec)

// SECTION Methods

export const isValidTypescriptCode = async (sourceCode: string) => {
  const filename = `${randomUUID()}.ts`

  fs.writeFileSync(filename, sourceCode)

  try {
    await execPromise(`npx tsc --noEmit --skipLibCheck --strict ${filename}`)
  } catch {
    return false
  } finally {
    fs.rmSync(filename)
  }

  return true
}
