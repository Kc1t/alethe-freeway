import type { ReactNode } from 'react'

import { use } from '../freeway'
import { host } from '../host'
import { modelMark } from '../logos'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { ModelState } from './ModelState'
import styles from './ModelTable.module.css'
import type { Freeway } from './useFreeway'
import type { Reorder } from './useReorder'
import type { ModelRow } from './view'

/** The columns that not every table has. */
type Columns = {
  /** Left out where the source is already the title. */
  hasSource?: boolean
  /** When we tested each model. */
  hasTests?: boolean
}

type Props = {
  rows: readonly ModelRow[]
  freeway: Freeway
  /** On the page of a source its name would repeat; there each model says when it was tested. */
  inSource?: boolean
  /** Numbers the rows and lets them change places. */
  reorder?: Reorder
  /** What each row ends with. */
  children: (row: ModelRow) => ReactNode
}

export function ModelTable({ rows, freeway, inSource = false, reorder, children }: Props) {
  const columns = {
    hasSource: !inSource,
    hasTests: inSource && rows.some(({ testedAt }) => testedAt),
  }
  return (
    <table
      className={styles.table}
      data-numbered={reorder ? '' : undefined}
      data-dragging={reorder?.isDragging || undefined}
    >
      <ModelColumns freeway={freeway} {...columns} />
      <tbody>
        {rows.map((row, index) => (
          <ModelLine
            key={row.ref}
            row={row}
            freeway={freeway}
            reorder={reorder}
            index={index}
            {...columns}
          >
            {children(row)}
          </ModelLine>
        ))}
      </tbody>
    </table>
  )
}

export function ModelColumns({
  freeway: { t },
  hasSource,
  hasTests,
}: Columns & { freeway: Freeway }) {
  return (
    <thead>
      <tr>
        <th scope="col">{t('column.model')}</th>
        {hasSource && (
          <th scope="col" className={styles.source}>
            {t('column.source')}
          </th>
        )}
        {hasTests && (
          <th scope="col" className={styles.extra}>
            {t('column.tested')}
          </th>
        )}
        <th scope="col" className={styles.number}>
          {t('column.context')}
        </th>
        <th scope="col" className={styles.extra}>
          {t('column.images')}
        </th>
        <th scope="col">{t('column.code')}</th>
        <th scope="col">
          <span className={styles.srOnly}>{t('column.use')}</span>
        </th>
      </tr>
    </thead>
  )
}

type LineProps = Columns & {
  row: ModelRow
  freeway: Freeway
  reorder?: Reorder | undefined
  index?: number
  children: ReactNode
}

export function ModelLine({
  row,
  freeway: { t, compact, day, busy },
  hasSource,
  hasTests,
  reorder,
  index = 0,
  children,
}: LineProps) {
  return (
    <tr data-state={row.state.kind} {...reorder?.rowProps(index)}>
      <th scope="row">
        <span className={styles.model}>
          {reorder && (
            <>
              <button
                type="button"
                className={styles.handle}
                aria-label={t('order.move', { model: row.name })}
                title={t('order.how')}
                disabled={busy}
                {...reorder.handleProps(index)}
              >
                <Icon name="grip" size={14} />
              </button>
              <span className={styles.place}>{reorder.placeOf(index) + 1}</span>
            </>
          )}
          <Logo mark={modelMark(row.ref)} name={row.name} />
          <span className={styles.names}>
            <span title={row.ref}>{row.name}</span>
            {hasSource && <span className={styles.under}>{row.sourceName}</span>}
          </span>
        </span>
      </th>
      {hasSource && <td className={styles.source}>{row.sourceName}</td>}
      {hasTests && (
        <td className={styles.extra}>
          {row.testedAt
            ? day(`${row.testedAt}T12:00`, { day: '2-digit', month: '2-digit' })
            : t('tested.no')}
        </td>
      )}
      <td className={styles.number}>{row.context && compact(row.context)}</td>
      <td className={styles.extra}>
        {row.images && (
          <span className={styles.sees} role="img" aria-label={t('images.yes')}>
            <Icon name="image" />
          </span>
        )}
      </td>
      <td>{t(`training.${row.training}`)}</td>
      <td>{children}</td>
    </tr>
  )
}

type UseProps = { row: ModelRow; freeway: Freeway; onAskKey?: () => void }

/** The button that starts OpenCode on a model, or why there is none. */
export function UseModel({ row, freeway, onAskKey }: UseProps) {
  const { Button } = host().components
  const { t, busy, status } = freeway
  if (row.state.kind !== 'ready') {
    return <ModelState row={row} freeway={freeway} onAskKey={onAskKey} />
  }
  return (
    <Button
      type="button"
      size="sm"
      aria-label={t('model.useNamed', { model: row.name })}
      disabled={busy || status?.opencode !== 'ready'}
      onClick={() => void use({ model: row.ref })}
    >
      {t('model.use')}
    </Button>
  )
}
