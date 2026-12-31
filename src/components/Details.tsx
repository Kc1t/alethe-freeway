import { useState } from 'react'

import type { Group } from '../catalog'
import { showPage, type Page } from '../freeway'
import { host } from '../host'
import { sourceMark } from '../logos'
import combo from './Combo.module.css'
import { ComboPage } from './ComboPage'
import styles from './Details.module.css'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { ModelsPage } from './ModelsPage'
import { NewCombo } from './NewCombo'
import { Problem } from './Problem'
import { SourcePage } from './SourcePage'
import { SourceStatus } from './SourceStatus'
import { useFreeway, type Freeway } from './useFreeway'
import { isShown, search, type SourceView } from './view'

const WIDTH = 1040
/** The groups of providers that a word sets apart, below the ones to count on. */
const APART: readonly Group[] = ['unsure', 'over']

/** The window with every combo, model and source, for whoever wants more than the panel shows. */
export function Details() {
  const { Input, Modal } = host().components
  const freeway = useFreeway()
  const { t, page, sources, catalog, active, modelsFor } = freeway
  const [term, setTerm] = useState('')
  // Each page starts from its top and without what was open in the one before.
  const [visit, setVisit] = useState(0)
  const name = term.trim().toLowerCase()
  const searching = name !== ''
  const showsModels = searching || page.kind === 'models'
  const models = modelsFor(active)
  const found = search(models, term)
  const listed = searching
    ? sources.filter(
        (source) =>
          source.name.toLowerCase().includes(name) ||
          found.some(({ sourceId }) => sourceId === source.id),
      )
    : sources

  const open = (next: Page) => {
    setTerm('')
    setVisit(visit + 1)
    showPage(next)
  }

  return (
    <Modal
      title={t('details.title')}
      width={WIDTH}
      footer={
        <p className={styles.updated}>
          {t('list.updated', { date: freeway.day(catalog.updatedAt) })}
        </p>
      }
    >
      <div className={styles.layout}>
        <nav className={styles.nav} aria-label={t('details.title')}>
          <div className={styles.search}>
            <Icon name="search" />
            <Input
              value={term}
              placeholder={t('details.search')}
              aria-label={t('details.search')}
              onChange={(event) => setTerm(event.target.value)}
            />
          </div>
          <div className={styles.pages}>
            {!searching && <Combos freeway={freeway} page={page} onOpen={open} />}
            <section aria-label={t('models.group')}>
              <h3>{t('models.group')}</h3>
              <button
                type="button"
                className={styles.page}
                aria-current={!searching && showsModels ? 'page' : undefined}
                onClick={() => open({ kind: 'models' })}
              >
                <Logo icon="list" name="" />
                <span>{t('models.all')}</span>
                <span className={styles.count}>{models.filter(isShown).length}</span>
              </button>
            </section>
            {listed.length > 0 && (
              <Sources
                sources={listed}
                current={!searching && page.kind === 'source' ? page.id : undefined}
                freeway={freeway}
                onOpen={open}
              />
            )}
          </div>
        </nav>
        <div className={styles.content} key={searching ? 'search' : visit} data-scroller>
          <Problem freeway={freeway} />
          {showsModels ? (
            <ModelsPage rows={found} isSearch={searching} freeway={freeway} onOpen={open} />
          ) : (
            <Content freeway={freeway} page={page} onOpen={open} />
          )}
        </div>
      </div>
    </Modal>
  )
}

type PageProps = { freeway: Freeway; page: Page; onOpen: (page: Page) => void }

function Combos({ freeway, page, onOpen }: PageProps) {
  const { t, setup, active, chosen, enabled, comboName } = freeway
  return (
    <section aria-label={t('combo.title')}>
      <h3>{t('combo.title')}</h3>
      {setup.combos.map((item) => (
        <button
          key={item.id}
          type="button"
          className={styles.page}
          aria-current={page.kind === 'combo' && page.id === item.id ? 'page' : undefined}
          onClick={() => onOpen({ kind: 'combo', id: item.id })}
        >
          <Logo icon="combo" name={comboName(item)} />
          <span>{comboName(item)}</span>
          {item.isPrivate && (
            <span className={combo.lock} role="img" aria-label={t('strict.label')}>
              <Icon name="lock" size={11} />
            </span>
          )}
          {enabled && !chosen && item.id === active.id && (
            <span className={combo.dot} role="img" aria-label={t('now.using')} />
          )}
        </button>
      ))}
      <button
        type="button"
        className={styles.page}
        aria-current={page.kind === 'newCombo' ? 'page' : undefined}
        onClick={() => onOpen({ kind: 'newCombo' })}
      >
        <Logo icon="plus" name="" />
        <span>{t('combo.new')}</span>
      </button>
    </section>
  )
}

type SourcesProps = {
  sources: SourceView[]
  current?: string
  freeway: Freeway
  onOpen: (page: Page) => void
}

function Sources({ sources, current, freeway, onOpen }: SourcesProps) {
  const { t } = freeway
  const list = (wanted: Group) =>
    sources
      .filter(({ group }) => group === wanted)
      .map(({ id, name, state }) => (
        <button
          key={id}
          type="button"
          className={styles.page}
          aria-current={id === current ? 'page' : undefined}
          onClick={() => onOpen({ kind: 'source', id })}
        >
          <Logo mark={sourceMark(id)} name={name} />
          <span>{name}</span>
          <SourceStatus state={state} freeway={freeway} />
        </button>
      ))
  return (
    <section aria-label={t('source.group')}>
      <h3>{t('source.group')}</h3>
      {list('sure')}
      {APART.map((group) => {
        const members = list(group)
        if (members.length === 0) return null
        return (
          <div key={group} role="group" aria-label={t(`group.${group}`)}>
            <h4>{t(`group.${group}`)}</h4>
            {members}
          </div>
        )
      })}
    </section>
  )
}

function Content({ freeway, page, onOpen }: PageProps) {
  const { sources, setup, active } = freeway
  if (page.kind === 'newCombo') return <NewCombo freeway={freeway} />
  const comboOf = (wanted?: string) => setup.combos.find(({ id }) => id === wanted)
  if (page.kind === 'source') {
    const source = sources.find(({ id }) => id === page.id)
    const combo = comboOf(page.combo)
    if (source) {
      return <SourcePage source={source} freeway={freeway} combo={combo} onOpen={onOpen} />
    }
  }
  const combo = (page.kind === 'combo' && comboOf(page.id)) || active
  return <ComboPage combo={combo} freeway={freeway} onOpen={onOpen} />
}
