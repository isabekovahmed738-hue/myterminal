import type { DrawPoint, DrawingKind, FibLevel } from '../../../shared/types.ts'

const L = (value: number, color: string, visible = true): FibLevel => ({ value, color, visible })

/** Стандартные и дополнительные уровни Фибоначчи (значения и цвета можно менять в свойствах). */
export function defaultFibLevels(kind: DrawingKind): FibLevel[] {
  if (kind === 'fibFan') return [L(0.382, '#ff9800'), L(0.5, '#2ebd85'), L(0.618, '#00bcd4')]
  if (kind === 'fibChannel') return [L(0, '#8a93a2'), L(0.236, '#f6465d'), L(0.382, '#ff9800'), L(0.5, '#2ebd85'), L(0.618, '#00bcd4'), L(0.786, '#4f8cff'), L(1, '#8a93a2'), L(1.618, '#e91e63', false)]
  if (kind === 'fibArcs') return [L(0.382, '#ff9800'), L(0.5, '#2ebd85'), L(0.618, '#00bcd4'), L(0.786, '#4f8cff'), L(1, '#8a93a2')]
  if (kind === 'fibTime') return [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89].map((v) => L(v, '#4f8cff'))
  const all = kind === 'fibExt' || kind === 'fibProj'
  return [
    L(0, '#8a93a2'), L(0.236, '#f6465d'), L(0.382, '#ff9800'), L(0.5, '#2ebd85'), L(0.618, '#00bcd4'), L(0.786, '#4f8cff'), L(1, '#8a93a2'),
    L(1.272, '#9c27b0', all), L(1.414, '#7e57c2', all), L(1.618, '#e91e63', all), L(2, '#ff5252', all), L(2.618, '#ffeb3b', all)
  ]
}

/**
 * Цена уровня.
 *  fibRetr: 0 — вторая точка, 1 — первая точка, >1 — за первой точкой.
 *  fibProj: движение p1→p2 откладывается от p2 вперёд.
 *  fibExt (3 точки A,B,C): движение A→B откладывается от C.
 */
export function fibPrice(kind: DrawingKind, pts: DrawPoint[], level: number): number {
  const [a, b, c] = pts
  if (kind === 'fibExt' && c) return c.price + (b.price - a.price) * level
  if (kind === 'fibProj') return b.price + (b.price - a.price) * level
  return b.price + (a.price - b.price) * level
}
