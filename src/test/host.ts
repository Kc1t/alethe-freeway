import { vi } from 'vitest'

import type { PluginContext } from '../alethe'
import type { FreewayState, FreewayStatus } from '../tauri'

const translate = (key: string, params?: Record<string, string | number>) =>
  params ? `${key} ${JSON.stringify(params)}` : key

export const DEEPSEEK = 'opencode/deepseek-v4.1-flash-free'
export const HY4 = 'opencode/hy4-flash-free'
export const PICKLE = 'opencode/big-pickle'

export const offStatus = (patch: Partial<FreewayStatus> = {}): FreewayStatus => ({
  enabled: false,
  opencode: 'ready',
  opencodeVersion: '2.2.7',
  model: null,
  strict: false,
  state: null,
  ...patch,
})

export const runningState = (patch: Partial<FreewayState> = {}): FreewayState => ({
  updatedAt: Date.now(),
  current: DEEPSEEK,
  effective: DEEPSEEK,
  models: [DEEPSEEK, HY4, PICKLE].map((ref) => ({ ref, name: ref })),
  spent: {},
  lastSwitch: null,
  ...patch,
})

/** A host whose core behaves like Alethe's: the switch is a file that is there or not. */
export function createHostMock(initial: FreewayStatus = offStatus()) {
  let status = initial
  const stored = new Map<string, unknown>()
  const invoke = vi.fn(async (command: string, args?: Record<string, unknown>) => {
    if (command === 'opencode_freeway_enable') {
      status = { ...status, ...(args as Partial<FreewayStatus>), enabled: true }
    }
    if (command === 'opencode_freeway_disable') status = offStatus()
    return command === 'open_in_browser' ? undefined : status
  })
  const context = {
    t: translate,
    useT: () => translate,
    locale: () => 'pt-BR',
    ui: { toast: vi.fn() },
    invoke,
    storage: {
      get: async (key: string, fallback: unknown) => stored.get(key) ?? fallback,
      set: async (key: string, value: unknown) => void stored.set(key, value),
    },
  } as unknown as PluginContext
  return { context, invoke, stored, setStatus: (next: FreewayStatus) => (status = next) }
}
