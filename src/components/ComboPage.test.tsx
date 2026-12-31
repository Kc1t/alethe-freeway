import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { BUNDLED_CATALOG } from '../catalog'
import { RECOMMENDED } from '../combos'
import { BUNDLED_COMMUNITY, type SharedCombo } from '../community'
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
  row,
  rows,
  saveKey,
  settle,
  setUp,
  sourceButton,
  text,
  type,
} from '../test/app'
import {
  createHostMock,
  DEEPSEEK,
  HY4,
  offStatus,
  OPEN,
  PICKLE,
  runningState,
  WITH_WORK,
  WORK,
  type HostMock,
} from '../test/host'

const ROW_HEIGHT = 40
/** What our list shows, key or not. */
const EASIEST = BUNDLED_CATALOG.order.slice(0, 8)

const running = (setup = WITH_WORK, state = runningState()) =>
  createHostMock(offStatus({ enabled: true, state }), setup)
const numbered = (refs: readonly string[]) => refs.map((ref, index) => `${index + 1}${nameOf(ref)}`)
const handle = (ref: string) =>
  within(row(ref)).getByRole('button', { name: text('order.move', { model: nameOf(ref) }) })
const button = (name: string) => details().getByRole('button', { name })
const key = (element: HTMLElement, name: string) =>
  act(async () => void fireEvent.keyDown(element, { key: name }))
const orderOf = (host: HostMock, id: string) =>
  host.sent()?.combos.find((combo) => combo.id === id)?.order

async function openWork(host: HostMock) {
  await openCombo(host)
  await click(nav().getByRole('button', { name: /^Work/ }))
}

/** Takes a model by its handle and moves the pointer that many rows. */
async function drag(ref: string, places: number) {
  const grip = handle(ref)
  await act(async () => {
    fireEvent.pointerDown(grip, { clientY: 100, button: 0 })
    fireEvent.pointerMove(grip, { clientY: 100 + places * ROW_HEIGHT })
  })
  return (type: 'pointerUp' | 'pointerCancel') =>
    act(async () => void fireEvent[type](grip, { clientY: 100 + places * ROW_HEIGHT }))
}

beforeEach(() => {
  reset()
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  // jsdom has no layout, no pointer events and no pointer capture.
  vi.stubGlobal('PointerEvent', MouseEvent)
  HTMLElement.prototype.setPointerCapture = vi.fn()
  vi.spyOn(HTMLTableRowElement.prototype, 'getBoundingClientRect').mockReturnValue({
    height: ROW_HEIGHT,
  } as DOMRect)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test('our list shows the easiest models, and which ones wait for a key', async () => {
  await openCombo(running(OPEN))
  expect(rows()).toEqual(numbered(EASIEST))
  expect(row(DEEPSEEK)).toHaveTextContent('now.using')
  expect(within(row(KEYED)).getByRole('button', { name: setUp() })).toBeInTheDocument()
  expect(details().getByText(/combo\.skips$/)).toBeInTheDocument()
  expect(details().queryByRole('button', { name: 'combo.delete' })).not.toBeInTheDocument()
})

test('a key asked for by a combo goes back to it, which stays in use with one more model', async () => {
  const host = running(OPEN)
  await openCombo(host)
  const { models } = runningState()
  const state = runningState({ models: [...models, { ref: KEYED, name: 'Keyed' }] })
  acceptKeys(host, offStatus({ state }))

  await click(within(row(KEYED)).getByRole('button', { name: setUp() }))
  expect(details().getByRole('heading', { name: 'NVIDIA' })).toBeInTheDocument()
  await saveKey('nvapi-example', keyField())

  expect(details().getByRole('heading', { name: 'combo.recommended' })).toBeInTheDocument()
  expect(within(row(KEYED)).queryByRole('button', { name: setUp() })).not.toBeInTheDocument()
  expect(host.sent()).toMatchObject({ model: null, active: 'recommended' })
  expect(orderOf(host, 'recommended')).toContain(KEYED)
})

test('dragging a model moves it, and the numbers follow before the drop', async () => {
  const host = running()
  await openWork(host)

  const release = await drag(DEEPSEEK, -1)
  expect(row(DEEPSEEK)).toHaveTextContent(/^1/)
  expect(row(HY4)).toHaveTextContent(/^2/)

  await release('pointerUp')
  expect(rows()).toEqual(numbered([DEEPSEEK, HY4]))

  await settle()
  expect(orderOf(host, 'work')).toEqual([DEEPSEEK, HY4])
  expect(host.setup()?.combos[1]).toEqual({ ...WORK, order: [DEEPSEEK, HY4] })
})

test('a drag past the end stops at the last place', async () => {
  await openWork(running())
  const release = await drag(HY4, 30)
  await release('pointerUp')
  expect(rows()).toEqual(numbered([DEEPSEEK, HY4]))
})

test('Escape gives a drag up and leaves the window open', async () => {
  await openWork(running())
  const closes = vi.fn()
  document.addEventListener('keydown', closes)

  const release = await drag(DEEPSEEK, -1)
  await key(document.body, 'Escape')
  await release('pointerUp')

  expect(rows()).toEqual(numbered([HY4, DEEPSEEK]))
  expect(closes).not.toHaveBeenCalled()
  document.removeEventListener('keydown', closes)
})

test('the arrow keys move a model, keep the focus on it and say where it went', async () => {
  const host = running()
  await openWork(host)
  handle(HY4).focus()

  await key(handle(HY4), 'ArrowDown')

  expect(rows()).toEqual(numbered([DEEPSEEK, HY4]))
  expect(handle(HY4)).toHaveFocus()
  expect(
    details().getByText(text('order.moved', { model: nameOf(HY4), place: 2, count: 2 })),
  ).toBeInTheDocument()

  // The last place has nowhere else to go.
  await key(handle(HY4), 'ArrowDown')
  expect(rows()).toEqual(numbered([DEEPSEEK, HY4]))
})

test('edits in a row reach OpenCode once, when they stop', async () => {
  const host = running()
  await openWork(host)
  const sent = () => host.invoke.mock.calls.filter(([name]) => name.endsWith('_enable')).length
  const before = sent()

  for (const step of ['ArrowDown', 'ArrowUp', 'ArrowDown']) await key(handle(HY4), step)
  expect(sent()).toBe(before)

  await settle()
  expect(sent()).toBe(before + 1)
  expect(orderOf(host, 'work')).toEqual([DEEPSEEK, HY4])
})

test('moving a model of our list makes a combo of its own, which takes over', async () => {
  const host = running(OPEN)
  await openCombo(host)
  handle(DEEPSEEK).focus()

  await key(handle(DEEPSEEK), 'ArrowDown')
  await key(handle(DEEPSEEK), 'ArrowDown')

  expect(details().getByRole('heading', { name: 'combo.mine' })).toBeInTheDocument()
  expect(handle(DEEPSEEK)).toHaveFocus()
  expect(host.context.ui.toast).toHaveBeenCalledExactlyOnceWith({
    title: text('combo.created', { name: 'combo.mine' }),
    body: 'combo.createdAbout',
  })
  await settle()
  expect(host.sent()).toMatchObject({ active: 'combo-mine' })
  const [, , third, ...rest] = EASIEST
  expect(orderOf(host, 'combo-mine')).toEqual([HY4, third, DEEPSEEK, ...rest])
  expect(orderOf(host, RECOMMENDED.id)?.[0]).toBe(DEEPSEEK)
})

test('copying our list leaves another combo in use alone', async () => {
  const host = running({ ...WITH_WORK, active: 'work' })
  await openCombo(host)
  await click(nav().getByRole('button', { name: /^combo\.recommended/ }))

  await key(handle(DEEPSEEK), 'ArrowDown')
  await settle()

  expect(host.sent()?.active).toBe('work')
  expect(host.setup()?.combos.map(({ id }) => id)).toEqual(['recommended', 'work', 'combo-mine'])
})

test('a new combo starts empty, gets its models one by one and can then be used', async () => {
  const host = running(OPEN)
  await openCombo(host)
  await click(nav().getByRole('button', { name: 'combo.new' }))
  await type(details().getByLabelText('combo.name'), '  Código do dia ')
  await click(button('combo.create'))

  expect(details().getByRole('heading', { name: 'Código do dia' })).toBeInTheDocument()
  expect(button('combo.use')).toBeDisabled()
  await settle()
  // OpenCode does not hear of a combo it could not run.
  expect(host.sent()?.combos).toHaveLength(1)

  await type(details().getByLabelText('combo.search'), 'pickle')
  await click(button(text('combo.addNamed', { model: nameOf(PICKLE) })))
  await click(button('combo.use'))

  expect(host.sent()).toMatchObject({
    model: null,
    active: 'codigo-do-dia',
    combos: [{}, { id: 'codigo-do-dia', name: 'Código do dia', order: [PICKLE], strict: true }],
  })
  expect(row(PICKLE)).toHaveTextContent('now.using')
  expect(host.setup()?.active).toBe('codigo-do-dia')
})

test('any model can go in a combo, which skips it until it can be used', async () => {
  const host = running()
  await openWork(host)
  await click(button('combo.add'))
  const add = details().getByRole('region', { name: 'combo.add' })
  // Private mode leaves nothing of either source to use, so both start closed.
  await click(sourceButton('OpenCode Zen', add))
  expect(row(PICKLE)).toHaveTextContent('model.blocked')
  expect(within(add).getByRole('button', { name: setUp() })).toBeInTheDocument()

  await click(details().getByRole('switch', { name: 'strict.label' }))
  await type(details().getByLabelText('combo.search'), `nvidia ${nameOf(KEYED)}`)
  await click(button(text('combo.addNamed', { model: nameOf(KEYED) })))
  await settle()

  expect(rows().slice(0, 3)).toEqual(numbered([HY4, DEEPSEEK, KEYED]))
  expect(within(row(KEYED)).getByRole('button', { name: setUp() })).toBeInTheDocument()
  expect(orderOf(host, 'work')).toEqual([HY4, DEEPSEEK, KEYED])
})

test('a combo takes a model that we did not test, once a search asks for it', async () => {
  const work = { ...WORK, isPrivate: false }
  const host = running({ ...OPEN, combos: [...OPEN.combos, work], active: 'work' })
  await openCombo(host)
  await click(button('combo.add'))
  const { ref } = NVIDIA.models.find(({ testedAt }) => !testedAt)!
  await click(sourceButton('NVIDIA'))
  expect(details().queryByTitle(ref)).not.toBeInTheDocument()

  await type(details().getByLabelText('combo.search'), `nvidia ${nameOf(ref)}`)
  expect(row(ref)).toHaveTextContent('tested.no')
  await click(within(row(ref)).getByRole('button', { name: /^combo\.addNamed/ }))
  await settle()

  expect(orderOf(host, 'work')).toEqual([HY4, DEEPSEEK, ref])
})

test('adding to our list or taking from it makes a combo of its own', async () => {
  const host = running(OPEN)
  await openCombo(host)

  await click(
    // Two providers of the combo may have the same model.
    within(row(KEYED)).getByRole('button', {
      name: text('combo.remove', { model: nameOf(KEYED) }),
    }),
  )
  await click(button('combo.add'))
  await type(details().getByLabelText('combo.search'), 'pickle')
  await click(button(text('combo.addNamed', { model: nameOf(PICKLE) })))
  await settle()

  expect(host.sent()?.active).toBe('combo-mine')
  expect(orderOf(host, 'combo-mine')).toEqual([...EASIEST.filter((ref) => ref !== KEYED), PICKLE])
  expect(host.context.ui.toast).toHaveBeenCalledOnce()
})

test('a model can leave a combo, except the last one that the combo in use can run', async () => {
  const work = { ...WORK, order: [HY4, KEYED, DEEPSEEK], isPrivate: false }
  const host = running({ ...OPEN, combos: [...OPEN.combos, work], active: 'work' })
  await openCombo(host)
  const remove = (ref: string) => button(text('combo.remove', { model: nameOf(ref) }))

  await click(remove(HY4))

  expect(rows()).toEqual(numbered([KEYED, DEEPSEEK]))
  expect(remove(DEEPSEEK)).toBeDisabled()
  // One that waits for a key was not answering anyway.
  await click(remove(KEYED))
  await settle()
  expect(orderOf(host, 'work')).toEqual([DEEPSEEK])
})

test('a combo keeps its id when it is renamed, and Escape leaves the name as it was', async () => {
  const host = running()
  await openWork(host)

  await click(button('combo.rename'))
  await type(details().getByLabelText('combo.name'), 'Other')
  await key(document.body, 'Escape')
  expect(details().getByRole('heading', { name: 'Work' })).toBeInTheDocument()

  await click(button('combo.rename'))
  await type(details().getByLabelText('combo.name'), 'Day job')
  await click(button('combo.save'))
  await settle()

  expect(host.setup()?.combos[1]).toEqual({ ...WORK, name: 'Day job' })
})

test('a copy has the same models under a name of its own', async () => {
  const host = running()
  await openWork(host)

  await click(button('combo.copy'))
  await settle()

  expect(details().getByRole('heading', { name: 'Work 2' })).toBeInTheDocument()
  expect(host.setup()?.combos[2]).toEqual({ ...WORK, id: 'work-2', name: 'Work 2' })
})

test('deleting the combo in use asks first and goes back to our list', async () => {
  const host = running({ ...WITH_WORK, active: 'work' })
  await openCombo(host)

  await click(button('combo.delete'))
  const ask = within(
    details().getByRole('group', { name: text('combo.deleteAsk', { name: 'Work' }) }),
  )
  expect(host.setup()?.combos).toHaveLength(2)
  await click(ask.getByRole('button', { name: 'combo.delete' }))
  await settle()

  expect(host.setup()).toEqual(OPEN)
  expect(host.sent()?.active).toBe('recommended')
  expect(details().getByRole('heading', { name: 'combo.recommended' })).toBeInTheDocument()
})

test('each combo has a private mode of its own', async () => {
  const host = running({
    ...WITH_WORK,
    combos: [...OPEN.combos, { ...WORK, order: [HY4, PICKLE] }],
  })
  await openWork(host)
  expect(row(PICKLE)).toHaveTextContent('model.blocked')
  expect(orderOf(host, 'work')).toEqual([HY4])

  await click(details().getByRole('switch', { name: 'strict.label' }))

  expect(row(PICKLE)).not.toHaveTextContent('model.blocked')
  expect(orderOf(host, 'work')).toEqual([HY4, PICKLE])
  expect(host.setup()?.combos.map(({ isPrivate }) => isPrivate)).toEqual([false, false])
})

test('each combo has a wait limit of its own, which starts automatic', async () => {
  const host = running()
  await openWork(host)
  const limit = () => details().getByRole<HTMLSelectElement>('combobox', { name: 'wait.label' })
  expect(limit()).toHaveValue('auto')
  expect(details().getByText('wait.autoAbout')).toBeInTheDocument()
  expect(host.sent()?.combos[1]).not.toHaveProperty('wait')

  await type(limit(), '30')
  expect(details().getByText('wait.about')).toBeInTheDocument()
  await settle()
  expect(host.sent()?.combos.map(({ wait }) => wait)).toEqual([undefined, 30])
  expect(host.setup()?.combos[1]).toEqual({ ...WORK, wait: 30 })

  await type(limit(), 'auto')
  await settle()
  expect(host.sent()?.combos[1]).not.toHaveProperty('wait')
})

test('an edit that fails goes back to what OpenCode has and says why', async () => {
  const host = running()
  await openWork(host)
  await key(handle(HY4), 'ArrowDown')
  host.invoke.mockRejectedValueOnce('write_failed:denied')

  await settle()

  expect(rows()).toEqual(numbered([HY4, DEEPSEEK]))
  expect(details().getByRole('alert')).toHaveTextContent('write_failed:denied')
  expect(host.setup()).toEqual(WITH_WORK)
})

test('turning Freeway off right after an edit does not lose it', async () => {
  const host = running()
  await openWork(host)
  await key(handle(HY4), 'ArrowDown')

  await click(screen.getByRole('switch', { name: 'power.label' }))

  expect(host.setup()?.combos[1]?.order).toEqual([DEEPSEEK, HY4])
  expect(orderOf(host, 'work')).toEqual([DEEPSEEK, HY4])
})

test('edits made while Freeway is off are kept without turning it on', async () => {
  const host = createHostMock(offStatus(), WITH_WORK)
  await openWork(host)
  await key(handle(HY4), 'ArrowDown')
  await settle()

  expect(host.sent()).toBeUndefined()
  expect(host.setup()?.combos[1]?.order).toEqual([DEEPSEEK, HY4])
})

test('the page of the combo that takes over from a single model says so', async () => {
  const host = running({ ...WITH_WORK, active: 'work', model: PICKLE })
  await open(host)
  // Private mode rules that model out, so the combo itself is in use.
  await click(screen.getByRole('button', { name: 'combo.edit' }))
  expect(details().getByText('combo.about')).toBeInTheDocument()

  await click(details().getByRole('switch', { name: 'strict.label' }))
  expect(
    details().getByText(text('combo.afterModel', { model: nameOf(PICKLE) })),
  ).toBeInTheDocument()

  await click(button('combo.use'))
  expect(host.sent()).toMatchObject({ model: null, active: 'work' })
})

describe('sharing', () => {
  const share = () => button('combo.share')
  const about = () => details().queryByLabelText<HTMLInputElement>('share.about')
  const opened = (host: HostMock) =>
    host.invoke.mock.calls.filter(([command]) => command === 'open_in_browser')
  const send = () => act(async () => void fireEvent.submit(details().getByLabelText('share.about')))
  const press = (element: Element) => act(async () => void fireEvent.pointerDown(element))

  test('opens GitHub with the combo filled in, and no key goes along', async () => {
    const host = running()
    await openWork(host)
    await click(share())
    await type(details().getByLabelText('share.about'), ' Client work ')
    await send()

    const [[, args]] = opened(host) as [[string, { target: string }]]
    const { searchParams } = new URL(args.target)
    expect(searchParams.get('title')).toBe('Combo: Work')
    const [, json] = /```json\n([^`]*)/.exec(searchParams.get('body')!)!
    expect(JSON.parse(json!)).toEqual({ name: 'Work', about: 'Client work', models: WORK.order })
    expect(host.context.ui.toast).toHaveBeenCalledExactlyOnceWith({
      title: 'share.opened',
      body: 'share.openedAbout',
    })
    expect(about()).not.toBeInTheDocument()
    expect(share()).toHaveFocus()
  })

  test('opens under its button and goes away with a second click or a press outside', async () => {
    await openWork(running())
    expect(share()).toHaveAttribute('aria-expanded', 'false')

    await click(share())
    expect(share()).toHaveAttribute('aria-expanded', 'true')
    expect(about()).toHaveFocus()
    await press(about()!)
    expect(about()).toBeInTheDocument()

    await press(share())
    await click(share())
    expect(about()).not.toBeInTheDocument()

    await click(share())
    const outside = details().getByRole('heading', { name: 'Work' })
    outside.addEventListener('pointerdown', (event) => event.stopPropagation())
    await press(outside)
    expect(about()).not.toBeInTheDocument()
  })

  test('takes Escape for itself and goes away when the focus moves on', async () => {
    const closes = vi.fn()
    document.addEventListener('keydown', closes)
    await openWork(running())
    await click(share())
    await key(about()!, 'Escape')
    expect(about()).not.toBeInTheDocument()
    expect(share()).toHaveFocus()
    expect(closes).not.toHaveBeenCalled()

    await key(share(), 'Escape')
    expect(closes).toHaveBeenCalledOnce()
    document.removeEventListener('keydown', closes)

    await click(share())
    await act(async () => button('share.open').focus())
    expect(about()).toBeInTheDocument()
    await act(async () => button('combo.delete').focus())
    expect(about()).not.toBeInTheDocument()
    expect(button('combo.delete')).toHaveFocus()
  })

  test('gives the link when the browser does not open', async () => {
    const host = running()
    await openWork(host)
    await click(share())
    host.invoke.mockRejectedValue('no browser')
    await send()

    expect(details().getByRole('alert')).toHaveTextContent('share.byHand')
    expect(details().getByLabelText<HTMLInputElement>('share.link').value).toBe(
      (opened(host)[0]![1] as { target: string }).target,
    )
    expect(host.context.ui.toast).not.toHaveBeenCalled()
  })

  test('says so when there is too much to send', async () => {
    const order = BUNDLED_CATALOG.sources.flatMap(({ models }) => models).map(({ ref }) => ref)
    await openWork(running({ ...WITH_WORK, combos: [...OPEN.combos, { ...WORK, order }] }))
    await click(share())
    expect(button('share.open')).toBeDisabled()
    expect(details().getByRole('alert')).toHaveTextContent('share.tooLong')
  })

  test('leaves out our list, an empty combo and one that is already there', async () => {
    const [{ models }] = BUNDLED_COMMUNITY.combos as [SharedCombo]
    const combos = [
      ...OPEN.combos,
      { ...WORK, order: [] },
      { ...WORK, id: 'copied', name: 'Copied', order: models },
    ]
    await openCombo(running({ ...OPEN, combos }))
    expect(details().queryByRole('button', { name: 'combo.share' })).not.toBeInTheDocument()

    await click(nav().getByRole('button', { name: /^Work/ }))
    expect(details().queryByRole('button', { name: 'combo.share' })).not.toBeInTheDocument()

    await click(nav().getByRole('button', { name: /^Copied/ }))
    expect(share()).toBeDisabled()
    expect(share()).toHaveAttribute('title', 'share.isThere')
  })
})
