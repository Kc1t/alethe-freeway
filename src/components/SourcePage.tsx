import { useState } from 'react'

import { takesKey } from '../catalog'
import type { Combo } from '../combos'
import type { Page } from '../freeway'
import { host } from '../host'
import { sourceMark } from '../logos'
import { en } from '../messages/en'
import { openPage } from '../tauri'
import styles from './Details.module.css'
import { Icon } from './Icon'
import { KeyForm } from './KeyForm'
import { Logo } from './Logo'
import { ModelTable, UseModel } from './ModelTable'
import type { Freeway } from './useFreeway'
import type { SourceView } from './view'

const LIMITS = ['perMinute', 'perHour', 'perDay', 'perWeek'] as const

type Props = {
  source: SourceView
  freeway: Freeway
  /** The combo that waits for its key, which is where a save goes back to. */
  combo?: Combo
  onOpen: (page: Page) => void
}

/** One source: what it gives, what it asks for and each of its models. */
export function SourcePage({ source, freeway, combo, onOpen }: Props) {
  const { Button } = host().components
  const { t } = freeway
  const [changesKey, setChangesKey] = useState(false)
  const { id, name, group, access, limits, reason, rows, state } = source
  const page = source.docsUrl ?? source.keyUrl
  const needsKey = state.kind === 'needsKey'
  // The list can be newer than this plugin and give a reason it has no words for.
  const why = reason && `reason.${reason}` in en ? t(`reason.${reason}`) : undefined
  const isOver = group === 'over'
  const facts = [
    t(`access.${access}`),
    ...LIMITS.flatMap((key) => (limits?.[key] ? [t(`limits.${key}`, { count: limits[key] })] : [])),
    ...(source.models.length > 0 && !source.models.some(({ testedAt }) => testedAt)
      ? [t('tested.none')]
      : []),
  ]

  return (
    <>
      <header className={styles.head}>
        <Logo size="tile" mark={sourceMark(id)} name={name} />
        <div className={styles.title}>
          <h2>{name}</h2>
          {/* What is no longer free has no access or limits worth reading. */}
          <p>{isOver ? (why ?? t('group.over')) : facts.join(' · ')}</p>
        </div>
        {page && (
          <Button type="button" size="sm" onClick={() => void openPage(page)}>
            {t('source.site')}
            <Icon name="out" size={12} />
          </Button>
        )}
      </header>
      {!isOver && why && <p>{why}</p>}
      {takesKey(source) &&
        (needsKey || changesKey ? (
          <div className={styles.key}>
            <KeyForm
              source={source}
              freeway={freeway}
              combo={combo ?? freeway.active}
              autoFocus
              onSaved={() => {
                setChangesKey(false)
                if (combo) onOpen({ kind: 'combo', id: combo.id })
              }}
            />
          </div>
        ) : (
          <p className={styles.saved}>
            <Icon name="key" />
            {t('key.saved')}
            <Button type="button" variant="link" onClick={() => setChangesKey(true)}>
              {t('key.change')}
            </Button>
          </p>
        ))}
      {rows.length > 0 && (
        <ModelTable rows={rows} freeway={freeway} inSource>
          {/* A source that needs a key asks for it above its table. */}
          {(row) => row.state.kind !== 'needsKey' && <UseModel row={row} freeway={freeway} />}
        </ModelTable>
      )}
    </>
  )
}
