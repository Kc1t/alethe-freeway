import { useState } from 'react'

import { findModel } from '../catalog'
import { copyCombo, setOrder } from '../comboActions'
import { changeCombo, deleteCombo, moved, type Combo } from '../combos'
import { isShared } from '../community'
import { edit, use, type Page } from '../freeway'
import { host } from '../host'
import { AddModels } from './AddModels'
import styles from './Combo.module.css'
import { ComboName } from './ComboName'
import page from './Details.module.css'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'
import { ModelState } from './ModelState'
import { ModelTable } from './ModelTable'
import { PrivateMode } from './PrivateMode'
import { ShareCombo } from './ShareCombo'
import { useEscape } from './useEscape'
import type { Freeway } from './useFreeway'
import { useReorder } from './useReorder'
import { isUsable, type ModelRow } from './view'
import { WaitLimit } from './WaitLimit'

type Props = {
  combo: Combo
  freeway: Freeway
  onOpen: (page: Page) => void
}

/** One combo: the models it goes through and everything that can be done to it. */
export function ComboPage({ combo, freeway, onOpen }: Props) {
  const { Button } = host().components
  const { t, busy, status, active, chosen, catalog, community } = freeway
  const [asks, setAsks] = useState<'name' | 'delete' | 'share' | null>(null)
  const [announced, setAnnounced] = useState('')
  useEscape(asks !== null, () => setAsks(null))

  const { id, order } = combo
  const name = freeway.comboName(combo)
  const rows = freeway.rowsOf(combo)
  const refs = rows.map(({ ref }) => ref)
  const reorder = useReorder(refs, (from, to) => {
    setOrder(combo, moved(refs, from, to))
    const model = rows[from]?.name ?? ''
    setAnnounced(t('order.moved', { model, place: to + 1, count: rows.length }))
  })
  const remove = (ref: string, button: HTMLElement) => {
    // The button goes away with its row, so the focus moves to the one next to it.
    const row = button.closest('tr')
    const next = row?.nextElementSibling ?? row?.previousElementSibling
    next?.querySelector<HTMLElement>(`.${styles.tool}`)?.focus({ preventScroll: true })
    setOrder(
      combo,
      refs.filter((kept) => kept !== ref),
    )
  }
  const isActive = id === active.id
  const usable = rows.filter(isUsable)
  /** The combo in use needs a model that can answer, so its last one stays. */
  const mustStay = (row: ModelRow) => isActive && usable.length === 1 && usable.includes(row)

  const about =
    isActive && chosen
      ? t('combo.afterModel', { model: chosen.name })
      : t(rows.length === 0 ? 'combo.empty' : order ? 'combo.about' : 'combo.recommendedAbout')
  const skips = rows.some(({ state }) => state.kind === 'needsKey')
  // OpenCode may have free models that our list does not know, and nobody else could use those.
  const sharable = refs.filter((ref) => findModel(catalog, ref))
  const isThere = isShared(community, sharable)

  const tool = (icon: IconName, label: string, onClick: () => void) => (
    <button
      type="button"
      className={styles.tool}
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={onClick}
    >
      <Icon name={icon} size={15} />
    </button>
  )

  return (
    <>
      <header className={page.head}>
        <Logo size="tile" icon="combo" name={name} />
        {asks === 'name' ? (
          <ComboName
            freeway={freeway}
            name={name}
            onCancel={() => setAsks(null)}
            onDone={(next) => {
              edit((setup) => changeCombo(setup, id, { name: next }))
              setAsks(null)
            }}
          />
        ) : (
          <div className={page.title}>
            <h2>{name}</h2>
            <p>{skips ? `${about} ${t('combo.skips')}` : about}</p>
          </div>
        )}
        {asks === 'delete' && (
          <div className={styles.tools} role="group" aria-label={t('combo.deleteAsk', { name })}>
            <Button
              type="button"
              size="sm"
              variant="danger"
              autoFocus
              disabled={busy}
              onClick={() => {
                edit((setup) => deleteCombo(setup, id))
                onOpen({ kind: 'combo', id: active.id })
              }}
            >
              {t('combo.delete')}
            </Button>
            <Button type="button" size="sm" onClick={() => setAsks(null)}>
              {t('combo.cancel')}
            </Button>
          </div>
        )}
        {(asks === null || asks === 'share') && (
          <div className={styles.tools}>
            {order && tool('edit', t('combo.rename'), () => setAsks('name'))}
            {rows.length > 0 && tool('copy', t('combo.copy'), () => copyCombo(combo, refs))}
            {order && tool('delete', t('combo.delete'), () => setAsks('delete'))}
            {order && sharable.length > 0 && (
              <Button
                type="button"
                size="sm"
                aria-expanded={asks === 'share'}
                title={isThere ? t('share.isThere') : undefined}
                disabled={isThere}
                onClick={() => setAsks(asks === 'share' ? null : 'share')}
              >
                {t('combo.share')}
              </Button>
            )}
            {status?.enabled && isActive && !chosen ? (
              <span className={styles.inUse}>{t('now.using')}</span>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={busy || status?.opencode !== 'ready' || !freeway.startOf(combo)}
                onClick={() => void use({ combo: id })}
              >
                {t('combo.use')}
              </Button>
            )}
          </div>
        )}
      </header>
      {asks === 'share' && (
        <div className={styles.box}>
          <ShareCombo
            name={name}
            models={sharable}
            freeway={freeway}
            onClose={() => setAsks(null)}
          />
        </div>
      )}
      <div className={styles.settings}>
        <WaitLimit combo={combo} freeway={freeway} />
        <PrivateMode combo={combo} freeway={freeway} />
      </div>
      {rows.length > 0 && (
        <ModelTable rows={rows} freeway={freeway} reorder={reorder}>
          {(row) => (
            <span className={styles.end}>
              <ModelState
                row={row}
                freeway={freeway}
                onAskKey={() => onOpen({ kind: 'source', id: row.sourceId, combo: id })}
              />
              <button
                type="button"
                className={styles.tool}
                aria-label={t('combo.remove', { model: row.name })}
                title={t(mustStay(row) ? 'combo.needsOne' : 'combo.removeShort')}
                disabled={busy || mustStay(row)}
                onClick={(event) => remove(row.ref, event.currentTarget)}
              >
                <Icon name="remove" />
              </button>
            </span>
          )}
        </ModelTable>
      )}
      <p className={styles.srOnly} role="status">
        {announced}
      </p>
      <AddModels combo={combo} refs={refs} freeway={freeway} onOpen={onOpen} />
    </>
  )
}
