import { expect, test } from 'vitest'

import { BUNDLED_CATALOG } from './catalog'
import { addCombo, choiceOf, FIRST_SETUP, moved, newCombo, type Setup } from './combos'
import { DEEPSEEK, HY4, OPEN, PICKLE, WORK } from './test/host'

const named = (names: string[]): Setup =>
  names.reduce(
    (setup, name) => addCombo(setup, newCombo(setup, { name, order: [], isPrivate: false })),
    OPEN,
  )
const choice = (setup: Setup) => choiceOf(BUNDLED_CATALOG, setup, 'Recommended')

test('a combo gets an id that OpenCode takes on the command line, unlike any other', () => {
  const names = ['Código do dia!', 'código do dia', '工作', '夜间', 'recommended', 'x'.repeat(80)]
  const [, ...combos] = named(names).combos
  expect(combos.map(({ id }) => id)).toEqual([
    'codigo-do-dia',
    'codigo-do-dia-2',
    'combo',
    'combo-2',
    'recommended-2',
    'x'.repeat(37),
  ])
  // The rules of `is_combo` in Alethe's opencode_freeway.rs.
  for (const { id, name } of combos) {
    expect(id).toMatch(/^[a-z0-9-]{1,40}$/)
    expect(name.length).toBeLessThanOrEqual(60)
  }
})

test('two combos never share a name', () => {
  const [, ...combos] = named(['Work', 'Work', 'Work']).combos
  expect(combos.map(({ name }) => name)).toEqual(['Work', 'Work 2', 'Work 3'])
})

test('OpenCode gets only the combos it can run, each with what its private mode allows', () => {
  const setup = {
    ...OPEN,
    combos: [
      ...OPEN.combos,
      { ...WORK, order: [PICKLE, HY4] },
      { ...WORK, id: 'open', isPrivate: false, order: [PICKLE, HY4] },
      { ...WORK, id: 'nothing-left', order: [PICKLE] },
      { ...WORK, id: 'empty', order: [] },
    ],
  }
  const { combos } = choice(setup)
  expect(combos.map(({ id, strict }) => [id, strict])).toEqual([
    ['recommended', false],
    ['work', true],
    ['open', true],
  ])
  expect(combos[1]?.order).toEqual([HY4])
  expect(combos[2]?.order).toEqual([PICKLE, HY4])
})

test('a combo in use with nothing to run is an error, not a silent change of model', () => {
  const withOrder = (order: string[], isPrivate: boolean): Setup => ({
    combos: [...FIRST_SETUP.combos, { ...WORK, order, isPrivate }],
    active: WORK.id,
    model: null,
  })
  expect(() => choice(withOrder([PICKLE], true))).toThrow('freeway_none_private')
  expect(() => choice(withOrder([], false))).toThrow('freeway_empty_combo')
})

test('moves an item up and down without touching the original', () => {
  const list = [DEEPSEEK, HY4, PICKLE]
  expect(moved(list, 0, 2)).toEqual([HY4, PICKLE, DEEPSEEK])
  expect(moved(list, 2, 1)).toEqual([DEEPSEEK, PICKLE, HY4])
  expect(list).toEqual([DEEPSEEK, HY4, PICKLE])
})
