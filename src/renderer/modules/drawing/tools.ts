import type { Drawing, DrawingKind, DrawingStyle } from '../../../shared/types'
import { defaultFibLevels } from './fibonacci'

export interface ToolDef { kind: DrawingKind; label: string; group: string; points: number | 'free' | 'path' }

export const TOOLS: ToolDef[] = [
  { kind: 'trend', label: 'Линия тренда', group: 'Линии', points: 2 },
  { kind: 'ray', label: 'Луч', group: 'Линии', points: 2 },
  { kind: 'extended', label: 'Продлённая линия', group: 'Линии', points: 2 },
  { kind: 'hline', label: 'Горизонтальная линия', group: 'Линии', points: 1 },
  { kind: 'vline', label: 'Вертикальная линия', group: 'Линии', points: 1 },
  { kind: 'channel', label: 'Параллельный канал', group: 'Линии', points: 3 },
  { kind: 'regression', label: 'Регрессионный тренд', group: 'Линии', points: 2 },
  { kind: 'pricechannel', label: 'Ценовой канал', group: 'Линии', points: 2 },
  { kind: 'fibRetr', label: 'Коррекция Фибоначчи', group: 'Фибоначчи', points: 2 },
  { kind: 'fibExt', label: 'Расширение Фибоначчи', group: 'Фибоначчи', points: 3 },
  { kind: 'fibProj', label: 'Проекция Фибоначчи', group: 'Фибоначчи', points: 2 },
  { kind: 'fibChannel', label: 'Канал Фибоначчи', group: 'Фибоначчи', points: 3 },
  { kind: 'fibFan', label: 'Веер Фибоначчи', group: 'Фибоначчи', points: 2 },
  { kind: 'fibArcs', label: 'Дуги Фибоначчи', group: 'Фибоначчи', points: 2 },
  { kind: 'fibTime', label: 'Временные зоны Фибоначчи', group: 'Фибоначчи', points: 2 },
  { kind: 'rect', label: 'Прямоугольник', group: 'Фигуры', points: 2 },
  { kind: 'circle', label: 'Эллипс', group: 'Фигуры', points: 2 },
  { kind: 'triangle', label: 'Треугольник', group: 'Фигуры', points: 3 },
  { kind: 'arrow', label: 'Стрелка', group: 'Фигуры', points: 2 },
  { kind: 'brush', label: 'Кисть', group: 'Фигуры', points: 'free' },
  { kind: 'path', label: 'Ломаная (Enter — завершить)', group: 'Фигуры', points: 'path' },
  { kind: 'text', label: 'Текст', group: 'Фигуры', points: 1 },
  { kind: 'note', label: 'Заметка на графике', group: 'Фигуры', points: 1 },
  { kind: 'long', label: 'Длинная позиция', group: 'Измерения', points: 2 },
  { kind: 'short', label: 'Короткая позиция', group: 'Измерения', points: 2 },
  { kind: 'priceRange', label: 'Диапазон цен', group: 'Измерения', points: 2 },
  { kind: 'dateRange', label: 'Диапазон дат', group: 'Измерения', points: 2 },
  { kind: 'measure', label: 'Измерение', group: 'Измерения', points: 2 }
]
export const toolDef = (k: DrawingKind) => TOOLS.find((t) => t.kind === k)!

export const defaultStyle = (kind: DrawingKind): DrawingStyle => ({
  color: kind.startsWith('fib') ? '#8a93a2' : kind === 'long' ? '#2ebd85' : kind === 'short' ? '#f6465d' : '#4f8cff',
  width: 1.5, dash: 'solid', fill: kind === 'rect' || kind === 'circle' || kind === 'triangle' ? 0.15 : 0.12, fontSize: 12
})

export function newDrawing(kind: DrawingKind, points: Drawing['points'], text?: string): Drawing {
  const d: Drawing = { id: crypto.randomUUID(), kind, points, style: defaultStyle(kind), showPrices: true }
  if (kind.startsWith('fib')) d.levels = defaultFibLevels(kind)
  if (kind === 'fibRetr') d.extendRight = false
  if (text !== undefined) d.text = text
  return d
}

/** Для позиций Long/Short третья точка (стоп) создаётся зеркально цели (R:R = 1:1). */
export function completePoints(kind: DrawingKind, pts: Drawing['points']): Drawing['points'] {
  if ((kind === 'long' || kind === 'short') && pts.length === 2) {
    const [e, t] = pts
    return [e, t, { time: t.time, price: e.price - (t.price - e.price) }]
  }
  return pts
}
