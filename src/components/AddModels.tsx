import { useState } from 'react'

import { setOrder } from '../comboActions'
import type { Combo } from '../combos'
import type { Page } from '../freeway'
import { host } from '../host'
import styles from './Combo.module.css'
import { Icon } from './Icon'
import { ModelState } from './ModelState'
import { ModelsBySource } from './ModelsBySource'
import type { Freeway } from './useFreeway'
import { search } from './view'

type Props = {
  combo: Combo
  /** What it has so far. */
  refs: readonly string[]
  freeway: Freeway
  onOpen: (page: Page) => void
}

/**
 * The models that a combo does not have yet, to put at its end. One that cannot be used now can go
 * in too, because the combo skips it until it can, and so can one that only the search finds.
 */
export function AddModels({ combo, refs, freeway, onOpen }: Props) {
  const { Button, Input } = host().components
  const { t, busy } = freeway
  const [isOpen, setOpen] = useState(refs.length === 0)
  const [term, setTerm] = useState('')
  const left = freeway.modelsFor(combo).filter(({ ref }) => !refs.includes(ref))
  const found = search(left, term)
  if (left.length === 0) return null

  const add = (ref: string, button: HTMLElement) => {
    // The button goes away with its row. The search is where the next model starts.
    button.closest('section')?.querySelector('input')?.focus({ preventScroll: true })
    if (found.length === 1) setTerm('')
    setOrder(combo, [...refs, ref])
  }

  if (!isOpen) {
    return (
      <Button type="button" className={styles.open} onClick={() => setOpen(true)}>
        <Icon name="plus" />
        {t('combo.add')}
      </Button>
    )
  }
  return (
    <section className={styles.add} aria-label={t('combo.add')}>
      <header>
        <h3>{t('combo.add')}</h3>
        <Input
          autoFocus
          value={term}
          placeholder={t('details.search')}
          aria-label={t('combo.search')}
          onChange={(event) => setTerm(event.target.value)}
        />
      </header>
      {found.length === 0 ? (
        <p>{t('details.nothing')}</p>
      ) : (
        <ModelsBySource
          key={term.trim() ? 'search' : 'all'}
          rows={found}
          freeway={freeway}
          isSearch={term.trim() !== ''}
          onAskKey={(id) => onOpen({ kind: 'source', id, combo: combo.id })}
        >
          {(row, isExplained) => (
            <span className={styles.end}>
              {!isExplained && <ModelState row={row} freeway={freeway} />}
              <Button
                type="button"
                size="sm"
                aria-label={t('combo.addNamed', { model: row.name })}
                disabled={busy}
                onClick={(event) => add(row.ref, event.currentTarget)}
              >
                {t('combo.addOne')}
              </Button>
            </span>
          )}
        </ModelsBySource>
      )}
    </section>
  )
}
