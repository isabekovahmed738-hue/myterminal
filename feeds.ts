import { httpFetch } from './http'
import type { NewsItem } from '../shared/types'
import { fetchSiteNews } from './moex'

export function assertHttpUrl(u: string): URL {
  const url = new URL(u)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Only http(s) URLs are allowed')
  return url
}

export async function fetchText(u: string, maxBytes = 5_000_000): Promise<string> {
  const url = assertHttpUrl(u)
  const ac = new AbortController()
  const to = setTimeout(() => ac.abort(), 15000)
  try {
    const r = await httpFetch(url.toString(), { signal: ac.signal, headers: { 'User-Agent': 'MyTerminal/0.1' } })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length > maxBytes) throw new Error('Response too large')
    const ct = r.headers.get('content-type') ?? ''
    const m = /charset=([\w-]+)/i.exec(ct)
    return new TextDecoder(m?.[1] ?? 'utf-8').decode(buf)
  } finally { clearTimeout(to) }
}

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').trim()
const tag = (b: string, t: string) => { const m = new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i').exec(b); return m ? decode(m[1]) : '' }

export function parseRss(xml: string, source: string): NewsItem[] {
  const out: NewsItem[] = []
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const b = m[0]
    const link = tag(b, 'link')
    const ts = Date.parse(tag(b, 'pubDate'))
    if (!tag(b, 'title') || !/^https?:\/\//.test(link) || !Number.isFinite(ts)) continue
    out.push({ title: tag(b, 'title'), link, source, publishedAt: Math.floor(ts / 1000) })
  }
  return out
}

export async function fetchNews(feeds: string[]): Promise<NewsItem[]> {
  const jobs: Promise<NewsItem[]>[] = [
    fetchSiteNews().then((a) => a.map((n) => ({ ...n, source: 'Московская биржа' }))).catch(() => [])
  ]
  for (const f of feeds.slice(0, 12)) {
    jobs.push(fetchText(f).then((x) => parseRss(x, new URL(f).hostname)).catch(() => []))
  }
  const all = (await Promise.all(jobs)).flat()
  return all.sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 300)
}
