import { useEffect, useState } from 'react'

import { createCombo } from '../comboActions'
import type { Offer } from '../community'
import { refreshCommunity } from '../freeway'
import { host } from '../host'
import styles from './Community.module.css'
import { Icon } from './Icon'
import { Makers } from './Makers'
import { ModelState } from './ModelState'
import { ModelTable } from './ModelTable'
import type { Freeway } from './useFreeway'

const SHOWN = 8
/** Signs the ones that come from us, which nobody on GitHub shared. */
const OURS = 'Alethe'

/** The combos that people shared, to look into and to copy. */
export function Community({ freeway }: { freeway: Freeway }) {
  const { Button } = host().components
  const { t, offers } = freeway
  const [open, setOpen] = useState<string | null>(null)
  const [showsAll, setShowsAll] = useState(false)
  useEffect(() => void refreshCommunity(), [])
  if (offers.length === 0) return null

  const shown = showsAll ? offers : offers.slice(0, SHOWN)
  const hidden = offers.length - shown.length
  return (
    <section className={styles.community}>
      <h3>{t('community.title')}</h3>
      <ul className={styles.list}>
        {shown.map((offer) => (
          <Shared
            key={offer.key}
            offer={offer}
            freeway={freeway}
            isOpen={open === offer.key}
            onLook={() => setOpen(open === offer.key ? null : offer.key)}
          />
        ))}
      </ul>
      {hidden > 0 && (
        <Button type="button" variant="link" onClick={() => setShowsAll(true)}>
          {t('combo.more', { count: hidden })}
        </Button>
      )}
      <p>{t('community.how')}</p>
    </section>
  )
}

type SharedProps = { offer: Offer; freeway: Freeway; isOpen: boolean; onLook: () => void }

function Shared({ offer, freeway, isOpen, onLook }: SharedProps) {
  const { Button } = host().components
  const { t, busy, active, rowsOf, readiness } = freeway
  const { name, about, author, order } = offer
  // The person's own choice about training stays, whatever the author uses.
  const combo = { name, order, isPrivate: active.isPrivate }
  const rows = rowsOf({ ...combo, id: '' })
  return (
    <li>
      <div className={styles.line}>
        <button type="button" className={styles.look} aria-expanded={isOpen} onClick={onLook}>
          <Icon name="open" size={14} />
          <span className={styles.what}>
            <span className={styles.title}>
              <span className={styles.name}>{name}</span>
              <span className={styles.author}>{author ? `@${author}` : OURS}</span>
            </span>
            {about && <span className={styles.about}>{about}</span>}
          </span>
          <span className={styles.inside}>
            <Makers rows={rows} />
          </span>
          <span className={styles.count}>{readiness(rows)}</span>
        </button>
        <Button
          type="button"
          size="sm"
          aria-label={t('community.copyNamed', { name })}
          disabled={busy}
          onClick={() => createCombo(combo)}
        >
          {t('community.copy')}
        </Button>
      </div>
      {isOpen && (
        <div className={styles.models}>
          <ModelTable rows={rows} freeway={freeway}>
            {(row) => <ModelState row={row} freeway={freeway} />}
          </ModelTable>
        </div>
      )}
    </li>
  )
}
