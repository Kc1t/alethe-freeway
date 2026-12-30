import { host } from './host'

// The app's CSP lets a plugin reach api.github.com and no other public host.
const CONTENTS_URL = 'https://api.github.com/repos/Kc1t/alethe-freeway/contents'
const TIMEOUT_MS = 8_000

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

type Dated = { updatedAt: string }

type Published<T> = {
  /** Its name in this repository, which is also where the last copy is kept. */
  file: string
  /** The copy that came with the plugin. */
  bundled: T
  isValid: (value: unknown) => value is T
  /** How long a copy is good for before asking GitHub again. */
  maxAgeMs: number
}

const newest = <T extends Dated>(a: T, b: T): T =>
  Date.parse(b.updatedAt) > Date.parse(a.updatedAt) ? b : a

/** The newest copy available: from GitHub, from the last visit, or the one shipped with the plugin. */
export async function loadPublished<T extends Dated>(
  { file, bundled, isValid, maxAgeMs }: Published<T>,
  now: number,
): Promise<T> {
  const { storage } = host()
  const kept = await storage.get<{ at: number; content: unknown } | null>(file, null)
  const known = isValid(kept?.content) ? newest(bundled, kept.content) : bundled
  if (kept && now - kept.at < maxAgeMs) return known
  try {
    const response = await fetch(`${CONTENTS_URL}/${file}`, {
      headers: { Accept: 'application/vnd.github.raw+json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const fresh: unknown = response.ok ? await response.json() : null
    if (!isValid(fresh)) return known
    await storage.set(file, { at: now, content: fresh })
    return newest(known, fresh)
  } catch {
    // Offline: the copy that is already here keeps working.
    return known
  }
}
