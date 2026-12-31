import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { reset } from '../freeway'
import { click, open } from '../test/app'
import { createHostMock, offStatus } from '../test/host'

const button = (name: string) => screen.getByRole('button', { name })
const comeBack = () => act(async () => void fireEvent.focus(window))

beforeEach(() => {
  reset()
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test.each([
  ['missing', 'install opencode'],
  ['outdated', 'update opencode'],
] as const)(
  'with OpenCode %s, one button gets it and the notice goes away',
  async (opencode, name) => {
    const host = createHostMock(offStatus({ opencode }))
    await open(host)
    await click(button(name))

    host.setStatus(offStatus())
    await click(button('close'))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'power.label' })).toBeEnabled()
  },
)

test('the notice stays as it was while Alethe installs, because the installer goes with it', async () => {
  const host = createHostMock(offStatus({ opencode: 'outdated' }))
  await open(host)
  await click(button('update opencode'))

  // npm takes the old version away first, and has the new one in place before it is done.
  for (const opencode of ['missing', 'ready'] as const) {
    host.setStatus(offStatus({ opencode }))
    await comeBack()
    expect(screen.getByRole('dialog', { name: 'update opencode' })).toBeInTheDocument()
  }

  await click(button('close'))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('an update that stopped halfway says that OpenCode is gone', async () => {
  const host = createHostMock(offStatus({ opencode: 'outdated' }))
  await open(host)
  await click(button('update opencode'))

  host.setStatus(offStatus({ opencode: 'missing' }))
  await click(button('close'))

  expect(screen.getByRole('alert')).toHaveTextContent('error.opencode_missing')
  expect(button('install opencode')).toBeInTheDocument()
})

test('closing without installing keeps the notice', async () => {
  await open(createHostMock(offStatus({ opencode: 'missing' })))
  await click(button('install opencode'))
  await click(button('close'))
  expect(screen.getByRole('alert')).toHaveTextContent('error.opencode_missing')
  expect(button('install opencode')).toBeInTheDocument()
})

test('an Alethe that cannot install it opens the page of OpenCode', async () => {
  const host = createHostMock(offStatus({ opencode: 'missing' }))
  const { AgentInstallButton: _, ...components } = host.context.components
  await open({ ...host, context: { ...host.context, components } })

  await click(button('opencode.install'))

  expect(host.invoke).toHaveBeenCalledWith('open_in_browser', {
    target: 'https://opencode.ai/download',
  })
})
