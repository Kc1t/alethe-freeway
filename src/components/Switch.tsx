import styles from './Switch.module.css'

type Props = {
  checked: boolean
  label: string
  disabled: boolean
  onChange: (next: boolean) => void
}

/** Same look as Alethe's own switch, which the host does not hand to plugins. */
export function Switch({ checked, label, disabled, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={styles.switch}
      onClick={() => onChange(!checked)}
    />
  )
}
