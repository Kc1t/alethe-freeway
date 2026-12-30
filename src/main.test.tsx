import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import type { PluginContext, PluginModule } from './alethe'
import { createHostMock, offStatus, WITH_WORK } from './test/host'

let plugin: PluginModule

beforeEach(async () => {
  const registerPlugin = vi.fn()
  vi.stubGlobal('alethe', { registerPlugin })
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  vi.resetModules()
  await import('./main')
  plugin = registerPlugin.mock.calls[0]![1]
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('registers the panel, the window, its command and its texts in every language', () => {
  const { context } = createHostMock()
  void plugin.activate?.(context)
  expect(context.registerView).toHaveBeenCalledExactlyOnceWith('freeway', expect.any(Function))
  expect(context.contributes.modal).toHaveBeenCalledExactlyOnceWith({
    id: 'freeway.details',
    component: expect.any(Function),
  })
  expect(context.registerCommand).toHaveBeenCalledExactlyOnceWith(
    'freeway.editCombo',
    expect.any(Function),
  )
  expect(vi.mocked(context.registerMessages).mock.calls.map(([locale]) => locale)).toEqual([
    'en',
    'pt-BR',
    'zh-CN',
  ])
})

test('an Alethe from before Freeway is told to update instead of breaking', () => {
  const host = createHostMock()
  void plugin.activate?.({ ...host.context, components: {} } as unknown as PluginContext)
  const [, View] = vi.mocked(host.context.registerView).mock.calls[0]!

  render(<View />)

  expect(screen.getByRole('alert')).toHaveTextContent('error.core')
  expect(host.invoke).not.toHaveBeenCalled()
})

test('the command opens the window on the combo it is given, or on the one in use', async () => {
  // The plugin was loaded again for this test, and its state with it.
  const { getSnapshot } = await import('./freeway')
  const host = createHostMock(offStatus(), { ...WITH_WORK, active: 'work' })
  await plugin.activate?.(host.context)
  await vi.waitFor(() => expect(getSnapshot().setup.active).toBe('work'))
  const opened = vi.fn()
  host.onOpenModal(opened)
  const [, run] = vi.mocked(host.context.registerCommand).mock.calls[0]!

  run('recommended')
  expect(getSnapshot().page).toEqual({ kind: 'combo', id: 'recommended' })
  run('gone')
  expect(getSnapshot().page).toEqual({ kind: 'combo', id: 'work' })
  expect(opened).toHaveBeenCalledTimes(2)
})
