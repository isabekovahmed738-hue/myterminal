export interface Pt { x: number; y: number }

/** Продление прямой через a→b на большую длину (SVG обрезает по границам). */
export function extend(a: Pt, b: Pt, forward: boolean, backward: boolean, len = 20000): { p1: Pt; p2: Pt } {
  const dx = b.x - a.x, dy = b.y - a.y
  const d = Math.hypot(dx, dy) || 1
  const ux = dx / d, uy = dy / d
  return {
    p1: backward ? { x: a.x - ux * len, y: a.y - uy * len } : a,
    p2: forward ? { x: b.x + ux * len, y: b.y + uy * len } : b
  }
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Линейная регрессия y = a + b·x и стандартное отклонение остатков. */
export function regression(pts: Pt[]): { slope: number; intercept: number; sd: number } {
  const n = pts.length
  if (n < 2) return { slope: 0, intercept: pts[0]?.y ?? 0, sd: 0 }
  let sx = 0, sy = 0, sxx = 0, sxy = 0
  for (const p of pts) { sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y }
  const den = n * sxx - sx * sx
  const slope = den === 0 ? 0 : (n * sxy - sx * sy) / den
  const intercept = (sy - slope * sx) / n
  let r = 0
  for (const p of pts) r += (p.y - (intercept + slope * p.x)) ** 2
  return { slope, intercept, sd: Math.sqrt(r / n) }
}

export function fmtTimeDelta(sec: number): string {
  const s = Math.abs(sec)
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  return [d ? `${d}д` : '', h ? `${h}ч` : '', !d && m ? `${m}м` : ''].filter(Boolean).join(' ') || '0'
}

export function fmtPrice(v: number): string {
  const a = Math.abs(v)
  return v.toLocaleString('ru-RU', { maximumFractionDigits: a >= 1000 ? 1 : a >= 10 ? 2 : 4 })
}
