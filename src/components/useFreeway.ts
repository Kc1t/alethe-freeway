import { useSyncExternalStore } from 'react'

import type { Combo } from '../combos'
import { offersOf } from '../community'
import { getSnapshot, subscribe } from '../freeway'
import { host } from '../host'
import { isReady, viewOf, type ModelRow } from './view'

const KNOWN_ERRORS = [
  'opencode_missing',
  'opencode_outdated',
  'freeway_file_not_managed',
  'freeway_none_private',
  'freeway_empty_combo',
  'freeway_key_invalid',
  'freeway_key_refused',
  'freeway_key_not_saved',
  'freeway_key_waiting',
  'freeway_key_filtered',
  'freeway_unknown_source',
]

const TOKENS = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 0 })

export type Freeway = ReturnType<typeof useFreeway>

/** What is known about Freeway now, ready to be shown in the language of the app. */
export function useFreeway() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot)
  const t = host().useT()
  const locale = host().locale()

  const explain = (code: string): string => {
    if (KNOWN_ERRORS.includes(code)) return t(`error.${code}`)
    if (/command opencode_freeway_\w+ not found/i.test(code)) return t('error.core')
    return t('error.unknown', { error: code })
  }

  return {
    ...snapshot,
    ...viewOf(snapshot, Date.now()),
    t,
    explain,
    comboName: ({ name }: Combo) => name || t('combo.recommended'),
    /** "5 of 8 ready", or how many there are when all of them are. */
    readiness: (rows: readonly ModelRow[]): string => {
      const count = rows.length
      const ready = rows.filter(isReady).length
      if (count === 0) return t('combo.none')
      if (ready < count) return t('combo.ready', { ready, count })
      return t(count === 1 ? 'source.readyOne' : 'source.ready', { count })
    },
    /** The combos that people shared. */
    offers: offersOf(snapshot.community, snapshot.catalog, locale),
    clock: (at: number) =>
      new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
    day: (date: string, options?: Intl.DateTimeFormatOptions) =>
      new Date(date).toLocaleDateString(locale, options),
    /** 200000 → "200K". Written this way in every language, as the makers do. */
    compact: (tokens: number) => TOKENS.format(tokens),
  }
}
