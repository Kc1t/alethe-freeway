import { expect, test } from 'vitest'

// @ts-expect-error plain JavaScript, so the robot runs without a build step
import { mergeCatalog, READERS } from './update-catalog.mjs'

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
