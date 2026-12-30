import { Icon, type IconName } from './Icon'
import styles from './SourceStatus.module.css'
import type { Freeway } from './useFreeway'
import type { SourceState } from './view'

const SIGNS: Partial<Record<SourceState['kind'], IconName>> = { needsKey: 'key', blocked: 'lock' }

/** How much a source gives right now, or a sign of what stands in the way. */
export function SourceStatus({
  state,
  freeway: { t, clock },
}: {
  state: SourceState
  freeway: Freeway
}) {
  if (state.kind === 'none') return null
  const text =
    state.kind === 'ready'
      ? t(state.count === 1 ? 'source.readyOne' : 'source.ready', { count: state.count })
      : state.kind === 'paused'
        ? t('source.paused', { time: clock(state.backAt) })
        : t(`source.${state.kind}`)
  const sign = SIGNS[state.kind]
  const short =
    state.kind === 'ready' ? state.count : state.kind === 'paused' ? clock(state.backAt) : null

  return (
    <span className={styles.status} data-kind={state.kind} title={text}>
      <span className={styles.sign} aria-hidden="true">
        {sign ? <Icon name={sign} size={12} /> : short}
      </span>
      <span className={styles.srOnly}>{text}</span>
    </span>
  )
}
