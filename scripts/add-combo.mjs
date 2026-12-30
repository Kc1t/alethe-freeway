// Puts a combo that somebody shared in combos.json. "Share" in Freeway opens an issue with it, and
// GitHub Actions runs this. Anyone can open an issue, so its text is only data here, and nothing
// goes in before a maintainer gives the issue the label below.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = resolve(import.meta.dirname, '..')
const COMBOS = resolve(ROOT, 'combos.json')
const APPROVED = 'approved'
const PUSH_TRIES = 5

/** The limits of Freeway itself. */
const MAX_NAME = 60
const MAX_ABOUT = 100
const MAX_MODELS = 40

/** One line, without the characters that nobody sees. */
const clean = (text) =>
  typeof text === 'string' ? text.replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim() : ''

const nameOf = (catalog, ref) =>
  catalog.sources.flatMap(({ models }) => models).find((model) => model.ref === ref)?.name

function readJson(body) {
  try {
    return JSON.parse(/```json\s*\n([\s\S]*?)```/.exec(body ?? '')?.[1] ?? '')
  } catch {
    return null
  }
}

/** The combo that an issue asks for, or the `problem` that keeps it out. */
export function readIssue({ body, user }, catalog, list) {
  const asked = readJson(body)
  if (!Array.isArray(asked?.models)) return { problem: 'I could not read a combo in this issue.' }
  const name = clean(asked.name)
  const about = clean(asked.about)
  const models = [...new Set(asked.models)]
  if (!name) return { problem: 'The combo needs a name.' }
  if (name.length > MAX_NAME) return { problem: `The name can have up to ${MAX_NAME} characters.` }
  if (about.length > MAX_ABOUT) {
    return { problem: `The description can have up to ${MAX_ABOUT} characters.` }
  }
  if (models.length === 0 || models.length > MAX_MODELS) {
    return { problem: `A combo has from 1 to ${MAX_MODELS} models.` }
  }
  if (!models.every((ref) => nameOf(catalog, ref))) {
    return { problem: 'This combo has a model that is not in catalog.json.' }
  }
  const combo = { name, ...(about && { about }), author: user.login, models }
  const same = list.combos.find((other) => other.models.join() === models.join())
  // Its author can still change the name or the description.
  if (same && !isFrom(same, combo)) {
    return { problem: 'The list already has a combo with these models in this order.' }
  }
  return { combo }
}

const isFrom = (combo, { author }) => combo.author?.toLowerCase() === author.toLowerCase()

/** The newest goes first. Sharing one again under the same name changes it. */
export function addCombo(list, combo, now) {
  const others = list.combos.filter(
    (other) =>
      !isFrom(other, combo) ||
      (other.name !== combo.name && other.models.join() !== combo.models.join()),
  )
  return { ...list, updatedAt: now.toISOString(), combos: [combo, ...others] }
}

const readFile = (path) => JSON.parse(readFileSync(path, 'utf8'))

// No shell: what somebody wrote in an issue never becomes part of a command.
const run = (command, ...args) => execFileSync(command, args, { cwd: ROOT, stdio: 'inherit' })

/** Something else may push at the same time, so each try starts from what is there now. */
function publish(combo, message) {
  run('git', 'config', 'user.name', 'github-actions[bot]')
  run('git', 'config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com')
  for (let tries = 1; ; tries += 1) {
    run('git', 'fetch', 'origin', 'main')
    run('git', 'reset', '--hard', 'FETCH_HEAD')
    const next = addCombo(readFile(COMBOS), combo, new Date())
    writeFileSync(COMBOS, `${JSON.stringify(next, null, 2)}\n`)
    run('git', 'commit', '-m', message, 'combos.json')
    try {
      return run('git', 'push', 'origin', 'HEAD:main')
    } catch (error) {
      if (tries === PUSH_TRIES) throw error
    }
  }
}

function main() {
  const { action, issue } = readFile(process.env.GITHUB_EVENT_PATH)
  const catalog = readFile(resolve(ROOT, 'catalog.json'))
  const { combo, problem } = readIssue(issue, catalog, readFile(COMBOS))

  const number = String(issue.number)
  // One comment that changes, however many times the issue is edited.
  const say = (text) =>
    run('gh', 'issue', 'comment', number, '--edit-last', '--create-if-none', '--body', text)

  if (problem) {
    if (action === 'labeled') run('gh', 'issue', 'edit', number, '--remove-label', APPROVED)
    return say(`${problem} Edit the issue and I will check it again.`)
  }
  if (action !== 'labeled') {
    run('gh', 'label', 'create', APPROVED, '--force', '--color', '0e8a16')
    const names = combo.models.map((ref) => `1. ${nameOf(catalog, ref)} (\`${ref}\`)`)
    return say(
      `Thank you! It goes into the list once a maintainer adds the \`${APPROVED}\` label.\n\n${names.join('\n')}`,
    )
  }
  publish(combo, `feat(combos): add the combo of #${number}`)
  run('gh', 'issue', 'close', number, '--comment', 'Added. It shows up in Freeway within an hour.')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
