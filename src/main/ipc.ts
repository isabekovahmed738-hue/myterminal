import { BrowserWindow, Notification, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { z } from 'zod'
import * as storage from './storage'
import * as secrets from './secrets'
import * as moex from './moex'
import { assertHttpUrl, fetchNews, fetchText } from './feeds'

// Любая IPC-команда: (1) приходит только из нашего окна, (2) проходит схему zod.
let trustedOrigin = ''
export const setTrustedOrigin = (o: string) => { trustedOrigin = o }

function guard<S extends z.ZodTypeAny, R>(channel: string, schema: S, fn: (arg: z.infer<S>, e: IpcMainInvokeEvent) => R | Promise<R>) {
  ipcMain.handle(channel, async (e, raw) => {
    const url = e.senderFrame?.url ?? ''
    if (!trustedOrigin || !url.startsWith(trustedOrigin)) throw new Error(`Untrusted sender for ${channel}`)
    return fn(schema.parse(raw), e)
  })
}

const ident = z.string().regex(/^[A-Za-z0-9_.\-]{1,64}$/)
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const board = { engine: ident, market: ident, board: ident }
const collection = z.string().regex(/^[a-z][a-z0-9_:-]{0,40}$/)
const docId = z.string().regex(/^[A-Za-z0-9_.:\-]{1,128}$/)

export function registerIpc(): void {
  guard('moex:search', z.object({ q: z.string().trim().min(1).max(64) }), ({ q }) => moex.searchInstruments(q))
  guard('moex:candles', z.object({ ...board, secid: ident, interval: z.union([z.literal(1), z.literal(10), z.literal(60), z.literal(24), z.literal(7), z.literal(31)]), from: date, till: date }), (r) => moex.fetchCandles(r))
  guard('moex:quotes', z.object({ ...board, secids: z.array(ident).min(1).max(200) }), (r) => moex.fetchQuotes(r))

  guard('storage:get', z.object({ collection, id: docId }), (a) => storage.getDoc(a.collection, a.id))
  guard('storage:put', z.object({ collection, id: docId, json: z.string().max(30_000_000) }), (a) => { JSON.parse(a.json); storage.putDoc(a.collection, a.id, a.json) })
  guard('storage:list', z.object({ collection }), (a) => storage.listDocs(a.collection))
  guard('storage:remove', z.object({ collection, id: docId }), (a) => storage.removeDoc(a.collection, a.id))
  guard('storage:backups', z.object({}), () => storage.listBackups())
  guard('storage:backup', z.object({}), () => storage.createBackup('manual'))
  guard('storage:restore', z.object({ name: z.string().regex(/^backup-[\w-]+\.db$/) }), (a) => storage.restoreBackup(a.name))
  guard('storage:path', z.object({}), () => storage.dataPath())

  guard('file:save', z.object({ defaultName: z.string().max(120), content: z.string().max(50_000_000) }), async (a, e) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const r = await dialog.showSaveDialog(win, { defaultPath: a.defaultName, filters: [{ name: 'JSON', extensions: ['json'] }] })
    if (r.canceled || !r.filePath) return false
    writeFileSync(r.filePath, a.content, 'utf8')
    return true
  })
  guard('file:open', z.object({}), async (_a, e) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'JSON / ICS', extensions: ['json', 'ics'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    return readFileSync(r.filePaths[0], 'utf8').slice(0, 50_000_000)
  })

  const secretName = z.literal('iss_token')
  guard('secrets:set', z.object({ name: secretName, value: z.string().min(1).max(4096) }), (a) => secrets.setSecret(a.name, a.value))
  guard('secrets:has', z.object({ name: secretName }), (a) => secrets.hasSecret(a.name))
  guard('secrets:clear', z.object({ name: secretName }), (a) => secrets.clearSecret(a.name))

  guard('feeds:news', z.object({ feeds: z.array(z.string().url().max(500)).max(12) }), (a) => fetchNews(a.feeds))
  guard('feeds:text', z.object({ url: z.string().url().max(500) }), (a) => fetchText(a.url))

  guard('notify', z.object({ title: z.string().max(120), body: z.string().max(400) }), (a) => {
    if (Notification.isSupported()) new Notification({ title: a.title, body: a.body }).show()
  })
  guard('shell:open', z.object({ url: z.string().url().max(2000) }), (a) => {
    const u = assertHttpUrl(a.url)
    if (u.protocol !== 'https:') throw new Error('Only https links are opened')
    return shell.openExternal(u.toString())
  })
}
