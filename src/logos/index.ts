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
  'reflection',
  'thinking-machines',
  'zai',
]

/** Sources whose file has another name. */
const SOURCE_FILES: Record<string, string> = {
  'amd-tokenlab': 'amd',
  google: 'gemini',
  'github-models': 'github',
  'ollama-cloud': 'ollama',
}

/** Who made a model, by its name in lower case: not every source puts the maker in the id. */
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
  [/beam/, 'reflection'],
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

export const modelMark = (ref: string): Mark | null => {
  const name = ref.toLowerCase()
  return markOf(MAKERS.find(([maker]) => maker.test(name))?.[1])
}
