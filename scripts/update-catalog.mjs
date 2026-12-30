// Brings catalog.json in line with what each source serves today. Runs daily on GitHub Actions and
// needs no key: every list below is public. People still decide groups, order and training notes.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const CATALOG = resolve(import.meta.dirname, '../catalog.json')
const TIMEOUT_MS = 20_000
const MODELS_DEV_URL = 'https://models.dev/api.json'
const FREE_SUFFIX = /[:/-]free$/
/** What Alethe accepts in a model name. */
const MODEL_ID = /^[\w.:/~@-]+$/
/** Free on OpenCode without "free" in the name. */
const ZEN_FREE_WITHOUT_SUFFIX = ['big-pickle']
/** Under ten billion parameters, which is too little to run a coding agent. */
const TINY = /-\dB$/i
/**
 * Alethe's `alethe-freeway.js` names the models of these: OpenCode does not know the first two, and
 * Requesty has companies that charge for the same models. So the robot drops a model of theirs that
 * is gone, and people add a new one in both places.
 */
const DEFINED_BY_ALETHE = ['dahl', 'freeinference', 'requesty']

/** A price that is not given is not a price of zero, though `Number(null)` says so. */
const isZero = (value) => value !== null && value !== '' && Number(value) === 0
const takesTools = (model) => model.supported_parameters?.includes('tools') === true
/** Kilo and OpenRouter describe a model the same way. */
const gatewayFacts = (model) => ({
  context: model.context_length,
  images: model.architecture?.input_modalities?.includes('image'),
})

/** For a source without a public list of its own: what models.dev has at price zero. */
const freeOnModelsDev = (source, training) => ({
  read: (_list, modelsDev) =>
    Object.values(modelsDev[source].models)
      .filter(({ cost, tool_call }) => tool_call && isZero(cost?.input) && isZero(cost?.output))
      .map(({ id, name }) => ({ id, name, training })),
})

/** One reader per source: its public answer as `{ id, name, training?, context?, images? }`. */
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
        .map((model) => ({
          id: model.id,
          name: model.name,
          training: model.mayTrainOnYourPrompts === false ? 'no' : 'yes',
          ...gatewayFacts(model),
        })),
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/models',
    read: ({ data }) =>
      data
        .filter((model) => model.id.endsWith(':free') && takesTools(model))
        .map((model) => ({ id: model.id, name: model.name, ...gatewayFacts(model) })),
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
  'amd-tokenlab': {
    // It has decision models too, and does not say which ones call tools.
    url: 'https://notebooks.amd.com/tokenlab/api/public/models',
    read: ({ models }, modelsDev) =>
      models.flatMap(({ id }) => {
        const known = modelsDev['amd-tokenlab'].models[id]
        return known?.tool_call && !TINY.test(id) ? [{ id, name: known.name }] : []
      }),
  },
  dahl: {
    url: 'https://inference.dahl.global/v1/models',
    read: ({ data }) => data.map(({ id }) => ({ id })),
  },
  freeinference: {
    url: 'https://freeinference.org/v1/models',
    read: ({ data }) =>
      data
        .filter((model) => model.supported_features?.includes('tools'))
        .map((model) => ({
          id: model.id,
          context: model.context_length,
          images: model.input_modalities?.includes('image'),
        })),
  },
  zai: freeOnModelsDev('zai', 'no'),
}

const cleanName = (name) =>
  name
    .replace(/^[^:]+:\s+/, '')
    .replace(/\s*\(?\bfree\b\)?$/i, '')
    .trim()

/** How much a model reads at once and whether it sees images. The source's own list comes first. */
function withFacts(model, known) {
  const context = model.context ?? known?.limit?.context
  const images = model.images ?? known?.modalities?.input?.includes('image')
  return { ...model, ...(context && { context }), ...(images !== undefined && { images }) }
}

/** The models of a source that are still on its list. */
const stillLive = (source, live) => {
  const refs = new Set(live.map((model) => `${source.id}/${model.id}`))
  return source.models.filter(({ ref }) => refs.has(ref))
}

/** Keeps what people wrote about a model, adds the new ones and drops the ones that are gone. */
export function mergeModels(source, live) {
  const known = new Set(source.models.map(({ ref }) => ref))
  const added = new Map()
  const facts = new Map()
  for (const model of live) {
    const ref = `${source.id}/${model.id}`
    const { context, images } = model
    facts.set(ref, { ...(context && { context }), ...(images !== undefined && { images }) })
    if (known.has(ref) || DEFINED_BY_ALETHE.includes(source.id)) continue
    const name = cleanName(String(model.name ?? model.id))
    // Keyed by ref: a router may list one model once for each company that runs it.
    added.set(ref, { ref, name, training: model.training ?? 'unknown' })
  }
  // A source that starts training on what it receives must leave private mode the same day.
  const worse = new Set(
    live.filter((model) => model.training === 'yes').map((model) => `${source.id}/${model.id}`),
  )
  return [...stillLive(source, live), ...added.values()].map((model) => ({
    ...model,
    ...facts.get(model.ref),
    ...(worse.has(model.ref) && { training: 'yes' }),
  }))
}

/**
 * A list that failed, or lost more than half of its models at once, is not trusted. New models do
 * not make up for lost ones: when every id changes, the format changed.
 */
export const isSuspicious = (source, live) =>
  live.length === 0 || stillLive(source, live).length * 2 < source.models.length

/** Applies every list that can be trusted. The other sources stay as they were. */
export function mergeCatalog(catalog, liveBySource, now) {
  const sources = catalog.sources.map((source) => {
    const live = liveBySource[source.id]
    if (!live || isSuspicious(source, live)) return source
    return { ...source, models: mergeModels(source, live) }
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

/** Reads every list. One that fails, or has no usable model, comes back empty. */
export async function readLists() {
  // The readers that need it fail by themselves without it, and the others go on.
  const modelsDev = await fetchJson(MODELS_DEV_URL).catch((error) => {
    console.warn(`models.dev: ${error.message}`)
  })
  const lists = Object.entries(READERS).map(async ([id, { url, read }]) => {
    try {
      const live = read(url && (await fetchJson(url)), modelsDev)
      const known = modelsDev?.[id]?.models
      return [
        id,
        live
          .filter((model) => typeof model.id === 'string' && MODEL_ID.test(model.id))
          .map((model) => withFacts(model, known?.[model.id])),
      ]
    } catch (error) {
      console.warn(`${id}: ${error.message}`)
      return [id, []]
    }
  })
  return Object.fromEntries(await Promise.all(lists))
}

async function main() {
  const catalog = JSON.parse(readFileSync(CATALOG, 'utf8'))
  const lists = await readLists()
  const next = mergeCatalog(catalog, lists, new Date())
  for (const source of catalog.sources) {
    const live = lists[source.id]
    if (!live) continue
    console.log(`${source.id}: ${live.length} free models`)
    if (!isSuspicious(source, live)) continue
    console.error(`${source.id}: had ${source.models.length} models, kept as it was. Check it.`)
    // The run turns red so someone looks; the other sources are still saved.
    process.exitCode = 1
  }
  if (next === catalog) return console.log('nothing changed')
  writeFileSync(CATALOG, `${JSON.stringify(next, null, 2)}\n`)
  console.log('catalog.json updated')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
