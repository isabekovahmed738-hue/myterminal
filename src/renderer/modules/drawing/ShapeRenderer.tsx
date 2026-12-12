import type { ReactNode } from 'react'
import type { Drawing } from '../../../shared/types'
import { extend, fmtPrice, fmtTimeDelta, regression, type Pt } from './geometry'
import { fibPrice } from './fibonacci'

export interface RenderCtx {
  toPt(time: number, price: number): Pt | null
  idxOf(time: number): number
  xOfIdx(idx: number): number | null
  timeOfIdx(idx: number): number
  priceAtY(y: number): number | null
  closeAtIdx(idx: number): number | null // для регрессии
  width: number
  height: number
}

const dashArr = (d: Drawing) => (d.style.dash === 'dashed' ? '6 4' : d.style.dash === 'dotted' ? '2 3' : undefined)
const alpha = (hex: string, a: number) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}

function Line({ a, b, d, color, w }: { a: Pt; b: Pt; d: Drawing; color?: string; w?: number }) {
  return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color ?? d.style.color} strokeWidth={w ?? d.style.width} strokeDasharray={dashArr(d)} />
}
const Label = ({ x, y, t, d, anchor = 'start', fill }: { x: number; y: number; t: string; d: Drawing; anchor?: 'start' | 'end' | 'middle'; fill?: string }) => (
  <text x={x} y={y} fill={fill ?? d.style.color} fontSize={d.style.fontSize - 1} textAnchor={anchor} style={{ paintOrder: 'stroke', stroke: '#0d0f12', strokeWidth: 3 }}>{t}</text>
)

/** Возвращает SVG-содержимое рисунка. Все координаты считаются из (время, цена) в момент отрисовки. */
export function renderShape(d: Drawing, c: RenderCtx): ReactNode {
  const P = d.points.map((p) => c.toPt(p.time, p.price))
  if (P.some((p) => p === null)) return null
  const p = P as Pt[]
  const [a, b, cc] = p
  const color = d.style.color
  const fill = alpha(color, d.style.fill)
  const W = c.width

  switch (d.kind) {
    case 'trend': return <Line a={a} b={b} d={d} />
    case 'arrow': {
      const ang = Math.atan2(b.y - a.y, b.x - a.x), s = 10
      const h1 = { x: b.x - s * Math.cos(ang - 0.45), y: b.y - s * Math.sin(ang - 0.45) }
      const h2 = { x: b.x - s * Math.cos(ang + 0.45), y: b.y - s * Math.sin(ang + 0.45) }
      return <g><Line a={a} b={b} d={d} /><Line a={b} b={h1} d={d} /><Line a={b} b={h2} d={d} /></g>
    }
    case 'ray': { const e = extend(a, b, true, false); return <Line a={e.p1} b={e.p2} d={d} /> }
    case 'extended': { const e = extend(a, b, true, true); return <Line a={e.p1} b={e.p2} d={d} /> }
    case 'hline': return <g><line x1={0} x2={W} y1={a.y} y2={a.y} stroke={color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} /><Label x={W - 6} y={a.y - 4} t={fmtPrice(d.points[0].price)} d={d} anchor="end" /></g>
    case 'vline': return <line x1={a.x} x2={a.x} y1={0} y2={c.height} stroke={color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} />
    case 'pricechannel': return (
      <g>
        <rect x={0} width={W} y={Math.min(a.y, b.y)} height={Math.abs(b.y - a.y)} fill={fill} />
        <line x1={0} x2={W} y1={a.y} y2={a.y} stroke={color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} />
        <line x1={0} x2={W} y1={b.y} y2={b.y} stroke={color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} />
      </g>)
    case 'channel': {
      // третья точка задаёт смещение параллельной линии по вертикали
      const off = cc.y - (a.y + ((b.y - a.y) * (cc.x - a.x)) / (b.x - a.x || 1))
      const a2 = { x: a.x, y: a.y + off }, b2 = { x: b.x, y: b.y + off }
      return (
        <g>
          <polygon points={`${a.x},${a.y} ${b.x},${b.y} ${b2.x},${b2.y} ${a2.x},${a2.y}`} fill={fill} />
          <Line a={a} b={b} d={d} /><Line a={a2} b={b2} d={d} />
          <Line a={{ x: a.x, y: a.y + off / 2 }} b={{ x: b.x, y: b.y + off / 2 }} d={{ ...d, style: { ...d.style, dash: 'dashed' } }} w={1} />
        </g>)
    }
    case 'regression': {
      const i1 = Math.round(c.idxOf(d.points[0].time)), i2 = Math.round(c.idxOf(d.points[1].time))
      const lo = Math.min(i1, i2), hi = Math.max(i1, i2)
      const pts: Pt[] = []
      for (let i = lo; i <= hi; i++) { const v = c.closeAtIdx(i); if (v !== null) pts.push({ x: i, y: v }) }
      if (pts.length < 2) return null
      const r = regression(pts)
      const at = (i: number, k: number) => c.toPt(c.timeOfIdx(i), r.intercept + r.slope * i + k * r.sd)
      const ends = [-2, -1, 0, 1, 2].map((k) => [at(lo, k), at(hi, k)] as const)
      if (ends.some(([x, y]) => !x || !y)) return null
      const up = ends[4], dn = ends[0]
      return (
        <g>
          <polygon points={`${up[0]!.x},${up[0]!.y} ${up[1]!.x},${up[1]!.y} ${dn[1]!.x},${dn[1]!.y} ${dn[0]!.x},${dn[0]!.y}`} fill={fill} />
          {ends.map(([s, e], i) => <Line key={i} a={s!} b={e!} d={d} w={i === 2 ? d.style.width : 1} />)}
        </g>)
    }
    case 'rect': return <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(b.x - a.x)} height={Math.abs(b.y - a.y)} fill={fill} stroke={color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} />
    case 'circle': return <ellipse cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} rx={Math.abs(b.x - a.x) / 2} ry={Math.abs(b.y - a.y) / 2} fill={fill} stroke={color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} />
    case 'triangle': return <polygon points={`${a.x},${a.y} ${b.x},${b.y} ${cc.x},${cc.y}`} fill={fill} stroke={color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} />
    case 'brush': case 'path': return <polyline points={p.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke={color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} strokeLinejoin="round" strokeLinecap="round" />
    case 'text': return <Label x={a.x} y={a.y} t={d.text ?? 'Текст'} d={d} />
    case 'note': {
      const t = d.text ?? 'Заметка', w = Math.max(60, t.length * (d.style.fontSize * 0.6) + 14)
      return <g><rect x={a.x} y={a.y - 22} width={w} height={22} rx={4} fill={alpha(color, 0.85)} /><text x={a.x + 7} y={a.y - 7} fill="#fff" fontSize={d.style.fontSize}>{t}</text><circle cx={a.x} cy={a.y} r={3} fill={color} /></g>
    }
    case 'fibRetr': case 'fibExt': case 'fibProj': {
      const lv = (d.levels ?? []).filter((l) => l.visible)
      const x1 = Math.min(a.x, b.x), x2 = d.extendRight ? W : Math.max(a.x, b.x, cc?.x ?? -Infinity)
      const ys = lv.map((l) => ({ l, price: fibPrice(d.kind, d.points, l.value) }))
      const pys = ys.map((y) => ({ ...y, y: c.toPt(d.points[0].time, y.price)?.y }))
      return (
        <g>
          {pys.map((y, i) => {
            if (y.y === undefined) return null
            const next = pys[i + 1]
            return (
              <g key={y.l.value}>
                {next?.y !== undefined && <rect x={x1} width={x2 - x1} y={Math.min(y.y, next.y)} height={Math.abs(next.y - y.y)} fill={alpha(y.l.color, 0.07)} />}
                <line x1={x1} x2={x2} y1={y.y} y2={y.y} stroke={y.l.color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} />
                <Label x={x1 + 4} y={y.y - 3} t={`${y.l.value}${d.showPrices !== false ? ` (${fmtPrice(y.price)})` : ''}`} d={d} fill={y.l.color} />
              </g>)
          })}
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#8a93a2" strokeWidth={1} strokeDasharray="3 3" />
          {cc && d.kind === 'fibExt' && <line x1={b.x} y1={b.y} x2={cc.x} y2={cc.y} stroke="#8a93a2" strokeWidth={1} strokeDasharray="3 3" />}
        </g>)
    }
    case 'fibChannel': {
      const off0 = cc.y - (a.y + ((b.y - a.y) * (cc.x - a.x)) / (b.x - a.x || 1))
      const e = (dy: number) => extend({ x: a.x, y: a.y + dy }, { x: b.x, y: b.y + dy }, true, false)
      return (
        <g>
          <Line a={a} b={b} d={d} w={1} />
          {(d.levels ?? []).filter((l) => l.visible).map((l) => { const s = e(off0 * l.value); return <g key={l.value}><Line a={s.p1} b={s.p2} d={d} color={l.color} /><Label x={s.p1.x + 4} y={s.p1.y - 3} t={String(l.value)} d={d} fill={l.color} /></g> })}
        </g>)
    }
    case 'fibFan': {
      const dx = b.x - a.x, dy = b.y - a.y
      return (
        <g>
          <Line a={a} b={b} d={d} w={1} />
          {(d.levels ?? []).filter((l) => l.visible).map((l) => {
            const e = extend(a, { x: b.x, y: a.y + dy * l.value }, true, false)
            return <g key={l.value}><Line a={e.p1} b={e.p2} d={d} color={l.color} /><Label x={b.x + 4} y={a.y + dy * l.value} t={String(l.value)} d={d} fill={l.color} /></g>
          })}
          <line x1={b.x} x2={b.x} y1={a.y} y2={b.y} stroke="#8a93a2" strokeDasharray="3 3" strokeWidth={1} />
          {dx === 0 && null}
        </g>)
    }
    case 'fibArcs': {
      const R = Math.hypot(b.x - a.x, b.y - a.y), sgn = b.x >= a.x ? 1 : -1
      return (
        <g>
          <Line a={a} b={b} d={d} w={1} />
          {(d.levels ?? []).filter((l) => l.visible).map((l) => {
            const r = R * l.value
            return <g key={l.value}><path d={`M ${b.x} ${b.y - r} A ${r} ${r} 0 0 ${sgn === 1 ? 1 : 0} ${b.x} ${b.y + r}`} fill="none" stroke={l.color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} /><Label x={b.x + sgn * r + (sgn === 1 ? 3 : -3)} y={b.y} t={String(l.value)} d={d} fill={l.color} anchor={sgn === 1 ? 'start' : 'end'} /></g>
          })}
        </g>)
    }
    case 'fibTime': {
      const i1 = c.idxOf(d.points[0].time), i2 = c.idxOf(d.points[1].time), step = i2 - i1
      return (
        <g>
          {(d.levels ?? []).filter((l) => l.visible).map((l) => {
            const x = c.xOfIdx(i1 + step * l.value)
            return x === null ? null : <g key={l.value}><line x1={x} x2={x} y1={0} y2={c.height} stroke={l.color} strokeWidth={d.style.width} strokeDasharray={dashArr(d)} /><Label x={x + 3} y={14} t={String(l.value)} d={d} fill={l.color} /></g>
          })}
        </g>)
    }
    case 'long': case 'short': {
      const [e, t, s] = p
      const entry = d.points[0].price, tgt = d.points[1].price, stop = d.points[2].price
      const x1 = Math.min(e.x, t.x), w = Math.max(40, Math.abs(t.x - e.x))
      const rr = Math.abs(entry - stop) > 0 ? Math.abs(tgt - entry) / Math.abs(entry - stop) : 0
      const pct = (v: number) => (((v - entry) / entry) * 100).toFixed(2)
      return (
        <g>
          <rect x={x1} y={Math.min(e.y, t.y)} width={w} height={Math.abs(t.y - e.y)} fill="rgba(46,189,133,0.18)" stroke="#2ebd85" />
          <rect x={x1} y={Math.min(e.y, s.y)} width={w} height={Math.abs(s.y - e.y)} fill="rgba(246,70,93,0.18)" stroke="#f6465d" />
          <line x1={x1} x2={x1 + w} y1={e.y} y2={e.y} stroke="#d3d8e0" strokeWidth={1.5} />
          <Label x={x1 + 4} y={t.y + (t.y < e.y ? 12 : -4)} t={`Цель ${fmtPrice(tgt)} (${pct(tgt)}%)`} d={d} fill="#2ebd85" />
          <Label x={x1 + 4} y={s.y + (s.y < e.y ? 12 : -4)} t={`Стоп ${fmtPrice(stop)} (${pct(stop)}%)`} d={d} fill="#f6465d" />
          <Label x={x1 + 4} y={e.y - 4} t={`Вход ${fmtPrice(entry)} · R:R ${rr.toFixed(2)}`} d={d} fill="#d3d8e0" />
        </g>)
    }
    case 'priceRange': case 'measure': case 'dateRange': {
      const dp = d.points[1].price - d.points[0].price, pct = (dp / d.points[0].price) * 100
      const bars = Math.round(c.idxOf(d.points[1].time) - c.idxOf(d.points[0].time))
      const dt = d.points[1].time - d.points[0].time
      const col = dp >= 0 ? '#2ebd85' : '#f6465d'
      const text = d.kind === 'dateRange' ? `${bars} баров · ${fmtTimeDelta(dt)}`
        : d.kind === 'priceRange' ? `${dp >= 0 ? '+' : ''}${fmtPrice(dp)} (${pct.toFixed(2)}%)`
        : `${dp >= 0 ? '+' : ''}${fmtPrice(dp)} (${pct.toFixed(2)}%) · ${bars} баров · ${fmtTimeDelta(dt)}`
      const x1 = d.kind === 'priceRange' ? Math.min(a.x, b.x) : Math.min(a.x, b.x), w = Math.abs(b.x - a.x)
      const y1 = d.kind === 'dateRange' ? 0 : Math.min(a.y, b.y), h = d.kind === 'dateRange' ? c.height : Math.abs(b.y - a.y)
      return (
        <g>
          <rect x={x1} y={y1} width={d.kind === 'priceRange' ? Math.max(w, 60) : w} height={h} fill={alpha(col, 0.15)} stroke={col} strokeDasharray="4 3" />
          {d.kind !== 'dateRange' && <line x1={(a.x + b.x) / 2} x2={(a.x + b.x) / 2} y1={a.y} y2={b.y} stroke={col} strokeWidth={1.5} />}
          <Label x={(a.x + b.x) / 2} y={Math.min(a.y, b.y) - 6} t={text} d={d} anchor="middle" fill={col} />
        </g>)
    }
    default: return null
  }
}
