const NEW_ISSUE = 'https://github.com/Kc1t/alethe-freeway/issues/new'
/** Windows opens no address longer than this. */
const MAX_URL = 2081

export const MAX_ABOUT = 100

type Shared = { name: string; about: string; models: readonly string[] }

/**
 * The page of GitHub that sends a combo, already filled in: `scripts/add-combo.mjs` reads it there.
 * Null when it is too long to be opened.
 */
export function shareUrl({ name, about, models }: Shared, intro: string): string | null {
  const combo = JSON.stringify({ name, ...(about && { about }), models }, null, 1)
  const fields = { title: `Combo: ${name}`, body: `${intro}\n\n\`\`\`json\n${combo}\n\`\`\`` }
  const url = `${NEW_ISSUE}?${new URLSearchParams(fields).toString()}`
  return url.length <= MAX_URL ? url : null
}
