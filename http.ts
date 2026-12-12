import { net } from 'electron'

/**
 * Сетевой запрос из main-процесса. Сначала стек Chromium (системный прокси, VPN, сертификаты Windows —
 * как в браузере), при сбое — запасной вариант через встроенный fetch Node.js.
 */
export async function httpFetch(url: string, init: { headers?: Record<string, string>; signal?: AbortSignal } = {}): Promise<Response> {
  try {
    return await net.fetch(url, init)
  } catch (first) {
    try { return await fetch(url, init) } catch { throw first }
  }
}
