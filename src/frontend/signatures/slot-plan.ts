import * as MA from '@awerlogus/data-types/lib/map-array.js'
import type { SlotRelays } from './split-relays.ts'

// MODULE Slot plan

// SECTION Types

/**
 * Роль переменной в теории слотов. Одна переменная может иметь несколько ролей (источник, который течёт дальше, и связка).
 * - `result-copy`: копия переменной для результата функции другого входа (splitResults);
 * - `receiver`: копия переменной для параметра приёмника (splitParams);
 * - `source`: исходная переменная, оставшаяся источником своих приёмников (она `extends` их слотов);
 * - `link`: чистая связка источника с параметрами приёмников, она и есть слот;
 * - `cover`: слот-покрытие позиции union'а, `members` — переменные, которые он покрывает (splitUnions);
 * - `absorbing`: слот, в который поглощены `members` (introduceSlots);
 * - `relay`: реле слота функции-значения — по переменной на параметр и результат (splitRelays).
 */
export type SlotRole =
  | { kind: 'result-copy', of: number }
  | { kind: 'receiver', of: number }
  | { kind: 'source', receivers: ReadonlyArray<number> }
  | { kind: 'link' }
  | { kind: 'cover', members: ReadonlyArray<number> }
  | { kind: 'absorbing', members: ReadonlyArray<number> }
  | { kind: 'relay', slot: number }

export type SlotPlan = ReadonlyMap<number, ReadonlyArray<SlotRole>>

type PlanInput = {
  resultSplit: ReadonlyMap<number, ReadonlyArray<number>>
  paramSplit: ReadonlyMap<number, ReadonlyArray<number>>
  extended: ReadonlyMap<number, ReadonlyArray<number>>
  slotLinks: ReadonlySet<number>
  covers: ReadonlyMap<number, ReadonlyArray<number>>
  absorbed: ReadonlyMap<number, number>
  relays: ReadonlyMap<number, SlotRelays>
}

// SECTION Library

/** Единое описание решений, которые принимали отдельные проходы: пока только отчёт, собранный из их результатов. */
export const buildSlotPlan = ({ resultSplit, paramSplit, extended, slotLinks, covers, absorbed, relays }: PlanInput): SlotPlan => {
  const plan = new Map<number, Array<SlotRole>>()

  for (const [id, copies] of resultSplit) {
    copies.forEach((copy) => MA.add(plan, copy, { kind: 'result-copy', of: id }))
  }

  for (const [id, copies] of paramSplit) {
    copies.forEach((copy) => MA.add(plan, copy, { kind: 'receiver', of: id }))
  }

  for (const [id, receivers] of extended) {
    MA.add(plan, id, { kind: 'source', receivers })
  }

  for (const id of slotLinks) {
    MA.add(plan, id, { kind: 'link' })
  }

  for (const [id, members] of covers) {
    MA.add(plan, id, { kind: 'cover', members })
  }

  const absorbing = new Map<number, Array<number>>()

  for (const [id, slot] of absorbed) {
    MA.add(absorbing, slot, id)
  }

  for (const [slot, members] of absorbing) {
    MA.add(plan, slot, { kind: 'absorbing', members })
  }

  for (const [slot, { params, result }] of relays) {
    for (const id of [...params, result]) {
      MA.add(plan, id, { kind: 'relay', slot })
    }
  }

  return plan
}

export const describeRole = (role: SlotRole): string => {
  switch (role.kind) {
    case 'result-copy': return `result-copy of $${role.of}`
    case 'receiver': return `receiver of $${role.of}`
    case 'source': return `source for ${role.receivers.map((id) => `$${id}`).join(', ')}`
    case 'link': return 'link'
    case 'cover': return `cover of ${role.members.map((id) => `$${id}`).join(' ⊔ ')}`
    case 'absorbing': return `absorbs ${role.members.map((id) => `$${id}`).join(', ')}`
    case 'relay': return `relay of slot $${role.slot}`
  }
}
