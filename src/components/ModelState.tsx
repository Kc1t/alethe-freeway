import { host } from '../host'
import styles from './ModelState.module.css'
import type { Freeway } from './useFreeway'
import type { ModelRow, RowState } from './view'

type Props = {
  row: ModelRow
  freeway: Freeway
  /** Asks for the key this model needs. Without it the row only says that one is missing. */
  onAskKey?: () => void
  /** Whether the key is being asked for right below. */
  isAsking?: boolean
}

/** Whether a model is in use, or why it cannot be. A model that is ready needs no words. */
export function ModelState({ row, freeway: { t, clock }, onAskKey, isAsking }: Props) {
  const { Button } = host().components
  const { state, sourceName } = row
  if (state.kind === 'ready') return null
  if (state.kind === 'needsKey' && onAskKey) {
    return (
      <Button
        type="button"
        size="sm"
        className={styles.ask}
        aria-label={t('key.setUpNamed', { name: sourceName })}
        aria-expanded={isAsking}
        onClick={onAskKey}
      >
        {t('key.setUp')}
      </Button>
    )
  }
  const reason: Record<Exclude<RowState['kind'], 'ready' | 'paused'>, string> = {
    current: t('now.using'),
    blocked: t('model.blocked'),
    needsKey: t('source.needsKey'),
    noTools: t('model.noTools'),
    missing: t('source.missing'),
  }
  return (
    <span className={styles.state} data-kind={state.kind}>
      {state.kind === 'paused'
        ? t('source.paused', { time: clock(state.backAt) })
        : reason[state.kind]}
    </span>
  )
}
