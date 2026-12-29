import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { zipSync } from 'fflate'

/**
 * A fixed timestamp keeps the archive, and so its checksum, identical across rebuilds. A zip stores
 * local time, so the date is local too: in UTC the checksum would change with the time zone.
 */
export function pack(files) {
  const mtime = new Date(2020, 0, 1)
  const entries = Object.entries(files).map(([name, content]) => [name, [content, { mtime }]])
  return zipSync(Object.fromEntries(entries), { level: 9 })
}

function main() {
  const root = resolve(import.meta.dirname, '..')
  const dist = join(root, 'dist')
  const { version } = JSON.parse(readFileSync(join(dist, 'plugin.json'), 'utf8'))
  const names = readdirSync(dist).sort()
  const archive = pack(
    Object.fromEntries(names.map((name) => [name, readFileSync(join(dist, name))])),
  )
  const target = join(root, `alethe-freeway-${version}.zip`)
  writeFileSync(target, archive)
  console.log(`${target}\nsha256 ${createHash('sha256').update(archive).digest('hex')}`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
