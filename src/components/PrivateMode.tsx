import type { Combo } from '../combos'
import { setPrivate } from '../freeway'
import { host } from '../host'
import { Setting } from './Setting'
import type { Freeway } from './useFreeway'

type Props = { combo: Combo; freeway: Freeway }

/** Whether a combo may use models that train on the code. */
export function PrivateMode({ combo, freeway: { t, busy, status } }: Props) {
  const { Switch } = host().components
  const { id, isPrivate } = combo
  return (
    <Setting
      icon="lock"
      label={t('strict.label')}
      about={t(isPrivate ? 'strict.on' : 'strict.off')}
    >
      <Switch
        checked={isPrivate}
        label={t('strict.label')}
        disabled={busy || !status}
        onChange={(next) => void setPrivate(id, next)}
      />
    </Setting>
  )
}
