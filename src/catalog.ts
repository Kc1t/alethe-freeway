import bundled from '../catalog.json'
import { isRecord, loadPublished } from './published'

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
  | 'oneTime'
  | 'allocate'
  | 'research'
  | 'beta'

export type CatalogModel = {
  ref: string
  name: string
  training: Training
  testedAt?: string
  /** How many tokens it reads at once. */
  context?: number
  /** Whether it sees images. */
  images?: boolean
}

export type CatalogSource = {
  id: string
  name: string
  group: Group
  /** `local` is a router that the person runs and has set up in OpenCode. */
  access: 'none' | 'key' | 'local'
  reason?: Reason
  keyUrl?: string
  docsUrl?: string
  /** In requests. The one per week is an estimate: its source counts tokens. */
  limits?: { perMinute?: number; perHour?: number; perDay?: number; perWeek?: number }
  models: CatalogModel[]
}

export type Catalog = {
  schema: 1
  updatedAt: string
  order: string[]
  sources: CatalogSource[]
}

const MAX_AGE_MS = 6 * 60 * 60 * 1000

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

export const loadCatalog = (now = Date.now()): Promise<Catalog> =>
  loadPublished(
    { file: 'catalog.json', bundled: BUNDLED_CATALOG, isValid: isCatalog, maxAgeMs: MAX_AGE_MS },
    now,
  )

/** Whether a source works and asks for nothing but a free key. */
export const takesKey = <T extends CatalogSource>(source: T): source is T & { keyUrl: string } =>
  source.group === 'sure' && source.access === 'key' && source.keyUrl !== undefined

export function findModel(catalog: Catalog, ref: string): CatalogModel | undefined {
  return catalog.sources.flatMap((source) => source.models).find((model) => model.ref === ref)
}

/** Private mode allows only models known not to train on the code. */
export const isAllowed = (catalog: Catalog, ref: string, strict: boolean): boolean =>
  !strict || findModel(catalog, ref)?.training === 'no'

/** What OpenCode may use, best first. */
export const orderFor = (catalog: Catalog, strict: boolean): string[] =>
  catalog.order.filter((ref) => isAllowed(catalog, ref, strict))
