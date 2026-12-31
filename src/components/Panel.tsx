import { useEffect } from 'react'

import { openDetails, refresh } from '../freeway'
import { host } from '../host'
import { Choice } from './Choice'
import { ComboList } from './ComboList'
import { Now } from './Now'
import styles from './Panel.module.css'
import { useFreeway } from './useFreeway'
import { isShown } from './view'

const POLL_MS = 5_000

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
  const { Button } = host().components
  const freeway = useFreeway()
  const { t, enabled, active, modelsFor } = freeway
  useLiveStatus(enabled)

  return (
    <div className={styles.panel}>
      <Now freeway={freeway} />
      <div className={styles.body}>
        <Choice freeway={freeway} />
        <ComboList freeway={freeway} />
        <section>
          <Button
            type="button"
            className={styles.all}
            onClick={() => openDetails({ kind: 'models' })}
          >
            {t('details.open', { count: modelsFor(active).filter(isShown).length })}
          </Button>
        </section>
      </div>
    </div>
  )
}
