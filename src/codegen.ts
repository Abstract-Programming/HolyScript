import { substituteGenerics } from './frontend/signatures/merge-twins.ts'
import { getResolvedTypeGenerics, getUniqueResolvedTypeGenerics, isResolvedIntersection, resolvedTypesEqual, resolvedIntersection, resolvedUnknown, isResolvedArrow, isResolvedGeneric, isResolvedUnion, isResolvedUnknown, ResolvedArrow, ResolvedAsyncIterable, ResolvedBoolean, ResolvedGeneric, ResolvedIntersection, ResolvedIterable, ResolvedNever, ResolvedAwaited, ResolvedPromise, ResolvedType, ResolvedUnion, ResolvedUnknown, ResolvedVoid } from './resolved-types.ts'
import { Expression, isBlockStatement, isIfStatement, RefExpression, RootConstStatement, Term, TraversableTerm } from './terms.ts'
import { EmittedSignature, Generic } from './frontend/signatures/signatures.ts'
import * as F from '@awerlogus/data-types/lib/function.js'
import * as O from '@awerlogus/data-types/lib/option.js'
import { isArray, zipArraysMin } from './utils.ts'
import { Type, TypeVar } from './types.ts'
import assert from 'node:assert'

// MODULE Code generator

// SECTION Types

export type CodegenData = {
  genericBounds: ReadonlyMap<number, ResolvedType>
  /** generic'и, которые попадают в позитивные места стрелок (результат, параметры колбэков): их тип выводит тело, подменять нельзя */
  flowsOut: ReadonlySet<number>
  globalsTypes: ReadonlyMap<string, TypeVar>
  instantiatedGenericIds: Map<number, number>
  letUpperTypes: ReadonlyMap<Term, Type>
  nextId: number
  /** generic → слот, вместо которого он печатается как `NoInfer<слот>` (сам generic не объявляется) */
  noInfer: Map<number, number>
  /** вхождения слота на входах (параметр целиком или член его пересечения), которые печатаются как `NoInfer<слот>`: слот выводит колбэк-потребитель */
  /** вхождения generic'а, которые только проверяются, но не выводят: `NoInfer<$n>` на месте */
  checkOnly: Set<ResolvedGeneric>
  refsToGlobal: ReadonlySet<RefExpression>
  signatures: ReadonlyMap<Type, EmittedSignature>
  termsTypes: ReadonlyMap<Term, TypeVar>
}

type EnvGlobal = { name: string, signature: EmittedSignature }

// SECTION Library

const capitalize = (string: string) => string.charAt(0).toUpperCase() + string.slice(1)

/** Ссылка на generic, который только проверяется (подставлен слотом или помечен `checkOnly`): внутри `NoInfer<…>`. */
const getCheckOnlyRef = (type: ResolvedType, state: CodegenData): O.Option<string> => {
  if (type.kind !== 'generic') {
    return O.none
  }

  const slot = state.noInfer.get(type.id)

  if (O.isSome(slot)) {
    return state.checkOnly.has(type) ? `NoInfer<${serializeGenericRefToCode(slot, state)}>` : serializeGenericRefToCode(slot, state)
  }

  return state.checkOnly.has(type) ? serializeGenericRefToCode(type.id, state) : O.none
}

const serializeResolvedGenericToCode = (type: ResolvedGeneric, state: CodegenData): string => {
  const ref = getCheckOnlyRef(type, state)

  return O.isSome(ref) ? `NoInfer<${ref}>` : serializeGenericRefToCode(type.id, state)
}

const serializeResolvedArrowToCode = (type: ResolvedArrow, state: CodegenData): string => `((${type.params.map((param, i) => `p${i}: ${serializeResolvedTypeToCode(param, state)}`).join(', ')}) => ${serializeResolvedTypeToCode(type.result, state)})`

const serializeResolvedUnionToCode = (type: ResolvedUnion, state: CodegenData): string => type.members.map((member) => serializeResolvedTypeToCode(member, state)).join(' | ')

/** Номер generic'а в записи `$n` (для упорядочивания обычных generic'ов пересечения). */
const genericNumber = (code: string): number => Number(/^\$(\d+)$/.exec(code)?.[1] ?? Infinity)

const serializeResolvedIntersectionToCode = (type: ResolvedIntersection, state: CodegenData): string => {
  // несколько только проверяемых generic'ов одного пересечения: `NoInfer<$1 & $2>`, одна проверка на все границы сразу
  const checked = type.members.flatMap((member) => {
    const ref = getCheckOnlyRef(member, state)

    return O.isSome(ref) && !ref.startsWith('NoInfer<') ? [{ member, ref }] : []
  })

  const grouped = checked.length >= 2

  // порядок: обычные generic'и, затем проверяемые (`NoInfer<…>`), затем остальные члены (формы)
  const entries = type.members.flatMap((member) => {
    if (grouped && checked.some((item) => item.member === member)) {
      return member === checked[0]?.member ? [{ order: 1, code: `NoInfer<${checked.map((item) => item.ref).join(' & ')}>` }] : []
    }

    const serialized = serializeResolvedTypeToCode(member, state)
    const isChecked = serialized.startsWith('NoInfer<')

    return [{ order: member.kind === 'generic' ? Number(isChecked) : 2, code: isResolvedUnion(member) ? `(${serialized})` : serialized }]
  })

  return entries.map((entry, index) => ({ ...entry, index })).toSorted((x, y) => x.order - y.order || (x.order === 0 ? genericNumber(x.code) - genericNumber(y.code) : 0) || x.index - y.index).map((entry) => entry.code).join(' & ')
}

const serializeResolvedVoidToCode = (_type: ResolvedVoid): string => 'void'

const serializeResolvedBooleanToCode = (_type: ResolvedBoolean): string => 'boolean'

const serializeResolvedUnknownToCode = (_type: ResolvedUnknown): string => 'unknown'

const serializeResolvedNeverToCode = (_type: ResolvedNever): string => 'never'

const serializeResolvedAsyncIterableToCode = (type: ResolvedAsyncIterable, state: CodegenData): string => `AsyncIterable<${serializeResolvedTypeToCode(type.inner, state)}>`

const serializeResolvedIterableToCode = (type: ResolvedIterable, state: CodegenData): string => `Iterable<${serializeResolvedTypeToCode(type.inner, state)}>`

const serializeResolvedAwaitedToCode = (type: ResolvedAwaited, state: CodegenData): string => `Awaited<${serializeResolvedTypeToCode(type.inner, state)}>`

const serializeResolvedPromiseToCode = (type: ResolvedPromise, state: CodegenData): string => `Promise<${serializeResolvedTypeToCode(type.inner, state)}>`

export const serializeResolvedTypeToCode = (type: ResolvedType, state: CodegenData): string => {
  switch (type.kind) {
    case 'arrow': {
      return serializeResolvedArrowToCode(type, state)
    }

    case 'awaited': {
      return serializeResolvedAwaitedToCode(type, state)
    }

    case 'boolean': {
      return serializeResolvedBooleanToCode(type)
    }

    case 'generic': {
      return serializeResolvedGenericToCode(type, state)
    }

    case 'intersection': {
      return serializeResolvedIntersectionToCode(type, state)
    }

    case 'async-iterable': {
      return serializeResolvedAsyncIterableToCode(type, state)
    }

    case 'iterable': {
      return serializeResolvedIterableToCode(type, state)
    }

    case 'never': {
      return serializeResolvedNeverToCode(type)
    }

    case 'promise': {
      return serializeResolvedPromiseToCode(type, state)
    }

    case 'union': {
      return serializeResolvedUnionToCode(type, state)
    }

    case 'unknown': {
      return serializeResolvedUnknownToCode(type)
    }

    case 'void': {
      return serializeResolvedVoidToCode(type)
    }

    default: {
      return type satisfies never
    }
  }
}

// SECTION Utils

/** Консервативно: `a` точно подтип `b` (равны, `b` — unknown, generic `extends` с подходящей границей (`bounds`), либо стрелки с равными параметрами и результатом `a ⊆ b`) */
const isResolvedSubtype = (a: ResolvedType, b: ResolvedType, bounds: ReadonlyMap<number, ResolvedType>): boolean => {
  if (isResolvedUnknown(b) || resolvedTypesEqual(a, b)) {
    return true
  }

  if (isResolvedArrow(a) && isResolvedArrow(b)) {
    return a.params.length === b.params.length && a.params.every((param, i) => resolvedTypesEqual(param, b.params[i] as ResolvedType)) && isResolvedSubtype(a.result, b.result, bounds)
  }

  // `$1 extends F` — подтип всего, что следует из F
  if (isResolvedGeneric(a) && isResolvedSubtype(bounds.get(a.id) ?? resolvedUnknown, b, bounds)) {
    return true
  }

  return isResolvedUnion(a) && a.members.every((member) => isResolvedSubtype(member, b, bounds))
}

/** Верхняя граница let: члены, которые и так следуют из нижней (`(() => $1) | (() => $2)` уже подтип `() => unknown`), не повторяются */
const withUpperBound = (lower: ResolvedType, upper: ResolvedType, bounds: ReadonlyMap<number, ResolvedType>): ResolvedType => {
  const upperMembers = isResolvedIntersection(upper) ? upper.members : [upper]
  const needed = upperMembers.filter((member) => !isResolvedSubtype(lower, member, bounds))

  return needed.length === 0 ? lower : resolvedIntersection([lower, ...needed])
}

const getInstantiatedGenericId = (id: number, state: CodegenData) => {
  if (!state.instantiatedGenericIds.has(id)) {
    state.instantiatedGenericIds.set(id, state.nextId++)
  }

  const instantiatedId = state.instantiatedGenericIds.get(id)

  assert(O.isSome(instantiatedId))

  // return id
  return instantiatedId
}

const serializeGenericRefToCode = (id: number, state: CodegenData) => `$${getInstantiatedGenericId(id, state)}`

const serializeGenericDeclarationToCode = (generic: Generic, state: CodegenData) => {
  const ref = serializeGenericRefToCode(generic.id, state)

  return isResolvedUnknown(generic.upperBound) ? ref : `${ref} extends ${serializeResolvedTypeToCode(generic.upperBound, state)}`
}

const getSignature = (type: Type, state: CodegenData) => {
  const signature = state.signatures.get(type)

  assert(O.isSome(signature))

  return signature
}

/** generic'и в контравариантных местах типа (параметры стрелок, в том числе у результата-стрелки): их выводит передаваемый колбэк. */
/** Generic'и, стоящие непосредственно параметром стрелки или её результата-стрелки (не внутри колбэка-параметра: его результат — источник вывода) */
const getDirectParamGenerics = (type: ResolvedType): Array<number> => {
  switch (type.kind) {
    case 'arrow': {
      return [...type.params.flatMap(getNakedGenerics), ...getDirectParamGenerics(type.result)]
    }

    case 'union':
    case 'intersection': {
      return type.members.flatMap(getDirectParamGenerics)
    }

    default: {
      return []
    }
  }
}

const getNakedGenerics = (type: ResolvedType): Array<number> => {
  switch (type.kind) {
    case 'generic': {
      return [type.id]
    }

    case 'union':
    case 'intersection': {
      return type.members.flatMap(getNakedGenerics)
    }

    default: {
      return []
    }
  }
}

const contravariantGenerics = (type: ResolvedType, positive: boolean): Array<number> => {
  switch (type.kind) {
    case 'generic': {
      return positive ? [] : [type.id]
    }

    case 'arrow': {
      return [...type.params.flatMap((param) => contravariantGenerics(param, !positive)), ...contravariantGenerics(type.result, positive)]
    }

    case 'union':
    case 'intersection': {
      return type.members.flatMap((member) => contravariantGenerics(member, positive))
    }

    case 'promise':
    case 'awaited':
    case 'iterable':
    case 'async-iterable': {
      return contravariantGenerics(type.inner, positive)
    }

    default: {
      return []
    }
  }
}

/**
 * Ковариантное вхождение generic'а во вход: сам вход (`c: $1`, в том числе член пересечения) или результат стрелки входа (`c: ((p0: $1) => $2)`).
 * Значение приходит в тело и дальше только проверяется на границы контравариантных мест. Контравариантные вхождения — параметры стрелок входов-потребителей (`d: ((p0: $2) => unknown)`).
 * Для такого generic'а, который нигде глубже не используется (`flowsOut`, партнёры по пересечению):
 * - граница — другой generic (`$2 extends $1`): вывод идёт из `$1`, а `$2` лишь проверяется, поэтому он заменяется на `NoInfer<$1>` и не объявляется.
 *   Исключение: результат при слоте, стоящем входом (`c: $1`) — слот выводится из входа как из ковариантного кандидата, нужна отдельная переменная с `extends`;
 * - границы нет, есть потребители: generic выводится из параметров потребителей, поэтому все его ковариантные вхождения `NoInfer<$2>` на месте.
 */
const registerNoInferGenerics = (types: ReadonlyArray<ResolvedType>, declared: ReadonlyArray<Generic>, state: CodegenData) => {
  const getCovariants = (list: ReadonlyArray<ResolvedType>) => list.flatMap((type) => type.kind === 'intersection' ? type.members : [type]).flatMap((member) => member.kind === 'generic' ? [{ id: member.id, node: member, isInput: true }] : member.kind === 'arrow' ? (member.result.kind === 'intersection' ? member.result.members : [member.result]).flatMap((result) => result.kind === 'generic' ? [{ id: result.id, node: result, isInput: false }] : []) : [])
  const covariants = getCovariants(types)
  const inputIds = new Set(covariants.filter(({ isInput }) => isInput).map(({ id }) => id))
  const occurrences = [...types, ...declared.map((generic) => generic.upperBound)].flatMap(getResolvedTypeGenerics)

  // `b: $1 & ((p0: $2) => unknown)` при `$1 extends $2`: сам вход вызывается со слотом, и кандидат слота приходит из него через границу `extends`: замена сужает
  const partnersMention = (id: number, slot: number) => types.some((type) => type.kind === 'intersection'
    && type.members.some((member) => member.kind === 'generic' && member.id === id)
    && type.members.some((member) => member.kind !== 'generic' && getResolvedTypeGenerics(member).some((generic) => generic.id === slot)))

  // один и тот же объект в двух местах типа пометить по одному из них нельзя
  const seen = new Set<ResolvedGeneric>()
  const shared = new Set<ResolvedGeneric>()

  for (const node of types.flatMap(getResolvedTypeGenerics)) {
    (seen.has(node) ? shared : seen).add(node)
  }

  const candidates = new Map<number, number>()

  for (const generic of declared) {
    const { upperBound } = generic

    // NoInfer защищает вывод слота; слот внешней стрелки (не объявленный здесь) из этой стрелки не выводится, и защищать нечего
    if (upperBound.kind === 'generic' && upperBound.id !== generic.id && declared.some((other) => other.id === upperBound.id) && covariants.some(({ id }) => id === generic.id) && (inputIds.has(generic.id) || !inputIds.has(upperBound.id)) && !state.flowsOut.has(generic.id) && !partnersMention(generic.id, upperBound.id) && occurrences.filter(({ id }) => id === generic.id).length === 1) {
      candidates.set(generic.id, upperBound.id)
    }
  }

  // слот сам не должен исчезать
  for (const [id, slot] of candidates) {
    if (!candidates.has(slot) && !state.noInfer.has(slot)) {
      state.noInfer.set(id, slot)
    }
  }

  // Считаем уже после подстановки: generic'и, ставшие `NoInfer<слот>`, — тоже входы слота, а их границы слот больше не упоминают.
  // Колбэки обязаны быть аннотированы, поэтому вывод из ковариантного вхождения ничего не добавляет к параметру колбэка.
  const substituted = types.map((type) => substituteGenerics(type, state.noInfer))
  const substitutedCovariants = getCovariants(substituted)
  // `$2 extends $1` не выводит $1 из $2: граница, которая сама — переменная, вхождением слота не считается
  const slotOccurrences = [...substituted, ...declared.filter((generic) => !state.noInfer.has(generic.id) && generic.upperBound.kind !== 'generic').map((generic) => generic.upperBound)].flatMap(getResolvedTypeGenerics)
  const consumers = new Map<number, number>()

  // `b: $1 & ((p0: $1) => unknown)`: вход принимает сам себя, его голое вхождение лишь проверяется, а выводится $1 из параметра
  const isSelfApplied = (id: number) => substituted.some((type) => type.kind === 'intersection'
    && type.members.some((member) => member.kind === 'generic' && member.id === id)
    && type.members.some((member) => member.kind === 'arrow' && getDirectParamGenerics(member).includes(id)))

  for (const type of substituted) {
    for (const id of contravariantGenerics(type, true)) {
      consumers.set(id, (consumers.get(id) ?? 0) + 1)
    }
  }

  for (const generic of declared) {
    const { id } = generic
    const own = covariants.filter((covariant) => covariant.id === id)
    const count = substitutedCovariants.filter((covariant) => covariant.id === id).length
    const consumersCount = consumers.get(id) ?? 0

    if (count > 0 && consumersCount > 0 && isResolvedUnknown(generic.upperBound) && (!state.flowsOut.has(id) || isSelfApplied(id)) && slotOccurrences.filter((occurrence) => occurrence.id === id).length === count + consumersCount) {
      for (const { node } of own) {
        if (!shared.has(node)) {
          state.checkOnly.add(node)
        }
      }
    }
  }
}

/**
 * Из объявленных generic'ов оставляет только те, что встречаются в `types` (прямо или через границы других
 * оставленных generic'ов). Порядок — порядок первого вхождения: по нему же нумеруются `$1..$n`.
 */
const getUsedGenerics = (types: ReadonlyArray<ResolvedType>, declared: ReadonlyArray<Generic>, state: CodegenData) => {
  registerNoInferGenerics(types, declared, state)

  // нумерация идёт по первому вхождению, где `NoInfer<$1>` уже стоит на месте своего generic'а
  const used = new Map<number, Generic>()
  const queue = types.map((type) => substituteGenerics(type, state.noInfer)).flatMap(getUniqueResolvedTypeGenerics)

  for (const { id } of queue) {
    const generic = declared.find((candidate) => candidate.id === id)

    if (O.isSome(generic) && !used.has(id) && !state.noInfer.has(id)) {
      used.set(id, generic)
      queue.push(...getUniqueResolvedTypeGenerics(generic.upperBound))
    }
  }

  return Array.from(used.values())
}

const getInstantiatedGenerics = (generics: ReadonlyArray<Generic>, state: CodegenData) => {
  for (const generic of generics) {
    getInstantiatedGenericId(generic.id, state)
  }

  return generics.toSorted((x, y) => getInstantiatedGenericId(x.id, state) - getInstantiatedGenericId(y.id, state))
}

const getEnvGlobals = (state: CodegenData) => Array.from(state.globalsTypes, ([name, type]): EnvGlobal => ({ name, signature: getSignature(type, state) })).toSorted((x, y) => x.name.localeCompare(y.name))

/** Generic'и окружения объявляет внешняя стрелка глобалов; в сигнатуре каждого глобала они общие, поэтому собираются по всем глобалам сразу. */
const getEnvGenerics = (globals: ReadonlyArray<EnvGlobal>, state: CodegenData) => getInstantiatedGenerics(
  getUsedGenerics(globals.map((envGlobal) => envGlobal.signature.type), globals.flatMap((envGlobal) => envGlobal.signature.generics), state),
  state,
)

// SECTION Methods

export const codegen = (nodes: Map<RootConstStatement, CodegenData>) => Array.from(nodes.entries(), ([statement, state]) => codegenStatement(statement, state)).join('\n\n')

const codegenStatement = (statement: RootConstStatement, state: CodegenData) => {
  if (state.globalsTypes.size === 0) {
    return codegenBody(statement, state)
  }

  return `${codegenEnv(statement, state)}\n\n${codegenBody(statement, state)}`
}

const codegenEnv = (statement: RootConstStatement, state: CodegenData) => {
  const globals = getEnvGlobals(state)
  const generics = getEnvGenerics(globals, state)
  const angleRefs = generics.length === 0 ? '' : `<${generics.map((generic) => serializeGenericDeclarationToCode(generic, state)).join(', ')}>`

  return `export type $${capitalize(statement.name)}${angleRefs} = {
${globals.map(({ name, signature }) => `  ${name}: ${serializeResolvedTypeToCode(signature.type, state)}`).join('\n')}
}`
}

const codegenBody = (statement: RootConstStatement, state: CodegenData) => codegenNode(statement, { ...state, instantiatedGenericIds: new Map(), nextId: 1 }, 0)

const shouldPutSemicolonAfterExpression = (expression: Expression): boolean => expression.type === 'arrow-expression' && (
  expression.body.type === 'block-statement' || shouldPutSemicolonAfterExpression(expression.body)
)

const codegenNode = (term: TraversableTerm, state: CodegenData, offset: number): string => {
  switch (term.type) {
    case 'and-expression': {
      return `(${codegenNode(term.left, state, offset)} && ${codegenNode(term.right, state, offset)})`
    }

    case 'arrow-expression': {
      const arrowType = state.termsTypes.get(term)

      assert(O.isSome(arrowType))

      // Возвращаемый тип не аннотируется (его выводит TS), поэтому нужны только параметры.
      const { generics, type } = getSignature(arrowType, state)

      assert(isResolvedArrow(type))
      assert(type.params.length === term.params.length)

      const angleTypes = getInstantiatedGenerics(getUsedGenerics(type.params, generics, state), state).map((generic) => serializeGenericDeclarationToCode(generic, state))
      const angleTypesString = angleTypes.length === 0 ? '' : `<${angleTypes.join(', ')}>`

      return `${term.async ? 'async ' : ''}${angleTypesString}(${zipArraysMin(term.params, type.params, (param, paramType) => `${param.name}: ${serializeResolvedTypeToCode(paramType, state)}`).join(', ')}) => ${codegenNode(term.body, state, offset)}`
    }

    case 'assignment-expression': {
      return `${term.target.name} = ${codegenNode(term.value, state, 0)}`
    }

    case 'await-expression': {
      return `(await ${codegenNode(term.expression, state, offset)})`
    }

    case 'basic-for-statement': {
      const init = O.isSome(term.init) ? (isArray(term.init) ? term.init.map((expr) => codegenNode(expr, state, 0)).join(', ') : codegenNode(term.init, state, 0)).replace(/;$/u, '') : ''
      const condition = O.isSome(term.condition) ? codegenNode(term.condition, state, offset) : ''
      const update = O.isSome(term.update) ? term.update.map((expr) => codegenNode(expr, state, 0)).join(', ').replace(/;$/u, '') : ''

      return `for (${init};${O.isSome(term.condition) ? ' ' : ''}${condition};${O.isSome(term.update) ? ' ' : ''}${update})${isBlockStatement(term.body) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    case 'block-statement': {
      return term.statements.length > 0 ? (`{\n${term.statements.map((statement) => `${' '.repeat(offset + 2)}${codegenNode(statement, state, offset + 2)}\n`).join('')}${' '.repeat(offset)}}`) : '{ }'
    }

    case 'const-declarator': {
      return `${term.name} = ${codegenNode(term.value, state, offset)}`
    }

    case 'const-statement': {
      const lastValue = term.declarators.at(-1)?.value

      assert(O.isSome(lastValue))

      return `const ${term.declarators.map((declarator) => codegenNode(declarator, state, offset)).join(', ')}${shouldPutSemicolonAfterExpression(lastValue) ? '' : ';'}`
    }

    case 'do-while-statement': {
      return `do ${codegenNode(term.body, state, offset)} while (${codegenNode(term.condition, state, offset)});`
    }

    case 'empty-return-statement': {
      return 'return;'
    }

    case 'expression-statement': {
      return `${codegenNode(term.expression, state, offset)};`
    }

    case 'for-await-of-statement': {
      return `for await (const ${term.declarator.name} of ${codegenNode(term.iterable, state, offset)})${isBlockStatement(term.body) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    case 'for-of-declarator': {
      return F.never()
    }

    case 'for-of-statement': {
      return `for (const ${term.declarator.name} of ${codegenNode(term.iterable, state, offset)})${isBlockStatement(term.body) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    case 'function-call-expression': {
      return `${codegenNode(term.func, state, offset)}(${term.args.map((param) => codegenNode(param, state, offset)).join(', ')})`
    }

    case 'if-statement': {
      return `if (${codegenNode(term.condition, state, offset)})${isBlockStatement(term.thenStatement) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.thenStatement, state, offset)}${O.isSome(term.elseStatement) ? `${isBlockStatement(term.thenStatement) ? ' else' : `\n${' '.repeat(offset)}else`}${isBlockStatement(term.elseStatement) || isIfStatement(term.elseStatement) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.elseStatement, state, offset)}` : ''}`
    }

    case 'let-declarator': {
      const letType = state.termsTypes.get(term)

      assert(O.isSome(letType))

      const lower = getSignature(letType, state).type
      const upperType = state.letUpperTypes.get(term)
      const upper = O.isSome(upperType) ? getSignature(upperType, state).type : resolvedUnknown
      const annotation = isResolvedUnknown(lower) || isResolvedUnknown(upper) ? lower : withUpperBound(lower, upper, state.genericBounds)

      const valueType = state.termsTypes.get(term.value)
      const valueSignature = O.isSome(valueType) ? state.signatures.get(valueType) : O.none

      // тип, совпадающий с типом инициализатора, TS выведет сам: аннотация нужна лишь когда `let` шире инициализатора (присваивания других значений);
      // сигнатура известна только у значений-корней (глобалы, стрелки, другие `let`), у остальных выражений аннотацию оставляем
      const redundant = O.isSome(valueSignature) && resolvedTypesEqual(annotation, valueSignature.type)

      // `unknown` значит, что вывод ничего не знает о типе (всё упрощено до одной полярности): тогда TS выводит тип по инициализатору, как раньше
      return `${term.name}${isResolvedUnknown(annotation) || redundant ? '' : `: ${serializeResolvedTypeToCode(annotation, state)}`} = ${codegenNode(term.value, state, offset)}`
    }

    case 'let-statement': {
      const lastValue = term.declarators.at(-1)?.value

      assert(O.isSome(lastValue))

      return `let ${term.declarators.map((declarator) => codegenNode(declarator, state, offset)).join(', ')}${shouldPutSemicolonAfterExpression(lastValue) ? '' : ';'}`
    }

    case 'negation-expression': {
      return `!${codegenNode(term.expression, state, offset)}`
    }

    case 'or-expression': {
      return `(${codegenNode(term.left, state, offset)} || ${codegenNode(term.right, state, offset)})`
    }

    case 'ref-expression': {
      return state.refsToGlobal.has(term) ? `$.${term.name}` : term.name
    }

    case 'regular-parameter-declaration': {
      return F.never()
    }

    case 'return-statement': {
      return `return ${codegenNode(term.expression, state, offset)}${shouldPutSemicolonAfterExpression(term.expression) ? '' : ';'}`
    }

    case 'root-const-statement': {
      const generics = getEnvGenerics(getEnvGlobals(state), state)
      const angleTypes = generics.map((generic) => serializeGenericDeclarationToCode(generic, state))
      const refs = generics.map((generic) => serializeGenericRefToCode(generic.id, state))

      const context = state.globalsTypes.size > 0
        ? angleTypes.length > 0
          ? `<${angleTypes.join(', ')}>($: $${capitalize(term.name)}<${refs.join(', ')}>) => `
          : `($: $${capitalize(term.name)}) => `
        : ''

      return `export const $${term.name} = ${context}${codegenNode(term.value, state, offset)}`
    }

    case 'while-statement': {
      return `while (${codegenNode(term.condition, state, offset)})${isBlockStatement(term.body) ? ' ' : `\n${' '.repeat(offset + 2)}`}${codegenNode(term.body, state, offset)}`
    }

    default: {
      return term satisfies never
    }
  }
}
