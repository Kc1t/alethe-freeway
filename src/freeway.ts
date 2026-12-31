import {
  BUNDLED_CATALOG,
  isAllowed,
  loadCatalog,
  type Catalog,
  type CatalogModel,
  type CatalogSource,
} from './catalog'
import {
  changeCombo,
  choiceOf,
  FIRST_SETUP,
  modelsOf,
  RECOMMENDED,
  type Combo,
  type Setup,
} from './combos'
import { BUNDLED_COMMUNITY, loadCommunity, type Community } from './community'
import { host } from './host'
import {
  freewayConnect,
  freewayDisable,
  freewayEnable,
  freewayStatus,
  type FreewayStatus,
} from './tauri'

/** What the window shows. */
export type Page =
  | { kind: 'combo'; id: string }
  /** `combo` is the one that waits for the key of this source. */
  | { kind: 'source'; id: string; combo?: string }
  | { kind: 'models' | 'newCombo' }

export type Snapshot = {
  catalog: Catalog
  /** The combos that people shared. */
  community: Community
  /** Null until the first answer from Alethe. */
  status: FreewayStatus | null
  /** What OpenCode runs with while Freeway is on, and what it will start with while it is off. */
  setup: Setup
  /** Sources whose key was saved here. OpenCode says which ones it has only after it runs. */
  saved: readonly string[]
  page: Page
  busy: boolean
  /** Why the last change failed: a code from the core, such as `opencode_missing`. */
  error: string | null
  /** The source whose key that change was about, so the reason shows next to its field. */
  errorSource: string | null
  /** Why the last read failed. The next one that works clears it. */
  readError: string | null
}

export const DETAILS_ID = 'freeway.details'

const SETUP_KEY = 'setup'
const SAVED_KEY = 'saved'
/** OpenCode takes about two seconds to list the models of a new key. */
const LISTED_TRIES = 12
const LISTED_STEP_MS = 1_000
/** Edits come in a row, such as an arrow key held down, and OpenCode reloads after each write. */
const EDIT_PAUSE_MS = 300

const INITIAL: Snapshot = {
  catalog: BUNDLED_CATALOG,
  community: BUNDLED_COMMUNITY,
  status: null,
  setup: FIRST_SETUP,
  saved: [],
  page: { kind: 'combo', id: RECOMMENDED.id },
  busy: false,
  error: null,
  errorSource: null,
  readError: null,
}

let snapshot = INITIAL
/** The setup that OpenCode and the storage have. The one on screen can be newer for a moment. */
let kept = INITIAL.setup
let editTimer: ReturnType<typeof setTimeout> | undefined
let writing = Promise.resolve()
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

export const showPage = (page: Page): void => update({ page })

export function openDetails(page: Page): void {
  showPage(page)
  host().ui.openModal(DETAILS_ID)
}

/** Opens the window on a combo, or on the one in use when there is no such combo. */
export function editCombo(id?: string): void {
  const { combos, active } = snapshot.setup
  openDetails({ kind: 'combo', id: combos.find((combo) => combo.id === id)?.id ?? active })
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const known = (status: FreewayStatus): Partial<Snapshot> => ({ status, readError: null })

const handOver = (setup: Setup): Promise<FreewayStatus> =>
  freewayEnable(choiceOf(snapshot.catalog, setup, host().t('combo.recommended')))

async function keep(setup: Setup): Promise<void> {
  await host().storage.set(SETUP_KEY, setup)
  kept = setup
}

/** Writes the edits on screen, and takes them back when it cannot. */
async function write(): Promise<void> {
  const { setup, status } = snapshot
  if (setup === kept) return
  try {
    if (status?.enabled) update(known(await handOver(setup)))
    await keep(setup)
  } catch (error) {
    update({ setup: kept, error: messageOf(error), errorSource: null })
  }
}

function flush(): Promise<void> {
  clearTimeout(editTimer)
  writing = writing.then(write)
  return writing
}

/** Shows a change to the combos at once and writes it when the edits stop. */
export function edit(patch: (setup: Setup) => Setup): void {
  if (snapshot.busy) return
  changes += 1
  update({ setup: patch(snapshot.setup), error: null })
  clearTimeout(editTimer)
  editTimer = setTimeout(() => void flush(), EDIT_PAUSE_MS)
}

/**
 * Runs one change at a time and says whether it worked; a second click while one is running is
 * ignored.
 */
async function change(
  run: () => Promise<FreewayStatus>,
  errorSource: string | null = null,
): Promise<boolean> {
  if (snapshot.busy) return false
  changes += 1
  update({ busy: true, error: null })
  try {
    await flush()
    update(known(await run()))
    return true
  } catch (error) {
    update({ error: messageOf(error), errorSource })
    return false
  } finally {
    update({ busy: false })
  }
}

async function enable(setup: Setup): Promise<FreewayStatus> {
  const status = await handOver(setup)
  await keep(setup)
  update({ setup })
  return status
}

export const turnOn = (): Promise<boolean> => change(() => enable(snapshot.setup))

export const turnOff = (): Promise<boolean> => change(freewayDisable)

/** Changes what is used. While Freeway is off it only becomes what it will start with. */
async function adopt(setup: Setup): Promise<FreewayStatus> {
  if (snapshot.status?.enabled) return enable(setup)
  await keep(setup)
  update({ setup })
  return snapshot.status ?? freewayStatus()
}

const apply = (patch: (setup: Setup) => Setup): Promise<boolean> =>
  change(() => adopt(patch(snapshot.setup)))

type Choice = { model: string } | { combo: string }

const choose =
  (choice: Choice) =>
  (setup: Setup): Setup =>
    'model' in choice
      ? { ...setup, model: choice.model }
      : { ...setup, active: choice.combo, model: null }

/** Picks a model or a combo, which leaves Freeway on or off as it is. */
export const pick = (choice: Choice): Promise<boolean> => apply(choose(choice))

/** Picks a model or a combo and turns Freeway on. */
export const use = (choice: Choice): Promise<boolean> =>
  change(() => enable(choose(choice)(snapshot.setup)))

export const setPrivate = (id: string, isPrivate: boolean): Promise<boolean> =>
  apply((setup) => changeCombo(setup, id, { isPrivate }))

/**
 * The model that a combo has from a source and its private mode leaves out, when it has no other one
 * from there: the key of that source is of no use to the combo until private mode goes off.
 */
export function leftOut(
  catalog: Catalog,
  source: CatalogSource,
  combo: Combo,
): CatalogModel | undefined {
  const refs = modelsOf(catalog, combo)
  const own = source.models.filter(({ ref }) => refs.includes(ref))
  return own.some(({ ref }) => isAllowed(catalog, ref, combo.isPrivate)) ? undefined : own[0]
}

/**
 * Waits until OpenCode reports a model of the source, which proves that it took the key. With no
 * report at all OpenCode is not running, and it reads the key when it does.
 */
async function untilListed(source: string, status: FreewayStatus): Promise<FreewayStatus> {
  let latest = status
  for (let tries = 0; tries < LISTED_TRIES; tries += 1) {
    if (latest.state?.models.some(({ ref }) => ref.startsWith(`${source}/`))) return latest
    await pause(LISTED_STEP_MS)
    latest = await freewayStatus()
  }
  if (!latest.state) return latest
  // OpenCode takes the list of OpenRouter from the account, whose privacy settings may leave the
  // free models out.
  throw new Error(source === 'openrouter' ? 'freeway_key_filtered' : 'freeway_key_waiting')
}

async function rememberKey(source: string): Promise<void> {
  if (snapshot.saved.includes(source)) return
  update({ saved: [...snapshot.saved, source] })
  await host().storage.set(SAVED_KEY, snapshot.saved)
}

/** Saves a key, and the combo can go on to the models of its source. What is in use stays in use. */
export async function connect(source: CatalogSource, key: string, combo: Combo): Promise<boolean> {
  if (snapshot.busy) return false
  let hasKey = false
  const done = await change(async () => {
    await freewayConnect(source.id, key)
    hasKey = true
    const { catalog, setup } = snapshot
    const isPrivate = combo.isPrivate && !leftOut(catalog, source, combo)
    const status = await adopt(changeCombo(setup, combo.id, { isPrivate }))
    update(known(status))
    return status.enabled ? untilListed(source.id, status) : status
  }, source.id)
  // OpenCode has the key even when what came after it failed.
  if (hasKey) await rememberKey(source.id)
  return done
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

/** For whoever is about to look at what people shared. */
export async function refreshCommunity(): Promise<void> {
  update({ community: await loadCommunity() })
}

export async function start(): Promise<void> {
  const { storage } = host()
  kept = await storage.get(SETUP_KEY, INITIAL.setup)
  update({ setup: kept, saved: await storage.get(SAVED_KEY, INITIAL.saved) })
  await refresh()
  // Last, because the network can take seconds and the panel may already be open.
  update({ catalog: await loadCatalog() })
  // Hands OpenCode the newest order. The core writes nothing when it is the same.
  if (snapshot.status?.enabled) await turnOn()
}

export function reset(): void {
  clearTimeout(editTimer)
  changes += 1
  snapshot = INITIAL
  kept = INITIAL.setup
}
