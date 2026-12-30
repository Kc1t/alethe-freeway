import type { Mark } from '../logos'
import { Icon, type IconName } from './Icon'
import styles from './Logo.module.css'

type Props = {
  /** Null when nobody knows who made the model: its first letter stands in. */
  mark?: Mark | null
  /** For what has no mark of its own, such as a combo. */
  icon?: IconName
  name: string
  size?: 'row' | 'tile'
}

/** The official mark of a source or a maker. Decorative: the name is always written next to it. */
export function Logo({ mark, icon, name, size = 'row' }: Props) {
  return (
    <span className={styles.logo} data-size={size} aria-hidden="true">
      {icon ? (
        <Icon name={icon} size={size === 'tile' ? 20 : 15} />
      ) : !mark ? (
        <span className={styles.letter}>{name.charAt(0)}</span>
      ) : mark.mono ? (
        <span className={styles.mono} style={{ maskImage: `url("${mark.src}")` }} />
      ) : (
        <img src={mark.src} alt="" draggable={false} />
      )}
    </span>
  )
}
