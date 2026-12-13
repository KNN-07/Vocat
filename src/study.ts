import type { Pack, Progress, StudyItem } from './types'

export function dateKey(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
}

export function streak(days: Progress['days'], today: Date) {
  const day = new Date(today)
  if (!days[dateKey(day)]) day.setDate(day.getDate() - 1)
  let count = 0
  while (days[dateKey(day)]) {
    count++
    day.setDate(day.getDate() - 1)
  }
  return count
}

// Always honor overdue cards. Fill the rest of the goal evenly across packs.
export function dailyQueue(packs: Pack[], progress: Progress, goal: number, now: number) {
  const due: StudyItem[] = []
  const unseen = packs.map(pack => {
    const fresh = []
    for (const card of pack.cards) {
      const state = progress.schedules[card.id]
      if (!state) fresh.push({ pack, card })
      else if (state.due <= now) due.push({ pack, card })
    }
    return fresh
  })
  due.sort((a, b) => progress.schedules[a.card.id].due - progress.schedules[b.card.id].due)
  const done = progress.days[dateKey(new Date(now))] ?? 0
  for (let i = 0; due.length + done < goal; i++) {
    const before = due.length
    for (const cards of unseen) {
      if (cards[i]) due.push(cards[i])
      if (due.length + done >= goal) break
    }
    if (before === due.length) break
  }
  return due
}
