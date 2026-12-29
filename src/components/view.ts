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
      current: state?.current === model.ref,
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

export type Headline =
  | { kind: 'off' }
  | { kind: 'starting' }
  | { kind: 'using'; model: string }
  | { kind: 'pinned'; model: string }
  | { kind: 'none'; backAt: number | null }

/** The one sentence under the switch. */
export function headline(
  status: FreewayStatus | null,
  catalog: Catalog,
  strict: boolean,
  now: number,
): Headline {
  if (!status?.enabled) return { kind: 'off' }
  const { state } = status
  if (!state) return { kind: 'starting' }
  if (!state.current) {
    const allowed = orderFor(catalog, strict)
    const waits = Object.entries(state.spent)
      .filter(([ref, entry]) => allowed.includes(ref) && entry.until > now)
      .map(([, entry]) => entry.until)
    return { kind: 'none', backAt: waits.length > 0 ? Math.min(...waits) : null }
  }
  if (state.effective && state.effective !== state.current) {
    return { kind: 'pinned', model: state.effective }
  }
  return { kind: 'using', model: state.current }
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
