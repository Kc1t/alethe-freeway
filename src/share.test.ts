import { expect, test } from 'vitest'

// @ts-expect-error plain JavaScript, so the robot runs without a build step
import { readIssue } from '../scripts/add-combo.mjs'
import { BUNDLED_CATALOG } from './catalog'
import { BUNDLED_COMMUNITY } from './community'
import { ptBR } from './messages/pt-BR'
import { zhCN } from './messages/zh-CN'
import { shareUrl } from './share'
import { KILO } from './test/host'

const every = BUNDLED_CATALOG.sources.flatMap(({ models }) => models).map(({ ref }) => ref)
const read = (url: string | null) => {
  const { origin, pathname, searchParams } = new URL(url!)
  expect(`${origin}${pathname}`).toBe('https://github.com/Kc1t/alethe-freeway/issues/new')
  const body = searchParams.get('body')
  return {
    title: searchParams.get('title'),
    ...readIssue({ body, user: { login: 'ana' } }, BUNDLED_CATALOG, BUNDLED_COMMUNITY),
  }
}

test('the robot reads from the issue the same combo that the person shared', () => {
  const combo = { name: 'Código "do" dia & noite', about: '100% grátis? Sim: #1', models: [KILO] }
  expect(read(shareUrl(combo, ptBR['share.intro']))).toEqual({
    title: 'Combo: Código "do" dia & noite',
    combo: { ...combo, author: 'ana' },
  })
  expect(read(shareUrl({ ...combo, about: '' }, 'Hi')).combo).not.toHaveProperty('about')
})

test('an address that Windows would not open is not offered', () => {
  const urls = every.map((_, last) => {
    const models = every.slice(0, last + 1)
    return shareUrl({ name: 'Trabalho', about: 'x'.repeat(100), models }, zhCN['share.intro'])
  })
  const offered = urls.filter((url) => url !== null)
  expect(Math.max(...offered.map(({ length }) => length))).toBeLessThanOrEqual(2081)
  // The usual size of a combo fits, even with the longest text.
  expect(offered.length).toBeGreaterThan(8)
  expect(urls.at(-1)).toBeNull()
})
