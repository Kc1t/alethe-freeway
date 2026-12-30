import type { ReactNode } from 'react'

import { openDetails, pick } from '../freeway'
import { host } from '../host'
import { modelMark } from '../logos'
import styles from './Choice.module.css'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { Makers } from './Makers'
import type { Freeway } from './useFreeway'

/** The window has the others. */
const SHOWN = 4

/** What OpenCode uses: one of the combos, or the single model that the person picked instead. */
export function Choice({ freeway }: { freeway: Freeway }) {
  const { Button } = host().components
  const { t, setup, active, chosen, comboName, rowsOf, readiness, startOf } = freeway
  const { combos } = setup
  const shown = combos.filter(({ id }, index) => index < SHOWN || id === active.id)
  const hidden = combos.find((combo) => !shown.includes(combo))

  return (
    <section>
      <header>
        <h3>{t('combo.title')}</h3>
        <Button type="button" variant="link" onClick={() => openDetails({ kind: 'newCombo' })}>
          {t('combo.new')}
        </Button>
      </header>
      <div className={styles.list}>
        {shown.map((combo) => {
          const { id, isPrivate } = combo
          const rows = rowsOf(combo)
          return (
            <Option
              key={id}
              freeway={freeway}
              logo={<Logo icon="combo" name="" />}
              name={comboName(combo)}
              isPrivate={isPrivate}
              isPicked={!chosen && id === active.id}
              inside={<Makers rows={rows} />}
              side={readiness(rows)}
              // With nothing to use yet, what it needs is in the window.
              onPick={() =>
                startOf(combo) ? void pick({ combo: id }) : openDetails({ kind: 'combo', id })
              }
            />
          )
        })}
        {chosen && (
          <Option
            freeway={freeway}
            logo={<Logo mark={modelMark(chosen.ref)} name={chosen.name} />}
            name={chosen.name}
            isPicked
            inside={chosen.sourceName}
            side={t('choice.single')}
          />
        )}
      </div>
      {hidden && (
        <Button
          type="button"
          variant="link"
          className={styles.more}
          onClick={() => openDetails({ kind: 'combo', id: hidden.id })}
        >
          {t('combo.more', { count: combos.length - shown.length })}
        </Button>
      )}
    </section>
  )
}

type OptionProps = {
  freeway: Freeway
  logo: ReactNode
  name: string
  isPrivate?: boolean
  isPicked: boolean
  inside: ReactNode
  side: string
  onPick?: () => void
}

function Option({
  freeway: { t, busy, status },
  logo,
  name,
  isPrivate,
  isPicked,
  inside,
  side,
  onPick,
}: OptionProps) {
  return (
    <button
      type="button"
      className={styles.option}
      aria-pressed={isPicked}
      disabled={busy || !status}
      onClick={() => !isPicked && onPick?.()}
    >
      {logo}
      <span className={styles.line}>
        <span className={styles.name}>{name}</span>
        {isPrivate && (
          <span className={styles.lock} role="img" aria-label={t('strict.label')}>
            <Icon name="lock" size={11} />
          </span>
        )}
      </span>
      {isPicked && <Icon name="check" size={14} />}
      <span className={styles.about}>
        <span className={styles.inside}>{inside}</span>
        <span>{side}</span>
      </span>
    </button>
  )
}
