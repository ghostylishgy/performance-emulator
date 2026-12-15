import type { V3TestDefinition } from '../config/v3-types'
import { parseProgress, serializeProgress, type QuizProgress } from '../domain/session'

const keyFor = (testId: string) => `assessment-lab:progress:${testId}`
const pendingPairKey = 'assessment-lab:pending-pair-code'
const pendingSquadKey = 'assessment-lab:pending-squad-codes'
const squadRosterKey = 'assessment-lab:squad-roster-codes'
const badgePrefsKey = 'assessment-lab:badge-prefs'

export interface BadgePreferences {
  nickname: string
  skin: 'holo' | 'obsidian_gold' | 'cyber_lime'
  customized?: boolean
}

function safeGraphemeSlice(raw: unknown, maxLen: number): string {
  return [...String(raw ?? '')].slice(0, maxLen).join('')
}

export type ProgressLoadResult =
  | { status: 'none' }
  | { status: 'current'; progress: QuizProgress }
  | { status: 'version-mismatch'; storedVersion?: string }
  | { status: 'corrupt' }

export function inspectStoredProgress(raw: unknown, definition: V3TestDefinition): ProgressLoadResult {
  if (raw === undefined || raw === null || raw === '') return { status: 'none' }
  try {
    const serialized = typeof raw === 'string' ? raw : JSON.stringify(raw)
    const loose = JSON.parse(serialized) as { testVersion?: string }
    if (loose.testVersion !== definition.version) return { status: 'version-mismatch', storedVersion: loose.testVersion }
    return { status: 'current', progress: parseProgress(serialized, definition) }
  } catch {
    return { status: 'corrupt' }
  }
}

export function loadProgress(definition: V3TestDefinition): ProgressLoadResult {
  try { return inspectStoredProgress(wx.getStorageSync(keyFor(definition.id)), definition) } catch { return { status: 'corrupt' } }
}

export function saveProgress(progress: QuizProgress): boolean {
  try { wx.setStorageSync(keyFor(progress.testId), serializeProgress(progress)); return true } catch { return false }
}

export function clearProgress(testId: string): boolean {
  try { wx.removeStorageSync(keyFor(testId)); return true } catch { return false }
}

export function savePendingPairCode(code: string): boolean {
  try { wx.setStorageSync(pendingPairKey, code); return true } catch { return false }
}

export function loadPendingPairCode(): string {
  try { return String(wx.getStorageSync(pendingPairKey) || '') } catch { return '' }
}

export function clearPendingPairCode(): boolean {
  try { wx.removeStorageSync(pendingPairKey); return true } catch { return false }
}

export function savePendingSquadCodes(serializedCodes: string): boolean {
  try { wx.setStorageSync(pendingSquadKey, serializedCodes); return true } catch { return false }
}

export function loadPendingSquadCodes(): string {
  try { return String(wx.getStorageSync(pendingSquadKey) || '') } catch { return '' }
}

export function clearPendingSquadCodes(): boolean {
  try { wx.removeStorageSync(pendingSquadKey); return true } catch { return false }
}

export function saveSquadRosterCodes(serializedCodes: string): boolean {
  try { wx.setStorageSync(squadRosterKey, String(serializedCodes ?? '')); return true } catch { return false }
}

export function loadSquadRosterCodes(): string {
  try { return String(wx.getStorageSync(squadRosterKey) || '') } catch { return '' }
}

export function clearSquadRosterCodes(): boolean {
  try { wx.removeStorageSync(squadRosterKey); return true } catch { return false }
}

const VALID_SKINS = new Set(['holo', 'obsidian_gold', 'cyber_lime'])

/** 读取用户在本机定制的工牌花名与皮肤（首页前置挑选，结果页与班子页自动继承） */
export function loadBadgePreferences(): BadgePreferences {
  try {
    const raw = wx.getStorageSync(badgePrefsKey)
    if (!raw) return { nickname: '', skin: 'holo', customized: false }
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    const nickname = typeof parsed?.nickname === 'string' ? safeGraphemeSlice(parsed.nickname, 10) : ''
    const skin = VALID_SKINS.has(parsed?.skin) ? parsed.skin : 'holo'
    const customized = parsed?.customized === true || nickname.length > 0
    return { nickname, skin, customized }
  } catch {
    return { nickname: '', skin: 'holo', customized: false }
  }
}

/** 保存用户的工牌花名与皮肤到本机缓存（记录 customized 标记防止主动清空后复活） */
export function saveBadgePreferences(prefs: BadgePreferences): boolean {
  try {
    const skin = VALID_SKINS.has(prefs.skin) ? prefs.skin : 'holo'
    const nickname = safeGraphemeSlice(prefs.nickname, 10)
    const customized = prefs.customized ?? true
    wx.setStorageSync(badgePrefsKey, JSON.stringify({ nickname, skin, customized }))
    return true
  } catch {
    return false
  }
}
