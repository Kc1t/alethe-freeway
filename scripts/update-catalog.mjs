// Brings catalog.json in line with what each source serves today. Runs daily on GitHub Actions and
// needs no key: every list below is public. People still decide groups, order and training notes.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const CATALOG = resolve(import.meta.dirname, '../catalog.json')
const TIMEOUT_MS = 20_000
const MODELS_DEV_URL = 'https://models.dev/api.json'
const FREE_SUFFIX = /[:/-]free$/
/** Free on OpenCode without "free" in the name. */
const ZEN_FREE_WITHOUT_SUFFIX = ['big-pickle']

const isZero = (value) => Number(value) === 0
const takesTools = (model) => model.supported_parameters?.includes('tools') === true

/** One reader per source: turns its public answer into `{ id, name, training? }`. */
export const READERS = {
  opencode: {
    url: 'https://opencode.ai/zen/v1/models',
    read: ({ data }) =>
      data
        .filter((model) => FREE_SUFFIX.test(model.id) || ZEN_FREE_WITHOUT_SUFFIX.includes(model.id))
        .filter((model) => model.type === 'chat' && model.capabilities?.tools?.supported)
        .map(({ id, name }) => ({ id, name })),
  },
  kilo: {
    url: 'https://api.kilo.ai/api/gateway/models',
    read: ({ data }) =>
      data
        .filter((model) => model.isFree && takesTools(model))
        .map(({ id, name, mayTrainOnYourPrompts }) => ({
          id,
          name,
          training: mayTrainOnYourPrompts === false ? 'no' : 'yes',
        })),
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/models',
    read: ({ data }) =>
      data
        .filter((model) => model.id.endsWith(':free') && takesTools(model))
        .map(({ id, name }) => ({ id, name })),
  },
  orcarouter: {
    url: 'https://api.orcarouter.ai/api/free-package/public',
    read: ({ data }) =>
      data.models.map((model) => ({ id: model.free_alias, name: model.free_alias })),
  },
  nvidia: {
    // This list has ids only, so models.dev says which ones write text and call tools.
    url: 'https://integrate.api.nvidia.com/v1/models',
    read: ({ data }, modelsDev) =>
      data.flatMap(({ id }) => {
        const known = modelsDev.nvidia.models[id]
        const fits = known?.tool_call && known.modalities?.output?.includes('text')
        return fits ? [{ id, name: known.name, training: 'yes' }] : []
      }),
  },
  requesty: {
    url: 'https://router.requesty.ai/v1/models',
    // OpenCode knows these by the name models.dev uses, without the maker in front.
    read: ({ data }, modelsDev) =>
      data
        .filter((model) => isZero(model.input_price) && isZero(model.output_price))
        .map((model) => ({
          id: model.id.split('/').at(-1),
          training: model.data_used_for_training === false ? 'no' : 'yes',
        }))
        .filter(({ id }) => modelsDev.requesty.models[id]?.tool_call)
        .map((model) => ({ ...model, name: modelsDev.requesty.models[model.id].name })),
  },
}

const cleanName = (name) =>
  name
    .replace(/^[^:]+:\s+/, '')
    .replace(/\s*\(?\bfree\b\)?$/i, '')
    .trim()

/** Keeps what people wrote about a model, adds the new ones and drops the ones that are gone. */
export function mergeModels(sourceId, current, live) {
  const known = new Map(current.map((model) => [model.ref, model]))
  const kept = current.filter(({ ref }) => live.some((model) => `${sourceId}/${model.id}` === ref))
  const added = live
    .filter((model) => !known.has(`${sourceId}/${model.id}`))
    .map((model) => ({
      ref: `${sourceId}/${model.id}`,
      name: cleanName(model.name),
      training: model.training ?? 'unknown',
    }))
  // A source that starts training on what it receives must leave private mode the same day.
  const worse = new Set(
    live.filter((model) => model.training === 'yes').map((model) => `${sourceId}/${model.id}`),
  )
  return [...kept, ...added].map((model) =>
    worse.has(model.ref) ? { ...model, training: 'yes' } : model,
  )
}

/** A list that failed, or lost more than half of its models at once, is not trusted. */
export const isSuspicious = (current, live) => live.length === 0 || live.length * 2 < current.length

/** Applies every list that can be trusted. The other sources stay as they were. */
export function mergeCatalog(catalog, liveBySource, now) {
  const sources = catalog.sources.map((source) => {
    const live = liveBySource[source.id]
    if (!live || isSuspicious(source.models, live)) return source
    return { ...source, models: mergeModels(source.id, source.models, live) }
  })
  const refs = new Set(sources.flatMap((source) => source.models.map((model) => model.ref)))
  const next = { ...catalog, order: catalog.order.filter((ref) => refs.has(ref)), sources }
  const changed = JSON.stringify(next) !== JSON.stringify(catalog)
  return changed ? { ...next, updatedAt: now.toISOString() } : catalog
}

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

async function main() {
  const catalog = JSON.parse(readFileSync(CATALOG, 'utf8'))
  const modelsDev = await fetchJson(MODELS_DEV_URL)
  const lists = await Promise.all(
    Object.entries(READERS).map(async ([id, { url, read }]) => {
      try {
        return [id, read(await fetchJson(url), modelsDev)]
      } catch (error) {
        console.warn(`${id}: kept as it was (${error.message})`)
        return [id, []]
      }
    }),
  )
  const next = mergeCatalog(catalog, Object.fromEntries(lists), new Date())
  for (const [id, live] of lists) {
    const { models } = catalog.sources.find((source) => source.id === id)
    console.log(`${id}: ${live.length} free models`)
    if (!isSuspicious(models, live)) continue
    console.error(`${id}: had ${models.length} models, kept as it was. Check the source.`)
    // The run turns red so someone looks; the other sources are still saved.
    process.exitCode = 1
  }
  if (next === catalog) return console.log('nothing changed')
  writeFileSync(CATALOG, `${JSON.stringify(next, null, 2)}\n`)
  console.log('catalog.json updated')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
