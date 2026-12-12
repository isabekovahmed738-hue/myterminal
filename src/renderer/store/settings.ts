import { create } from 'zustand'
import type { AppSettings } from '../../shared/types'

export const DEFAULT_SETTINGS: AppSettings = {
  rssFeeds: ['https://www.interfax.ru/rss.asp', 'https://rssexport.rbc.ru/rbcnews/news/30/full.rss'],
  calendarFeeds: [],
  issBaseUrl: 'https://iss.moex.com'
}
interface S { settings: AppSettings; hasToken: boolean; load(): Promise<void>; save(s: AppSettings): Promise<void>; refreshToken(): Promise<void> }
export const useSettings = create<S>((set) => ({
  settings: DEFAULT_SETTINGS, hasToken: false,
  load: async () => {
    const raw = await window.api.storage.get('settings', 'app')
    set({ settings: { ...DEFAULT_SETTINGS, ...(raw ? (JSON.parse(raw) as Partial<AppSettings>) : {}) }, hasToken: await window.api.secrets.has('iss_token') })
  },
  save: async (settings) => { set({ settings }); await window.api.storage.put('settings', 'app', JSON.stringify(settings)) },
  refreshToken: async () => set({ hasToken: await window.api.secrets.has('iss_token') })
}))
