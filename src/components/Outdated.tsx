import { host } from '../host'
import styles from './Panel.module.css'

/** For an Alethe from before Freeway, which has neither its commands nor the parts it draws with. */
export function Outdated() {
  const t = host().useT()
  return (
    <div className={styles.panel}>
      <section role="alert">{t('error.core')}</section>
    </div>
  )
}
