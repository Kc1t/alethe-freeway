import { useId, useState, type FormEvent } from 'react'

import type { CatalogSource } from '../catalog'
import type { Combo } from '../combos'
import { connect, leftOut } from '../freeway'
import { host } from '../host'
import { openPage } from '../tauri'
import { Icon } from './Icon'
import styles from './KeyForm.module.css'
import type { Freeway } from './useFreeway'

type Props = {
  source: CatalogSource & { keyUrl: string }
  freeway: Freeway
  /** The combo that goes on to this source once it has the key. */
  combo: Combo
  autoFocus?: boolean
  onSaved?: () => void
}

/** Takes a free key and hands it over at once: it is not kept here after a save. */
export function KeyForm({ source, freeway, combo, autoFocus, onSaved }: Props) {
  const { Button, Input } = host().components
  const { t, catalog, busy, error, errorSource } = freeway
  const id = useId()
  const [key, setKey] = useState('')
  const { name, keyUrl } = source
  const model = leftOut(catalog, source, combo)
  const about = !model ? 'key.where' : model.training === 'yes' ? 'key.mayTrain' : 'key.maybeTrains'

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !key.trim()) return
    setKey('')
    if (await connect(source, key.trim(), combo)) onSaved?.()
  }

  return (
    <form className={styles.form} onSubmit={(event) => void save(event)}>
      <Input
        type="password"
        autoFocus={autoFocus}
        autoComplete="off"
        spellCheck={false}
        placeholder={t('key.placeholder')}
        aria-label={t('key.label', { name })}
        aria-describedby={`${id}-about`}
        value={key}
        onChange={(event) => setKey(event.target.value)}
      />
      <div className={styles.actions}>
        <Button type="submit" variant="primary" disabled={busy || !key.trim()}>
          {t(busy ? 'key.saving' : 'key.save')}
        </Button>
        <Button type="button" variant="link" onClick={() => void openPage(keyUrl)}>
          {t('key.get')}
          <Icon name="out" />
        </Button>
      </div>
      {error && errorSource === source.id && (
        <p className={styles.problem} role="alert">
          {freeway.explain(error)}
        </p>
      )}
      <p id={`${id}-about`} className={styles.about}>
        {t(about, { name })}
      </p>
    </form>
  )
}
