import test from 'node:test'
import assert from 'node:assert/strict'
import { createScheduler, defaultScheduler, goodIntervals, intervalLabel, review } from '../src/scheduling.ts'
import { algorithms, defaults, restoreTuning, tuningIssue } from '../src/tuning.ts'

const now = Date.UTC(2026, 11, 13)
const minute = 60000
const day = 1440 * minute

test('FSRS uses both custom learning steps, retention, maximum interval and lapse delay', async () => {
  const low = await createScheduler({ ...defaults, FSRS: { ...defaults.FSRS, retention: 80 } })
  const high = await createScheduler({ ...defaults, FSRS: { ...defaults.FSRS, retention: 95 } })
  assert(review(undefined,4,'FSRS',now,high).due < review(undefined,4,'FSRS',now,low).due)
  const scheduler = await createScheduler({
    ...defaults, FSRS: { retention: 80, maximumDays: 3, firstStep: 3, secondStep: 90, relearn: 45 },
  })
  assert.equal(review(undefined,1,'FSRS',now,scheduler).due, now + 3 * minute)
  assert.equal(review(undefined,3,'FSRS',now,scheduler).due, now + 90 * minute)
  const graduate = review(undefined,4,'FSRS',now,scheduler)
  assert.equal(graduate.due, now + 3 * day)
  assert.equal(review(graduate,1,'FSRS',graduate.due,scheduler).due, graduate.due + 45 * minute)
  const old = review(undefined,3,'FSRS',now)
  assert.equal(review(old,3,'FSRS',old.due,scheduler).reviews, 2)
  assert.equal(old.due, now + 10 * minute)
})

test('SM-2 applies the ease floor, initial intervals, retry and interval cap', async () => {
  const scheduler = await createScheduler({
    ...defaults, 'SM-2': { initialEase: 200, minimumEase: 195, firstDays: 2, secondDays: 7, maximumDays: 20, retryMinutes: 15 },
  })
  assert.deepEqual(goodIntervals('SM-2',scheduler,now), [2,7,14,20].map(n=>n*day))
  const hard = review(undefined,2,'SM-2',now,scheduler)
  assert(hard.algorithm === 'SM-2' && hard.ease === 1.95)
  assert.equal(review(hard,1,'SM-2',hard.due,scheduler).due, hard.due + 15*minute)
})

test('Leitner uses all five custom boxes and configurable Easy and Again behavior', async () => {
  const scheduler = await createScheduler({
    ...defaults, Leitner: { box1:2, box2:4, box3:7, box4:15, box5:45, easyJump:3, retryMinutes:6 },
  })
  assert.deepEqual(goodIntervals('Leitner',scheduler,now), [4,7,15,45].map(n=>n*day))
  assert.equal(review(undefined,2,'Leitner',now,scheduler).due, now + 2*day)
  const easy = review(undefined,4,'Leitner',now,scheduler)
  assert.equal(easy.due,now + 15*day)
  assert.equal(review(easy,1,'Leitner',easy.due,scheduler).due,easy.due+6*minute)
})

test('legacy preferences load the same defaults and invalid sections recover independently', () => {
  assert.deepEqual(restoreTuning(undefined), defaults)
  const custom = {...defaults.Leitner, retryMinutes: 30}
  assert.deepEqual(restoreTuning({ FSRS:{retention:99}, Leitner:custom }), {...defaults,Leitner:custom})
  for (const name of algorithms) {
    assert.equal(tuningIssue(defaults, name), undefined)
    assert(goodIntervals(name,defaultScheduler,now).every(ms=>ms>0))
  }
})

test('invalid limits, step order, ease, intervals and boxes cannot reach a scheduler', async () => {
  for (const tuning of [
    { ...defaults, FSRS: { ...defaults.FSRS, retention: 100 } },
    { ...defaults, FSRS: { ...defaults.FSRS, firstStep: 10 } },
    { ...defaults, 'SM-2': { ...defaults['SM-2'], minimumEase: 260 } },
    { ...defaults, 'SM-2': { ...defaults['SM-2'], maximumDays: 3 } },
    { ...defaults, Leitner: { ...defaults.Leitner, box2: 4 } },
    { ...defaults, Leitner: { ...defaults.Leitner, easyJump: 0 } },
    { ...defaults, Leitner: { ...defaults.Leitner, retryMinutes: 1.5 } },
  ]) {
    await assert.rejects(createScheduler(tuning), RangeError)
    assert.deepEqual(restoreTuning(tuning), defaults)
  }
})

test('interval labels preserve non-hour delays and half-minute learning steps', () => {
  assert.equal(intervalLabel(90 * minute), '90m')
  assert.equal(intervalLabel(5.5 * minute), '5.5m')
})
