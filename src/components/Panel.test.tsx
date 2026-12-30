import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { BUNDLED_CATALOG } from '../catalog'
import { getSnapshot, refresh, reset, start, subscribe } from '../freeway'
import { bindHost } from '../host'
import type { FreewayStatus } from '../tauri'
import {
  acceptKeys,
  click,
  details,
  KEYED,
  keyField,
  nameOf,
  open,
  openCombo,
  rows,
  saveKey,
  serve,
  setUp,
  show,
  text,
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
  WITH_WORK,
  WORK,
  type HostMock,
} from '../test/host'

const powerSwitch = () => screen.getByRole('switch', { name: 'power.label' })
/** Private mode is set in the window. */
const strictSwitch = () => details().getByRole('switch', { name: 'strict.label' })
const isPrivate = () => within(picked()).queryByRole('img', { name: 'strict.label' }) !== null
/** What the panel says under its title, only when there is something to know. */
const notice = () => screen.queryByRole('status')
/** What can be picked in the panel: every combo and, once one is in use, the single model. */
const choices = () => screen.getAllByRole('button').filter((item) => item.ariaPressed !== null)
const choice = (name: string) => choices().find((item) => item.textContent.startsWith(name))!
const picked = () => screen.getByRole('button', { pressed: true })
const useOnly = (ref: string) =>
  click(screen.getByRole('button', { name: text('model.useNamed', { model: nameOf(ref) }) }))
/** The order OpenCode got for the combo in use. */
const orderSent = (host: HostMock) => {
  const sent = host.sent()
  return sent?.combos.find(({ id }) => id === sent.active)?.order
}
/** The combo as the panel shows it: each model with its source and what stands in its way. */
const combo = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const line = (ref: string, state = 'model.only') => {
  const source = BUNDLED_CATALOG.sources.find(({ id }) => ref.startsWith(`${id}/`))!
  return `${nameOf(ref)}${source.name}${state}`
}
const askKey = () => click(screen.getByRole('button', { name: setUp() }))

beforeEach(() => {
  reset()
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('one click turns it on with only models that do not train on the code', async () => {
  const host = createHostMock()
  await open(host)
  expect(notice()).toHaveTextContent('now.offFree')

  await click(powerSwitch())

  expect(host.sent()).toMatchObject({
    model: null,
    active: 'recommended',
    combos: [{ id: 'recommended', name: 'combo.recommended', strict: true }],
  })
  expect(orderSent(host)).toContain(DEEPSEEK)
  expect(orderSent(host)).not.toContain(PICKLE)
  expect(powerSwitch()).toBeChecked()
  expect(notice()).toBeNull()
})

test('does not promise to work without a key when the combo starts on a model that has one', async () => {
  const setup = {
    ...OPEN,
    combos: [...OPEN.combos, { ...WORK, order: [KEYED], isPrivate: false }],
    active: WORK.id,
  }
  const host = createHostMock(offStatus(), setup)
  host.stored.set('saved', [KEYED.split('/')[0]])
  await open(host)
  expect(notice()).toHaveTextContent(/^now\.off$/)
})

test('another click turns it off', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }))
  await open(host)

  await click(powerSwitch())

  expect(host.invoke).toHaveBeenCalledWith('opencode_freeway_disable')
  expect(powerSwitch()).not.toBeChecked()
})

test('starts on the easiest combo, with the model in use and the keys that are missing', async () => {
  const state = runningState()
  await open(createHostMock(offStatus({ enabled: true, state }), OPEN))

  expect(notice()).toBeNull()
  expect(picked()).toHaveTextContent(
    `combo.recommended${text('combo.ready', { ready: 2, count: 8 })}`,
  )
  const { order } = BUNDLED_CATALOG
  expect(combo()).toHaveLength(8)
  expect(combo().slice(0, 2)).toEqual([line(DEEPSEEK, 'now.using'), line(HY4)])
  for (const id of ['nvidia', 'orcarouter', 'openrouter', 'requesty']) {
    const ref = order.find((entry) => entry.startsWith(`${id}/`))!
    expect(combo()).toContain(line(ref, 'key.setUp'))
  }
})

test('turning private mode off allows the others and is remembered', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }))
  await openCombo(host)

  expect(combo()).toContain(line(KILO, 'model.blocked'))
  expect(isPrivate()).toBe(true)

  await click(strictSwitch())

  expect(isPrivate()).toBe(false)

  expect(combo()).not.toContain(line(KILO, 'model.blocked'))
  expect(host.setup()).toEqual(OPEN)
  expect(orderSent(host)).toContain(PICKLE)
})

test('every combo is in view, with how much of it can answer', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }), WITH_WORK)
  await open(host)

  expect(choices().map((item) => item.textContent)).toEqual([
    `combo.recommended${text('combo.ready', { ready: 2, count: 8 })}`,
    `Work${text('source.ready', { count: 2 })}`,
  ])
  expect(within(choice('Work')).getByRole('img', { name: 'strict.label' })).toBeInTheDocument()

  const before = host.sent()
  await click(picked())
  expect(host.sent()).toBe(before)
})

test('the combos that do not fit are in the window, never the one in use', async () => {
  const extra = [1, 2, 3, 4, 5].map((n) => ({ ...WORK, id: `work-${n}`, name: `Work ${n}` }))
  const setup = { ...OPEN, combos: [...OPEN.combos, ...extra], active: 'work-5' }
  await open(createHostMock(offStatus({ enabled: true, state: runningState() }), setup))

  expect(choices()).toHaveLength(5)
  expect(picked()).toHaveTextContent('Work 5')

  await click(screen.getByRole('button', { name: text('combo.more', { count: 1 }) }))
  expect(details().getByRole('heading', { name: 'Work 4' })).toBeInTheDocument()
})

test('a combo is one click away, and its order is what comes after a quota', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }), WITH_WORK)
  await open(host)

  await click(choice('Work'))

  expect(host.sent()).toMatchObject({ model: null, active: 'work' })
  expect(orderSent(host)).toEqual([HY4, DEEPSEEK])
  expect(host.sent()?.combos[1]?.strict).toBe(true)
  expect(picked()).toHaveTextContent('Work')
  expect(combo()).toEqual([line(HY4, 'now.using'), line(DEEPSEEK)])
  expect(host.setup()?.active).toBe('work')
})

test('a single model goes first and the combo follows it, until a combo is picked', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }), OPEN)
  await open(host)

  await useOnly(HY4)

  expect(host.sent()).toMatchObject({ model: HY4, active: 'recommended' })
  expect(picked()).toHaveTextContent(`${line(HY4, '')}choice.single`)
  const next = text('combo.next', { combo: 'combo.recommended' })
  expect(screen.getByRole('heading', { name: next })).toBeInTheDocument()
  expect(combo().slice(0, 2)).toEqual([line(DEEPSEEK), line(HY4, 'now.using')])

  await click(choice('combo.recommended'))

  expect(host.sent()).toMatchObject({ model: null, active: 'recommended' })
  expect(picked()).toHaveTextContent('combo.recommended')
  expect(choices()).toHaveLength(1)
  expect(combo().slice(0, 2)).toEqual([line(DEEPSEEK, 'now.using'), line(HY4)])
})

test('picking while Freeway is off only changes what it will start with', async () => {
  const host = createHostMock()
  await open(host)

  await useOnly(HY4)

  expect(host.sent()).toBeUndefined()
  expect(powerSwitch()).not.toBeChecked()
  expect(picked()).toHaveTextContent(nameOf(HY4))

  await click(powerSwitch())
  expect(host.sent()?.model).toBe(HY4)
})

test.each([
  ['no model', [], 'combo.none'],
  ['no key', [KEYED], text('combo.ready', { ready: 0, count: 1 })],
])('a combo with %s opens in the window instead of being used', async (_, order, why) => {
  const setup = { ...OPEN, combos: [...OPEN.combos, { ...WORK, order, isPrivate: false }] }
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }), setup)
  await open(host)
  expect(choice('Work')).toHaveTextContent(`Work${why}`)
  const before = host.sent()

  await click(choice('Work'))

  expect(host.sent()).toBe(before)
  expect(details().getByRole('heading', { name: 'Work' })).toBeInTheDocument()
})

test('a model whose quota ended shows when it is tried again, next to the one in use', async () => {
  const now = Date.now()
  const state = runningState({
    current: HY4,
    effective: HY4,
    spent: { [DEEPSEEK]: { until: now + 3_600_000, reason: 'quota' } },
  })
  await open(createHostMock(offStatus({ enabled: true, state })))

  expect(notice()).toBeNull()
  expect(combo()[0]).toMatch(/source\.paused .*\d{2}:\d{2}/)
  expect(combo()[1]).toBe(line(HY4, 'now.using'))
})

test('says which model cannot use tools', async () => {
  const talker = { ref: 'freellmapi/talker', name: 'Talker' }
  const state = runningState({ noTools: [talker] })
  const work = { ...WORK, order: [talker.ref, HY4], isPrivate: false }
  const setup = { ...OPEN, combos: [...OPEN.combos, work], active: work.id }
  await open(createHostMock(offStatus({ enabled: true, state }), setup))

  expect(combo()).toEqual([`${talker.ref}FreeLLMAPImodel.noTools`, line(HY4, 'now.using')])
  expect(picked()).toHaveTextContent(text('combo.ready', { ready: 1, count: 2 }))
})

test('the header opens the window on the combo in use', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }), {
    ...WITH_WORK,
    active: 'work',
  })
  await open(host)
  await click(screen.getByRole('button', { name: 'details.title' }))
  expect(details().getByRole('heading', { name: 'Work' })).toBeInTheDocument()
})

test('says so when the opencode.json of the person picks another model', async () => {
  const state = runningState({ effective: 'anthropic/claude' })
  await open(createHostMock(offStatus({ enabled: true, state })))
  expect(notice()).toHaveTextContent(text('now.pinned', { model: 'anthropic/claude' }))
})

test.each([
  ['missing', 'error.opencode_missing'],
  ['outdated', 'error.opencode_outdated'],
] as const)('explains why it cannot be turned on when OpenCode is %s', async (opencode, why) => {
  const host = createHostMock(offStatus({ opencode }))
  await open(host)
  expect(screen.getByRole('alert')).toHaveTextContent(why)
  expect(powerSwitch()).toBeDisabled()

  await click(screen.getByRole('button', { name: 'opencode.install' }))

  expect(host.invoke).toHaveBeenCalledWith('open_in_browser', {
    target: 'https://opencode.ai/download',
  })
})

test('an Alethe without the commands asks for an update', async () => {
  const host = createHostMock()
  host.invoke.mockRejectedValue('Command opencode_freeway_status not found')
  await open(host)
  expect(screen.getByRole('alert')).toHaveTextContent('error.core')
})

test('a failed change is shown and leaves the switch where it was', async () => {
  const host = createHostMock()
  await open(host)
  host.invoke.mockRejectedValueOnce('freeway_file_not_managed')

  await click(powerSwitch())

  expect(screen.getByRole('alert')).toHaveTextContent('error.freeway_file_not_managed')
  expect(powerSwitch()).not.toBeChecked()
})

test('a key saved in the panel joins the combo, with private mode off if it trains', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }))
  await open(host)
  const { models } = runningState()
  const state = runningState({ models: [...models, { ref: KEYED, name: 'Keyed' }] })
  acceptKeys(host, offStatus({ state }))
  await askKey()
  expect(keyField()).toHaveAccessibleDescription(/^key\.mayTrain/)

  await saveKey('  nvapi-example  ')

  expect(host.invoke).toHaveBeenCalledWith('opencode_freeway_connect', {
    source: 'nvidia',
    key: 'nvapi-example',
  })
  // The combo stays in use, and now it can go on to that model too.
  expect(host.sent()).toMatchObject({ model: null, combos: [{ strict: false }] })
  expect(orderSent(host)).toContain(KEYED)
  expect(host.setup()).toEqual(OPEN)
  expect(picked()).toHaveTextContent('combo.recommended')
  expect(combo()[0]).toBe(line(DEEPSEEK, 'now.using'))
  expect(combo()).toContain(line(KEYED))
  expect(screen.queryByLabelText(/^key\.label/)).not.toBeInTheDocument()
  expect(JSON.stringify([...host.stored])).not.toContain('nvapi-example')
})

test('a key saved while Freeway is off waits for it, without turning it on', async () => {
  const host = createHostMock()
  await open(host)
  await askKey()

  await saveKey('nvapi-example')

  expect(host.sent()).toBeUndefined()
  expect(powerSwitch()).not.toBeChecked()
  expect(host.stored.get('saved')).toEqual(['nvidia'])
  expect(combo()).toContain(line(KEYED))
})

test('a key saved while OpenCode is closed is used when it runs', async () => {
  vi.useFakeTimers()
  const host = createHostMock(offStatus({ enabled: true }))
  await open(host)
  await askKey()

  await saveKey('nvapi-example')
  expect(screen.getByRole('button', { name: 'key.saving' })).toBeDisabled()
  await act(() => vi.advanceTimersByTimeAsync(15_000))

  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(combo()).toContain(line(KEYED))
  expect(host.stored.get('saved')).toEqual(['nvidia'])
})

test('a key whose models OpenCode does not list says what to do', async () => {
  vi.useFakeTimers()
  await open(createHostMock(offStatus({ enabled: true, state: runningState() })))
  await askKey()

  await saveKey('nvapi-example')
  await act(() => vi.advanceTimersByTimeAsync(15_000))

  expect(screen.getByRole('alert')).toHaveTextContent('error.freeway_key_waiting')
  expect(keyField()).toBeInTheDocument()
})

test('a refused key changes nothing else and says why', async () => {
  const host = createHostMock()
  const answer = host.invoke.getMockImplementation()!
  host.invoke.mockImplementation(async (command, args) => {
    if (command === 'opencode_freeway_connect') throw 'freeway_key_refused'
    return answer(command, args)
  })
  await open(host)
  await askKey()

  await saveKey('nvapi-example')

  expect(screen.getByRole('alert')).toHaveTextContent('error.freeway_key_refused')
  expect(powerSwitch()).not.toBeChecked()
  expect(isPrivate()).toBe(true)
  expect([...host.stored.keys()]).toEqual([])
  expect(keyField()).toHaveValue('')
})

test('a long combo goes on in the window', async () => {
  const order = BUNDLED_CATALOG.sources.flatMap(({ models }) => models.map(({ ref }) => ref))
  const long = { ...WORK, order: order.slice(0, 11), isPrivate: false }
  const setup = { ...OPEN, combos: [...OPEN.combos, long], active: long.id }
  await open(createHostMock(offStatus({ enabled: true, state: runningState() }), setup))
  expect(combo()).toHaveLength(8)

  await click(screen.getByRole('button', { name: text('combo.more', { count: 3 }) }))

  expect(rows()).toHaveLength(11)
})

test('private mode leaves out a model picked by hand that may train, and gives it back', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }), {
    ...OPEN,
    model: PICKLE,
  })
  await openCombo(host)
  expect(picked()).toHaveTextContent(nameOf(PICKLE))

  await click(strictSwitch())
  expect(host.sent()).toMatchObject({ model: null, combos: [{ strict: true }] })
  expect(picked()).toHaveTextContent('combo.recommended')

  await click(strictSwitch())
  expect(host.sent()?.model).toBe(PICKLE)
})

test('private mode with no model left on the list refuses to turn on', async () => {
  serve({
    sources: BUNDLED_CATALOG.sources.map((source) => ({
      ...source,
      models: source.models.map((model) => ({ ...model, training: 'yes' })),
    })),
  })
  const host = createHostMock()
  await open(host)

  await click(powerSwitch())

  expect(screen.getByRole('alert')).toHaveTextContent('error.freeway_none_private')
  expect(powerSwitch()).not.toBeChecked()
  expect(host.sent()).toBeUndefined()
})

test('the private switch stays where OpenCode is when the change fails', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }), OPEN)
  await openCombo(host)
  host.invoke.mockRejectedValueOnce('write_failed:denied')

  await click(strictSwitch())

  expect(strictSwitch()).not.toBeChecked()
  expect(host.setup()).toEqual(OPEN)
  expect(details().getByRole('alert')).toHaveTextContent('write_failed:denied')
})

test('a read that began before a click does not undo it on screen', async () => {
  const host = createHostMock()
  await open(host)
  let answer = (_status: FreewayStatus) => {}
  host.invoke.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  fireEvent(window, new Event('focus'))

  await click(powerSwitch())
  const shown: (boolean | undefined)[] = []
  const stop = subscribe(() => shown.push(getSnapshot().status?.enabled))
  await act(async () => answer(offStatus()))
  stop()

  expect(shown).not.toContain(false)
  expect(powerSwitch()).toBeChecked()
})

test('the reason of a failed change stays until the person comes back to the window', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }))
  await open(host)
  host.invoke.mockRejectedValueOnce('remove_failed:in use')
  await click(powerSwitch())

  await act(() => refresh())
  expect(screen.getByRole('alert')).toHaveTextContent('remove_failed:in use')

  await act(async () => void fireEvent(window, new Event('focus')))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a slow network does not hide the saved private mode', async () => {
  vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
  const host = createHostMock(offStatus(), OPEN)
  bindHost(host.context)
  void start()

  await show(host)

  expect(isPrivate()).toBe(false)
})

test('with every allowed model paused it says when the first one is back', async () => {
  const now = Date.now()
  const spent = Object.fromEntries(
    [DEEPSEEK, HY4].map((ref) => [ref, { until: now + 3_600_000, reason: 'quota' as const }]),
  )
  const state = runningState({ current: null, spent })
  await open(createHostMock(offStatus({ enabled: true, state })))
  expect(notice()).toHaveTextContent(/now\.paused .*\d{2}:\d{2}/)
})

test('a pause that ended while OpenCode was closed is over in the panel too', async () => {
  const spent = { [DEEPSEEK]: { until: Date.now() - 1, reason: 'quota' as const } }
  const state = runningState({ current: null, spent })
  await open(createHostMock(offStatus({ enabled: true, state })))
  expect(notice()).toBeNull()
  expect(combo()[0]).toBe(line(DEEPSEEK, 'now.using'))
})

test('says so when OpenCode has none of the allowed models', async () => {
  const state = runningState({ current: null, models: [{ ref: PICKLE, name: 'Big Pickle' }] })
  await open(createHostMock(offStatus({ enabled: true, state })))
  expect(notice()).toHaveTextContent('now.empty')
})
