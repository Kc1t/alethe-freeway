import { useState } from 'react'
import { vi } from 'vitest'

import type { PluginComponents, PluginContext, Translate } from '../alethe'
import { FIRST_SETUP, RECOMMENDED, type Combo, type Setup } from '../combos'
import { en } from '../messages/en'
import type { FreewayChoice, FreewayState, FreewayStatus } from '../tauri'

/** Shows the key, so a test does not depend on wording, and never one that has no text. */
const translate: Translate = (key, params) => {
  if (!(key in en)) throw new Error(`No text for ${key}`)
  return params ? `${key} ${JSON.stringify(params)}` : key
}

export const DEEPSEEK = 'opencode/deepseek-v4.1-flash-free'
export const HY4 = 'opencode/hy4-flash-free'
export const PICKLE = 'opencode/big-pickle'
/** Needs no key and may train on the code. */
export const KILO = 'kilo/kilo-auto/free'

/** Our list with private mode off, which lets every model through. */
export const OPEN: Setup = { ...FIRST_SETUP, combos: [{ ...RECOMMENDED, isPrivate: false }] }
/** A combo made by hand, next to our list. */
export const WORK: Combo = { id: 'work', name: 'Work', order: [HY4, DEEPSEEK], isPrivate: true }
export const WITH_WORK: Setup = { ...OPEN, combos: [...OPEN.combos, WORK] }

export const offStatus = (patch: Partial<FreewayStatus> = {}): FreewayStatus => ({
  enabled: false,
  opencode: 'ready',
  opencodeVersion: '2.2.7',
  state: null,
  ...patch,
})

export const runningState = (patch: Partial<FreewayState> = {}): FreewayState => ({
  updatedAt: Date.now(),
  current: DEEPSEEK,
  effective: DEEPSEEK,
  models: [DEEPSEEK, HY4, PICKLE].map((ref) => ({ ref, name: ref })),
  spent: {},
  ...patch,
})

/** The window of Alethe, as far as a plugin can tell: it opens and it closes. */
const AgentInstallButton: NonNullable<PluginComponents['AgentInstallButton']> = ({
  agent,
  isUpdate,
  onOpenChange,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const show = (next: boolean) => {
    setIsOpen(next)
    onOpenChange?.(next)
  }
  const name = `${isUpdate ? 'update' : 'install'} ${agent}`
  if (!isOpen) return <button onClick={() => show(true)}>{name}</button>
  return (
    <div role="dialog" aria-label={name}>
      <button onClick={() => show(false)}>close</button>
    </div>
  )
}

const components: PluginComponents = {
  AgentInstallButton,
  Button: ({ variant: _variant, size: _size, ...button }) => <button {...button} />,
  Input: (input) => <input {...input} />,
  Dropdown: ({ value, options, onChange, ariaLabel, disabled }) => (
    <select
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
  Modal: ({ title, children, footer }) => (
    <div role="dialog" aria-label={title}>
      {children}
      {footer}
    </div>
  ),
  Switch: ({ checked, label, onChange, disabled }) => (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  ),
}

export type HostMock = ReturnType<typeof createHostMock>

/** A host whose core behaves like Alethe's: the switch is a file that is there or not. */
export function createHostMock(initial: FreewayStatus = offStatus(), setup?: Setup) {
  let status = initial
  let showModal = (_id: string) => {}
  const stored = new Map<string, unknown>(setup ? [['setup', setup]] : [])
  const invoke = vi.fn(async (command: string, _args?: Record<string, unknown>) => {
    if (command === 'opencode_freeway_enable') status = { ...status, enabled: true }
    if (command === 'opencode_freeway_disable') status = offStatus()
    return command === 'open_in_browser' ? undefined : status
  })
  const context = {
    t: translate,
    useT: () => translate,
    locale: () => 'pt-BR',
    components,
    registerMessages: vi.fn(),
    registerView: vi.fn(),
    registerCommand: vi.fn(),
    contributes: { modal: vi.fn() },
    ui: { toast: vi.fn(), openModal: (id: string) => showModal(id) },
    invoke,
    storage: {
      get: async (key: string, fallback: unknown) => stored.get(key) ?? fallback,
      set: async (key: string, value: unknown) => void stored.set(key, value),
    },
  } as unknown as PluginContext
  return {
    context,
    invoke,
    stored,
    setStatus: (next: FreewayStatus) => (status = next),
    onOpenModal: (show: (id: string) => void) => (showModal = show),
    /** What the last change asked OpenCode to run with. */
    sent: () =>
      invoke.mock.calls.filter(([name]) => name === 'opencode_freeway_enable').at(-1)?.[1] as
        FreewayChoice | undefined,
    /** The combos and the choice kept for the next time. */
    setup: () => stored.get('setup') as Setup | undefined,
  }
}
