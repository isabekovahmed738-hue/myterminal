import { safeStorage } from 'electron'
import { getDoc, putDoc, removeDoc } from './storage'

// Секреты шифруются средствами ОС (Windows DPAPI через safeStorage) и никогда
// не отдаются в рендерер — наружу доступны только set / has / clear.
export function setSecret(name: string, value: string): void {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('OS encryption unavailable')
  putDoc('secrets', name, safeStorage.encryptString(value).toString('base64'))
}
export function getSecret(name: string): string | null {
  const raw = getDoc('secrets', name)
  if (!raw || !safeStorage.isEncryptionAvailable()) return null
  try { return safeStorage.decryptString(Buffer.from(raw, 'base64')) } catch { return null }
}
export const hasSecret = (name: string) => getDoc('secrets', name) !== null
export const clearSecret = (name: string) => removeDoc('secrets', name)
