import type { ComponentType } from 'react'

/** The part of Alethe's plugin API 3 that Freeway uses. */

export type Disposable = { dispose: () => void }

export type Locale = 'en' | 'pt-BR' | 'zh-CN'

export type Translate = (key: string, params?: Record<string, string | number>) => string

export type PluginStorage = {
  get: <T>(key: string, fallback: T) => Promise<T>
  set: (key: string, value: unknown) => Promise<void>
}

export type PluginContext = {
  registerView: (viewId: string, component: ComponentType) => Disposable
  readonly ui: { toast: (toast: { title: string; body?: string }) => void }
  registerMessages: (locale: Locale, messages: Record<string, string>) => Disposable
  t: Translate
  useT: () => Translate
  locale: () => string
  invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T>
  readonly storage: PluginStorage
}

export type PluginModule = {
  activate?: (context: PluginContext) => void | Promise<void>
  deactivate?: (context: PluginContext) => void | Promise<void>
}

declare global {
  interface Window {
    alethe?: { registerPlugin: (id: string, plugin: PluginModule) => void }
  }
}
