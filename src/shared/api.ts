import type {
  BackupInfo, Candle, CandlesRequest, Instrument, NewsItem, QuotesRequest, QuotesResult
} from './types.ts'

/** Контракт API, который preload отдаёт рендереру через contextBridge (window.api). */
export interface TerminalApi {
  moex: {
    search(q: string): Promise<Instrument[]>
    candles(req: CandlesRequest): Promise<Candle[]>
    quotes(req: QuotesRequest): Promise<QuotesResult>
  }
  storage: {
    get(collection: string, id: string): Promise<string | null>
    put(collection: string, id: string, json: string): Promise<void>
    list(collection: string): Promise<{ id: string; json: string; updatedAt: number }[]>
    remove(collection: string, id: string): Promise<void>
    exportFile(defaultName: string, content: string): Promise<boolean>
    importFile(): Promise<string | null>
    listBackups(): Promise<BackupInfo[]>
    createBackup(): Promise<BackupInfo | null>
    restoreBackup(name: string): Promise<void>
    dataPath(): Promise<string>
  }
  secrets: {
    set(name: 'iss_token', value: string): Promise<void>
    has(name: 'iss_token'): Promise<boolean>
    clear(name: 'iss_token'): Promise<void>
  }
  feeds: {
    news(feeds: string[]): Promise<NewsItem[]>
    text(url: string): Promise<string>
  }
  notify(title: string, body: string): Promise<void>
  openExternal(url: string): Promise<void>
  app: {
    version(): Promise<string>
    flushDone(): void
    onFlush(cb: () => void): () => void
  }
}
