import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { BUNDLED_CATALOG, findModel } from './catalog'
import {
  BUNDLED_COMMUNITY,
  isCommunity,
  isShared,
  loadCommunity,
  offersOf,
  type Community,
} from './community'
import { bindHost } from './host'
import { createHostMock, DEEPSEEK, HY4 } from './test/host'

const HOUR = 60 * 60 * 1000
const shared = (...combos: (typeof BUNDLED_COMMUNITY.combos)[number][]) => ({
  ...BUNDLED_COMMUNITY,
  combos,
})
const newer = {
  ...shared({ name: 'Work', author: 'ana', models: [HY4] }),
  updatedAt: '2030-01-01T00:00:00Z',
}

beforeEach(() => bindHost(createHostMock().context))
afterEach(() => vi.unstubAllGlobals())

test('Alethe takes every combo in combos.json, and ours are in every language', async () => {
  const { default: list } = await vi.importActual<{ default: Community }>('../combos.json')
  expect(isCommunity(list)).toBe(true)

  const locales = ['en', 'pt-BR', 'zh-CN']
  for (const locale of locales) {
    const offers = offersOf(list, BUNDLED_CATALOG, locale)
    expect(new Set(offers.map(({ key }) => key)).size).toBe(offers.length)
    // The limits of `is_combo` in Alethe's opencode_freeway.rs.
    for (const { name } of offers) expect(name).toMatch(/^\P{C}{1,60}$/u)
  }
  for (const { name, about, models } of list.combos.filter(({ author }) => !author)) {
    expect(Object.keys(name)).toEqual(locales)
    expect(Object.keys(about ?? {})).toEqual(locales)
    // Whoever shares a combo picks what they like. Ours only have what we tested.
    for (const ref of models) expect(findModel(BUNDLED_CATALOG, ref)?.testedAt, ref).toBeDefined()
  }
})

test('a combo loses the models that are gone, and goes away with the last one', () => {
  const community = shared(
    { name: { en: 'Fast', 'pt-BR': 'Rápido' }, models: ['gone/x', HY4] },
    { name: 'Gone', author: 'ana', models: ['gone/x'] },
    { name: 'Feito à mão', about: 'Tudo', author: 'ana', models: [DEEPSEEK] },
  )
  const offers = offersOf(community, BUNDLED_CATALOG, 'pt-BR')
  expect(offers).toEqual([
    { key: '/Fast', name: 'Rápido', about: '', author: undefined, order: [HY4] },
    {
      key: 'ana/Feito à mão',
      name: 'Feito à mão',
      about: 'Tudo',
      author: 'ana',
      order: [DEEPSEEK],
    },
  ])
  expect(offersOf(community, BUNDLED_CATALOG, 'zh-CN')[0]?.name).toBe('Fast')
})

test('knows a combo by its models and their order', () => {
  const community = shared({ name: 'Two', models: [HY4, DEEPSEEK] })
  expect(isShared(community, [HY4, DEEPSEEK])).toBe(true)
  expect(isShared(community, [DEEPSEEK, HY4])).toBe(false)
})

test('asks GitHub for new ones at most once an hour, and keeps the last ones', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => newer })
  vi.stubGlobal('fetch', fetch)
  const now = Date.now()

  expect(await loadCommunity(now)).toEqual(newer)
  expect(await loadCommunity(now + HOUR / 2)).toEqual(newer)
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    'https://api.github.com/repos/Kc1t/alethe-freeway/contents/combos.json',
    expect.anything(),
  )

  fetch.mockRejectedValue(new Error('offline'))
  expect(await loadCommunity(now + 2 * HOUR)).toEqual(newer)
  expect(fetch).toHaveBeenCalledTimes(2)
})

test.each([
  ['another format', { ...newer, schema: 2 }],
  ['a combo with no models', { ...newer, combos: [{ name: 'x' }] }],
  ['a name that is not text', { ...newer, combos: [{ name: 7, models: [] }] }],
  ['a name with no English', { ...newer, combos: [{ name: { pt: 'x' }, models: [] }] }],
  ['a description that is not text', { ...newer, combos: [{ name: 'x', about: 7, models: [] }] }],
  ['an author that is not text', { ...newer, combos: [{ name: 'x', author: {}, models: [] }] }],
])('keeps the ones it has on %s', async (_case, answer) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => answer }))
  expect(await loadCommunity()).toBe(BUNDLED_COMMUNITY)
})
