import { textbookVariantKey, type TextbookGradeId, type TextbookPreference, type TextbookRecord, type TextbookStage, type TextbookSubjectId } from './types'

export interface WuhanSelectionRule {
  region: 'Wuhan'
  stage: TextbookStage
  grades: readonly TextbookGradeId[]
  subjects: readonly TextbookSubjectId[]
  publisher: string
  edition: string
  confidence: 'high' | 'unconfirmed'
  verification: 'product-evidence' | 'physical-book' | 'pending'
  evidence: string
  effectiveFrom: string
  effectiveThrough: string
  userOverride: true
}

const period = { region: 'Wuhan', effectiveFrom: '2026-09-01', effectiveThrough: '2027-08-31', userOverride: true } as const
// This is a Wuhan launch decision, not proof of uniform school adoption.
export const wuhanProfile: readonly WuhanSelectionRule[] = [
  { ...period, stage: 'primary', grades: ['primary_6'], subjects: ['chinese', 'morality_law'], publisher: '人民教育出版社', edition: '统编版', confidence: 'high', verification: 'product-evidence', evidence: '产品提供的武汉核心教材事实；请以学校实际发放教材为准' },
  { ...period, stage: 'primary', grades: ['primary_6'], subjects: ['mathematics'], publisher: '人民教育出版社', edition: '人教版', confidence: 'high', verification: 'product-evidence', evidence: '产品提供的武汉核心教材事实；请以学校实际发放教材为准' },
  { ...period, stage: 'primary', grades: ['primary_6'], subjects: ['english'], publisher: '外语教学与研究出版社', edition: '外研社版（主编：刘兆义）', confidence: 'high', verification: 'physical-book', evidence: '用户核对六年级实体教材：Join In，刘兆义主编，三年级起点' },
  { ...period, stage: 'primary', grades: ['primary_6'], subjects: ['science'], publisher: '教育科学出版社', edition: '教科版', confidence: 'unconfirmed', verification: 'pending', evidence: '历史资料指向教科版；等待用户核对2026六年级实体科学教材' },
  { ...period, stage: 'junior', grades: ['junior_7'], subjects: ['chinese', 'morality_law', 'history'], publisher: '人民教育出版社', edition: '统编版', confidence: 'high', verification: 'product-evidence', evidence: '产品提供的武汉核心教材事实；请以学校实际发放教材为准' },
  { ...period, stage: 'junior', grades: ['junior_7'], subjects: ['mathematics', 'english', 'geography', 'biology'], publisher: '人民教育出版社', edition: '人教版', confidence: 'high', verification: 'product-evidence', evidence: '产品提供的武汉核心教材事实；请以学校实际发放教材为准' },
]

export type RegionSuggestionState = 'suggested' | 'pending' | 'unavailable' | 'unconfigured' | 'expired' | 'user_selected' | 'override_unavailable'

export function resolveWuhanSelection(
  grade: TextbookGradeId, subject: TextbookSubjectId, candidates: readonly TextbookRecord[],
  preference: TextbookPreference | null, date: string,
): { state: RegionSuggestionState; book: TextbookRecord | null } {
  const override = preference?.selectedVariants?.[textbookVariantKey(grade, subject)]
  if (override) {
    const matches = candidates.filter((book) => book.variant.id === override)
    return matches.length === 1 ? { state: 'user_selected', book: matches[0]! } : { state: 'override_unavailable', book: null }
  }
  const rule = wuhanProfile.find((item) => item.grades.includes(grade) && item.subjects.includes(subject))
  if (!rule) return { state: 'unconfigured', book: null }
  if (rule.verification === 'pending') return { state: 'pending', book: null }
  if (date < rule.effectiveFrom || date > rule.effectiveThrough) return { state: 'expired', book: null }
  const matches = candidates.filter((book) => book.publisher === rule.publisher && book.variant.label === rule.edition)
  return matches.length === 1 ? { state: 'suggested', book: matches[0]! } : { state: 'unavailable', book: null }
}
