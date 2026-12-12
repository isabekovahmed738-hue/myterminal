import Database from 'better-sqlite3'
import { app } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { BackupInfo } from '../shared/types'

// Данные лежат в userData (%APPDATA%/MY TERMINAL), а не во временной папке:
// обновление и переустановка программы их не затрагивают.
let db: Database.Database | null = null
const dataDir = () => join(app.getPath('userData'), 'data')
const backupDir = () => join(dataDir(), 'backups')
const dbFile = () => join(dataDir(), 'terminal.db')
const MAX_BACKUPS = 20

export function initStorage(): void {
  mkdirSync(backupDir(), { recursive: true })
  db = new Database(dbFile())
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.exec(`CREATE TABLE IF NOT EXISTS docs (
    collection TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (collection, id))`)
  // целостность: при повреждении — откат к последней резервной копии
  try {
    const r = db.pragma('integrity_check', { simple: true })
    if (r !== 'ok') throw new Error(String(r))
  } catch {
    const last = listBackups()[0]
    if (last) { db.close(); db = null; restoreFile(last.name, false); db = new Database(dbFile()) }
  }
}

const d = (): Database.Database => { if (!db) throw new Error('storage not initialised'); return db }

export function getDoc(collection: string, id: string): string | null {
  const r = d().prepare('SELECT json FROM docs WHERE collection=? AND id=?').get(collection, id) as { json: string } | undefined
  return r ? r.json : null
}
export function putDoc(collection: string, id: string, json: string): void {
  d().prepare(`INSERT INTO docs(collection,id,json,updated_at) VALUES(?,?,?,?)
    ON CONFLICT(collection,id) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at`).run(collection, id, json, Date.now())
}
export function listDocs(collection: string) {
  const rows = d().prepare('SELECT id,json,updated_at FROM docs WHERE collection=? ORDER BY updated_at DESC').all(collection) as { id: string; json: string; updated_at: number }[]
  return rows.map((r) => ({ id: r.id, json: r.json, updatedAt: r.updated_at }))
}
export function removeDoc(collection: string, id: string): void {
  d().prepare('DELETE FROM docs WHERE collection=? AND id=?').run(collection, id)
}

export function listBackups(): BackupInfo[] {
  if (!existsSync(backupDir())) return []
  return readdirSync(backupDir()).filter((f) => f.endsWith('.db')).map((name) => {
    const s = statSync(join(backupDir(), name))
    return { name, size: s.size, mtime: s.mtimeMs }
  }).sort((a, b) => b.mtime - a.mtime)
}

export async function createBackup(tag = 'auto'): Promise<BackupInfo | null> {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const name = `backup-${stamp}-${tag}.db`
  await d().backup(join(backupDir(), name))
  const all = listBackups()
  for (const old of all.slice(MAX_BACKUPS)) rmSync(join(backupDir(), old.name), { force: true })
  return all.find((b) => b.name === name) ?? null
}

function restoreFile(name: string, relaunch: boolean): void {
  const src = join(backupDir(), name)
  if (!existsSync(src)) throw new Error('backup not found')
  for (const ext of ['-wal', '-shm']) rmSync(dbFile() + ext, { force: true })
  copyFileSync(src, dbFile())
  if (relaunch) { app.relaunch(); app.exit(0) }
}

export async function restoreBackup(name: string): Promise<void> {
  await createBackup('pre-restore')
  d().close(); db = null
  restoreFile(name, true)
}

export function closeStorage(): void { try { db?.close() } catch { /* ignore */ } db = null }
export const dataPath = () => dataDir()
