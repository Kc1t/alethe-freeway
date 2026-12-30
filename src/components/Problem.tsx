import { host } from '../host'
import { openPage } from '../tauri'
import styles from './Problem.module.css'
import type { Freeway } from './useFreeway'

const OPENCODE_DOWNLOAD_URL = 'https://opencode.ai/download'

/** Why Freeway cannot work or the last click failed. A refused key says so next to its field. */
export function Problem({ freeway }: { freeway: Freeway }) {
  const { Button } = host().components
  const { t, status, error, errorSource, readError } = freeway
  // Before the first click there is nothing wrong yet, but the switch could not work.
  const code =
    (errorSource ? null : error) ??
    readError ??
    (status && status.opencode !== 'ready' ? `opencode_${status.opencode}` : null)
  if (!code) return null

  return (
    <div className={styles.problem} role="alert">
      <span>{freeway.explain(code)}</span>
      {code.startsWith('opencode_') && (
        <Button type="button" size="sm" onClick={() => void openPage(OPENCODE_DOWNLOAD_URL)}>
          {t('opencode.install')}
        </Button>
      )}
    </div>
  )
}
