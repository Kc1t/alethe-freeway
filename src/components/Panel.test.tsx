import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { BUNDLED_CATALOG } from '../catalog'
import { refresh, reset, start } from '../freeway'
import { bindHost } from '../host'
import { createHostMock, DEEPSEEK, HY4, offStatus, PICKLE, runningState } from '../test/host'
import { Panel } from './Panel'

const nameOf = (ref: string) =>
  BUNDLED_CATALOG.sources.flatMap((source) => source.models).find((model) => model.ref === ref)
    ?.name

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
