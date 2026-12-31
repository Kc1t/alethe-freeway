import { useState, type ReactNode } from 'react'

import { sourceMark } from '../logos'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { ModelState } from './ModelState'
import styles from './ModelTable.module.css'
import { ModelColumns, ModelLine } from './ModelTable'
import type { Freeway } from './useFreeway'
import { bySource, isUsable, type ModelRow } from './view'

type Props = {
  rows: readonly ModelRow[]
  freeway: Freeway
  /** Opens every source, because what was searched for can be in any of them. */
  isSearch: boolean
  onAskKey: (sourceId: string) => void
  /** What each row ends with. `isExplained` when its source already says why it cannot be used. */
  children: (row: ModelRow, isExplained: boolean) => ReactNode
}

/** Models under the source they come from. One with nothing to use now starts closed. */
export function ModelsBySource({ rows, freeway, isSearch, onAskKey, children }: Props) {
  const { t } = freeway
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set())
  const toggle = (id: string) => {
    const next = new Set(toggled)
    if (!next.delete(id)) next.add(id)
    setToggled(next)
  }

  return (
    <table className={styles.table}>
      <ModelColumns freeway={freeway} hasTests />
      {bySource(rows).map(({ id, name, rows: models }) => {
        const [first] = models
        const count = models.length
        const startsOpen = isSearch || models.some(isUsable)
        const isOpen = startsOpen !== toggled.has(id)
        // The same reason on every row is said once, next to the name of the source.
        const why =
          first && !isUsable(first) && models.every(({ state }) => state.kind === first.state.kind)
            ? first
            : null
        return (
          <tbody key={id}>
            <tr className={styles.group}>
              <th scope="rowgroup" colSpan={5}>
                <button type="button" aria-expanded={isOpen} onClick={() => toggle(id)}>
                  <Icon name="open" size={12} />
                  <Logo mark={sourceMark(id)} name={name} />
                  <span>{name}</span>
                  <span className={styles.count}>
                    {t(count === 1 ? 'source.readyOne' : 'source.ready', { count })}
                  </span>
                </button>
              </th>
              <td>
                {why && <ModelState row={why} freeway={freeway} onAskKey={() => onAskKey(id)} />}
              </td>
            </tr>
            {isOpen &&
              models.map((row) => (
                <ModelLine key={row.ref} row={row} freeway={freeway} hasTests>
                  {children(row, why !== null)}
                </ModelLine>
              ))}
          </tbody>
        )
      })}
    </table>
  )
}
