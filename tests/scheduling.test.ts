import assert from 'node:assert/strict'
import { test } from 'node:test'
import { intervalLabel, review, type Schedule } from '../src/scheduling.ts'

const start = Date.UTC(2026, 1, 15, 12)
const minute = 60_000
const day = 24 * 60 * minute

for (const algorithm of ['FSRS', 'SM-2', 'Leitner'] as const) {
  test(`${algorithm} survives JSON storage and grading previews leave the card unchanged`, () => {
    let card = review(undefined, 3, algorithm, start)
    for (const grade of [3, 2, 4, 1, 3, 3] as const) {
      const saved = JSON.stringify(card)
      const next = review(JSON.parse(saved), grade, algorithm, card.due)
      assert.deepEqual(review(card, grade, algorithm, card.due), next)
      assert.equal(JSON.stringify(card), saved)
      assert.equal(next.reviews, card.reviews + 1)
      assert.ok(next.due > card.due)
      card = next
    }
  })
}

test('FSRS uses short learning steps before graduating a card', () => {
  const due = ([1, 2, 3, 4] as const).map(grade => review(undefined, grade, 'FSRS', start).due)
  assert.equal(due[0], start + minute)
  assert.ok(due[1] > due[0] && due[1] < due[2])
  assert.equal(due[2], start + 10 * minute)
  assert.ok(due[3] >= start + day)
  const first = review(undefined, 3, 'FSRS', start)
  const second = review(first, 3, 'FSRS', first.due)
  assert.ok(second.due >= first.due + day)
})

test('SM-2 follows 1, 6, 15 days for Good and restarts after a lapse', () => {
  let now = start
  let card: Schedule | undefined
  for (const days of [1, 6, 15]) {
    card = review(card, 3, 'SM-2', now)
    assert.equal(card.due, now + days * day)
    now = card.due
  }
  const missed = review(card, 1, 'SM-2', now)
  assert.equal(missed.due, now + minute)
  assert.equal(review(missed, 3, 'SM-2', missed.due).due, missed.due + day)
})

test('SM-2 ease responds to difficulty and has a floor', () => {
  let card = review(undefined, 4, 'SM-2', start)
  assert.ok(card.algorithm === 'SM-2' && card.ease > 2.5)
  for (let i = 0; i < 15; i++) card = review(card, 2, 'SM-2', card.due)
  assert.ok(card.algorithm === 'SM-2' && card.ease === 1.3)
})

test('Leitner holds, advances, skips, caps and resets boxes', () => {
  let card = review(undefined, 2, 'Leitner', start)
  assert.ok(card.algorithm === 'Leitner' && card.box === 1)
  for (const [grade, box] of [[3, 2], [2, 2], [4, 4], [4, 5], [3, 5], [1, 1]] as const) {
    const now: number = card.due
    card = review(card, grade, 'Leitner', now)
    assert.ok(card.algorithm === 'Leitner' && card.box === box)
    assert.equal(card.due - now, grade === 1 ? minute : day * 2 ** (box - 1))
  }
})

test('switching models preserves review totals without using unrelated state', () => {
  let card = review(undefined, 4, 'FSRS', start)
  for (const algorithm of ['Leitner', 'SM-2', 'FSRS'] as const) {
    const switched = review(card, 3, algorithm, card.due)
    assert.equal(switched.algorithm, algorithm)
    assert.equal(switched.reviews, card.reviews + 1)
    assert.equal(switched.due, review(undefined, 3, algorithm, card.due).due)
    card = switched
  }
})

test('interval labels stay compact across time units', () => {
  assert.deepEqual([-1, 1000, minute, 60 * minute, 2 * day].map(intervalLabel),
    ['Now', '<1m', '1m', '1h', '2d'])
})
