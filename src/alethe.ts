import type { ButtonHTMLAttributes, ComponentType, InputHTMLAttributes, ReactNode } from 'react'

/** The part of Alethe's plugin API 3 that Freeway uses. */

export type Disposable = { dispose: () => void }

export type Locale = 'en' | 'pt-BR' | 'zh-CN'

export type Translate = (key: string, params?: Record<string, string | number>) => string

export type PluginStorage = {
  get: <T>(key: string, fallback: T) => Promise<T>
  set: (key: string, value: unknown) => Promise<void>
}

/** Alethe's own components, which follow both of its visual styles. */
export type PluginComponents = {
  /**
   * Opens the window that installs an agent, which has the words and the commands of Alethe. An
   * Alethe from before it does not have it.
   */
  AgentInstallButton?: ComponentType<{
    agent: string
    isUpdate?: boolean
    /** The installer stops if the button goes away while its window is open. */
    onOpenChange?: (open: boolean) => void
  }>
  Button: ComponentType<
    ButtonHTMLAttributes<HTMLButtonElement> & {
      variant?: 'primary' | 'danger' | 'link'
      size?: 'sm'
    }
  >
  Dropdown: ComponentType<{
    value: string
    options: { value: string; label: string }[]
    onChange: (value: string) => void
    ariaLabel: string
    disabled?: boolean
  }>
  Input: ComponentType<InputHTMLAttributes<HTMLInputElement>>
  Modal: ComponentType<{ title: string; children: ReactNode; footer?: ReactNode; width?: number }>
  Switch: ComponentType<{
    checked: boolean
    label: string
    onChange: (next: boolean) => void
    disabled?: boolean
  }>
}

export type PluginContext = {
  registerView: (viewId: string, component: ComponentType) => Disposable
  /** `argument` is there when Alethe itself runs the command, and says what it is about. */
  registerCommand: (commandId: string, run: (argument?: string) => void) => Disposable
  readonly contributes: {
    modal: (definition: { id: string; component: ComponentType }) => Disposable
  }
  readonly components: PluginComponents
  readonly ui: {
    toast: (toast: { title: string; body?: string }) => void
    openModal: (modalId: string) => void
  }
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
