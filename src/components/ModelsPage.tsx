import type { Page } from '../freeway'
import page from './Details.module.css'
import { Logo } from './Logo'
import { ModelsBySource } from './ModelsBySource'
import { UseModel } from './ModelTable'
import type { Freeway } from './useFreeway'
import type { ModelRow } from './view'

type Props = {
  /** The models that we tested, or the ones that the search found. */
  rows: readonly ModelRow[]
  isSearch: boolean
  freeway: Freeway
  onOpen: (page: Page) => void
}

/** For whoever wants one model instead of a combo. */
export function ModelsPage({ rows, isSearch, freeway, onOpen }: Props) {
  const { t, active, comboName } = freeway
  return (
    <>
      <header className={page.head}>
        <Logo size="tile" icon="list" name="" />
        <div className={page.title}>
          <h2>{t(isSearch ? 'models.found' : 'models.title')}</h2>
          <p>
            {t('models.about', { combo: comboName(active) })}
            {!isSearch && ` ${t('models.others')}`}
          </p>
        </div>
      </header>
      {rows.length === 0 ? (
        <p>{t('details.nothing')}</p>
      ) : (
        <ModelsBySource
          rows={rows}
          freeway={freeway}
          isSearch={isSearch}
          onAskKey={(id) => onOpen({ kind: 'source', id })}
        >
          {(row, isExplained) => !isExplained && <UseModel row={row} freeway={freeway} />}
        </ModelsBySource>
      )}
    </>
  )
}
