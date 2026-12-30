import type { ReactNode } from 'react'

import { Icon, type IconName } from './Icon'
import styles from './Setting.module.css'

type Props = {
  icon: IconName
  label: string
  /** What it does the way it is set now. */
  about: string
  /** What changes it. */
  children: ReactNode
}

/** One of the settings that each combo has of its own. */
export function Setting({ icon, label, about, children }: Props) {
  return (
    <section className={styles.setting}>
      <h3>
        <Icon name={icon} />
        {label}
      </h3>
      {children}
      <p>{about}</p>
    </section>
  )
}
