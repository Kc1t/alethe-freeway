import { isAllowed, type CatalogModel, type CatalogSource } from '../catalog'
import { activeOf, chosenOf, modelsOf, orderOf, type Combo } from '../combos'
import type { Snapshot } from '../freeway'

export type RowState =
  /** The next task starts on it. */
  | { kind: 'current' }
  | { kind: 'ready' }
  | { kind: 'paused'; backAt: number }
  /** Private mode is on and this model may train on the code. */
  | { kind: 'blocked' }
  | { kind: 'needsKey' }
  /** It cannot call tools, so no task could run on it. */
  | { kind: 'noTools' }
  /** OpenCode has reported its models and this one is not among them. */
  | { kind: 'missing' }

export type ModelRow = CatalogModel & { sourceId: string; sourceName: string; state: RowState }

/** 0 can answer now, 1 is paused and 2 cannot answer: a combo skips it. */
const standing = ({ state: { kind } }: ModelRow): number =>
  kind === 'current' || kind === 'ready' ? 0 : kind === 'paused' ? 1 : 2

export const isReady = (row: ModelRow): boolean => standing(row) === 0

export const isUsable = (row: ModelRow): boolean => standing(row) < 2

/** What the lists show: the models that did our test, and the one in use. A search finds the rest. */
export const isShown = ({ testedAt, state }: ModelRow): boolean =>
  testedAt !== undefined || state.kind === 'current'

export type SourceState =
  | { kind: 'ready'; count: number }
  | { kind: 'paused'; backAt: number }
  | { kind: 'blocked' | 'needsKey' | 'missing' | 'notSetUp' }
  /** Nothing free to use there, or nothing that we tested: only the reason is worth reading. */
  | { kind: 'none' }

export type SourceView = CatalogSource & { rows: ModelRow[]; state: SourceState }

export type Notice =
  /** `needsNothing` when the model it would start on asks for no account and no key. */
  | { kind: 'off'; needsNothing: boolean }
  /** The person's opencode.json asks for another model. */
  | { kind: 'pinned'; ref: string }
  | { kind: 'paused'; backAt: number }
  | { kind: 'empty' }

function stateOfSource(source: CatalogSource, rows: ModelRow[], needsKey: boolean): SourceState {
  if (source.models.length === 0) return { kind: 'none' }
  if (needsKey) return { kind: 'needsKey' }
  if (rows.length === 0) return { kind: 'none' }
  const usable = rows.filter(isReady)
  if (usable.length > 0) return { kind: 'ready', count: usable.length }
  const waits = rows.flatMap(({ state }) => (state.kind === 'paused' ? [state.backAt] : []))
  if (waits.length > 0) return { kind: 'paused', backAt: Math.min(...waits) }
  if (source.access === 'local') return { kind: 'notSetUp' }
  return { kind: rows.some(({ state }) => state.kind === 'missing') ? 'missing' : 'blocked' }
}

/** Everything the panel and the window show, worked out from what is known now. */
export function viewOf(snapshot: Snapshot, now: number) {
  const { catalog, status, setup, saved } = snapshot
  const enabled = status?.enabled ?? false
  // OpenCode reports only while it runs.
  const report = enabled ? status?.state : null
  const available = new Set(report?.models.map(({ ref }) => ref))
  const talksOnly = new Set(report?.noTools?.map(({ ref }) => ref))
  const active = activeOf(setup)
  const chosen = chosenOf(catalog, setup)

  const sourceOf = (ref: string) => catalog.sources.find(({ id }) => ref.startsWith(`${id}/`))
  const needsKey = (source: CatalogSource) =>
    source.access === 'key' &&
    !(report ? source.models.some(({ ref }) => available.has(ref)) : saved.includes(source.id))
  /** Whether OpenCode has the model or, before it runs, whether it will. */
  const isListed = (ref: string): boolean => {
    if (report) return available.has(ref)
    const source = sourceOf(ref)
    return source !== undefined && (source.access === 'none' || saved.includes(source.id))
  }

  /** Every model a combo can run on, best first, the way the OpenCode side ranks them. */
  const queueOf = (combo: Combo): string[] => {
    const wanted = orderOf(catalog, combo).filter(isListed)
    return combo.order || combo.isPrivate ? wanted : [...new Set([...wanted, ...available])]
  }
  const first = chosen && isListed(chosen) ? [chosen] : []
  const refs = [...new Set([...first, ...queueOf(active)])]
  const pausedUntil = (ref: string) => report?.spent[ref]?.until ?? 0
  // The last report may be older than a click here or than the end of a pause.
  const current = enabled ? refs.find((ref) => pausedUntil(ref) <= now) : undefined

  const stateOf = (ref: string, combo: Combo): RowState => {
    if (ref === current && combo.id === active.id) return { kind: 'current' }
    const source = sourceOf(ref)
    if (source && needsKey(source)) return { kind: 'needsKey' }
    if (!isAllowed(catalog, ref, combo.isPrivate)) return { kind: 'blocked' }
    if (talksOnly.has(ref)) return { kind: 'noTools' }
    if (!isListed(ref)) return { kind: 'missing' }
    const until = pausedUntil(ref)
    return until > now ? { kind: 'paused', backAt: until } : { kind: 'ready' }
  }

  const rowOf = (ref: string, combo = active): ModelRow => {
    const source = sourceOf(ref)
    const [sourceId = ref] = ref.split('/')
    return {
      // OpenCode may have a free model that the list does not know yet.
      name: report?.models.find((model) => model.ref === ref)?.name ?? ref,
      training: 'unknown',
      ...source?.models.find((model) => model.ref === ref),
      ref,
      sourceId,
      sourceName: source?.name ?? sourceId,
      state: stateOf(ref, combo),
    }
  }

  const sources: SourceView[] = catalog.sources.map((source) => {
    const rows = source.models.map(({ ref }) => rowOf(ref)).filter(isShown)
    return { ...source, rows, state: stateOfSource(source, rows, needsKey(source)) }
  })

  const rank = (ref: string) => {
    const place = catalog.order.indexOf(ref)
    return place === -1 ? catalog.order.length : place
  }
  const known = catalog.sources.flatMap(({ models }) => models.map(({ ref }) => ref))
  const every = [...available, ...known].sort((a, b) => rank(a) - rank(b))

  /** Nothing while OpenCode runs on the combo: the list below has the model in use. */
  const notice = (): Notice | null => {
    if (!status) return null
    const [best] = refs
    if (!best) return { kind: 'empty' }
    if (!enabled) return { kind: 'off', needsNothing: sourceOf(best)?.access === 'none' }
    if (!current) return { kind: 'paused', backAt: Math.min(...refs.map(pausedUntil)) }
    // Both come from the same report, so a click made after it does not look like a pinned model.
    if (report?.current && report.effective && report.effective !== report.current) {
      return { kind: 'pinned', ref: report.effective }
    }
    return null
  }

  return {
    enabled,
    /** The combo in use, which also takes over from a model picked by hand. */
    active,
    /** The model picked by hand, when it is one the active combo lets through. */
    chosen: chosen ? rowOf(chosen) : null,
    notice: notice(),
    sources,
    nameOf: (ref: string) => rowOf(ref).name,
    rowsOf: (combo: Combo) => modelsOf(catalog, combo).map((ref) => rowOf(ref, combo)),
    /** The model a combo starts on now. */
    startOf: (combo: Combo): ModelRow | null => {
      const queue = queueOf(combo)
      const ref = queue.find((candidate) => pausedUntil(candidate) <= now) ?? queue[0]
      return ref ? rowOf(ref, combo) : null
    },
    /** Every model there is, best first, with those that the combo would skip at the end. */
    modelsFor: (combo: Combo): ModelRow[] =>
      [...new Set([...(combo.id === active.id ? refs : queueOf(combo)), ...every])]
        .map((ref) => rowOf(ref, combo))
        .sort((a, b) => standing(a) - standing(b)),
  }
}

export type SourceRows = { id: string; name: string; rows: ModelRow[] }

/** The same models under their sources, which come in the order of the best model of each. */
export function bySource(rows: readonly ModelRow[]): SourceRows[] {
  const groups = new Map<string, SourceRows>()
  for (const row of rows) {
    const { sourceId: id, sourceName: name } = row
    const group = groups.get(id) ?? { id, name, rows: [] }
    group.rows.push(row)
    groups.set(id, group)
  }
  return [...groups.values()]
}

/** Models whose name, maker or source has every word of the search. Without one, those to show. */
export function search(rows: readonly ModelRow[], term: string): ModelRow[] {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return rows.filter(isShown)
  return rows.filter(({ ref, name, sourceName }) => {
    const text = `${ref} ${name} ${sourceName}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}
