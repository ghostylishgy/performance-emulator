import { isTextbookGradeId } from './targets'
import type { TextbookPreference, TextbookVariantKey } from './types'

export const TEXTBOOK_PREFERENCE_STORAGE_KEY = 'assessment-lab:preference:textbook-desk:v1'

export type TextbookPreferenceLoadResult =
  | { status: 'none' }
  | { status: 'current'; preference: TextbookPreference }
  | { status: 'version-mismatch'; storedVersion?: number }
  | { status: 'corrupt' }

function parseSelectedVariants(value: unknown): Partial<Record<TextbookVariantKey, string>> | undefined {
  if (value === undefined) return undefined
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid selected variants')
  const parsed: Partial<Record<TextbookVariantKey, string>> = {}
  for (const [key, variant] of Object.entries(value)) {
    const [grade, subject, extra] = key.split(':')
    if (!isTextbookGradeId(grade) || !subject || extra !== undefined || !['chinese', 'mathematics', 'english', 'morality_law', 'history', 'geography', 'biology', 'science', 'physics', 'chemistry', 'art', 'music', 'physical_education', 'japanese', 'russian', 'other'].includes(subject) || typeof variant !== 'string' || !/^edition_[a-f0-9]{20}$/.test(variant)) {
      throw new Error('Invalid selected variant')
    }
    parsed[key as TextbookVariantKey] = variant
  }
  return parsed
}

export function inspectTextbookPreference(raw: unknown): TextbookPreferenceLoadResult {
  if (raw === undefined || raw === null || raw === '') return { status: 'none' }
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) as Record<string, unknown> : raw as Record<string, unknown>
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { status: 'corrupt' }
    // V1 PEP identifiers cannot be mapped reliably to SmartEdu editions. Explicit
    // fail-closed reset: leave stored bytes intact until the user confirms setup.
    if (value.schemaVersion !== 2) {
      return { status: 'version-mismatch', storedVersion: typeof value.schemaVersion === 'number' ? value.schemaVersion : undefined }
    }
    if (!isTextbookGradeId(value.homeGrade) || typeof value.copyHelpSeen !== 'boolean') return { status: 'corrupt' }
    if (value.selectedEnglishVariant !== undefined) return { status: 'corrupt' }
    if (value.lastConfirmedAcademicYear !== undefined
      && (typeof value.lastConfirmedAcademicYear !== 'string' || !/^\d{4}-\d{4}$/.test(value.lastConfirmedAcademicYear))) {
      return { status: 'corrupt' }
    }
    return {
      status: 'current',
      preference: {
        schemaVersion: 2,
        homeGrade: value.homeGrade,
        copyHelpSeen: value.copyHelpSeen,
        selectedVariants: parseSelectedVariants(value.selectedVariants),
        lastConfirmedAcademicYear: value.lastConfirmedAcademicYear as string | undefined,
      },
    }
  } catch {
    return { status: 'corrupt' }
  }
}

export function loadTextbookPreference(): TextbookPreferenceLoadResult {
  try {
    return inspectTextbookPreference(wx.getStorageSync(TEXTBOOK_PREFERENCE_STORAGE_KEY))
  } catch {
    return { status: 'corrupt' }
  }
}

export function saveTextbookPreference(preference: TextbookPreference): boolean {
  const inspected = inspectTextbookPreference(preference)
  if (inspected.status !== 'current') return false
  try {
    wx.setStorageSync(TEXTBOOK_PREFERENCE_STORAGE_KEY, JSON.stringify(inspected.preference))
    return true
  } catch {
    return false
  }
}
