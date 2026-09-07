import { textbookVariantKey, type TextbookGradeId, type TextbookPreference, type TextbookRecord, type TextbookStage, type TextbookSubjectId, type TextbookTerm } from './types'

export interface WuhanSelectionRule {
  region: 'Wuhan'
  stage: TextbookStage
  grades: readonly TextbookGradeId[]
  subjects: readonly TextbookSubjectId[]
  term?: TextbookTerm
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
const otherPrimary = ['primary_1', 'primary_2', 'primary_3', 'primary_4', 'primary_5'] as const
// This is a Wuhan launch decision, not proof of uniform school adoption.
export const wuhanProfile: readonly WuhanSelectionRule[] = [
  { ...period, stage: 'primary', grades: otherPrimary, subjects: ['chinese', 'morality_law'], publisher: '人民教育出版社', edition: '统编版', confidence: 'unconfirmed', verification: 'product-evidence', evidence: '武汉产品事实中的统编体系扩展至一年级至五年级；非逐册实体核验，请以学校实际发放为准' },
  { ...period, stage: 'primary', grades: otherPrimary, subjects: ['mathematics'], publisher: '人民教育出版社', edition: '人教版', confidence: 'unconfirmed', verification: 'product-evidence', evidence: '依据产品提供的武汉小学人教数学体系；非逐册实体核验，请以学校实际发放为准' },
  { ...period, stage: 'primary', grades: ['primary_3', 'primary_4', 'primary_5'], subjects: ['english'], publisher: '外语教学与研究出版社', edition: '外研社版（主编：刘兆义）', confidence: 'unconfirmed', verification: 'product-evidence', evidence: '依据武汉小学 Join In 三年级起点产品事实；六年级实体证据不泛化为其他年级实体核验' },
  { ...period, stage: 'primary', grades: otherPrimary, subjects: ['science'], publisher: '教育科学出版社', edition: '教科版', confidence: 'unconfirmed', verification: 'pending', evidence: '保留教科及人教鄂教官方候选供家长核对；六上实体证据不能证明其他年级选用' },
  { ...period, stage: 'junior', grades: ['junior_8', 'junior_9'], subjects: ['chinese', 'morality_law', 'history'], publisher: '人民教育出版社', edition: '统编版', confidence: 'unconfirmed', verification: 'product-evidence', evidence: '依据武汉产品事实中的统编体系；非逐册实体核验，请以学校实际发放为准' },
  { ...period, stage: 'junior', grades: ['junior_8', 'junior_9'], subjects: ['mathematics'], publisher: '人民教育出版社', edition: '人教版', confidence: 'unconfirmed', verification: 'product-evidence', evidence: '依据武汉产品事实中的人教体系；非逐册实体核验' },
  { ...period, stage: 'junior', grades: ['junior_8'], subjects: ['english', 'geography', 'biology'], publisher: '人民教育出版社', edition: '人教版', confidence: 'unconfirmed', verification: 'product-evidence', evidence: '依据武汉产品事实及官方八年级目录；不泛化到九年级地理、生物' },
  { ...period, stage: 'junior', grades: ['junior_9'], subjects: ['english'], term: 'upper', publisher: '人民教育出版社', edition: '人教版', confidence: 'unconfirmed', verification: 'product-evidence', evidence: '官方上册目录有对应人教资源；未发现对应下册，不伪造下册或转换全一册' },
  { ...period, stage: 'junior', grades: ['junior_8'], subjects: ['physics'], publisher: '人民教育出版社', edition: '人教版', confidence: 'unconfirmed', verification: 'pending', evidence: '八年级官方目录有人教及教科候选；未确认学校实际版本，由家长校对选择' },
  { ...period, stage: 'junior', grades: ['junior_9'], subjects: ['physics'], publisher: '教育科学出版社', edition: '教科版', confidence: 'unconfirmed', verification: 'pending', evidence: '九年级上/下册公开候选为教科版；不宣称武汉使用，需家长核对，不将人教全一册伪装成上下册' },
  { ...period, stage: 'junior', grades: ['junior_9'], subjects: ['chemistry'], publisher: '人民教育出版社', edition: '人教版', confidence: 'unconfirmed', verification: 'pending', evidence: '九年级官方目录存在人教化学上下册；武汉学校版本尚待家长核对' },
  { ...period, stage: 'primary', grades: ['primary_6'], subjects: ['chinese', 'morality_law'], publisher: '人民教育出版社', edition: '统编版', confidence: 'high', verification: 'product-evidence', evidence: '产品提供的武汉核心教材事实；请以学校实际发放教材为准' },
  { ...period, stage: 'primary', grades: ['primary_6'], subjects: ['mathematics'], publisher: '人民教育出版社', edition: '人教版', confidence: 'high', verification: 'product-evidence', evidence: '产品提供的武汉核心教材事实；请以学校实际发放教材为准' },
  { ...period, stage: 'primary', grades: ['primary_6'], subjects: ['english'], publisher: '外语教学与研究出版社', edition: '外研社版（主编：刘兆义）', confidence: 'high', verification: 'physical-book', evidence: '用户核对六年级实体教材：Join In，刘兆义主编，三年级起点' },
  { ...period, stage: 'primary', grades: ['primary_6'], subjects: ['science'], term: 'upper', publisher: '教育科学出版社', edition: '教科版', confidence: 'high', verification: 'physical-book', evidence: '2026-09-05，武汉六年级在用实体科学教材经学生本人确认出版社为教育科学出版社，与 SmartEdu 教科版上册候选一致' },
  { ...period, stage: 'primary', grades: ['primary_6'], subjects: ['science'], term: 'lower', publisher: '教育科学出版社', edition: '教科版', confidence: 'unconfirmed', verification: 'pending', evidence: '已确认六年级当前科学教材出版社；下册尚未经实体教材独立核验' },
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
  const terms = [...new Set(candidates.map((book) => book.term))]
  const term = terms.length === 1 ? terms[0] : undefined
  const rule = wuhanProfile.find((item) => item.grades.includes(grade) && item.subjects.includes(subject) && (!item.term || item.term === term))
  if (!rule) return { state: 'unconfigured', book: null }
  if (rule.verification === 'pending') return { state: 'pending', book: null }
  if (date < rule.effectiveFrom || date > rule.effectiveThrough) return { state: 'expired', book: null }
  const matches = candidates.filter((book) => book.publisher === rule.publisher && book.variant.label === rule.edition)
  return matches.length === 1 ? { state: 'suggested', book: matches[0]! } : { state: 'unavailable', book: null }
}
