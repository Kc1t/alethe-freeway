import { useState, type FormEvent } from 'react'

import { createCombo } from '../comboActions'
import { MAX_NAME, RECOMMENDED } from '../combos'
import { host } from '../host'
import { modelMark } from '../logos'
import { Community } from './Community'
import page from './Details.module.css'
import { Icon } from './Icon'
import { Logo } from './Logo'
import styles from './NewCombo.module.css'
import type { Freeway } from './useFreeway'

/** Makes a combo out of the easiest models, or out of one that somebody else shared. */
export function NewCombo({ freeway }: { freeway: Freeway }) {
  const { Button, Input } = host().components
  const { t, busy, active, rowsOf } = freeway
  const { isPrivate } = active
  const [name, setName] = useState('')
  const [picked, setPicked] = useState<readonly string[]>([])

  const create = (event: FormEvent) => {
    event.preventDefault()
    createCombo({ name: name.trim() || t('combo.mine'), order: picked, isPrivate })
  }
  const toggle = (ref: string) =>
    setPicked(picked.includes(ref) ? picked.filter((kept) => kept !== ref) : [...picked, ref])

  return (
    <>
      <header className={page.head}>
        <Logo size="tile" icon="combo" name="" />
        <div className={page.title}>
          <h2>{t('combo.new')}</h2>
          <p>{t('new.about')}</p>
        </div>
      </header>
      <form className={styles.form} onSubmit={create}>
        <div className={styles.name}>
          <Input
            autoFocus
            value={name}
            maxLength={MAX_NAME}
            placeholder={t('combo.name')}
            aria-label={t('combo.name')}
            onChange={(event) => setName(event.target.value)}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={busy || (!name.trim() && picked.length === 0)}
          >
            {t('combo.create')}
          </Button>
        </div>
        <p id="freeway-pick">{t('new.pick')}</p>
        <div className={styles.models} role="group" aria-labelledby="freeway-pick">
          {rowsOf({ ...RECOMMENDED, isPrivate }).map((row) => {
            const place = picked.indexOf(row.ref) + 1
            return (
              <button
                key={row.ref}
                type="button"
                className={styles.model}
                aria-pressed={place > 0}
                onClick={() => toggle(row.ref)}
              >
                <Logo mark={modelMark(row.ref)} name={row.name} />
                <span className={styles.what}>
                  <span title={row.ref}>{row.name}</span>
                  <span>{row.sourceName}</span>
                </span>
                {place > 0 ? (
                  <span className={styles.place}>{place}</span>
                ) : row.state.kind === 'needsKey' ? (
                  <span className={styles.sign} role="img" aria-label={t('source.needsKey')}>
                    <Icon name="key" />
                  </span>
                ) : row.state.kind === 'blocked' ? (
                  <span className={styles.sign} role="img" aria-label={t('model.blocked')}>
                    <Icon name="lock" />
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </form>
      <Community freeway={freeway} />
    </>
  )
}
