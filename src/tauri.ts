import { host } from './host'

export type OpencodeSupport = 'ready' | 'outdated' | 'missing'

/** What the OpenCode side last reported. Times are epoch milliseconds. */
export type FreewayState = {
  updatedAt: number
  /** The free model Freeway would start on now, or null when every one is paused. */
  current: string | null
  /** The model OpenCode starts on, which the person's own opencode.json can change. */
  effective: string | null
  models: { ref: string; name: string }[]
  /** What a combo has and skips, because it cannot call tools. */
  noTools?: { ref: string; name: string }[]
  spent: Record<string, { until: number; reason: 'quota' | 'gone' | 'failing' | 'noTools' }>
}

export type FreewayStatus = {
  enabled: boolean
  opencode: OpencodeSupport
  opencodeVersion: string | null
  state: FreewayState | null
}

/** What OpenCode runs with. */
export type FreewayChoice = {
  /** The model it starts on, before what the active combo has. */
  model: string | null
  /**
   * `strict` leaves out every model that is not in `order`. `wait` is how many seconds a model may
   * take to start.
   */
  combos: { id: string; name: string; order: string[]; strict: boolean; wait?: number }[]
  active: string
}

export const freewayStatus = (): Promise<FreewayStatus> =>
  host().invoke<FreewayStatus>('opencode_freeway_status')

export const freewayEnable = (choice: FreewayChoice): Promise<FreewayStatus> =>
  host().invoke<FreewayStatus>('opencode_freeway_enable', choice)

export const freewayDisable = (): Promise<FreewayStatus> =>
  host().invoke<FreewayStatus>('opencode_freeway_disable')

/** Saves a key in OpenCode's own store. Alethe keeps no copy. */
export const freewayConnect = (source: string, key: string): Promise<void> =>
  host().invoke<void>('opencode_freeway_connect', { source, key })

export const openInBrowser = (target: string): Promise<void> =>
  host().invoke<void>('open_in_browser', { target })

/** The same, for a link: when it cannot open, it gives the address to open by hand. */
export const openPage = (target: string): Promise<void> =>
  openInBrowser(target).catch(() => {
    const { t, ui } = host()
    ui.toast({ title: t('error.browser'), body: target })
  })
