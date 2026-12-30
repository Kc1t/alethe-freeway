import { afterEach, expect, test, vi } from 'vitest'

// @ts-expect-error plain JavaScript, so the robot runs without a build step
import { mergeCatalog, readLists, READERS } from './update-catalog.mjs'

const NOW = new Date('2027-01-02T03:04:05Z')
const catalog = {
  schema: 1,
  updatedAt: '2026-12-29T00:00:00Z',
  order: ['kilo/old:free', 'kilo/kept:free'],
  sources: [
    {
      id: 'kilo',
      name: 'Kilo',
      models: [
        { ref: 'kilo/old:free', name: 'Old', training: 'yes' },
        { ref: 'kilo/kept:free', name: 'Name we chose', training: 'no', testedAt: '2026-12-29' },
      ],
    },
    { id: 'nvidia', name: 'NVIDIA', models: [{ ref: 'nvidia/x', name: 'X', training: 'yes' }] },
  ],
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Answers each address with what `bodyFor` returns; a function runs, so it can fail. */
function serve(bodyFor: (url: string) => unknown) {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string) => {
    const body = bodyFor(url)
    return { ok: body !== undefined, status: 503, json: async () => JSON.parse(String(body)) }
  })
}

const kiloList = (...ids: unknown[]) =>
  JSON.stringify({
    data: ids.map((id) => ({ id, name: `${id}`, isFree: true, supported_parameters: ['tools'] })),
  })

test('drops what is gone, adds what is new and keeps what people wrote', () => {
  const live = {
    kilo: [
      { id: 'kept:free', name: 'k' },
      { id: 'new:free', name: 'Maker: New (free)' },
    ],
  }
  const next = mergeCatalog(catalog, live, NOW)
  expect(next.sources[0].models).toEqual([
    { ref: 'kilo/kept:free', name: 'Name we chose', training: 'no', testedAt: '2026-12-29' },
    { ref: 'kilo/new:free', name: 'New', training: 'unknown' },
  ])
  expect(next.order).toEqual(['kilo/kept:free'])
  expect(next.updatedAt).toBe(NOW.toISOString())
})

test('a model that starts training on prompts leaves private mode', () => {
  const live = {
    kilo: [
      { id: 'old:free', name: 'o' },
      { id: 'kept:free', name: 'k', training: 'yes' },
    ],
  }
  expect(mergeCatalog(catalog, live, NOW).sources[0].models[1].training).toBe('yes')
})

test('a list that failed changes nothing, not even the date', () => {
  expect(mergeCatalog(catalog, { kilo: [], nvidia: [] }, NOW)).toBe(catalog)
})

test('a list that lost more than half of its models at once is not trusted', () => {
  const models = Array.from({ length: 5 }, (_, i) => ({
    ref: `kilo/${i}`,
    name: `${i}`,
    training: 'yes',
  }))
  const large = { ...catalog, order: [], sources: [{ id: 'kilo', name: 'Kilo', models }] }
  const live = (count: number) => ({
    kilo: models.slice(0, count).map(({ name }) => ({ id: name, name })),
  })
  expect(mergeCatalog(large, live(2), NOW)).toBe(large)
  expect(mergeCatalog(large, live(3), NOW).sources[0].models).toHaveLength(3)
})

test('reads only free models that call tools', () => {
  const data = [
    {
      id: 'a:free',
      name: 'A',
      isFree: true,
      supported_parameters: ['tools'],
      mayTrainOnYourPrompts: true,
    },
    { id: 'b:free', name: 'B', isFree: true, supported_parameters: [] },
    { id: 'c', name: 'C', isFree: false, supported_parameters: ['tools'] },
  ]
  expect(READERS.kilo.read({ data })).toEqual([{ id: 'a:free', name: 'A', training: 'yes' }])
})

test('says how much each model reads and whether it sees images', async () => {
  const modelsDev = {
    kilo: {
      models: {
        'kept:free': { limit: { context: 200_000 }, modalities: { input: ['text', 'image'] } },
        'new:free': { limit: { context: 1 }, modalities: { input: ['text', 'image'] } },
      },
    },
  }
  const [kept] = JSON.parse(kiloList('kept:free')).data
  const [fresh] = JSON.parse(kiloList('new:free')).data
  // Its own list knows better than models.dev.
  const known = {
    ...fresh,
    context_length: 1_000_000,
    architecture: { input_modalities: ['text'] },
  }
  const body = JSON.stringify({ data: [kept, known] })
  serve((url) => (url === READERS.kilo.url ? body : JSON.stringify(modelsDev)))
  const { models } = mergeCatalog(catalog, await readLists(), NOW).sources[0]
  expect(models[0]).toMatchObject({ ref: 'kilo/kept:free', context: 200_000, images: true })
  expect(models[1]).toMatchObject({ ref: 'kilo/new:free', context: 1_000_000, images: false })
})

test('a model keeps what was known about it when models.dev is out', () => {
  const [source, ...rest] = catalog.sources
  const models = source.models.map((model) => ({ ...model, context: 9, images: true }))
  const live = { kilo: [{ id: 'old:free' }, { id: 'kept:free' }] }
  const before = { ...catalog, sources: [{ ...source, models }, ...rest] }
  expect(mergeCatalog(before, live, NOW)).toBe(before)
})

test('new models do not make up for lost ones: when every id changes, the list is not trusted', () => {
  const live = { kilo: ['v2/old:free', 'v2/kept:free'].map((id) => ({ id, name: id })) }
  expect(mergeCatalog(catalog, live, NOW)).toBe(catalog)
})

test('a router that lists one model twice adds it once, and training on one of them counts', () => {
  const live = {
    kilo: [
      { id: 'old:free', name: 'o' },
      { id: 'kept:free', name: 'k' },
      { id: 'new:free', name: 'New', training: 'yes' },
      { id: 'new:free', name: 'New', training: 'no' },
    ],
  }
  const { models } = mergeCatalog(catalog, live, NOW).sources[0]
  expect(models.slice(2)).toEqual([{ ref: 'kilo/new:free', name: 'New', training: 'yes' }])
})

test.each([
  ['is down', undefined],
  ['answers with a page', '<!doctype html><p>Maintenance</p>'],
  ['has no models', '{"data":[]}'],
  ['changed its format', '{"models":[{"slug":"a"}]}'],
  ['lost its ids', kiloList(undefined, undefined)],
])('a source that %s changes nothing', async (_case, body) => {
  serve((url) => (url === READERS.kilo.url ? body : undefined))
  expect(mergeCatalog(catalog, await readLists(), NOW)).toBe(catalog)
})

test('without models.dev the sources that do not need it are still read', async () => {
  serve((url) => (url === READERS.kilo.url ? kiloList('kept:free', 'new:free') : undefined))
  const lists = await readLists()
  expect(lists.kilo).toHaveLength(2)
  expect(lists.nvidia).toEqual([])
})

test('a model without a price is not free', () => {
  const modelsDev = { requesty: { models: { a: { name: 'A', tool_call: true } } } }
  const read = (price: unknown) =>
    READERS.requesty.read(
      { data: [{ id: 'maker/a', input_price: price, output_price: price }] },
      modelsDev,
    )
  expect(read(0)).toHaveLength(1)
  expect(read(null)).toEqual([])
})

test('a source that Alethe has to know first loses models by itself, but gains none', () => {
  const dahl = {
    id: 'dahl',
    name: 'Dahl',
    models: [
      { ref: 'dahl/kept', name: 'Kept', training: 'unknown', context: 9 },
      { ref: 'dahl/gone', name: 'Gone', training: 'unknown', context: 9 },
    ],
  }
  const before = { ...catalog, order: [], sources: [dahl] }
  const live = { dahl: READERS.dahl.read({ data: [{ id: 'kept' }, { id: 'new' }] }) }
  expect(mergeCatalog(before, live, NOW).sources[0].models).toEqual([dahl.models[0]])
})

test('a source without a public list gives what models.dev has at price zero', async () => {
  const model = (id: string, input: number | undefined, tool_call = true) => ({
    [id]: { id, name: id.toUpperCase(), tool_call, cost: { input, output: input } },
  })
  const models = {
    ...model('free', 0),
    ...model('paid', 1),
    ...model('unpriced', undefined),
    ...model('talks', 0, false),
  }
  serve((url) => (url.includes('models.dev') ? JSON.stringify({ zai: { models } }) : undefined))
  expect((await readLists()).zai).toEqual([{ id: 'free', name: 'FREE', training: 'no' }])
})

test('AMD gives what can run an agent: neither decision models nor tiny ones', () => {
  const ids = ['Qwen4-35B-A3B', 'MiniCPM5-2B', 'Clef']
  const known = { name: 'Known', tool_call: true }
  const modelsDev = {
    'amd-tokenlab': { models: { 'Qwen4-35B-A3B': known, 'MiniCPM5-2B': known } },
  }
  const list = { models: ids.map((id) => ({ id })) }
  expect(READERS['amd-tokenlab'].read(list, modelsDev)).toEqual([
    { id: 'Qwen4-35B-A3B', name: 'Known' },
  ])
})
