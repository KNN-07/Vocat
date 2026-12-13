import { intervalLabel } from './scheduling'
import { createContext, useContext } from 'react'

import { AttachmentTooLarge, limitsMiB } from './attachments'
import en from './locales/en'
import vi from './locales/vi'

export const locales = { en: 'English', vi: 'Tiếng Việt' }
export type Locale = keyof typeof locales

export const dictionaries: Record<Locale, typeof en> = { en, vi }
export type Messages = typeof en
export const Language = createContext<Locale>('en')
export function useLanguage() {
  const locale = useContext(Language)
  const t = dictionaries[locale]
  const duration = (ms: number) => intervalLabel(ms).replace(/([mhd])$/, (_, unit: string) =>
    ' ' + (unit === 'm' ? t.min : unit === 'h' ? t.hours : t.daysShort))
  return { locale, t, duration }
}
export function format(template: string, value: number) {
  return template.replace('{n}', String(value))
}

export function mediaLimits(template: string) {
  return template.replace('{sourceImage}', String(limitsMiB.sourceImage))
    .replace('{image}', String(limitsMiB.image)).replace('{audio}', String(limitsMiB.audio))
}

export function mediaError(t: Messages, error: unknown, fallback = t.mediaError) {
  if (!(error instanceof AttachmentTooLarge)) return fallback
  return format(t[`${error.kind}Limit`], limitsMiB[error.kind])
}
