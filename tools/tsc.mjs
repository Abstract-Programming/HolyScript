// Проверка кода tsc в памяти
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(root + '/')('typescript')
const options = { strict: true, noEmit: true, skipLibCheck: true, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, lib: ['lib.esnext.d.ts'] }
const libCache = new Map()
const baseHost = ts.createCompilerHost(options)

export const errorsOf = (code) => {
  const host = {
    ...baseHost,
    fileExists: (name) => name === 'case.ts' || baseHost.fileExists(name),
    readFile: (name) => name === 'case.ts' ? code : baseHost.readFile(name),
    getSourceFile: (name, languageVersion) => {
      if (name === 'case.ts') {
        return ts.createSourceFile(name, code, languageVersion)
      }

      if (!libCache.has(name)) {
        libCache.set(name, baseHost.getSourceFile(name, languageVersion))
      }

      return libCache.get(name)
    },
  }

  const program = ts.createProgram(['case.ts'], options, host)
  const file = program.getSourceFile('case.ts')

  return ts.getPreEmitDiagnostics(program, file).map((d) => `${d.start === undefined ? '' : file.getLineAndCharacterOfPosition(d.start).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`)
}
