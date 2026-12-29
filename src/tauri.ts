import { host } from './host'

export type OpencodeSupport = 'ready' | 'outdated' | 'missing'

export type SwitchReason = 'quota' | 'gone' | 'failing'

/** What the OpenCode side last reported. Times are epoch milliseconds. */
export type FreewayState = {
  updatedAt: number
  /** The free model Freeway would start on now, or null when every one is paused. */
  current: string | null
  /** The model OpenCode starts on, which the person's own opencode.json can change. */
  effective: string | null
  models: { ref: string; name: string }[]
  spent: Record<string, { until: number; reason: SwitchReason }>
  lastSwitch: { from: string; to: string; reason: SwitchReason; at: number } | null
}

export type FreewayStatus = {
  enabled: boolean
  opencode: OpencodeSupport
  opencodeVersion: string | null
  model: string | null
  strict: boolean
  state: FreewayState | null
}

export type FreewayChoice = { model: string | null; order: string[]; strict: boolean }

export const freewayStatus = (): Promise<FreewayStatus> =>
  host().invoke<FreewayStatus>('opencode_freeway_status')

export const freewayEnable = (choice: FreewayChoice): Promise<FreewayStatus> =>
  host().invoke<FreewayStatus>('opencode_freeway_enable', choice)

export const freewayDisable = (): Promise<FreewayStatus> =>
  host().invoke<FreewayStatus>('opencode_freeway_disable')

export const openInBrowser = (target: string): Promise<void> =>
  host().invoke<void>('open_in_browser', { target })
