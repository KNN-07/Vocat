import assert from 'node:assert/strict'
import test from 'node:test'
import { activity, overview } from '../src/insights.ts'
import { dateKey } from '../src/study.ts'
import { starters } from '../src/starters.ts'
import type { Schedule } from '../src/scheduling.ts'

const today = new Date(2026, 0, 2, 14)
const time = (n: number, hour = 12) => new Date(2026, 0, 2 + n, hour)
const scheduled = (date: Date): Schedule => ({ algorithm: 'Leitner', reviews: 4, due: date.getTime(), box: 2 })

test('history includes today, counts repeat ratings and respects each calendar cutoff', () => {
  const days = Object.fromEntries([1, 0, -6, -7, -29, -30, -89, -90].map(n => [dateKey(time(n)), 3]))
  for (const [period, active] of [[7,2], [30,4], [90,6]] as const) {
    const result = activity(days, today, period)
    assert.equal(result.points.length, period)
    assert.equal(dateKey(result.points[0].date),dateKey(time(1-period)))
    assert.equal(dateKey(result.points.at(-1)!.date),dateKey(today))
    assert.equal(result.total, 3 * active)
    assert.equal(result.activeDays, active)
  }
})

test('empty history, empty library and new cards have no scheduled reviews', () => {
  assert.equal(activity({},today,90).total,0)
  assert.equal(overview([],{},today).total,0)
  const result = overview(starters,{},today)
  assert.equal(result.total,108)
  assert.equal(result.studied,0)
  assert.deepEqual(result.week.map(d=>d.count),Array(7).fill(0))
})

test('vocabulary counts unique words, forecast rolls overdue into today and excludes day eight', () => {
  const [a,b,c,d,e,f] = starters[0].cards
  const foreign = starters[1].cards[0]
  const result = overview(starters,{
    [a.id]: scheduled(time(-4)), [b.id]: scheduled(today), [c.id]: scheduled(time(0,23)),
    [d.id]: scheduled(time(1,0)), [e.id]: scheduled(time(6,23)), [f.id]: scheduled(time(7,0)),
    [foreign.id]: scheduled(time(2)), removed:scheduled(time(-1)),
  },today)
  assert.equal(result.studied,7)
  assert.equal(result.due,2)
  assert.deepEqual(result.breakdown.map(r=>[r.studied,r.due]),[[6,2],[1,0],[0,0]])
  assert.deepEqual(result.week.map(d=>d.count),[3,1,1,0,0,0,1])
})

test('local dates stay consecutive through clock changes', () => {
  const points = activity({},new Date(2026,2,11,0,15),7).points
  assert.deepEqual(points.map(p=>p.date.getDate()),[5,6,7,8,9,10,11])
})
