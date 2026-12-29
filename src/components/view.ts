import {
  findModel,
  orderFor,
  type Catalog,
  type CatalogModel,
  type CatalogSource,
} from '../catalog'
import type { FreewayStatus } from '../tauri'

const RECENT_SWITCH_MS = 24 * 60 * 60 * 1000

export type ModelRow = CatalogModel & {
  current: boolean
  /** Private mode is on and this model may train on the code. */
  blocked: boolean
  /** OpenCode has reported its models and this one is not among them. */
  missing: boolean
  backAt: number | null
}

export type SourceView = CatalogSource & {
  rows: ModelRow[]
  /** Needs a key the person has not connected in OpenCode yet. */
  needsKey: boolean
}

export function sourceView(
  source: CatalogSource,
  status: FreewayStatus | null,
  current: string | null,
  strict: boolean,
  now: number,
): SourceView {
  const state = status?.enabled ? status.state : null
  const available = new Set(state?.models.map((model) => model.ref))
  const rows = source.models.map((model) => {
    const until = state?.spent[model.ref]?.until ?? 0
    const blocked = strict && model.training !== 'no'
    return {
      ...model,
      current: current === model.ref,
      blocked,
      // Private mode does not even turn some sources on, so nothing is missing there.
      missing: !blocked && state !== null && !available.has(model.ref),
      backAt: until > now ? until : null,
    }
  })
  return {
    ...source,
    rows,
    needsKey: source.access === 'key' && !rows.some((row) => available.has(row.ref)),
  }
}

/** Every model a task may run on, best first, the way the OpenCode side ranks them. */
function candidates(status: FreewayStatus, catalog: Catalog): string[] {
  const available = status.state?.models.map((model) => model.ref) ?? []
  const chosen = status.model ? [status.model] : []
  const wanted = [...chosen, ...orderFor(catalog, status.strict)]
  const first = wanted.filter((ref) => available.includes(ref))
  return status.strict ? first : [...first, ...available]
}

const pausedUntil = (status: FreewayStatus, ref: string): number =>
  status.state?.spent[ref]?.until ?? 0

/**
 * The model the next task starts on. OpenCode reports it only while it runs, so its last report may
 * be older than a click in this panel or than the end of a pause.
 */
export function currentModel(
  status: FreewayStatus | null,
  catalog: Catalog,
  now: number,
): string | null {
  if (!status?.enabled) return null
  return candidates(status, catalog).find((ref) => pausedUntil(status, ref) <= now) ?? null
}

export type Headline =
  | { kind: 'off' }
  | { kind: 'starting' }
  | { kind: 'using'; model: string }
  | { kind: 'pinned'; model: string }
  | { kind: 'none'; backAt: number }
  | { kind: 'empty' }

/** The one sentence under the switch. */
export function headline(
  status: FreewayStatus | null,
  catalog: Catalog,
  current: string | null,
): Headline {
  if (!status?.enabled) return { kind: 'off' }
  const { state } = status
  if (!state) return { kind: 'starting' }
  if (!current) {
    const waits = candidates(status, catalog).map((ref) => pausedUntil(status, ref))
    return waits.length > 0 ? { kind: 'none', backAt: Math.min(...waits) } : { kind: 'empty' }
  }
  // Both come from the same report, so a click made after it does not look like a pinned model.
  if (state.current && state.effective && state.effective !== state.current) {
    return { kind: 'pinned', model: state.effective }
  }
  return { kind: 'using', model: current }
}

export function recentSwitch(status: FreewayStatus | null, now: number) {
  const last = status?.enabled ? status.state?.lastSwitch : null
  return last && now - last.at < RECENT_SWITCH_MS ? last : null
}

export function modelName(catalog: Catalog, status: FreewayStatus | null, ref: string): string {
  return (
    findModel(catalog, ref)?.name ??
    status?.state?.models.find((model) => model.ref === ref)?.name ??
    ref
  )
}
