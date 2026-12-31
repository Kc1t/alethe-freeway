import { act, cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { BUNDLED_CATALOG, type Reason } from '../catalog'
import { reset } from '../freeway'
import {
  acceptKeys,
  click,
  details,
  KEYED,
  keyField,
  nameOf,
  nav,
  NVIDIA,
  open,
  openCombo,
  openSource,
  row,
  rows,
  saveKey,
  serve,
  setUp,
  sourceButton,
  sources,
  testedIn,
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
  WITH_WORK,
} from '../test/host'

const use = (ref: string) =>
  within(row(ref)).queryByRole('button', { name: text('model.useNamed', { model: nameOf(ref) }) })
const running = (patch: Parameters<typeof offStatus>[0] = {}, setup = OPEN) =>
  createHostMock(offStatus({ enabled: true, state: runningState(), ...patch }), setup)

beforeEach(() => {
  reset()
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('a click starts on a model, before OpenCode runs again and reports it', async () => {
  const host = running()
  await openSource(host, 'OpenCode Zen')

  await click(use(HY4)!)

  expect(host.sent()?.model).toBe(HY4)
  expect(row(HY4)).toHaveTextContent('now.using')
  expect(use(HY4)).toBeNull()
})

test('a model can be used while Freeway is off, and that turns it on', async () => {
  const host = createHostMock()
  await openSource(host, 'OpenCode Zen')

  await click(use(HY4)!)

  expect(host.sent()?.model).toBe(HY4)
  expect(screen.getByRole('switch', { name: 'power.label' })).toBeChecked()
})

test('a click that fails says why inside the window', async () => {
  const host = running()
  await openSource(host, 'OpenCode Zen')
  host.invoke.mockRejectedValueOnce('write_failed:denied')

  await click(use(HY4)!)

  expect(details().getByRole('alert')).toHaveTextContent('write_failed:denied')
})

test('a model with no quota left says when it is back', async () => {
  const spent = { [HY4]: { until: Date.now() + 3_600_000, reason: 'quota' as const } }
  await openSource(running({ state: runningState({ spent }) }), 'OpenCode Zen')
  expect(row(HY4)).toHaveTextContent(/source\.paused .*\d{2}:\d{2}/)
  expect(use(HY4)).toBeNull()
})

test('the private mode of the combo in use holds back what may train on the code', async () => {
  await openSource(createHostMock(offStatus({ enabled: true, state: runningState() })), 'OpenCode')
  expect(row(PICKLE)).toHaveTextContent('model.blocked')
  expect(row(PICKLE)).toHaveTextContent('training.yes')
  expect(use(PICKLE)).toBeNull()
})

test('a source shows its limits, its models and its own page', async () => {
  const host = running()
  await openSource(host, 'OpenRouter')
  expect(details().getByRole('heading', { name: 'OpenRouter' })).toBeInTheDocument()
  expect(details().getByText(/access\.key · limits\.perMinute/)).toBeInTheDocument()
  expect(nav().getByRole('button', { name: /^OpenRouter/ })).toHaveAttribute('aria-current', 'page')

  await click(details().getByRole('button', { name: 'source.site' }))

  const { docsUrl, keyUrl } = BUNDLED_CATALOG.sources.find(({ id }) => id === 'openrouter')!
  expect(host.invoke).toHaveBeenCalledWith('open_in_browser', { target: docsUrl ?? keyUrl })
})

test('every provider is in one list, with the uncertain and the no longer free apart', async () => {
  await openCombo(running())
  const { sources } = BUNDLED_CATALOG
  const providers = within(nav().getByRole('region', { name: 'source.group' }))
  expect(providers.getAllByRole('button')).toHaveLength(sources.length)
  for (const group of ['unsure', 'over'] as const) {
    const apart = within(providers.getByRole('group', { name: `group.${group}` }))
    const members = sources.filter((source) => source.group === group)
    expect(apart.getAllByRole('button')).toHaveLength(members.length)
  }
})

test('a screen reader hears what the signs of the list mean', async () => {
  await openCombo(createHostMock(offStatus({ enabled: true, state: runningState() })))
  for (const name of [
    'NVIDIA source.needsKey',
    `OpenCode Zen ${text('source.ready', { count: 2 })}`,
    'combo.recommended strict.label now.using',
  ]) {
    expect(nav().getByRole('button', { name })).toBeInTheDocument()
  }
})

test('a saved key can be changed, and the form closes once the new one works', async () => {
  const host = running({ state: runningState({ models: [{ ref: KEYED, name: 'Keyed' }] }) })
  await openSource(host, 'NVIDIA')
  expect(details().getByText('key.saved')).toBeInTheDocument()
  expect(details().queryByLabelText(/^key\.label/)).not.toBeInTheDocument()

  await click(details().getByRole('button', { name: 'key.change' }))
  await saveKey('nvapi-example')

  expect(host.invoke).toHaveBeenCalledWith('opencode_freeway_connect', {
    source: 'nvidia',
    key: 'nvapi-example',
  })
  expect(details().getByText('key.saved')).toBeInTheDocument()
  expect(details().queryByLabelText(/^key\.label/)).not.toBeInTheDocument()
})

test('a key saved here still counts while Freeway is off', async () => {
  const host = createHostMock(offStatus(), OPEN)
  host.stored.set('saved', ['nvidia'])
  await openSource(host, 'NVIDIA')
  expect(details().getByText('key.saved')).toBeInTheDocument()
  expect(use(KEYED)).toBeEnabled()
})

test('a key can be saved from the page of its source', async () => {
  const [model] = testedIn(BUNDLED_CATALOG.sources.filter(({ id }) => id === 'openrouter'))
  const host = createHostMock()
  acceptKeys(host, offStatus({ state: runningState({ models: [{ ref: model!.ref, name: '' }] }) }))
  await openSource(host, 'OpenRouter')

  await saveKey('sk-or-example', keyField('OpenRouter'))

  expect(details().getByText('key.saved')).toBeInTheDocument()
  // The combo stays in use, and now it has that model too.
  expect(host.setup()).toEqual(OPEN)
  expect(use(model!.ref)).toBeEnabled()
})

test('a key of OpenRouter that lists nothing free points to the settings of the account', async () => {
  vi.useFakeTimers()
  await openSource(running(), 'OpenRouter')

  await saveKey('sk-or-example', keyField('OpenRouter'))
  await act(() => vi.advanceTimersByTimeAsync(15_000))

  expect(details().getByRole('alert')).toHaveTextContent('error.freeway_key_filtered')
  expect(keyField('OpenRouter')).toBeInTheDocument()
})

test('a key for a source that the combo does not have leaves its private mode alone', async () => {
  const host = createHostMock(offStatus(), { ...WITH_WORK, active: 'work' })
  await openSource(host, 'OpenRouter')
  expect(keyField('OpenRouter')).toHaveAccessibleDescription(/^key\.where/)

  await saveKey('sk-or-example', keyField('OpenRouter'))

  expect(host.stored.get('saved')).toEqual(['openrouter'])
  expect(host.setup()?.combos).toEqual(WITH_WORK.combos)
})

test('the search looks in every source and a click on one leaves it', async () => {
  await openCombo(running())
  const field = () => details().getByLabelText('details.search')

  await type(field(), 'nvidia glm')
  expect(rows()).toEqual(
    NVIDIA.models.filter(({ name }) => /glm/i.test(name)).map(({ name }) => name),
  )
  expect(nav().queryByRole('button', { name: /^OpenCode Zen/ })).not.toBeInTheDocument()

  await type(field(), 'nothing like this')
  expect(details().getByText('details.nothing')).toBeInTheDocument()

  await type(field(), 'nvidia')
  await click(nav().getByRole('button', { name: /^NVIDIA/ }))
  expect(field()).toHaveValue('')
  expect(details().getByRole('heading', { name: 'NVIDIA' })).toBeInTheDocument()
})

test('every tested model is on one page, under its source, with what can be used first', async () => {
  const host = running()
  await open(host)
  const count = testedIn(BUNDLED_CATALOG.sources).length
  await click(screen.getByRole('button', { name: text('details.open', { count }) }))

  expect(details().getByRole('heading', { name: 'models.title' })).toBeInTheDocument()
  expect(nav().getByRole('button', { name: /^models\.all/ })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(nav().getByRole('button', { name: /^models\.all/ })).toHaveTextContent(String(count))
  const named = BUNDLED_CATALOG.sources.filter((source) => testedIn([source]).length > 0)
  expect(sources().sort()).toEqual(named.map(({ name }) => name).sort())
  expect(sources()[0]).toBe('OpenCode Zen')
  expect(rows().slice(0, 3)).toEqual([DEEPSEEK, HY4, PICKLE].map(nameOf))

  await click(use(PICKLE)!)
  expect(host.sent()?.model).toBe(PICKLE)
})

test('a source with nothing to use starts closed and says why only once', async () => {
  const host = running()
  await open(host)
  await click(screen.getByRole('button', { name: /^details\.open/ }))
  const nvidia = () => sourceButton('NVIDIA')
  const zen = () => sourceButton('OpenCode Zen')
  expect(nvidia()).toHaveAttribute('aria-expanded', 'false')
  expect(nvidia()).toHaveTextContent(text('source.ready', { count: testedIn([NVIDIA]).length }))
  expect(zen()).toHaveAttribute('aria-expanded', 'true')

  await click(nvidia())
  expect(row(KEYED)).toBeInTheDocument()
  expect(details().getAllByRole('button', { name: setUp() })).toHaveLength(1)

  await click(zen())
  expect(details().queryByTitle(HY4)).not.toBeInTheDocument()
  expect(details().queryByTitle(KILO)).not.toBeInTheDocument()
})

test('a model that we did not test only turns up in a search, which says so', async () => {
  const models = NVIDIA.models.map(({ ref, name }) => ({ ref, name }))
  await openSource(running({ state: runningState({ models }) }), 'NVIDIA')
  const untested = NVIDIA.models.filter(({ testedAt }) => !testedAt).map(({ ref }) => ref)
  const shown = () => untested.filter((ref) => details().queryByTitle(ref))
  expect(untested).not.toEqual([])
  expect(row(KEYED)).toHaveTextContent(/\d{2}\/\d{2}/)
  expect(shown()).toEqual([])

  await click(nav().getByRole('button', { name: /^models\.all/ }))
  expect(row(KEYED)).toHaveTextContent(/\d{2}\/\d{2}/)
  expect(shown()).toEqual([])

  await type(details().getByLabelText('details.search'), 'nvidia')
  expect(details().getByRole('heading', { name: 'models.found' })).toBeInTheDocument()
  // That entry only counts the tested ones, and the search is not one of its pages.
  expect(nav().getByRole('button', { name: /^models\.all/ })).not.toHaveAttribute('aria-current')
  expect(shown()).toEqual(untested)
  for (const ref of untested) expect(row(ref)).toHaveTextContent('tested.no')
})

test('the model in use is in the lists even if we did not test it', async () => {
  const { ref, name } = NVIDIA.models.find(({ testedAt }) => !testedAt)!
  const state = runningState({ current: ref, effective: ref, models: [{ ref, name }] })
  await openSource(running({ state }), 'NVIDIA')
  expect(row(ref)).toHaveTextContent('now.using')

  await click(nav().getByRole('button', { name: /^models\.all/ }))
  expect(row(ref)).toHaveTextContent('now.using')
})

test('a source with nothing tested still asks for its key', async () => {
  const models = NVIDIA.models.map(({ testedAt: _testedAt, ...model }) => model)
  serve({
    order: [DEEPSEEK],
    sources: BUNDLED_CATALOG.sources.map((it) => (it.id === 'nvidia' ? { ...it, models } : it)),
  })
  await openSource(running(), 'NVIDIA')
  expect(details().getByText(/tested\.none/)).toBeInTheDocument()
  expect(keyField()).toBeInTheDocument()
  expect(details().queryByText('key.saved')).not.toBeInTheDocument()
})

test('a model without its key leads to where the key goes', async () => {
  await openCombo(running())
  await type(details().getByLabelText('details.search'), `nvidia ${nameOf(KEYED)}`)

  expect(row(KEYED)).toBeInTheDocument()
  await click(details().getByRole('button', { name: setUp() }))

  expect(details().getByRole('heading', { name: 'NVIDIA' })).toBeInTheDocument()
  expect(keyField()).toHaveFocus()
  expect(details().getByRole('button', { name: 'key.save' })).toBeInTheDocument()
})

test('a reason newer than this plugin is left out instead of showing its key', async () => {
  serve({
    sources: BUNDLED_CATALOG.sources.map((source) => ({ ...source, reason: 'later' as Reason })),
  })
  await openSource(running(), 'OpenCode Zen')
  expect(screen.queryByText(/later/)).not.toBeInTheDocument()
})

test('a link that does not open says where it leads', async () => {
  const host = running()
  await openSource(host, 'NVIDIA')
  host.invoke.mockRejectedValue('no browser')

  await click(details().getByRole('button', { name: 'key.get' }))

  expect(host.context.ui.toast).toHaveBeenCalledExactlyOnceWith({
    title: 'error.browser',
    body: NVIDIA.keyUrl,
  })
})
