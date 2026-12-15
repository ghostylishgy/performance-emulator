import type { V3TestDefinition } from '../config/v3-types'
import { parseProgress, serializeProgress, type QuizProgress } from '../domain/session'
import { generateLocalSquadTag, normalizeSquadTag, parseSquadCodes, type SquadEntry } from '../domain/v3-squad'

const keyFor = (testId: string) => `assessment-lab:progress:${testId}`
const pendingPairKey = 'assessment-lab:pending-pair-code'
const pendingSquadKey = 'assessment-lab:pending-squad-codes'
const pendingSquadTagsKey = 'assessment-lab:pending-squad-tags'
const squadRosterKey = 'assessment-lab:squad-roster-codes'
const localSquadTagKey = 'assessment-lab:local-squad-tag'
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

export function savePendingSquadCodes(serializedCodes: string, serializedTags = ''): boolean {
  try {
    wx.setStorageSync(pendingSquadKey, serializedCodes)
    if (serializedTags) wx.setStorageSync(pendingSquadTagsKey, serializedTags)
    else wx.removeStorageSync?.(pendingSquadTagsKey)
    return true
  } catch {
    return false
  }
}

export function loadPendingSquadCodes(): string {
  try { return String(wx.getStorageSync(pendingSquadKey) || '') } catch { return '' }
}

export function loadPendingSquadTags(): string {
  try { return String(wx.getStorageSync(pendingSquadTagsKey) || '') } catch { return '' }
}

export function clearPendingSquadCodes(): boolean {
  try {
    wx.removeStorageSync(pendingSquadKey)
    wx.removeStorageSync?.(pendingSquadTagsKey)
    return true
  } catch {
    return false
  }
}

/** 读取或首次生成本机 4 位匿名短标（仅存本机，用于草台班子防撞去重） */
export function getOrCreateLocalSquadTag(): string {
  try {
    const existing = normalizeSquadTag(String(wx.getStorageSync(localSquadTagKey) || ''))
    if (existing) return existing
    const fresh = generateLocalSquadTag()
    wx.setStorageSync(localSquadTagKey, fresh)
    return fresh
  } catch {
    return generateLocalSquadTag()
  }
}

export function saveSquadRosterEntries(entries: readonly SquadEntry[]): boolean {
  try {
    const compact = entries.map((item) => (item.tag ? { code: item.code, tag: item.tag } : { code: item.code }))
    wx.setStorageSync(squadRosterKey, JSON.stringify(compact))
    return true
  } catch {
    return false
  }
}

export function loadSquadRosterEntries(): SquadEntry[] {
  try {
    const raw = wx.getStorageSync(squadRosterKey)
    if (!raw) return []
    if (typeof raw === 'string' && raw.trim().startsWith('[')) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && typeof item.code === 'string')
          .map((item) => {
            const tag = normalizeSquadTag(item.tag)
            return tag ? { code: String(item.code), tag } : { code: String(item.code) }
          })
      }
    }
    if (Array.isArray(raw)) {
      return raw
        .filter((item) => item && typeof item.code === 'string')
        .map((item) => {
          const tag = normalizeSquadTag(item.tag)
          return tag ? { code: String(item.code), tag } : { code: String(item.code) }
        })
    }
    // 向下兼容旧版逗号分隔字符串
    return parseSquadCodes(String(raw)).map((code) => ({ code }))
  } catch {
    return []
  }
}

export function saveSquadRosterCodes(serializedCodes: string): boolean {
  return saveSquadRosterEntries(parseSquadCodes(serializedCodes).map((code) => ({ code })))
}

export function loadSquadRosterCodes(): string {
  return loadSquadRosterEntries().map((item) => item.code).join(',')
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
