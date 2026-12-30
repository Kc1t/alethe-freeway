import bundled from '../combos.json'
import { findModel, type Catalog } from './catalog'
import { isRecord, loadPublished } from './published'

/** In the language of its author. Ours come in every language of Alethe. */
type Text = string | Readonly<Record<string, string>>

/** A combo that somebody shared, as `combos.json` keeps it. */
export type SharedCombo = {
  name: Text
  /** What it is good for. */
  about?: Text
  /** Who shared it, by their name on GitHub. Ours have none. */
  author?: string
  /** Best first. */
  models: readonly string[]
}

export type Community = { schema: 1; updatedAt: string; combos: readonly SharedCombo[] }

const MAX_AGE_MS = 60 * 60 * 1000

const isText = (value: unknown): value is Text =>
  typeof value === 'string' ||
  (isRecord(value) &&
    typeof value.en === 'string' &&
    Object.values(value).every((text) => typeof text === 'string'))

export function isCommunity(value: unknown): value is Community {
  return (
    isRecord(value) &&
    value.schema === 1 &&
    typeof value.updatedAt === 'string' &&
    Array.isArray(value.combos) &&
    value.combos.every(
      (combo) =>
        isRecord(combo) &&
        isText(combo.name) &&
        (combo.about === undefined || isText(combo.about)) &&
        (combo.author === undefined || typeof combo.author === 'string') &&
        Array.isArray(combo.models) &&
        combo.models.every((ref) => typeof ref === 'string'),
    )
  )
}

export const BUNDLED_COMMUNITY: Community = bundled as Community

export const loadCommunity = (now = Date.now()): Promise<Community> =>
  loadPublished(
    {
      file: 'combos.json',
      bundled: BUNDLED_COMMUNITY,
      isValid: isCommunity,
      maxAgeMs: MAX_AGE_MS,
    },
    now,
  )

const inLocale = (text: Text, locale: string): string =>
  typeof text === 'string' ? text : (text[locale] ?? text.en ?? '')

/** A shared combo ready to be shown and copied. */
export type Offer = {
  key: string
  name: string
  about: string
  author: string | undefined
  order: readonly string[]
}

/** What the community offers, without the models that are gone and the combos left with none. */
export const offersOf = ({ combos }: Community, catalog: Catalog, locale: string): Offer[] =>
  combos
    .map(({ name, about = '', author, models }) => ({
      key: `${author ?? ''}/${inLocale(name, 'en')}`,
      name: inLocale(name, locale),
      about: inLocale(about, locale),
      author,
      order: models.filter((ref) => findModel(catalog, ref)),
    }))
    .filter(({ order }) => order.length > 0)

export const isShared = ({ combos }: Community, refs: readonly string[]): boolean =>
  combos.some(({ models }) => models.join() === refs.join())
