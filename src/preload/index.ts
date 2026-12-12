import { contextBridge, ipcRenderer } from 'electron'
import type { TerminalApi } from '../shared/api'

// В рендерер уходит только узкий типизированный API; ipcRenderer наружу не выставляется.
const inv = <T>(ch: string, arg: object = {}) => ipcRenderer.invoke(ch, arg) as Promise<T>

const api: TerminalApi = {
  moex: {
    search: (q) => inv('moex:search', { q }),
    candles: (req) => inv('moex:candles', req),
    quotes: (req) => inv('moex:quotes', req)
  },
  storage: {
    get: (collection, id) => inv('storage:get', { collection, id }),
    put: (collection, id, json) => inv('storage:put', { collection, id, json }),
    list: (collection) => inv('storage:list', { collection }),
    remove: (collection, id) => inv('storage:remove', { collection, id }),
    exportFile: (defaultName, content) => inv('file:save', { defaultName, content }),
    importFile: () => inv('file:open'),
    listBackups: () => inv('storage:backups'),
    createBackup: () => inv('storage:backup'),
    restoreBackup: (name) => inv('storage:restore', { name }),
    dataPath: () => inv('storage:path')
  },
  secrets: {
    set: (name, value) => inv('secrets:set', { name, value }),
    has: (name) => inv('secrets:has', { name }),
    clear: (name) => inv('secrets:clear', { name })
  },
  feeds: { news: (feeds) => inv('feeds:news', { feeds }), text: (url) => inv('feeds:text', { url }) },
  notify: (title, body) => inv('notify', { title, body }),
  openExternal: (url) => inv('shell:open', { url }),
  app: {
    version: () => ipcRenderer.invoke('app:version') as Promise<string>,
    flushDone: () => ipcRenderer.send('app:flushDone'),
    onFlush: (cb) => {
      const h = () => cb()
      ipcRenderer.on('app:flush', h)
      return () => ipcRenderer.removeListener('app:flush', h)
    }
  }
}
contextBridge.exposeInMainWorld('api', api)
