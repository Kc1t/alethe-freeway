import { useId, useState, type FormEvent } from 'react'

import { host } from '../host'
import { MAX_ABOUT, shareUrl } from '../share'
import { openInBrowser } from '../tauri'
import styles from './ShareCombo.module.css'
import type { Freeway } from './useFreeway'

type Props = {
  name: string
  models: readonly string[]
  freeway: Freeway
  onClose: () => void
}

/** Asks what a combo is good for and opens GitHub, where the person sends it. */
export function ShareCombo({ name, models, freeway: { t }, onClose }: Props) {
  const { Button, Input } = host().components
  const id = useId()
  const [about, setAbout] = useState('')
  const [isStuck, setStuck] = useState(false)
  const url = shareUrl({ name, about: about.trim(), models }, t('share.intro'))

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!url) return
    try {
      await openInBrowser(url)
    } catch {
      setStuck(true)
      return
    }
    host().ui.toast({ title: t('share.opened'), body: t('share.openedAbout') })
    onClose()
  }

  return (
    <form className={styles.share} onSubmit={(event) => void send(event)}>
      <h3>{t('share.title')}</h3>
      <div className={styles.fields}>
        <Input
          autoFocus
          value={about}
          maxLength={MAX_ABOUT}
          placeholder={t('share.about')}
          aria-label={t('share.about')}
          aria-describedby={`${id}-what`}
          onChange={(event) => setAbout(event.target.value)}
        />
        <Button type="submit" variant="primary" disabled={!url}>
          {t('share.open')}
        </Button>
        <Button type="button" onClick={onClose}>
          {t('combo.cancel')}
        </Button>
      </div>
      <p id={`${id}-what`}>{t('share.what')}</p>
      {!url && (
        <p className={styles.problem} role="alert">
          {t('share.tooLong')}
        </p>
      )}
      {url && isStuck && (
        <>
          <p className={styles.problem} role="alert">
            {t('share.byHand')}
          </p>
          <Input
            readOnly
            value={url}
            aria-label={t('share.link')}
            onFocus={(event) => event.target.select()}
          />
        </>
      )}
    </form>
  )
}
