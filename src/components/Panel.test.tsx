import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { BUNDLED_CATALOG, type Catalog, type Reason } from '../catalog'
import { getSnapshot, refresh, reset, start, subscribe } from '../freeway'
import { bindHost } from '../host'
import type { FreewayStatus } from '../tauri'
import { createHostMock, DEEPSEEK, HY4, offStatus, PICKLE, runningState } from '../test/host'
import { Panel } from './Panel'

const nameOf = (ref: string) =>
  BUNDLED_CATALOG.sources.flatMap((source) => source.models).find((model) => model.ref === ref)
    ?.name

const powerSwitch = () => screen.getByRole('switch', { name: 'power.label' })
const strictSwitch = () => screen.getByRole('switch', { name: 'strict.label' })
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element))

/** The list GitHub serves, changed the way a test needs. */
const serve = (patch: Partial<Catalog>) =>
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ...BUNDLED_CATALOG, updatedAt: '2030-01-01T00:00:00Z', ...patch }),
    }),
  )

const modelButton = (ref: string) =>
  screen.getByRole('button', { name: `model.use ${JSON.stringify({ model: nameOf(ref) })}` })

/** Opens every source, for the tests about a model below the first ones. */
async function showAll() {
  for (const more of screen.queryAllByRole('button', { name: /^source\.more/ })) {
    await act(async () => void fireEvent.click(more))
  }
}

async function open(host: ReturnType<typeof createHostMock>) {
  bindHost(host.context)
  await start()
  await act(async () => void render(<Panel />))
}

beforeEach(() => {
  reset()
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('one click turns it on with only models that do not train on the code', async () => {
  const host = createHostMock()
  await open(host)

  await act(async () => void fireEvent.click(screen.getByRole('switch', { name: 'power.label' })))

  const [, args] = host.invoke.mock.calls.find(([name]) => name === 'opencode_freeway_enable')!
  expect(args).toMatchObject({ model: null, strict: true })
  expect(args?.order).toContain(DEEPSEEK)
  expect(args?.order).not.toContain(PICKLE)
  expect(screen.getByRole('switch', { name: 'power.label' })).toBeChecked()
  expect(screen.getByRole('status')).toHaveTextContent('power.starting')
})

test('clicking a model makes it the first choice, and one that may train is blocked', async () => {
  const host = createHostMock(offStatus({ enabled: true, strict: true, state: runningState() }))
  await open(host)

  await showAll()

  expect(modelButton(DEEPSEEK)).toHaveAttribute('aria-pressed', 'true')
  expect(modelButton(PICKLE)).toBeDisabled()
  await act(async () => void fireEvent.click(modelButton(HY4)))

  expect(host.invoke).toHaveBeenCalledWith(
    'opencode_freeway_enable',
    expect.objectContaining({ model: HY4, strict: true }),
  )
})

test('turning private mode off allows the others and is remembered', async () => {
  const host = createHostMock(offStatus({ enabled: true, strict: true, state: runningState() }))
  await open(host)

  await act(async () => void fireEvent.click(screen.getByRole('switch', { name: 'strict.label' })))

  await showAll()
  expect(modelButton(PICKLE)).toBeEnabled()
  expect(host.stored.get('strict')).toBe(false)
  const last = host.invoke.mock.calls.filter(([name]) => name === 'opencode_freeway_enable').at(-1)
  expect(last?.[1]?.order).toContain(PICKLE)
})

test('a spent quota shows when the model is back and where the task went', async () => {
  const now = Date.now()
  const state = runningState({
    current: HY4,
    effective: HY4,
    spent: { [DEEPSEEK]: { until: now + 3_600_000, reason: 'quota' } },
    lastSwitch: { from: DEEPSEEK, to: HY4, reason: 'quota', at: now },
  })
  await open(createHostMock(offStatus({ enabled: true, strict: true, state })))

  expect(modelButton(DEEPSEEK)).toBeDisabled()
  expect(modelButton(DEEPSEEK)).toHaveTextContent('model.back')
  expect(screen.getByText(/^switch\.quota/)).toBeInTheDocument()
})

test('says so when the opencode.json of the person picks another model', async () => {
  const state = runningState({ effective: 'anthropic/claude' })
  await open(createHostMock(offStatus({ enabled: true, state })))
  expect(screen.getByRole('status')).toHaveTextContent('power.pinned')
})

test.each([
  ['missing', 'error.opencode_missing'],
  ['outdated', 'error.opencode_outdated'],
] as const)('explains why it cannot be turned on when OpenCode is %s', async (opencode, text) => {
  await open(createHostMock(offStatus({ opencode })))
  expect(screen.getByRole('alert')).toHaveTextContent(text)
  expect(screen.getByRole('switch', { name: 'power.label' })).toBeDisabled()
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

  await act(async () => void fireEvent.click(screen.getByRole('switch', { name: 'power.label' })))

  expect(screen.getByRole('alert')).toHaveTextContent('error.freeway_file_not_managed')
  expect(screen.getByRole('switch', { name: 'power.label' })).not.toBeChecked()
})

test('a source with a key offers the key until OpenCode reports its models', async () => {
  const host = createHostMock(offStatus({ enabled: true, state: runningState() }))
  await open(host)
  const keys = screen.getAllByRole('button', { name: 'key.get' }).length
  const orca = 'orcarouter/deepseek/deepseek-v4.1-flash-1214-free'
  host.setStatus(
    offStatus({
      enabled: true,
      state: runningState({ models: [{ ref: orca, name: 'DeepSeek' }] }),
    }),
  )

  await act(() => refresh())

  expect(screen.getAllByRole('button', { name: 'key.get' })).toHaveLength(keys - 1)
})

test('a long source shows the first models and opens the rest on request', async () => {
  await open(createHostMock(offStatus({ enabled: true, state: runningState() })))
  const lightning = 'opencode/nemotron-3.5-lightning-free'
  const shown = () => document.querySelectorAll(`[aria-label*="${nameOf(lightning)}"]`).length
  const before = shown()

  const [more] = screen.getAllByRole('button', { name: /^source\.more/ })
  await act(async () => void fireEvent.click(more!))

  expect(shown()).toBeGreaterThan(before)
})

test('a click shows at once, before OpenCode runs again and reports it', async () => {
  const state = runningState()
  await open(createHostMock(offStatus({ enabled: true, strict: true, state })))

  await click(modelButton(HY4))

  expect(modelButton(HY4)).toHaveAttribute('aria-pressed', 'true')
  expect(modelButton(DEEPSEEK)).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByRole('status')).toHaveTextContent(/^power\.using/)
  expect(screen.getByRole('status')).toHaveTextContent(nameOf(HY4)!)
})

test('private mode never keeps a first choice that may train, whatever was saved before', async () => {
  const host = createHostMock(
    offStatus({ enabled: true, strict: true, model: PICKLE, state: runningState() }),
  )
  await open(host)

  expect(host.invoke).toHaveBeenCalledWith(
    'opencode_freeway_enable',
    expect.objectContaining({ model: null, strict: true }),
  )
  expect(modelButton(DEEPSEEK)).toHaveAttribute('aria-pressed', 'true')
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
  expect(host.invoke).not.toHaveBeenCalledWith('opencode_freeway_enable', expect.anything())
})

test('the private switch stays where OpenCode is when the change fails', async () => {
  const host = createHostMock(offStatus({ enabled: true, strict: false, state: runningState() }))
  await open(host)
  host.invoke.mockRejectedValueOnce('write_failed:denied')

  await click(strictSwitch())

  expect(strictSwitch()).not.toBeChecked()
  expect(host.stored.has('strict')).toBe(false)
  expect(screen.getByRole('alert')).toHaveTextContent('write_failed:denied')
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
  const host = createHostMock()
  host.stored.set('strict', false)
  bindHost(host.context)
  void start()

  await act(async () => void render(<Panel />))

  expect(strictSwitch()).not.toBeChecked()
})

test('with every allowed model paused it says when the first one is back', async () => {
  const now = Date.now()
  const spent = Object.fromEntries(
    [DEEPSEEK, HY4].map((ref) => [ref, { until: now + 3_600_000, reason: 'quota' as const }]),
  )
  const state = runningState({ current: null, spent })
  await open(createHostMock(offStatus({ enabled: true, strict: true, state })))
  expect(screen.getByRole('status')).toHaveTextContent(/^power\.none .*\d{2}:\d{2}/)
})

test('a pause that ended while OpenCode was closed is over in the panel too', async () => {
  const spent = { [DEEPSEEK]: { until: Date.now() - 1, reason: 'quota' as const } }
  const state = runningState({ current: null, spent })
  await open(createHostMock(offStatus({ enabled: true, strict: true, state })))
  expect(screen.getByRole('status')).toHaveTextContent(/^power\.using/)
})

test('says so when OpenCode has none of the allowed models', async () => {
  const state = runningState({ current: null, models: [{ ref: PICKLE, name: 'Big Pickle' }] })
  await open(createHostMock(offStatus({ enabled: true, strict: true, state })))
  expect(screen.getByRole('status')).toHaveTextContent('power.empty')
})

test('a screen reader also hears if a model trains on the code and if it is in use', async () => {
  await open(createHostMock(offStatus({ enabled: true, strict: true, state: runningState() })))
  expect(modelButton(DEEPSEEK)).toHaveAccessibleDescription('model.current training.no')
})

test('a reason newer than this plugin is left out instead of showing its key', async () => {
  serve({
    sources: BUNDLED_CATALOG.sources.map((source) => ({ ...source, reason: 'later' as Reason })),
  })
  await open(createHostMock())
  expect(screen.queryByText('reason.later')).not.toBeInTheDocument()
})
