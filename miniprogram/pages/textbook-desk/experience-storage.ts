import { textbookCatalog } from './catalog'

export const EXPERIENCE_STORAGE_KEY = 'assessment-lab:experience:textbook-desk:v1'
export interface TextbookExperience {
  schemaVersion: 1
  recentlyOpened: Array<{ bookId: string; lastOpenedAt: number }>
  favorites: string[]
}
export const emptyExperience = (): TextbookExperience => ({ schemaVersion: 1, recentlyOpened: [], favorites: [] })
const knownBook = (id: string) => textbookCatalog.some(book => book.id === id)
const validId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length < 300

export function inspectExperience(raw: unknown): { state: TextbookExperience; writable: boolean } {
  if (raw === undefined || raw === null || raw === '') return { state: emptyExperience(), writable: true }
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.favorites) || !Array.isArray(value.recentlyOpened)
      || value.favorites.length > 5 || value.recentlyOpened.length > 5
      || !value.favorites.every(validId)
      || !value.recentlyOpened.every((r: any) => r && validId(r.bookId) && Number.isSafeInteger(r.lastOpenedAt) && r.lastOpenedAt >= 0)) throw new Error('Invalid experience')
    const recent = [...value.recentlyOpened].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
    return { writable: true, state: { schemaVersion: 1,
      favorites: [...new Set<string>(value.favorites)],
      recentlyOpened: recent.filter((r, i) => recent.findIndex(x => x.bookId === r.bookId) === i),
    } }
  } catch {
    // Preserve corrupt/future bytes rather than overwrite a newer client's state.
    return { state: emptyExperience(), writable: false }
  }
}
export function loadExperience() {
  try { return inspectExperience(wx.getStorageSync(EXPERIENCE_STORAGE_KEY)) }
  catch { return { state: emptyExperience(), writable: false } }
}
function saveExperience(state: TextbookExperience): boolean {
  try { wx.setStorageSync(EXPERIENCE_STORAGE_KEY, JSON.stringify(state)); return true } catch { return false }
}
export function recordTextbookOpened(bookId: string, timestamp = Date.now()): boolean {
  if (!knownBook(bookId) || !Number.isSafeInteger(timestamp) || timestamp < 0) return false
  const loaded = loadExperience()
  if (!loaded.writable) return false
  return saveExperience({ ...loaded.state, recentlyOpened: [{ bookId, lastOpenedAt: timestamp }, ...loaded.state.recentlyOpened.filter(r => r.bookId !== bookId && knownBook(r.bookId))].slice(0, 5) })
}
export function toggleTextbookFavorite(bookId: string): 'saved' | 'limit' | 'failed' {
  if (!knownBook(bookId)) return 'failed'
  const loaded = loadExperience()
  if (!loaded.writable) return 'failed'
  const favorites = loaded.state.favorites
  if (!favorites.includes(bookId) && favorites.length >= 5) return 'limit'
  const next = favorites.includes(bookId) ? favorites.filter(id => id !== bookId) : [...favorites, bookId]
  return saveExperience({ ...loaded.state, favorites: next }) ? 'saved' : 'failed'
}
