import { useState } from 'react'

import { takesKey } from '../catalog'
import { openDetails, pick } from '../freeway'
import { host } from '../host'
import { modelMark } from '../logos'
import styles from './ComboList.module.css'
import { KeyForm } from './KeyForm'
import { Logo } from './Logo'
import { ModelState } from './ModelState'
import type { Freeway } from './useFreeway'

/** A longer combo goes on in the window. */
const SHOWN = 8

/** The combo in use, in order. A model that needs a key asks for it right there. */
export function ComboList({ freeway }: { freeway: Freeway }) {
  const { Button } = host().components
  const { t, busy, active, chosen, sources, comboName, rowsOf } = freeway
  const [asking, setAsking] = useState<string | null>(null)
  const rows = rowsOf(active)
  const openCombo = () => openDetails({ kind: 'combo', id: active.id })

  return (
    <section className={styles.combo}>
      <header>
        <h3>{chosen ? t('combo.next', { combo: comboName(active) }) : t('combo.inside')}</h3>
        <Button type="button" variant="link" onClick={openCombo}>
          {t('combo.edit')}
        </Button>
      </header>
      <ol className={styles.list}>
        {rows.slice(0, SHOWN).map((row) => {
          const { ref, name, sourceId, sourceName, state } = row
          const source = sources.find(({ id }) => id === sourceId)
          const isAsking = asking === ref && state.kind === 'needsKey'
          return (
            <li key={ref}>
              <div className={styles.model} data-state={state.kind}>
                <Logo mark={modelMark(ref)} name={name} />
                <span className={styles.names}>
                  <span className={styles.name}>{name}</span>
                  <span className={styles.source}>{sourceName}</span>
                </span>
                {state.kind === 'ready' && (
                  <Button
                    type="button"
                    variant="link"
                    className={styles.only}
                    aria-label={t('model.useNamed', { model: name })}
                    disabled={busy}
                    onClick={() => void pick({ model: ref })}
                  >
                    {t('model.only')}
                  </Button>
                )}
                <ModelState
                  row={row}
                  freeway={freeway}
                  isAsking={isAsking}
                  onAskKey={() => setAsking(isAsking ? null : ref)}
                />
              </div>
              {isAsking && source && takesKey(source) && (
                <div className={styles.key}>
                  <KeyForm source={source} freeway={freeway} combo={active} autoFocus />
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {rows.length > SHOWN && (
        <Button type="button" variant="link" className={styles.more} onClick={openCombo}>
          {t('combo.more', { count: rows.length - SHOWN })}
        </Button>
      )}
    </section>
  )
}
