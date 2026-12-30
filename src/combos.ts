import { isAllowed, orderFor, type Catalog } from './catalog'
import type { FreewayChoice } from './tauri'

/** Models to go through in order. OpenCode lists each combo as a model of its own. */
export type Combo = {
  id: string
  /** Empty for the recommended one, whose name follows the language of the app. */
  name: string
  /** What it goes through, best first. Null follows the list that we keep up to date. */
  order: readonly string[] | null
  /** Private mode: only models known not to train on the code. */
  isPrivate: boolean
  /** How many seconds a model may take to start. Without it OpenCode goes by the source. */
  wait?: number | undefined
}

/** What the person set up: their combos, and what OpenCode uses. */
export type Setup = {
  combos: readonly Combo[]
  /** The id of the combo in use. */
  active: string
  /** A model picked by hand. It goes first, and the active combo takes over when its quota ends. */
  model: string | null
}

// Private until the person says otherwise: their code only goes to models that do not train on it.
export const RECOMMENDED: Combo = { id: 'recommended', name: '', order: null, isPrivate: true }

export const FIRST_SETUP: Setup = { combos: [RECOMMENDED], active: RECOMMENDED.id, model: null }

/** The limits of Alethe's `opencode_freeway.rs`. */
export const MAX_NAME = 60
const MAX_ID = 40
/** Room for the number that tells two alike apart. */
const SUFFIX = 3

export const activeOf = ({ combos, active }: Setup): Combo =>
  combos.find(({ id }) => id === active) ?? RECOMMENDED

/** The model picked by hand, unless the private mode of the active combo rules it out. */
export function chosenOf(catalog: Catalog, setup: Setup): string | null {
  const { model } = setup
  return model !== null && isAllowed(catalog, model, activeOf(setup).isPrivate) ? model : null
}

/** The recommended combo is the top of our list: the easiest models to start with, key or not. */
const EASIEST = 8

/** The models of a combo, best first, with those that it has to skip for now. */
export const modelsOf = (catalog: Catalog, { order }: Combo): readonly string[] =>
  order ?? catalog.order.slice(0, EASIEST)

/** What a combo may use, best first. */
export const orderOf = (catalog: Catalog, { order, isPrivate }: Combo): string[] =>
  order ? order.filter((ref) => isAllowed(catalog, ref, isPrivate)) : orderFor(catalog, isPrivate)

/** What OpenCode gets. A combo with nothing to use stays out of its list. */
export function choiceOf(catalog: Catalog, setup: Setup, recommended: string): FreewayChoice {
  const combos = setup.combos
    .map((combo) => ({
      id: combo.id,
      name: combo.name || recommended,
      order: orderOf(catalog, combo),
      // One made by hand is an exact list, private or not.
      strict: combo.isPrivate || combo.order !== null,
      ...(combo.wait && { wait: combo.wait }),
    }))
    .filter(({ order, strict }) => order.length > 0 || !strict)
  const { id, isPrivate } = activeOf(setup)
  // OpenCode would use an order of its own, which this combo may not allow.
  if (!combos.some((combo) => combo.id === id)) {
    throw new Error(isPrivate ? 'freeway_none_private' : 'freeway_empty_combo')
  }
  return { model: chosenOf(catalog, setup), combos, active: id }
}

export const changeCombo = (setup: Setup, id: string, patch: Partial<Combo>): Setup => ({
  ...setup,
  combos: setup.combos.map((combo) => (combo.id === id ? { ...combo, ...patch } : combo)),
})

/** The first of "x", "x 2", "x 3" and so on that is not taken. */
function free(base: string, separator: string, taken: readonly string[]): string {
  let next = base
  for (let count = 2; taken.includes(next); count += 1) next = `${base}${separator}${count}`
  return next
}

/** "Código do dia" → "codigo-do-dia", for `opencode --model freeway/codigo-do-dia`. */
const slug = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_ID - SUFFIX)
    .replace(/^-|-$/g, '') || 'combo'

/** A new combo, with a name and an id that no other one has. */
export function newCombo({ combos }: Setup, fields: Omit<Combo, 'id'>): Combo {
  const name = free(
    fields.name.trim().slice(0, MAX_NAME - SUFFIX),
    ' ',
    combos.map((combo) => combo.name),
  )
  const id = free(
    slug(name),
    '-',
    combos.map((combo) => combo.id),
  )
  return { ...fields, id, name }
}

export const addCombo = (setup: Setup, combo: Combo): Setup => ({
  ...setup,
  combos: [...setup.combos, combo],
})

/** The recommended combo takes the place of the active one when that is deleted. */
export const deleteCombo = (setup: Setup, id: string): Setup => ({
  ...setup,
  combos: setup.combos.filter((combo) => combo.id !== id),
  active: setup.active === id ? RECOMMENDED.id : setup.active,
})

export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
