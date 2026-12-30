import { changeCombo, type Combo } from '../combos'
import { edit } from '../freeway'
import { host } from '../host'
import { Setting } from './Setting'
import type { Freeway } from './useFreeway'
import styles from './WaitLimit.module.css'

const AUTOMATIC = 'auto'
/** In seconds. Models that work can take over ten to start, and are paused when they are cut off. */
const CHOICES = [15, 30, 60, 120, 300]
const MINUTE = 60

type Props = { combo: Combo; freeway: Freeway }

/** How long a model of a combo may take to start before the next one gets the task. */
export function WaitLimit({ combo, freeway: { t, busy } }: Props) {
  const { Dropdown } = host().components
  const { id, wait } = combo
  const nameOf = (seconds: number) =>
    seconds < MINUTE
      ? t('wait.seconds', { count: seconds })
      : t(seconds === MINUTE ? 'wait.minute' : 'wait.minutes', { count: seconds / MINUTE })

  return (
    <Setting icon="clock" label={t('wait.label')} about={t(wait ? 'wait.about' : 'wait.autoAbout')}>
      <div className={styles.choice}>
        <Dropdown
          value={wait ? String(wait) : AUTOMATIC}
          options={[
            { value: AUTOMATIC, label: t('wait.auto') },
            ...CHOICES.map((seconds) => ({ value: String(seconds), label: nameOf(seconds) })),
          ]}
          ariaLabel={t('wait.label')}
          disabled={busy}
          onChange={(value) => {
            const next = value === AUTOMATIC ? undefined : Number(value)
            edit((setup) => changeCombo(setup, id, { wait: next }))
          }}
        />
      </div>
    </Setting>
  )
}
