import { useState, type FormEvent } from 'react'

import { MAX_NAME } from '../combos'
import { host } from '../host'
import styles from './Combo.module.css'
import type { Freeway } from './useFreeway'

type Props = {
  freeway: Freeway
  name: string
  onDone: (name: string) => void
  onCancel: () => void
}

/** Asks for another name for a combo. */
export function ComboName({ freeway: { t, busy }, name, onDone, onCancel }: Props) {
  const { Button, Input } = host().components
  const [value, setValue] = useState(name)

  const finish = (event: FormEvent) => {
    event.preventDefault()
    if (value.trim()) onDone(value.trim())
  }

  return (
    <form className={styles.name} onSubmit={finish}>
      <Input
        autoFocus
        value={value}
        maxLength={MAX_NAME}
        placeholder={t('combo.name')}
        aria-label={t('combo.name')}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setValue(event.target.value)}
      />
      <Button type="submit" variant="primary" disabled={busy || !value.trim()}>
        {t('combo.save')}
      </Button>
      <Button type="button" onClick={onCancel}>
        {t('combo.cancel')}
      </Button>
    </form>
  )
}
