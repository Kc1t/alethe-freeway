import { act, cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { BUNDLED_CATALOG } from '../catalog'
import { BUNDLED_COMMUNITY, offersOf, type SharedCombo } from '../community'
import { reset } from '../freeway'
import {
  click,
  details,
  KEYED,
  nameOf,
  nav,
  open,
  rows,
  serveCommunity,
  text,
  type,
} from '../test/app'
import {
  createHostMock,
  DEEPSEEK,
  HY4,
  KILO,
  offStatus,
  OPEN,
  PICKLE,
  runningState,
  type HostMock,
} from '../test/host'

const OURS = offersOf(BUNDLED_COMMUNITY, BUNDLED_CATALOG, 'pt-BR')

const running = (setup = OPEN) =>
  createHostMock(offStatus({ enabled: true, state: runningState() }), setup)
const button = (name: string | RegExp) => details().getByRole('button', { name })
/** One of the models to start with, by what OpenCode calls it. */
const model = (ref: string) =>
  within(details().getByRole('group', { name: 'new.pick' }))
    .getByTitle(ref)
    .closest('button')!
const shared = () => details().getAllByRole('listitem')
const copy = (name: string) => button(text('community.copyNamed', { name }))
const lastCombo = async (host: HostMock) => {
  await act(() => vi.advanceTimersByTimeAsync(300))
  return host.setup()?.combos.at(-1)
}

async function openNew(host = running()) {
  await open(host)
  await click(screen.getByRole('button', { name: 'combo.new' }))
  return host
}

beforeEach(() => {
  reset()
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('a combo goes through the models in the order they were picked', async () => {
  const host = await openNew()
  expect(button('combo.create')).toBeDisabled()

  await click(model(KILO))
  await click(model(KEYED))
  await click(model(HY4))
  expect(model(HY4)).toHaveTextContent(/3$/)
  // One that is let go gives its place to the next.
  await click(model(KILO))
  expect(model(KILO)).toHaveAttribute('aria-pressed', 'false')
  expect(model(HY4)).toHaveTextContent(/2$/)
  await type(details().getByLabelText('combo.name'), ' Estudos ')
  await click(button('combo.create'))

  expect(details().getByRole('heading', { name: 'Estudos' })).toBeInTheDocument()
  expect(rows()).toEqual([`1${nameOf(KEYED)}`, `2${nameOf(HY4)}`])
  expect(await lastCombo(host)).toEqual({
    id: 'estudos',
    name: 'Estudos',
    order: [KEYED, HY4],
    isPrivate: false,
  })
})

test('models with no name still make a combo', async () => {
  const host = await openNew()
  await click(model(DEEPSEEK))
  await click(button('combo.create'))
  expect(await lastCombo(host)).toMatchObject({ name: 'combo.mine', order: [DEEPSEEK] })
})

test('says which models wait for a key and which ones private mode leaves out', async () => {
  await openNew(running({ ...OPEN, combos: [{ ...OPEN.combos[0]!, isPrivate: true }] }))
  expect(within(model(KEYED)).getByRole('img', { name: 'source.needsKey' })).toBeInTheDocument()
  expect(within(model(KILO)).getByRole('img', { name: 'model.blocked' })).toBeInTheDocument()
  expect(within(model(HY4)).queryByRole('img')).not.toBeInTheDocument()
})

test('a shared combo shows what is inside and is copied with one click', async () => {
  const host = await openNew()
  expect(shared()).toHaveLength(OURS.length)
  const { name, order } = OURS[0]!

  const look = within(shared()[0]!).getByRole('button', { name: new RegExp(`^${name}`) })
  await click(look)
  expect(rows()).toEqual(order.map(nameOf))
  await click(look)
  expect(details().queryAllByRole('rowheader')).toEqual([])

  await click(copy(name))
  expect(details().getByRole('heading', { name })).toBeInTheDocument()
  expect(nav().getByRole('button', { name })).toHaveAttribute('aria-current', 'page')
  expect(await lastCombo(host)).toMatchObject({ name, order, isPrivate: false })
  // Nothing changes in what OpenCode uses until the person says so.
  expect(host.setup()?.active).toBe('recommended')
})

test('copying keeps the private mode that the person has on', async () => {
  const host = await openNew(
    running({ ...OPEN, combos: [{ ...OPEN.combos[0]!, isPrivate: true }] }),
  )
  await click(copy(OURS[0]!.name))
  expect(await lastCombo(host)).toMatchObject({ isPrivate: true })
})

test('shows the newest ones from GitHub, a few at a time and signed by who shared them', async () => {
  const combos: SharedCombo[] = Array.from({ length: 10 }, (_, index) => ({
    name: `Combo ${index}`,
    author: `person${index}`,
    models: ['gone/x', PICKLE],
  }))
  serveCommunity([...combos, { name: 'Nothing left', models: ['gone/x'] }])
  const host = await openNew()

  expect(shared()).toHaveLength(8)
  expect(shared()[0]).toHaveTextContent('Combo 0@person0')
  await click(button(text('combo.more', { count: 2 })))
  expect(shared()).toHaveLength(10)

  await click(copy('Combo 9'))
  expect(await lastCombo(host)).toMatchObject({ name: 'Combo 9', order: [PICKLE] })
})
