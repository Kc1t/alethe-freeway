const FILES = import.meta.glob<string>('./*.{svg,webp}', { eager: true, import: 'default' })

/** Marks without a color of their own. They take the color of the text, or they would vanish. */
const MONO = [
  'blockrun',
  'freellmapi',
  'github',
  'groq',
  'kilo',
  'kimi',
  'liquid',
  'ollama',
  'opencode',
  'ovhcloud',
  'prime-intellect',
  'thinking-machines',
  'zai',
]

/** Sources whose file has another name. */
const SOURCE_FILES: Record<string, string> = {
  google: 'gemini',
  'github-models': 'github',
  'ollama-cloud': 'ollama',
}

/** Who made a model, by its name: not every source puts the maker in the id. */
const MAKERS: readonly (readonly [RegExp, string])[] = [
  [/deepseek/, 'deepseek'],
  [/\/hy\d/, 'hunyuan'],
  [/muse/, 'meta'],
  [/big-pickle/, 'opencode'],
  [/mimo/, 'xiaomi'],
  [/nemotron/, 'nvidia'],
  [/glm/, 'zai'],
  [/kimi/, 'kimi'],
  [/minimax/, 'minimax'],
  [/laguna/, 'poolside'],
  [/qwen/, 'qwen'],
  [/step-\d/, 'stepfun'],
  [/inkling/, 'thinking-machines'],
  [/solar/, 'upstage'],
  [/intellect-\d/, 'prime-intellect'],
  [/lfm/, 'liquid'],
  [/gemma/, 'google'],
  [/kilo-auto/, 'kilo'],
  [/openrouter\/free/, 'openrouter'],
  [/^freellmapi\//, 'freellmapi'],
]

export type Mark = { src: string; mono: boolean }

function markOf(file: string | undefined): Mark | null {
  const src = file && (FILES[`./${file}.svg`] ?? FILES[`./${file}.webp`])
  return src ? { src, mono: MONO.includes(file) } : null
}

export const sourceMark = (id: string): Mark | null => markOf(SOURCE_FILES[id] ?? id)

export const modelMark = (ref: string): Mark | null =>
  markOf(MAKERS.find(([name]) => name.test(ref))?.[1])
