import { useState } from 'react'

import { refresh } from '../freeway'
import { host } from '../host'
import { openPage } from '../tauri'
import styles from './Problem.module.css'
import type { Freeway } from './useFreeway'

const OPENCODE_DOWNLOAD_URL = 'https://opencode.ai/download'

/** Why the last change or the last read failed, unless it is shown next to the key it is about. */
export function Problem({ freeway }: { freeway: Freeway }) {
  const { status, error, errorSource, readError } = freeway
  // The notice stays as it was while the window to install is open, since the installer goes with it.
  const [held, setHeld] = useState<string | null>(null)
  const code =
    held ??
    (errorSource ? null : error) ??
    readError ??
    (status && status.opencode !== 'ready' ? `opencode_${status.opencode}` : null)
  if (!code) return null
  // However the run ended, since npm takes the old version away before it gets the new one.
  const readAgain = () => void refresh(true).then(() => setHeld(null))
  return (
    <div className={styles.problem} role="alert">
      <span>{freeway.explain(code)}</span>
      {code.startsWith('opencode_') && (
        <GetOpencode
          freeway={freeway}
          isUpdate={code === 'opencode_outdated'}
          onOpenChange={(open) => (open ? setHeld(code) : readAgain())}
        />
      )}
    </div>
  )
}

type GetOpencodeProps = {
  freeway: Freeway
  isUpdate: boolean
  onOpenChange: (open: boolean) => void
}

function GetOpencode({ freeway, isUpdate, onOpenChange }: GetOpencodeProps) {
  const { AgentInstallButton, Button } = host().components
  if (!AgentInstallButton) {
    return (
      <Button type="button" size="sm" onClick={() => void openPage(OPENCODE_DOWNLOAD_URL)}>
        {freeway.t('opencode.install')}
      </Button>
    )
  }
  return <AgentInstallButton agent="opencode" isUpdate={isUpdate} onOpenChange={onOpenChange} />
}
