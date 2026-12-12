import test from 'node:test'
import assert from 'node:assert/strict'
import { aggregateCandles, bucketKey, mergeCandles } from '../src/renderer/modules/marketdata/aggregate.ts'
import { TF_SPECS } from '../src/renderer/modules/marketdata/timeframes.ts'
import { TimeMapper } from '../src/renderer/modules/charts/timeMapper.ts'
import { fibPrice, defaultFibLevels } from '../src/renderer/modules/drawing/fibonacci.ts'
import { regression, distToSegment } from '../src/renderer/modules/drawing/geometry.ts'
import { parseICS } from '../src/renderer/modules/calendar/ics.ts'
import type { Candle } from '../src/shared/types.ts'

const day = Date.UTC(2026, 0, 12) / 1000
const c = (t: number, o: number, h: number, l: number, cl: number, v = 1): Candle => ({ time: t, open: o, high: h, low: l, close: cl, volume: v })

test('агрегация 5m из 1m', () => {
  const src = [c(day + 36000, 1, 2, 1, 2), c(day + 36060, 2, 5, 2, 3), c(day + 36300, 3, 3, 0, 1)]
  const r = aggregateCandles(src, TF_SPECS['5m'])
  assert.equal(r.length, 2)
  assert.deepEqual(r[0], { time: day + 36000, open: 1, high: 5, low: 1, close: 3, volume: 2 })
  assert.equal(r[1].low, 0)
})
test('2H привязана к 10:00', () => {
  assert.equal(bucketKey(day + 11 * 3600, 7200, true), day + 10 * 3600)
  assert.equal(bucketKey(day + 12 * 3600, 7200, true), day + 12 * 3600)
  assert.equal(bucketKey(day + 9.9 * 3600, 7200, true), day + 10 * 3600)
})
test('merge: новые данные перекрывают старые', () => {
  const r = mergeCandles([c(1, 1, 1, 1, 1), c(2, 1, 1, 1, 1)], [c(2, 9, 9, 9, 9), c(3, 1, 1, 1, 1)])
  assert.equal(r.length, 3); assert.equal(r[1].close, 9)
})
test('TimeMapper: туда-обратно, интерполяция и экстраполяция', () => {
  const m = new TimeMapper([0, 60, 120, 180])
  assert.equal(m.indexOf(90), 1.5); assert.equal(m.timeAt(1.5), 90)
  assert.equal(m.indexOf(240), 4); assert.equal(m.timeAt(5), 300)
  assert.equal(m.indexOf(-60), -1)
})
test('Fibonacci: ретрейсмент 0 у второй точки, 1 у первой', () => {
  const pts = [{ time: 0, price: 100 }, { time: 1, price: 200 }]
  assert.equal(fibPrice('fibRetr', pts, 0), 200)
  assert.equal(fibPrice('fibRetr', pts, 1), 100)
  assert.equal(fibPrice('fibRetr', pts, 0.5), 150)
  assert.equal(fibPrice('fibProj', pts, 1), 300)
  const ext = [...pts, { time: 2, price: 150 }]
  assert.equal(fibPrice('fibExt', ext, 1), 250)
  assert.ok(defaultFibLevels('fibRetr').some((l) => l.value === 0.618 && l.visible))
})
test('геометрия', () => {
  const r = regression([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }])
  assert.ok(Math.abs(r.slope - 2) < 1e-9 && r.sd < 1e-9)
  assert.equal(distToSegment({ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 2, y: 0 }), 1)
})
test('ICS', () => {
  const ev = parseICS('BEGIN:VEVENT\r\nSUMMARY:Заседание\r\nDTSTART:20261218T103000Z\r\nEND:VEVENT', 'test')
  assert.equal(ev.length, 1); assert.equal(ev[0].start, '2026-12-18T10:30:00Z')
})
