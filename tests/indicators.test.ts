import test from 'node:test'
import assert from 'node:assert/strict'
import { sma, ema, rsi, bollinger, atr, obv, macd, stochastic, adx, psar, vwap } from '../src/renderer/modules/indicators/calc.ts'
import type { Candle } from '../src/shared/types.ts'

const near = (a: number | null, b: number, eps = 1e-9) => { assert.ok(a !== null && Math.abs(a - b) < eps, `${a} !~ ${b}`) }
const mk = (n: number, f: (i: number) => [number, number, number, number, number]): Candle[] =>
  Array.from({ length: n }, (_, i) => { const [o, h, l, c, v] = f(i); return { time: 1_700_000_000 + i * 60, open: o, high: h, low: l, close: c, volume: v } })

test('SMA', () => {
  const r = sma([1, 2, 3, 4, 5], 3)
  assert.deepEqual(r, [null, null, 2, 3, 4])
})
test('EMA: seed = SMA, затем рекуррентно', () => {
  const r = ema([1, 2, 3, 4, 5], 3)
  near(r[2], 2); near(r[3], 3); near(r[4], 4) // линейный ряд, k=0.5
})
test('RSI: значение сверено независимым расчётом (Python)', () => {
  const d = [44.3389, 44.0902, 44.1497, 43.6124, 44.3278, 44.8264, 45.0955, 45.4245, 45.8433, 46.0826, 45.8931, 46.0328, 45.614, 46.282, 46.0328, 45.8931]
  const r = rsi(d, 14)
  assert.equal(r[13], null)
  near(r[14], 67.0039551085145, 1e-9)
})
test('RSI: монотонный рост = 100', () => { near(rsi([1, 2, 3, 4, 5, 6], 3)[5], 100) })
test('Bollinger: константа → нулевая ширина', () => {
  const b = bollinger([5, 5, 5, 5, 5], 3, 2)
  near(b.up[4], 5); near(b.lo[4], 5)
})
test('ATR: постоянный диапазон', () => {
  const c = mk(30, () => [10, 12, 10, 11, 100])
  near(atr(c, 14)[29], 2)
})
test('OBV', () => {
  const c = mk(4, (i) => [0, 0, 0, [10, 11, 10, 10][i], 5])
  assert.deepEqual(obv(c), [0, 5, 0, 0])
})
test('MACD: константа → нули', () => {
  const m = macd(Array(60).fill(10), 12, 26, 9)
  near(m.line[59], 0); near(m.signal[59], 0); near(m.hist[59], 0)
})
test('Stochastic: закрытие на максимуме = 100', () => {
  const c = mk(20, (i) => [i, i + 1, i, i + 1, 1])
  near(stochastic(c, 14, 3, 1).k[19], 100)
})
test('ADX: сильный тренд даёт высокий ADX и +DI > −DI', () => {
  const c = mk(80, (i) => [i, i + 1, i - 0.2, i + 0.9, 1])
  const a = adx(c, 14)
  assert.ok((a.adx[79] as number) > 50)
  assert.ok((a.pdi[79] as number) > (a.mdi[79] as number))
})
test('PSAR: при росте точки ниже цены', () => {
  const c = mk(30, (i) => [i, i + 1, i - 0.5, i + 0.8, 1])
  const s = psar(c, 0.02, 0.2)
  assert.ok((s[29] as number) < c[29].low)
})
test('VWAP: сброс по дням', () => {
  const c: Candle[] = [
    { time: 0, open: 1, high: 1, low: 1, close: 1, volume: 1 },
    { time: 86400, open: 5, high: 5, low: 5, close: 5, volume: 1 }
  ]
  near(vwap(c, true)[1], 5); near(vwap(c, false)[1], 3)
})
