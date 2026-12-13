import { dateKey } from './study.ts'
import type { Pack, Progress } from './types'

export type Period = 7 | 30 | 90

// Shift by calendar date, since a local day can be 23 or 25 hours long.
function offset(today: Date, days: number) {
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + days, 12)
}

export function activity(days: Progress['days'], today: Date, period: Period) {
  const points = Array.from({ length: period }, (_, i) => {
    const date = offset(today, i + 1 - period)
    return { date, count: days[dateKey(date)] ?? 0 }
  })
  return {
    points,
    total: points.reduce((sum, point) => sum + point.count, 0),
    activeDays: points.filter(point => point.count > 0).length,
  }
}

export function overview(packs: Pack[], schedules: Progress['schedules'], today: Date) {
  const week = Array.from({ length: 7 }, (_, i) => ({ date: offset(today, i), count: 0 }))
  const byDate = new Map(week.map(point => [dateKey(point.date), point]))
  const now = today.getTime()
  let studied = 0
  let total = 0
  let due = 0
  const breakdown = packs.map(pack => {
    let seen = 0
    let ready = 0
    for (const card of pack.cards) {
      const state = schedules[card.id]
      if (!state) continue
      seen++
      if (state.due <= now) ready++
      // Each scheduled card appears once, including overdue cards in today.
      const point = state.due <= now ? week[0] : byDate.get(dateKey(new Date(state.due)))
      if (point) point.count++
    }
    total += pack.cards.length
    studied += seen
    due += ready
    return { pack, total: pack.cards.length, studied: seen, due: ready }
  })
  return { total, studied, due, breakdown, week }
}
