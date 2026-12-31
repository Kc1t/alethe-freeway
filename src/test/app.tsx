import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { vi } from 'vitest'

import { BUNDLED_CATALOG, type Catalog, type CatalogSource } from '../catalog'
import type { SharedCombo } from '../community'
import { Details } from '../components/Details'
import { Panel } from '../components/Panel'
import { DETAILS_ID, start } from '../freeway'
import { bindHost } from '../host'
import type { HostMock } from './host'

/** What Alethe shows: the panel, and the window once something in it asks for it. */
function App({ host }: { host: HostMock }) {
  const [modal, setModal] = useState('')
  host.onOpenModal(setModal)
  return (
    <>
      <Panel />
      {modal === DETAILS_ID && <Details />}
    </>
  )
}

export const show = (host: HostMock) => act(async () => void render(<App host={host} />))

export async function open(host: HostMock) {
  bindHost(host.context)
  await start()
  await show(host)
}

export const click = (element: HTMLElement) => act(async () => void fireEvent.click(element))

/** Edits to a combo are written once they stop. Needs fake timers. */
export const settle = () => act(() => vi.advanceTimersByTimeAsync(300))

/** Also picks from a list. */
export const type = (field: HTMLElement, value: string) =>
  act(async () => void fireEvent.change(field, { target: { value } }))

/** Opens the window on the combo in use. */
export async function openCombo(host: HostMock) {
  await open(host)
  await click(screen.getByRole('button', { name: 'combo.edit' }))
}

/** Opens the window on a source. */
export async function openSource(host: HostMock, name: string) {
  await openCombo(host)
  await click(nav().getByRole('button', { name: new RegExp(`^${name}`) }))
}

export const details = () => within(screen.getByRole('dialog', { name: 'details.title' }))
export const nav = () => within(details().getByRole('navigation'))
/** Two sources may have a model of the same name, so a row is found by what OpenCode calls it. */
export const row = (ref: string) => details().getByTitle(ref).closest('tr')!
/** The place, in a combo, and the name of each model. */
export const rows = () =>
  details()
    .getAllByRole<HTMLTableCellElement>('rowheader')
    .filter(({ scope }) => scope === 'row')
    .map((cell) => {
      const [place] = /^\d*/.exec(cell.textContent)!
      return `${place}${cell.querySelector('span[title]')!.textContent}`
    })

/** The names of the sources that a table has its models under. */
export const sources = () =>
  sourceButtons().map((button) => button.querySelector('span + span')!.textContent)
export const sourceButton = (name: string, inside?: HTMLElement) =>
  sourceButtons(inside).find((button) => button.textContent.includes(name))!
const sourceButtons = (inside = screen.getByRole('dialog')) => [
  ...inside.querySelectorAll<HTMLElement>('th > button[aria-expanded]'),
]

/** What an element says, without the letter that stands in for a logo we do not have. */
export function said(element: HTMLElement): string {
  const copy = element.cloneNode(true) as HTMLElement
  for (const sign of copy.querySelectorAll('[aria-hidden]')) sign.remove()
  return copy.textContent
}

/** A text the way the mocked host writes it. */
export const text = (key: string, params: Record<string, string | number>) =>
  `${key} ${JSON.stringify(params)}`

/** The models that did our test, which are the ones that show up before a search. */
export const testedIn = (sources: readonly CatalogSource[]) =>
  sources.flatMap(({ models }) => models).filter(({ testedAt }) => testedAt)

export const nameOf = (ref: string): string =>
  BUNDLED_CATALOG.sources.flatMap(({ models }) => models).find((model) => model.ref === ref)!.name

/** The button on every model that waits for the key of this source. */
export const setUp = (name = 'NVIDIA') => text('key.setUpNamed', { name })

const answer = (content: object) =>
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ schema: 1, updatedAt: '2030-01-01T00:00:00Z', ...content }),
    }),
  )

/** The list GitHub serves, changed the way a test needs. */
export const serve = ({ order = BUNDLED_CATALOG.order, sources }: Partial<Catalog>) =>
  answer({ order, sources: sources ?? BUNDLED_CATALOG.sources })

/** The shared combos that GitHub serves. */
export const serveCommunity = (combos: readonly SharedCombo[]) => answer({ combos })

export const NVIDIA = BUNDLED_CATALOG.sources.find(({ id }) => id === 'nvidia')!
/** The model of NVIDIA in our list, which waits for a key. */
export const KEYED = BUNDLED_CATALOG.order.find((ref) => ref.startsWith('nvidia/'))!

export const keyField = (name = 'NVIDIA') =>
  screen.getByLabelText<HTMLInputElement>(text('key.label', { name }))

export async function saveKey(value: string, field = keyField()) {
  await type(field, value)
  await act(async () => void fireEvent.submit(field.form!))
}

/** From here on OpenCode takes a key and, once Freeway is on, lists the models of its source. */
export function acceptKeys(host: HostMock, after: Parameters<HostMock['setStatus']>[0]) {
  const answer = host.invoke.getMockImplementation()!
  host.invoke.mockImplementation(async (command, args) => {
    if (command === 'opencode_freeway_enable') host.setStatus(after)
    return answer(command, args)
  })
}
