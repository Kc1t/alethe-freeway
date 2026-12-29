import { BUNDLED_CATALOG, isAllowed, loadCatalog, orderFor, type Catalog } from './catalog'
import { host } from './host'
import { freewayDisable, freewayEnable, freewayStatus, type FreewayStatus } from './tauri'

export type Snapshot = {
  catalog: Catalog
  /** Null until the first answer from Alethe. */
  status: FreewayStatus | null
  /** While Freeway is on, what OpenCode really runs with; while it is off, what it will start with. */
  strict: boolean
  busy: boolean
  /** Why the last change failed: a code from the core, such as `opencode_missing`. */
  error: string | null
  /** Why the last read failed. The next one that works clears it. */
  readError: string | null
}

const STRICT_KEY = 'strict'

const INITIAL: Snapshot = {
  catalog: BUNDLED_CATALOG,
  status: null,
  // Private until the person says otherwise: their code only goes to models that do not train on it.
  strict: true,
  busy: false,
  error: null,
  readError: null,
}

let snapshot = INITIAL
/** Counts changes, so a read that began before one cannot undo it on screen. */
let changes = 0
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

const known = (status: FreewayStatus): Partial<Snapshot> => ({
  status,
  readError: null,
  ...(status.enabled && { strict: status.strict }),
})

/** Runs one change at a time; a second click while one is running is ignored. */
async function change(run: () => Promise<FreewayStatus>): Promise<void> {
  if (snapshot.busy) return
  changes += 1
  update({ busy: true, error: null })
  try {
    update(known(await run()))
  } catch (error) {
    update({ error: messageOf(error) })
  } finally {
    update({ busy: false })
  }
}

async function enable(model: string | null, strict: boolean): Promise<FreewayStatus> {
  const { catalog } = snapshot
  const order = orderFor(catalog, strict)
  // Without an order OpenCode uses one of its own, which private mode may not allow.
  if (strict && order.length === 0) throw new Error('freeway_none_private')
  // The first choice skips private mode on the OpenCode side, so it is checked here.
  const allowed = model !== null && isAllowed(catalog, model, strict)
  return freewayEnable({ model: allowed ? model : null, order, strict })
}

export const turnOn = (): Promise<void> => change(() => enable(null, snapshot.strict))

export const turnOff = (): Promise<void> => change(freewayDisable)

export const chooseModel = (ref: string): Promise<void> =>
  change(() => enable(ref, snapshot.strict))

export async function setStrict(strict: boolean): Promise<void> {
  if (snapshot.busy) return
  const { status } = snapshot
  if (status?.enabled) await change(() => enable(status.model, strict))
  else update({ strict })
  // After a failed change OpenCode still runs the other way, and so does the switch.
  if (snapshot.strict === strict) await host().storage.set(STRICT_KEY, strict)
}

/**
 * Reads what is true now. A failed read keeps the last answer on screen. `returned` is for someone
 * coming back to the window, who may have fixed what stopped the last change.
 */
export async function refresh(returned = false): Promise<void> {
  if (snapshot.busy) return
  const before = changes
  const seen = await freewayStatus().then(known, (error) => ({ readError: messageOf(error) }))
  if (before === changes) update(returned ? { ...seen, error: null } : seen)
}

export async function start(): Promise<void> {
  const strict = await host().storage.get(STRICT_KEY, INITIAL.strict)
  if (!snapshot.status?.enabled) update({ strict })
  await refresh()
  // Last, because the network can take seconds and the panel may already be open.
  update({ catalog: await loadCatalog() })
  const { status } = snapshot
  // Hands OpenCode the newest order. The core writes nothing when it is the same.
  if (status?.enabled) await change(() => enable(status.model, status.strict))
}

export function reset(): void {
  changes += 1
  snapshot = INITIAL
}
