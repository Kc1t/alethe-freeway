import { addCombo, changeCombo, newCombo, type Combo } from './combos'
import { edit, getSnapshot, showPage } from './freeway'
import { host } from './host'

/** Adds a combo and shows its page. */
export function createCombo(fields: Omit<Combo, 'id'>): void {
  const combo = newCombo(getSnapshot().setup, fields)
  edit((setup) => addCombo(setup, combo))
  showPage({ kind: 'combo', id: combo.id })
}

/** Our list stays as it is: a copy of it becomes a combo of the person's own. */
export const copyCombo = (combo: Combo, refs: readonly string[]): void =>
  createCombo({ ...combo, name: combo.name || host().t('combo.mine'), order: refs })

/**
 * Gives a combo another order. Ours stays as it is: the first change to it makes a copy, which
 * takes its place where ours was in use.
 */
export function setOrder(combo: Combo, order: readonly string[]): void {
  if (combo.order) {
    edit((setup) => changeCombo(setup, combo.id, { order }))
    return
  }
  const { t, ui } = host()
  const mine = newCombo(getSnapshot().setup, { ...combo, name: t('combo.mine'), order })
  edit((setup) => ({
    ...addCombo(setup, mine),
    active: setup.active === combo.id ? mine.id : setup.active,
  }))
  showPage({ kind: 'combo', id: mine.id })
  ui.toast({ title: t('combo.created', { name: mine.name }), body: t('combo.createdAbout') })
}
