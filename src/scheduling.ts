import { algorithms, boxDays, defaults, tuningIssue, type Tuning } from './tuning.ts'
import { DefaultScheduler, type DefaultSchedulerCard } from 'ts-fsrs'

export type Grade = 1 | 2 | 3 | 4 // Again, Hard, Good, Easy
type Memory = Omit<DefaultSchedulerCard<'FSRS-6'>, 'dueAt' | 'lastReviewAt'>

export type Schedule = {
  due: number
  reviews: number
} & (
  | { algorithm: 'FSRS'; memory: Memory; lastReview: number }
  | { algorithm: 'SM-2'; streak: number; days: number; ease: number }
  | { algorithm: 'Leitner'; box: number }
)
export type Algorithm = Schedule['algorithm']

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

// Construct once per saved configuration. Previews and ratings use the same
// immutable configuration and deterministic FSRS model.
export async function createScheduler(tuning: Tuning) {
  if (algorithms.some(algorithm => tuningIssue(tuning, algorithm))) throw new RangeError('Invalid scheduling settings')
  const config = tuning.FSRS
  const fsrs = await DefaultScheduler({
    version: 'FSRS-6',
    desiredRetention: config.retention / 100,
    maximumInterval: config.maximumDays,
    learningSteps: [`${config.firstStep}m`, `${config.secondStep}m`],
    relearningSteps: [`${config.relearn}m`],
    enableFuzz: false,
  })
  return { fsrs, tuning }
}

export type Scheduler = Awaited<ReturnType<typeof createScheduler>>
export const defaultScheduler = await createScheduler(defaults)

// Preserve the lifetime review count when switching algorithms. Each model
// starts its own memory on the first review after the switch.
export function review(
  previous: Schedule | undefined,
  grade: Grade,
  algorithm: Algorithm,
  now: number,
  { fsrs, tuning }: Scheduler = defaultScheduler,
): Schedule {
  const reviews = (previous?.reviews ?? 0) + 1

  if (algorithm === 'FSRS') {
    const time = new Date(now)
    const card = previous?.algorithm === 'FSRS'
      ? { ...previous.memory, dueAt: new Date(previous.due), lastReviewAt: new Date(previous.lastReview) }
      : fsrs.newCard({ now: time })
    const { dueAt, lastReviewAt, ...memory } = fsrs.review({ card, grade, now: time }).card
    return { algorithm, reviews, due: dueAt.getTime(), lastReview: lastReviewAt?.getTime() ?? now, memory }
  }

  if (algorithm === 'Leitner') {
    // Hard holds a box, Good advances one and Easy uses the configured jump. Misses return
    // to box one with a brief retry before resuming the daily intervals.
    const config = tuning.Leitner
    const intervals = boxDays(config)
    const current = previous?.algorithm === 'Leitner' ? previous.box : 1
    const jump = grade === 4 ? config.easyJump : grade - 2
    const box = grade === 1 ? 1 : Math.min(intervals.length, current + jump)
    const interval = grade === 1 ? config.retryMinutes * minute : day * intervals[box - 1]
    return { algorithm, reviews, due: now + interval, box }
  }

  // SM-2 maps the four buttons to qualities 1, 3, 4 and 5.
  // https://super-memory.com/english/ol/sm2.htm
  const config = tuning['SM-2']
  const state = previous?.algorithm === 'SM-2' ? previous : { streak: 0, days: 0, ease: config.initialEase / 100 }
  const floor = config.minimumEase / 100
  const currentEase = Math.max(floor, state.ease)
  const quality = grade === 1 ? 1 : grade + 1
  const penalty = 5 - quality
  const ease = Math.max(floor, currentEase + (0.1 - penalty * (0.08 + penalty * 0.02)))
  const streak = grade === 1 ? 0 : state.streak + 1
  let days = 0
  if (streak === 1) days = config.firstDays
  if (streak === 2) days = config.secondDays
  if (streak > 2) days = Math.min(config.maximumDays, Math.ceil(state.days * currentEase))
  return { algorithm, reviews, due: now + (days ? days * day : config.retryMinutes * minute), streak, days, ease }
}

export function goodIntervals(algorithm: Algorithm, scheduler: Scheduler, now: number) {
  let state: Schedule | undefined
  return Array.from({ length: 4 }, () => {
    state = review(state, 3, algorithm, now, scheduler)
    const interval = state.due - now
    now = state.due
    return interval
  })
}

export function intervalLabel(ms: number): string {
  if (ms <= 0) return 'Now'
  if (ms < minute) return '<1m'
  if (ms < day && ms % hour === 0) return ms / hour + 'h'
  if (ms < day) return Math.round(ms / minute * 10) / 10 + 'm'
  return Math.round(ms / day) + 'd'
}
