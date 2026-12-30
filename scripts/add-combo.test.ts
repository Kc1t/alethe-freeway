import { expect, test } from 'vitest'

// @ts-expect-error plain JavaScript, so the robot runs without a build step
import { addCombo, readIssue } from './add-combo.mjs'

const catalog = {
  sources: [
    {
      id: 'opencode',
      models: [
        { ref: 'opencode/a', name: 'A' },
        { ref: 'opencode/b', name: 'B' },
      ],
    },
  ],
}
const ours = { name: { en: 'Ours' }, models: ['opencode/b', 'opencode/a'] }
const list = { schema: 1, updatedAt: '2026-12-30T00:00:00Z', combos: [ours] }
const NOW = new Date('2027-01-02T03:04:05Z')

const issue = (combo: unknown, login = 'ana') => ({
  user: { login },
  body: `Confirm on the green button.\r\n\r\n\`\`\`json\r\n${JSON.stringify(combo, null, 1)}\r\n\`\`\`\r\n`,
})
const read = (combo: unknown, login?: string) => readIssue(issue(combo, login), catalog, list)

test('takes the combo of an issue and signs it with who opened it', () => {
  const asked = { name: ' Work\u200b  days\n', about: 'For work', models: ['opencode/a'] }
  expect(read({ ...asked, author: 'somebody else', extra: true })).toEqual({
    combo: { name: 'Work days', about: 'For work', author: 'ana', models: ['opencode/a'] },
  })
  expect(read({ name: 'Twice', models: ['opencode/a', 'opencode/a'] }).combo).toEqual({
    name: 'Twice',
    author: 'ana',
    models: ['opencode/a'],
  })
})

test.each([
  ['no body', { user: { login: 'ana' }, body: null }, /could not read/],
  ['no combo', { user: { login: 'ana' }, body: 'Hello' }, /could not read/],
  ['broken JSON', { user: { login: 'ana' }, body: '```json\n{"name":\n```' }, /could not read/],
  ['nothing in it', issue(null), /could not read/],
  ['models that are not a list', issue({ name: 'x', models: 'opencode/a' }), /could not read/],
  ['no name', issue({ name: ' \u200b ', models: ['opencode/a'] }), /needs a name/],
  ['a name that is not text', issue({ name: {}, models: ['opencode/a'] }), /needs a name/],
  ['a long name', issue({ name: 'x'.repeat(61), models: ['opencode/a'] }), /name can have/],
  [
    'a long description',
    issue({ name: 'x', about: 'x'.repeat(101), models: ['opencode/a'] }),
    /description can have/,
  ],
  ['no models', issue({ name: 'x', models: [] }), /from 1 to 40 models/],
  [
    'too many models',
    issue({ name: 'x', models: Array.from({ length: 41 }, (_, i) => `opencode/${i}`) }),
    /from 1 to 40 models/,
  ],
  [
    'models that are not free',
    issue({ name: 'x', models: ['opencode/a', 'anthropic/paid', 7] }),
    /not in catalog.json/,
  ],
  ['a combo that is there', issue({ name: 'x', models: ours.models }), /already has a combo/],
])('says why it cannot take %s', (_case, asked, problem) => {
  expect(readIssue(asked, catalog, list)).toEqual({ problem: expect.stringMatching(problem) })
})

test('the newest goes first, and sharing it again changes it instead of repeating it', () => {
  const work = { name: 'Work', author: 'Ana', models: ['opencode/a'] }
  const first = addCombo(list, work, NOW)
  expect(first).toEqual({ schema: 1, updatedAt: NOW.toISOString(), combos: [work, ours] })

  const same = { name: 'Work', models: ['opencode/a', 'opencode/b'] }
  const { combo: changed } = readIssue(issue(same), catalog, first)
  expect(addCombo(first, changed, NOW).combos).toEqual([changed, ours])

  const { combo: renamed } = readIssue(issue({ ...work, name: 'Office' }), catalog, first)
  expect(addCombo(first, renamed, NOW).combos).toEqual([renamed, ours])

  // The same name from somebody else is another combo.
  const other = { name: 'Work', author: 'bia', models: ['opencode/b'] }
  expect(addCombo(first, other, NOW).combos).toEqual([other, work, ours])
})
