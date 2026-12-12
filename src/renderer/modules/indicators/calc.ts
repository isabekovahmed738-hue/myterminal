import type { Candle } from '../../../shared/types.ts'

export type Num = number | null
const nulls = (n: number): Num[] => new Array<Num>(n).fill(null)

/** Простая скользящая средняя. Окно считается валидным, только если все p значений не null. */
export function sma(v: Num[], p: number): Num[] {
  const out = nulls(v.length)
  let sum = 0, bad = 0
  for (let i = 0; i < v.length; i++) {
    const x = v[i]
    if (x === null) bad++; else sum += x
    if (i >= p) {
      const y = v[i - p]
      if (y === null) bad--; else sum -= y
    }
    if (i >= p - 1 && bad === 0) out[i] = sum / p
  }
  return out
}

/** EMA: первое значение — SMA первых p валидных точек, далее рекуррентно (k = 2/(p+1)). */
export function ema(v: Num[], p: number): Num[] {
  const out = nulls(v.length)
  const k = 2 / (p + 1)
  let prev: number | null = null, run = 0, cnt = 0
  for (let i = 0; i < v.length; i++) {
    const x = v[i]
    if (x === null) { prev = null; run = 0; cnt = 0; continue }
    if (prev === null) {
      run += x; cnt++
      if (cnt === p) { prev = run / p; out[i] = prev }
    } else {
      prev = x * k + prev * (1 - k)
      out[i] = prev
    }
  }
  return out
}

export function wma(v: Num[], p: number): Num[] {
  const out = nulls(v.length)
  const div = (p * (p + 1)) / 2
  for (let i = p - 1; i < v.length; i++) {
    let s = 0, ok = true
    for (let j = 0; j < p; j++) {
      const x = v[i - p + 1 + j]
      if (x === null) { ok = false; break }
      s += x * (j + 1)
    }
    if (ok) out[i] = s / div
  }
  return out
}

export const closes = (c: Candle[]): number[] => c.map((x) => x.close)

/** RSI по Уайлдеру. */
export function rsi(c: number[], p: number): Num[] {
  const out = nulls(c.length)
  if (c.length <= p) return out
  const val = (ag: number, al: number) => (al === 0 ? (ag === 0 ? 50 : 100) : 100 - 100 / (1 + ag / al))
  let g = 0, l = 0
  for (let i = 1; i <= p; i++) {
    const d = c[i] - c[i - 1]
    if (d > 0) g += d; else l -= d
  }
  let ag = g / p, al = l / p
  out[p] = val(ag, al)
  for (let i = p + 1; i < c.length; i++) {
    const d = c[i] - c[i - 1]
    ag = (ag * (p - 1) + (d > 0 ? d : 0)) / p
    al = (al * (p - 1) + (d < 0 ? -d : 0)) / p
    out[i] = val(ag, al)
  }
  return out
}

export function macd(c: number[], fast: number, slow: number, signal: number) {
  const ef = ema(c, fast), es = ema(c, slow)
  const line = c.map((_, i) => (ef[i] !== null && es[i] !== null ? (ef[i] as number) - (es[i] as number) : null))
  const sig = ema(line, signal)
  const hist = line.map((m, i) => (m !== null && sig[i] !== null ? m - (sig[i] as number) : null))
  return { line, signal: sig, hist }
}

/** Полосы Боллинджера (стандартное отклонение генеральной совокупности, как в большинстве платформ). */
export function bollinger(c: number[], p: number, mult: number) {
  const mid = sma(c, p)
  const up = nulls(c.length), lo = nulls(c.length)
  for (let i = p - 1; i < c.length; i++) {
    const m = mid[i] as number
    let s = 0
    for (let j = i - p + 1; j <= i; j++) s += (c[j] - m) ** 2
    const sd = Math.sqrt(s / p)
    up[i] = m + mult * sd
    lo[i] = m - mult * sd
  }
  return { mid, up, lo }
}

/** VWAP. Для внутридневных данных сбрасывается каждый день, для D+ — накопление с начала выборки. */
export function vwap(c: Candle[], resetDaily: boolean): Num[] {
  const out = nulls(c.length)
  let pv = 0, vol = 0, day = -1
  for (let i = 0; i < c.length; i++) {
    const d = Math.floor(c[i].time / 86400)
    if (resetDaily && d !== day) { pv = 0; vol = 0; day = d }
    const tp = (c[i].high + c[i].low + c[i].close) / 3
    pv += tp * c[i].volume
    vol += c[i].volume
    out[i] = vol > 0 ? pv / vol : tp
  }
  return out
}

export function trueRange(c: Candle[]): number[] {
  return c.map((x, i) => (i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close))))
}

/** ATR (сглаживание Уайлдера). */
export function atr(c: Candle[], p: number): Num[] {
  const out = nulls(c.length)
  if (c.length < p) return out
  const tr = trueRange(c)
  let a = 0
  for (let i = 0; i < p; i++) a += tr[i]
  a /= p
  out[p - 1] = a
  for (let i = p; i < c.length; i++) { a = (a * (p - 1) + tr[i]) / p; out[i] = a }
  return out
}

export function stochastic(c: Candle[], kP: number, dP: number, smooth: number) {
  const raw = nulls(c.length)
  for (let i = kP - 1; i < c.length; i++) {
    let hh = -Infinity, ll = Infinity
    for (let j = i - kP + 1; j <= i; j++) { hh = Math.max(hh, c[j].high); ll = Math.min(ll, c[j].low) }
    raw[i] = hh === ll ? 50 : ((c[i].close - ll) / (hh - ll)) * 100
  }
  const k = smooth > 1 ? sma(raw, smooth) : raw
  const d = sma(k, dP)
  return { k, d }
}

function midpoint(c: Candle[], p: number): Num[] {
  const out = nulls(c.length)
  for (let i = p - 1; i < c.length; i++) {
    let hh = -Infinity, ll = Infinity
    for (let j = i - p + 1; j <= i; j++) { hh = Math.max(hh, c[j].high); ll = Math.min(ll, c[j].low) }
    out[i] = (hh + ll) / 2
  }
  return out
}

/** Ichimoku. Сдвиги (senkou вперёд, chikou назад) применяет слой отрисовки. */
export function ichimoku(c: Candle[], tenkanP: number, kijunP: number, senkouBP: number) {
  const tenkan = midpoint(c, tenkanP)
  const kijun = midpoint(c, kijunP)
  const senkouA = tenkan.map((t, i) => (t !== null && kijun[i] !== null ? (t + (kijun[i] as number)) / 2 : null))
  const senkouB = midpoint(c, senkouBP)
  const chikou: Num[] = c.map((x) => x.close)
  return { tenkan, kijun, senkouA, senkouB, chikou }
}

/** ADX / +DI / −DI (Уайлдер). */
export function adx(c: Candle[], p: number) {
  const n = c.length
  const adxOut = nulls(n), pdi = nulls(n), mdi = nulls(n)
  if (n <= 2 * p) return { adx: adxOut, pdi, mdi }
  const tr = trueRange(c)
  const pdm = new Array<number>(n).fill(0), mdm = new Array<number>(n).fill(0)
  for (let i = 1; i < n; i++) {
    const up = c[i].high - c[i - 1].high, dn = c[i - 1].low - c[i].low
    pdm[i] = up > dn && up > 0 ? up : 0
    mdm[i] = dn > up && dn > 0 ? dn : 0
  }
  let sTR = 0, sP = 0, sM = 0
  for (let i = 1; i <= p; i++) { sTR += tr[i]; sP += pdm[i]; sM += mdm[i] }
  const dx = nulls(n)
  const calc = (i: number) => {
    pdi[i] = sTR === 0 ? 0 : (100 * sP) / sTR
    mdi[i] = sTR === 0 ? 0 : (100 * sM) / sTR
    const s = (pdi[i] as number) + (mdi[i] as number)
    dx[i] = s === 0 ? 0 : (100 * Math.abs((pdi[i] as number) - (mdi[i] as number))) / s
  }
  calc(p)
  for (let i = p + 1; i < n; i++) {
    sTR = sTR - sTR / p + tr[i]; sP = sP - sP / p + pdm[i]; sM = sM - sM / p + mdm[i]
    calc(i)
  }
  let a = 0
  for (let i = p; i < 2 * p; i++) a += dx[i] as number
  a /= p
  adxOut[2 * p - 1] = a
  for (let i = 2 * p; i < n; i++) { a = (a * (p - 1) + (dx[i] as number)) / p; adxOut[i] = a }
  return { adx: adxOut, pdi, mdi }
}

export function obv(c: Candle[]): Num[] {
  const out = nulls(c.length)
  let acc = 0
  for (let i = 0; i < c.length; i++) {
    if (i > 0) acc += c[i].close > c[i - 1].close ? c[i].volume : c[i].close < c[i - 1].close ? -c[i].volume : 0
    out[i] = acc
  }
  return out
}

/** Parabolic SAR. */
export function psar(c: Candle[], step: number, maxAf: number): Num[] {
  const out = nulls(c.length)
  if (c.length < 2) return out
  let up = c[1].close >= c[0].close
  let sar = up ? c[0].low : c[0].high
  let ep = up ? c[0].high : c[0].low
  let af = step
  out[0] = sar
  for (let i = 1; i < c.length; i++) {
    sar = sar + af * (ep - sar)
    const p2 = i >= 2 ? i - 2 : i - 1
    if (up) {
      sar = Math.min(sar, c[i - 1].low, c[p2].low)
      if (c[i].low < sar) { up = false; sar = ep; ep = c[i].low; af = step }
      else if (c[i].high > ep) { ep = c[i].high; af = Math.min(af + step, maxAf) }
    } else {
      sar = Math.max(sar, c[i - 1].high, c[p2].high)
      if (c[i].high > sar) { up = true; sar = ep; ep = c[i].high; af = step }
      else if (c[i].low < ep) { ep = c[i].low; af = Math.min(af + step, maxAf) }
    }
    out[i] = sar
  }
  return out
}
