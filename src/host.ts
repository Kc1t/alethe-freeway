import type { PluginContext } from './alethe'

let current: PluginContext | null = null

export function bindHost(context: PluginContext | null): void {
  current = context
}

export function host(): PluginContext {
  if (!current) throw new Error('Freeway is not active')
  return current
}
