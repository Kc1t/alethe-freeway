import { editCombo, turnOff, turnOn } from '../freeway'
import { host } from '../host'
import { Icon, Road } from './Icon'
import styles from './Now.module.css'
import { Problem } from './Problem'
import type { Freeway } from './useFreeway'

/** The top of the panel: the switch and, when OpenCode cannot use what is picked here, why. */
export function Now({ freeway }: { freeway: Freeway }) {
  const { Switch } = host().components
  const { t, status, enabled, busy, notice } = freeway

  return (
    <>
      <header className={styles.header}>
        <Road size={15} />
        <h2>{t('title')}</h2>
        <button
          type="button"
          className={styles.action}
          title={t('details.title')}
          aria-label={t('details.title')}
          onClick={() => editCombo()}
        >
          <Icon name="settings" />
        </button>
        <Switch
          checked={enabled}
          label={t('power.label')}
          disabled={busy || (!enabled && status?.opencode !== 'ready')}
          onChange={(next) => void (next ? turnOn() : turnOff())}
        />
      </header>
      <div className={styles.notice}>
        {notice && (
          <p role="status" data-kind={notice.kind}>
            {textOf(freeway, notice)}
          </p>
        )}
        <Problem freeway={freeway} />
      </div>
    </>
  )
}

function textOf({ t, clock, nameOf }: Freeway, notice: NonNullable<Freeway['notice']>): string {
  switch (notice.kind) {
    case 'off':
      return t(notice.needsNothing ? 'now.offFree' : 'now.off')
    case 'pinned':
      return t('now.pinned', { model: nameOf(notice.ref) })
    case 'paused':
      return t('now.paused', { time: clock(notice.backAt) })
    case 'empty':
      return t('now.empty')
  }
}
