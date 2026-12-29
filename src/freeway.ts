import { BUNDLED_CATALOG, loadCatalog, orderFor, type Catalog } from './catalog'
import { host } from './host'
import { freewayDisable, freewayEnable, freewayStatus, type FreewayStatus } from './tauri'

export type Snapshot = {
  catalog: Catalog
  /** Null until the first answer from Alethe. */
  status: FreewayStatus | null
  strict: boolean
  busy: boolean
  /** Error code from the core, such as `opencode_missing`. */
  error: string | null
}

const STRICT_KEY = 'strict'

const INITIAL: Snapshot = {
  catalog: BUNDLED_CATALOG,
  status: null,
  // Private until the person says otherwise: their code only goes to models that do not train on it.
  strict: true,
  busy: false,
  error: null,
}

let snapshot = INITIAL
const listeners = new Set<() => void>()

function update(patch: Partial<Snapshot>): void {
  snapshot = { ...snapshot, ...patch }
  listeners.forEach((notify) => notify())
}

export const getSnapshot = (): Snapshot => snapshot

export function subscribe(notify: () => void): () => void {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/** Runs one change at a time; a second click while one is running is ignored. */
async function change(run: () => Promise<FreewayStatus>): Promise<void> {
  if (snapshot.busy) return
  update({ busy: true, error: null })
  try {
    update({ status: await run() })
  } catch (error) {
    update({ error: messageOf(error) })
  } finally {
    update({ busy: false })
  }
}

const enable = (model: string | null, strict: boolean): Promise<FreewayStatus> =>
  freewayEnable({ model, order: orderFor(snapshot.catalog, strict), strict })

export const turnOn = (): Promise<void> => change(() => enable(null, snapshot.strict))

export const turnOff = (): Promise<void> => change(freewayDisable)

export const chooseModel = (ref: string): Promise<void> =>
  change(() => enable(ref, snapshot.strict))

export async function setStrict(strict: boolean): Promise<void> {
  if (snapshot.busy) return
  update({ strict })
  await host().storage.set(STRICT_KEY, strict)
  const { status } = snapshot
  // The chosen model may be one private mode does not allow, so the choice starts over.
  if (status?.enabled) await change(() => enable(strict ? null : status.model, strict))
}

/** Reads what is true now. Quiet: a failed poll keeps the last answer on screen. */
export async function refresh(): Promise<void> {
  if (snapshot.busy) return
  try {
    const status = await freewayStatus()
    if (!snapshot.busy) update({ status, error: null })
  } catch (error) {
    update({ error: messageOf(error) })
  }
}

export async function start(): Promise<void> {
  const strict = await host().storage.get(STRICT_KEY, INITIAL.strict)
  update({ strict, catalog: await loadCatalog() })
  await refresh()
  const { status } = snapshot
  // Hands OpenCode the newest order. The core writes nothing when it is the same.
  if (status?.enabled) await change(() => enable(status.model, strict))
}

export function reset(): void {
  snapshot = INITIAL
}
