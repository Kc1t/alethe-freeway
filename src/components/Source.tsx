import { useId, useState } from 'react'

import { host } from '../host'
import { en } from '../messages/en'
import { openInBrowser } from '../tauri'
import styles from './Panel.module.css'
import type { ModelRow, SourceView } from './view'

type Props = {
  source: SourceView
  canChoose: boolean
  clock: (at: number) => string
  onChoose: (ref: string) => void
}

/** The rest of a source's models open with a click, so the list stays short. */
const FIRST_ROWS = 3

const LIMITS = ['perMinute', 'perHour', 'perDay'] as const

export function Source({ source, canChoose, clock, onChoose }: Props) {
  const t = host().useT()
  const [showAll, setShowAll] = useState(false)
  const rows = source.rows.filter((row, index) => showAll || row.current || index < FIRST_ROWS)
  const hidden = source.rows.length - rows.length
  const { docsUrl, keyUrl, limits, reason } = source
  // What is no longer free has no access or limits worth reading, only the reason.
  const facts =
    source.group === 'over'
      ? []
      : [
          t(`access.${source.access}`),
          ...LIMITS.flatMap((key) =>
            limits?.[key] ? [t(`limits.${key}`, { count: limits[key] })] : [],
          ),
        ]

  return (
    <div className={styles.source}>
      <div className={styles.sourceHead}>
        {docsUrl ? (
          <button
            type="button"
            className={styles.sourceName}
            aria-label={t('source.details', { name: source.name })}
            onClick={() => void openInBrowser(docsUrl)}
          >
            {source.name}
          </button>
        ) : (
          <span className={styles.sourceName}>{source.name}</span>
        )}
        <span className={styles.facts}>{facts.join(' · ')}</span>
      </div>
      {/* The list can be newer than this plugin and give a reason it has no words for. */}
      {reason && `reason.${reason}` in en && (
        <p className={styles.quiet}>{t(`reason.${reason}`)}</p>
      )}
      {source.group === 'sure' && source.needsKey && keyUrl && (
        <div className={styles.key}>
          <button type="button" onClick={() => void openInBrowser(keyUrl)}>
            {t('key.get')}
          </button>
          <span className={styles.quiet}>{t('key.how', { name: source.name })}</span>
        </div>
      )}
      {!source.needsKey && source.rows.length > 0 && (
        <ul className={styles.models}>
          {rows.map((row) => (
            <Model
              key={row.ref}
              row={row}
              canChoose={canChoose}
              clock={clock}
              onChoose={onChoose}
            />
          ))}
          {hidden > 0 && (
            <li>
              <button type="button" className={styles.more} onClick={() => setShowAll(true)}>
                {t('source.more', { count: hidden })}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

type ModelProps = Omit<Props, 'source'> & { row: ModelRow }

function Model({ row, canChoose, clock, onChoose }: ModelProps) {
  const t = host().useT()
  const id = useId()
  const about = [t(`training.${row.training}`), ...(row.testedAt ? [] : [t('tested.none')])]
  const state = row.current
    ? t('model.current')
    : row.backAt
      ? t('model.back', { time: clock(row.backAt) })
      : row.missing
        ? t('model.missing')
        : null

  return (
    <li>
      <button
        type="button"
        className={styles.model}
        aria-label={t('model.use', { model: row.name })}
        aria-describedby={`${id}-state ${id}-about`}
        aria-pressed={row.current}
        disabled={!canChoose || row.blocked || row.missing || row.backAt !== null}
        onClick={() => onChoose(row.ref)}
      >
        <span className={styles.modelName}>{row.name}</span>
        {state && (
          <span id={`${id}-state`} className={styles.modelState}>
            {state}
          </span>
        )}
        <span id={`${id}-about`} className={styles.modelAbout}>
          {about.join(', ')}
        </span>
      </button>
    </li>
  )
}
