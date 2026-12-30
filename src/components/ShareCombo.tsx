import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { host } from '../host'
import { MAX_ABOUT, shareUrl } from '../share'
import { openInBrowser } from '../tauri'
import combo from './Combo.module.css'
import { Icon } from './Icon'
import styles from './ShareCombo.module.css'
import { useEscape } from './useEscape'
import type { Freeway } from './useFreeway'

type Props = {
  name: string
  models: readonly string[]
  /** Whether the community already has it, which leaves nothing to send. */
  isThere: boolean
  freeway: Freeway
}

/** The button that sends a combo to the community, and the menu that opens under it. */
export function ShareCombo({ name, models, isThere, freeway }: Props) {
  const { t } = freeway
  const [isOpen, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  const shows = isOpen && !isThere

  const close = () => {
    setOpen(false)
    button.current?.focus({ preventScroll: true })
  }
  useEscape(shows, close)
  useEffect(() => {
    if (!shows) return
    const hear = ({ target }: PointerEvent) => {
      if (!(target instanceof Node && root.current?.contains(target))) setOpen(false)
    }
    // On the way down, because the dropdowns of Alethe keep a press to themselves.
    document.addEventListener('pointerdown', hear, true)
    return () => document.removeEventListener('pointerdown', hear, true)
  }, [shows])

  return (
    <div
      ref={root}
      className={styles.share}
      onBlur={({ relatedTarget }) => {
        if (relatedTarget && !root.current?.contains(relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        className={combo.tool}
        aria-label={t('combo.share')}
        title={t(isThere ? 'share.isThere' : 'combo.share')}
        aria-expanded={shows}
        aria-controls={shows ? id : undefined}
        disabled={isThere}
        onClick={() => setOpen(!isOpen)}
      >
        <Icon name="share" size={15} />
      </button>
      {shows && <ShareMenu id={id} name={name} models={models} freeway={freeway} onDone={close} />}
    </div>
  )
}

type MenuProps = Omit<Props, 'isThere'> & { id: string; onDone: () => void }

/** Asks what the combo is good for and opens GitHub, where the person sends it. */
function ShareMenu({ id, name, models, freeway: { t }, onDone }: MenuProps) {
  const { Button, Input } = host().components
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
    onDone()
  }

  return (
    <form
      id={id}
      className={styles.menu}
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => void send(event)}
    >
      <h3 id={`${id}-title`}>{t('share.title')}</h3>
      <Input
        autoFocus
        value={about}
        maxLength={MAX_ABOUT}
        placeholder={t('share.about')}
        aria-label={t('share.about')}
        aria-describedby={`${id}-what`}
        onChange={(event) => setAbout(event.target.value)}
      />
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
      <Button type="submit" variant="primary" size="sm" disabled={!url}>
        {t('share.open')}
        <Icon name="out" />
      </Button>
    </form>
  )
}
