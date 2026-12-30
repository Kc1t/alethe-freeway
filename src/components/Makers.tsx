import { modelMark } from '../logos'
import { Logo } from './Logo'
import styles from './Makers.module.css'
import { isReady, type ModelRow } from './view'

/** Whose models a combo has, once each. The ones that cannot answer now are dimmed. */
export function Makers({ rows }: { rows: readonly ModelRow[] }) {
  const makers = new Map<string, { row: ModelRow; canAnswer: boolean }>()
  for (const row of rows) {
    const maker = modelMark(row.ref)?.src ?? row.name
    const canAnswer = isReady(row) || makers.get(maker)?.canAnswer === true
    makers.set(maker, { row, canAnswer })
  }
  return (
    <span className={styles.makers}>
      {[...makers].map(([maker, { row, canAnswer }]) => (
        <span key={maker} className={styles.maker} data-dim={canAnswer ? undefined : ''}>
          <Logo mark={modelMark(row.ref)} name={row.name} />
        </span>
      ))}
    </span>
  )
}
