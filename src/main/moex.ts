import { httpFetch } from './http'
import type { Candle, CandlesRequest, Instrument, Quote, QuotesRequest, QuotesResult } from '../shared/types'
import { getDoc } from './storage'
import { getSecret } from './secrets'

const DEFAULT_BASE = 'https://iss.moex.com'

function baseUrl(): string {
  try {
    const s = JSON.parse(getDoc('settings', 'app') ?? '{}') as { issBaseUrl?: string }
    if (s.issBaseUrl && /^https:\/\/[\w.-]+(:\d+)?$/.test(s.issBaseUrl)) return s.issBaseUrl
  } catch { /* defaults */ }
  return DEFAULT_BASE
}

interface IssTable { columns: string[]; data: unknown[][] }

async function iss(path: string, params: Record<string, string> = {}): Promise<Record<string, IssTable>> {
  const url = new URL(baseUrl() + path)
  url.searchParams.set('iss.meta', 'off')
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = getSecret('iss_token')
  if (token) headers.Authorization = `Bearer ${token}`
  let lastErr: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    const ac = new AbortController()
    const to = setTimeout(() => ac.abort(), 20000)
    try {
      const r = await httpFetch(url.toString(), { headers, signal: ac.signal })
      if (r.status === 429 || r.status >= 500) throw new Error(`HTTP ${r.status}`)
      if (!r.ok) throw new Error(`MOEX ISS: HTTP ${r.status}`)
      return (await r.json()) as Record<string, IssTable>
    } catch (e) {
      const cause = (e as { cause?: { code?: string; message?: string } }).cause
      lastErr = new Error(`${e instanceof Error ? e.message : String(e)}${cause ? ` (${cause.code ?? cause.message})` : ''} — ${url.host}`)
      await new Promise((res) => setTimeout(res, 400 * (attempt + 1)))
    } finally { clearTimeout(to) }
  }
  throw lastErr instanceof Error ? lastErr : new Error('MOEX request failed')
}

function rows(t: IssTable | undefined): Record<string, unknown>[] {
  if (!t) return []
  return t.data.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i]])))
}

// ISS отдаёт время биржи (МСК) строкой без пояса. Записываем как UTC — ось графика
// тогда показывает время биржи независимо от часового пояса компьютера.
const parseTime = (s: string) => Date.parse(s.replace(' ', 'T') + 'Z') / 1000

export async function fetchCandles(req: CandlesRequest): Promise<Candle[]> {
  const path = `/iss/engines/${req.engine}/markets/${req.market}/boards/${req.board}/securities/${req.secid}/candles.json`
  const out: Candle[] = []
  let start = 0
  for (let page = 0; page < 200; page++) {
    const j = await iss(path, { interval: String(req.interval), from: req.from, till: req.till, start: String(start) })
    const rs = rows(j.candles)
    for (const r of rs) {
      const t = parseTime(String(r.begin))
      const o = Number(r.open), h = Number(r.high), l = Number(r.low), c = Number(r.close)
      if (Number.isFinite(t) && [o, h, l, c].every(Number.isFinite)) out.push({ time: t, open: o, high: h, low: l, close: c, volume: Number(r.volume) || 0 })
    }
    if (rs.length < 500) break // ISS отдаёт страницы по 500 строк
    start += rs.length
  }
  return out
}

const GROUP_TO_MARKET: Record<string, [string, string]> = {
  stock_shares: ['stock', 'shares'], stock_bonds: ['stock', 'bonds'], stock_index: ['stock', 'index'],
  stock_ppif: ['stock', 'shares'], stock_etf: ['stock', 'shares'], currency_selt: ['currency', 'selt'], futures_forts: ['futures', 'forts']
}

export async function searchInstruments(q: string): Promise<Instrument[]> {
  const j = await iss('/iss/securities.json', { q, limit: '30', is_trading: '1' })
  const out: Instrument[] = []
  for (const r of rows(j.securities)) {
    const m = GROUP_TO_MARKET[String(r.group)]
    const board = String(r.primary_boardid ?? '')
    if (!m || !board) continue
    out.push({ secid: String(r.secid), name: String(r.shortname || r.name), engine: m[0], market: m[1], board, group: String(r.group) })
  }
  return out
}

const pick = (r: Record<string, unknown>, ...keys: string[]): number | null => {
  for (const k of keys) { const v = r[k]; if (typeof v === 'number' && Number.isFinite(v)) return v }
  return null
}

export async function fetchQuotes(req: QuotesRequest): Promise<QuotesResult> {
  const path = `/iss/engines/${req.engine}/markets/${req.market}/boards/${req.board}/securities.json`
  const j = await iss(path, { securities: req.secids.join(','), 'iss.only': 'securities,marketdata' })
  const sec = new Map(rows(j.securities).map((r) => [String(r.SECID), r]))
  const quotes: Quote[] = []
  for (const m of rows(j.marketdata)) {
    const secid = String(m.SECID)
    const s = sec.get(secid) ?? {}
    const last = pick(m, 'LAST', 'CURRENTVALUE', 'LASTVALUE', 'MARKETPRICE')
    const prev = pick(s, 'PREVPRICE', 'PREVLEGALCLOSEPRICE', 'PREVSETTLEPRICE', 'PREVADMITTEDQUOTE') ?? pick(m, 'LCLOSEPRICE', 'LASTCLOSE')
    const change = pick(m, 'LASTCHANGE', 'CHANGE') ?? (last !== null && prev !== null ? last - prev : null)
    const pct = pick(m, 'LASTCHANGEPRCNT', 'LASTCHANGEPRC') ?? (last !== null && prev ? ((last - prev) / prev) * 100 : null)
    quotes.push({
      secid, last, open: pick(m, 'OPEN', 'OPENVALUE'), high: pick(m, 'HIGH', 'HIGHVALUE'), low: pick(m, 'LOW', 'LOWVALUE'),
      prevClose: prev, change, changePct: pct, volume: pick(m, 'VOLTODAY', 'VOLUME'), value: pick(m, 'VALTODAY', 'VALUETODAY'),
      updatedAt: typeof m.SYSTIME === 'string' ? m.SYSTIME : typeof m.TIME === 'string' ? m.TIME : null,
      tradingStatus: typeof m.TRADINGSTATUS === 'string' ? m.TRADINGSTATUS : null
    })
  }
  // Без токена бесплатный ISS отдаёт данные с задержкой ~15 минут.
  return { quotes, mode: getSecret('iss_token') ? 'realtime' : 'delayed' }
}

export async function fetchSiteNews(): Promise<{ title: string; link: string; publishedAt: number }[]> {
  const j = await iss('/iss/sitenews.json', { start: '0' })
  return rows(j.sitenews).map((r) => ({
    title: String(r.title), link: `https://www.moex.com/n${r.id}`, publishedAt: parseTime(String(r.published_at)) - 3 * 3600
  })).filter((n) => Number.isFinite(n.publishedAt))
}
