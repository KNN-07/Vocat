import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyQueue, dateKey, streak } from '../src/study.ts'
import { starters } from '../src/starters.ts'
import type { Progress } from '../src/types.ts'
import { review } from '../src/scheduling.ts'

const today = new Date(2026,11,31,23,58)
const now = today.getTime()
const tomorrow = new Date(2027,0,1,0,1)
const date = dateKey(today)
const empty: Progress = { days: {}, schedules: {} }

test('daily goal distributes new words across packs and respects local midnight', () => {
  const queue = dailyQueue(starters, empty, 20, now)
  assert.deepEqual(starters.map(p => queue.filter(item => item.pack.id === p.id).length), [7,7,6])
  const progress = { ...empty, days: { [date]:20 } }
  assert.equal(dailyQueue(starters, progress, 20, now).length, 0)
  assert.equal(dailyQueue(starters, progress, 20, tomorrow.getTime()).length, 20)
})

test('due reviews take precedence even after the daily goal and appear oldest first', () => {
  const [a,b,c] = starters[0].cards
  const state = {
    days: { [date]: 20 },
    schedules: {
      [a.id]: review(undefined,1,'SM-2',now - 60_000),
      [b.id]: review(undefined,1,'FSRS',now - 300_000),
      [c.id]: review(undefined,1,'Leitner',now),
    },
  }
  assert.deepEqual(dailyQueue(starters,state,20,now).map(i=>i.card),[b,a])
  assert.deepEqual(dailyQueue(starters,state,20,now+60_000).map(i=>i.card),[b,a,c])
})

test('streak continues through today, breaks after a missed day', () => {
  const days = { [date]:3 }
  assert.equal(streak(days,today),1)
  assert.equal(streak(days,tomorrow),1)
  assert.equal(streak(days,new Date(2027,0,2)),0)
  assert.equal(streak({...days,[dateKey(tomorrow)]:1},tomorrow),2)
})
