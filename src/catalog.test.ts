import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { BUNDLED_CATALOG, findModel, isCatalog, loadCatalog, orderFor } from './catalog'
import { modelsOf, RECOMMENDED } from './combos'
import { bindHost } from './host'
import { en } from './messages/en'
import { createHostMock } from './test/host'

const newer = { ...BUNDLED_CATALOG, updatedAt: '2030-01-01T00:00:00Z' }
const answer = (body: unknown, ok = true) =>
  vi.fn().mockResolvedValue({ ok, json: async () => body })

let host: ReturnType<typeof createHostMock>

beforeEach(() => {
  host = createHostMock()
  bindHost(host.context)
})

afterEach(() => vi.unstubAllGlobals())

test('the list shipped with the plugin is valid and only orders models it describes', () => {
  expect(isCatalog(BUNDLED_CATALOG)).toBe(true)
  for (const ref of BUNDLED_CATALOG.order)
    expect(findModel(BUNDLED_CATALOG, ref), ref).toBeDefined()
  for (const { reason } of BUNDLED_CATALOG.sources) {
    if (reason) expect(en).toHaveProperty([`reason.${reason}`])
  }
})

test('the recommended combo only has models that we tested', () => {
  for (const ref of modelsOf(BUNDLED_CATALOG, RECOMMENDED))
    expect(findModel(BUNDLED_CATALOG, ref)?.testedAt, ref).toBeDefined()
})

test('Alethe accepts every model of the list and the length of its order', () => {
  const refs = BUNDLED_CATALOG.sources.flatMap((source) => source.models).map(({ ref }) => ref)
  // The limits of `is_model_reference` and `MAX_ORDER` in Alethe's opencode_freeway.rs.
  for (const ref of refs) {
    expect(ref).toMatch(/^[\w.:~@-]+\/[\w.:/~@-]+$/)
    expect(ref.length).toBeLessThanOrEqual(160)
  }
  expect(BUNDLED_CATALOG.order.length).toBeLessThanOrEqual(40)
})

test('private mode keeps only models known not to train', () => {
  const allowed = orderFor(BUNDLED_CATALOG, true)
  expect(allowed.length).toBeGreaterThan(1)
  for (const ref of allowed) expect(findModel(BUNDLED_CATALOG, ref)?.training).toBe('no')
})

test('uses the newest list and asks GitHub again only after it gets old', async () => {
  const fetch = answer(newer)
  vi.stubGlobal('fetch', fetch)
  const now = Date.now()

  expect((await loadCatalog(now)).updatedAt).toBe(newer.updatedAt)
  expect((await loadCatalog(now + 60_000)).updatedAt).toBe(newer.updatedAt)
  expect(fetch).toHaveBeenCalledTimes(1)

  await loadCatalog(now + 7 * 60 * 60 * 1000)
  expect(fetch).toHaveBeenCalledTimes(2)
})

test.each([
  ['a broken answer', answer({ schema: 2 })],
  ['an error page', answer(null, false)],
  ['no network', vi.fn().mockRejectedValue(new Error('offline'))],
])('keeps the shipped list on %s', async (_case, fetch) => {
  vi.stubGlobal('fetch', fetch)
  expect(await loadCatalog()).toEqual(BUNDLED_CATALOG)
})
