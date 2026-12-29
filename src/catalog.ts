import bundled from '../catalog.json'
import { host } from './host'

export type Training = 'no' | 'yes' | 'unknown'
export type Group = 'sure' | 'unsure' | 'over'
export type Reason =
  | 'noCapacity'
  | 'mayBill'
  | 'smallQuota'
  | 'smallRequests'
  | 'slow'
  | 'paidNow'
  | 'closed'
  | 'oneRequest'
  | 'ownRouter'

export type CatalogModel = { ref: string; name: string; training: Training; testedAt?: string }

export type CatalogSource = {
  id: string
  name: string
  group: Group
  /** `local` is a router that the person runs and has set up in OpenCode. */
  access: 'none' | 'key' | 'local'
  reason?: Reason
  keyUrl?: string
  docsUrl?: string
  limits?: { perMinute?: number; perHour?: number; perDay?: number }
  models: CatalogModel[]
}

export type Catalog = {
  schema: 1
  updatedAt: string
  order: string[]
  sources: CatalogSource[]
}

// The app's CSP lets a plugin reach api.github.com and no other public host.
const CATALOG_URL = 'https://api.github.com/repos/Kc1t/alethe-freeway/contents/catalog.json'
const CATALOG_TIMEOUT_MS = 8_000
const CATALOG_MAX_AGE_MS = 6 * 60 * 60 * 1000
const CACHE_KEY = 'catalog'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export function isCatalog(value: unknown): value is Catalog {
  return (
    isRecord(value) &&
    value.schema === 1 &&
    typeof value.updatedAt === 'string' &&
    Array.isArray(value.order) &&
    value.order.every((ref) => typeof ref === 'string') &&
    Array.isArray(value.sources) &&
    value.sources.length > 0 &&
    value.sources.every(
      (source) =>
        isRecord(source) &&
        typeof source.id === 'string' &&
        typeof source.name === 'string' &&
        Array.isArray(source.models) &&
        source.models.every((model) => isRecord(model) && typeof model.ref === 'string'),
    )
  )
}

export const BUNDLED_CATALOG: Catalog = bundled as Catalog

const newest = (a: Catalog, b: Catalog) =>
  Date.parse(b.updatedAt) > Date.parse(a.updatedAt) ? b : a

/** The newest list available: from GitHub, from the last visit, or the one shipped with the plugin. */
export async function loadCatalog(now = Date.now()): Promise<Catalog> {
  const cached = await host().storage.get<{ at: number; catalog: unknown } | null>(CACHE_KEY, null)
  const known = isCatalog(cached?.catalog)
    ? newest(BUNDLED_CATALOG, cached.catalog)
    : BUNDLED_CATALOG
  if (cached && now - cached.at < CATALOG_MAX_AGE_MS) return known
  try {
    const response = await fetch(CATALOG_URL, {
      headers: { Accept: 'application/vnd.github.raw+json' },
      signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS),
    })
    const fresh: unknown = response.ok ? await response.json() : null
    if (!isCatalog(fresh)) return known
    await host().storage.set(CACHE_KEY, { at: now, catalog: fresh })
    return newest(known, fresh)
  } catch {
    // Offline: the list that is already here keeps working.
    return known
  }
}

export function findModel(catalog: Catalog, ref: string): CatalogModel | undefined {
  return catalog.sources.flatMap((source) => source.models).find((model) => model.ref === ref)
}

/** Private mode allows only models known not to train on the code. */
export const isAllowed = (catalog: Catalog, ref: string, strict: boolean): boolean =>
  !strict || findModel(catalog, ref)?.training === 'no'

/** What OpenCode may use, best first. */
export const orderFor = (catalog: Catalog, strict: boolean): string[] =>
  catalog.order.filter((ref) => isAllowed(catalog, ref, strict))
