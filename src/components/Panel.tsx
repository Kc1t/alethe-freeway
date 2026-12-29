import { useEffect, useSyncExternalStore } from 'react'

import type { Group } from '../catalog'
import {
  chooseModel,
  getSnapshot,
  refresh,
  setStrict,
  subscribe,
  turnOff,
  turnOn,
} from '../freeway'
import { host } from '../host'
import { openInBrowser } from '../tauri'
import styles from './Panel.module.css'
import { Source } from './Source'
import { Switch } from './Switch'
import { currentModel, headline, modelName, recentSwitch, sourceView } from './view'

const POLL_MS = 5_000
const OPENCODE_DOWNLOAD_URL = 'https://opencode.ai/download'
const GROUPS: readonly Group[] = ['sure', 'unsure', 'over']
const KNOWN_ERRORS = [
  'opencode_missing',
  'opencode_outdated',
  'freeway_file_not_managed',
  'freeway_none_private',
]

/** Keeps the panel in step with OpenCode, which runs on its own, while the panel is open. */
function useLiveStatus(enabled: boolean): void {
  useEffect(() => {
    const onFocus = () => void refresh(true)
    void refresh()
    window.addEventListener('focus', onFocus)
    const timer = enabled ? window.setInterval(() => void refresh(), POLL_MS) : undefined
    return () => {
      window.removeEventListener('focus', onFocus)
      window.clearInterval(timer)
    }
  }, [enabled])
}

export function Panel() {
  const t = host().useT()
  const { catalog, status, strict, busy, error, readError } = useSyncExternalStore(
    subscribe,
    getSnapshot,
  )
  const enabled = status?.enabled ?? false
  useLiveStatus(enabled)

  const now = Date.now()
  const clock = (at: number) =>
    new Date(at).toLocaleTimeString(host().locale(), { hour: '2-digit', minute: '2-digit' })
  const name = (ref: string) => modelName(catalog, status, ref)

  const current = currentModel(status, catalog, now)
  const line = headline(status, catalog, current)
  const last = recentSwitch(status, now)
  // Before the first click there is nothing wrong yet, but the switch could not work.
  const problem =
    error ??
    readError ??
    (status && status.opencode !== 'ready' ? `opencode_${status.opencode}` : null)

  const describe = (): string => {
    switch (line.kind) {
      case 'using':
      case 'pinned':
        return t(`power.${line.kind}`, { model: name(line.model) })
      case 'none':
        return t('power.none', { time: clock(line.backAt) })
      default:
        return t(`power.${line.kind}`)
    }
  }

  const describeProblem = (code: string): string => {
    if (KNOWN_ERRORS.includes(code)) return t(`error.${code}`)
    if (/command opencode_freeway_\w+ not found/i.test(code)) return t('error.core')
    return t('error.unknown', { error: code })
  }

  return (
    <div className={styles.panel}>
      <section className={styles.power}>
        <div className={styles.switchRow}>
          <strong>{t('power.label')}</strong>
          <Switch
            checked={enabled}
            label={t('power.label')}
            disabled={busy || (!enabled && status?.opencode !== 'ready')}
            onChange={(next) => void (next ? turnOn() : turnOff())}
          />
        </div>
        <p role="status">{describe()}</p>
        {last && (
          <p className={styles.quiet}>
            {t(`switch.${last.reason}`, {
              time: clock(last.at),
              from: name(last.from),
              to: name(last.to),
            })}
          </p>
        )}
        {problem && (
          <div className={styles.problem} role="alert">
            <span>{describeProblem(problem)}</span>
            {problem.startsWith('opencode_') && (
              <button type="button" onClick={() => void openInBrowser(OPENCODE_DOWNLOAD_URL)}>
                {t('opencode.install')}
              </button>
            )}
          </div>
        )}
        <div className={styles.switchRow}>
          <span>{t('strict.label')}</span>
          <Switch
            checked={strict}
            label={t('strict.label')}
            disabled={busy || !status}
            onChange={(next) => void setStrict(next)}
          />
        </div>
        <p className={styles.quiet}>{t(strict ? 'strict.on' : 'strict.off')}</p>
      </section>

      {GROUPS.map((group) => (
        <section key={group} className={styles.group} aria-label={t(`group.${group}`)}>
          <h3>{t(`group.${group}`)}</h3>
          {catalog.sources
            .filter((source) => source.group === group)
            .map((source) => (
              <Source
                key={source.id}
                source={sourceView(source, status, current, strict, now)}
                canChoose={enabled && !busy}
                clock={clock}
                onChoose={(ref) => void chooseModel(ref)}
              />
            ))}
        </section>
      ))}
      <p className={styles.quiet}>
        {t('list.updated', {
          date: new Date(catalog.updatedAt).toLocaleDateString(host().locale()),
        })}
      </p>
    </div>
  )
}
