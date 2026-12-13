import type { Algorithm } from './scheduling'

export const defaults = {
  FSRS: { retention: 90, maximumDays: 36500, firstStep: 1, secondStep: 10, relearn: 10 },
  'SM-2': { initialEase: 250, minimumEase: 130, firstDays: 1, secondDays: 6, retryMinutes: 1, maximumDays: 36500 },
  Leitner: { box1: 1, box2: 2, box3: 4, box4: 8, box5: 16, retryMinutes: 1, easyJump: 2 },
}

export type Tuning = typeof defaults
export const algorithms = Object.keys(defaults) as Algorithm[]

const minutes = [1, 1439] as const
const days = [1, 36500] as const
export const bounds = {
  retention: [70, 99], maximumDays: days, firstStep: minutes, secondStep: minutes, relearn: minutes,
  initialEase: [101, 500], minimumEase: [101, 500], firstDays: days, secondDays: days, retryMinutes: minutes,
  box1: days, box2: days, box3: days, box4: days, box5: days, easyJump: [1, 4],
} as const
export type Parameter = keyof typeof bounds

export function boxDays(config: Tuning['Leitner']) {
  return [config.box1, config.box2, config.box3, config.box4, config.box5]
}

export function parameters(algorithm: Algorithm) {
  return Object.keys(defaults[algorithm]) as Parameter[]
}

export function tuningIssue(tuning: Tuning, algorithm: Algorithm) {
  const config: Record<string, number> = tuning[algorithm]
  for (const field of parameters(algorithm)) {
    const [min,max] = bounds[field]
    const value = config?.[field]
    if (!Number.isInteger(value) || value < min || value > max) return { field, min, max }
  }
  if (algorithm === 'FSRS' && config.firstStep >= config.secondStep) return 'stepOrder'
  if (algorithm === 'SM-2') {
    if (config.minimumEase > config.initialEase) return 'easeOrder'
    if (config.firstDays > config.secondDays || config.secondDays > config.maximumDays) return 'dayOrder'
  }
  if (algorithm === 'Leitner' && boxDays(tuning.Leitner).some((v,i,a) => i > 0 && v <= a[i-1])) return 'boxOrder'
}

// A missing or invalid section should not erase settings for other algorithms.
export function restoreTuning(saved: unknown, fallback = defaults): Tuning {
  const next = { ...fallback }
  if (saved && typeof saved === 'object') {
    for (const algorithm of algorithms) {
      if (!tuningIssue(saved as Tuning, algorithm)) {
        Object.assign(next, { [algorithm]: (saved as Tuning)[algorithm] })
      }
    }
  }
  return next
}
