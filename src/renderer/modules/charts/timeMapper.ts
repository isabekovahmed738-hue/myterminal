// Преобразование «время ⇄ дробный логический индекс бара».
// Графические объекты хранятся во времени и цене, а график работает в логических
// индексах. Между барами интерполируем линейно, за краями — экстраполируем шагом.

function median(a: number[]): number {
  if (!a.length) return 60
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)]
}

export class TimeMapper {
  readonly times: number[]
  private stepFirst: number
  private stepLast: number

  constructor(times: number[]) {
    this.times = times
    const n = times.length
    const d = (from: number, to: number) => {
      const diffs: number[] = []
      for (let i = Math.max(1, from); i < Math.min(n, to); i++) diffs.push(times[i] - times[i - 1])
      return Math.max(1, median(diffs))
    }
    this.stepFirst = n > 1 ? d(1, 21) : 60
    this.stepLast = n > 1 ? d(n - 20, n) : 60
  }

  indexOf(t: number): number {
    const ts = this.times
    const n = ts.length
    if (n === 0) return 0
    if (t <= ts[0]) return (t - ts[0]) / this.stepFirst
    if (t >= ts[n - 1]) return n - 1 + (t - ts[n - 1]) / this.stepLast
    let lo = 0, hi = n - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (ts[mid] <= t) lo = mid
      else hi = mid
    }
    return lo + (t - ts[lo]) / (ts[lo + 1] - ts[lo])
  }

  timeAt(i: number): number {
    const ts = this.times
    const n = ts.length
    if (n === 0) return 0
    if (i <= 0) return Math.round(ts[0] + i * this.stepFirst)
    if (i >= n - 1) return Math.round(ts[n - 1] + (i - (n - 1)) * this.stepLast)
    const lo = Math.floor(i)
    return Math.round(ts[lo] + (i - lo) * (ts[lo + 1] - ts[lo]))
  }
}
