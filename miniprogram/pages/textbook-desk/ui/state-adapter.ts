import { getProduct, TEXTBOOK_DESK_PRODUCT_ID } from '../../../config/products'
import type { ProductRouteOptions, ProductSource } from '../../../platform/product-routing'
import { buildSemesterDeskRecommendations, resolveAcademicPhase, type AcademicPhase } from '../academic-phase'
import { getBooksForTarget } from '../catalog'
import { resolveWuhanSelection, wuhanProfile, type RegionSuggestionState } from '../wuhan-profile'
import { parseTextbookShareState } from '../share'
import { getTextbookTarget } from '../targets'
import { TEXTBOOK_GRADE_IDS, type TextbookGradeId, type TextbookPreference, type TextbookRecommendation, type TextbookRecommendationKind, type TextbookRecord, type TextbookSubjectId, type TextbookTarget, type TextbookTargetId, type TextbookViewMode } from '../types'

const product = getProduct(TEXTBOOK_DESK_PRODUCT_ID)
if (!product) throw new Error('Missing textbook product registry entry')
const productName = product.title

const gradeLabels: Readonly<Record<TextbookGradeId, string>> = {
  primary_1: '一年级', primary_2: '二年级', primary_3: '三年级',
  primary_4: '四年级', primary_5: '五年级', primary_6: '六年级',
  junior_7: '七年级', junior_8: '八年级', junior_9: '九年级',
}

const phaseLabels: Readonly<Record<AcademicPhase, string>> = {
  upper_term: '上学期',
  winter_break: '寒假衔接',
  lower_term: '下学期',
  summer_break: '暑假衔接',
}

const recommendationLabels: Readonly<Record<TextbookRecommendationKind, string>> = {
  current: '当前课本',
  next_term: '下册预习',
  next_grade: '下一年级',
  history: '本学年课本',
}

export interface TextbookGradeOptionViewModel {
  id: TextbookGradeId
  label: string
}

export interface TextbookRowViewModel {
  id: string
  title: string
  subject: TextbookSubjectId
  variantId: string
  publisherLabel: string
  editionLabel: string
  sourceLabel: string
  regionSuggestionState: RegionSuggestionState | 'alternative'
  readerAction: { kind: 'copy_official_url'; bookId: string; label: string }
  mayRequireLogin: true
  requiresExternalBrowser: true
}
export interface TextbookSubjectGroupViewModel {
  subject: TextbookSubjectId
  label: string
  state: RegionSuggestionState
  statusLabel: string
  selectedBookId: string | null
  books: readonly TextbookRowViewModel[]
  canSelectVariant: boolean
}

export interface TextbookBookSetViewModel {
  key: TextbookTargetId
  kind: TextbookRecommendationKind
  mode: TextbookViewMode
  target: TextbookTarget
  title: string
  relationLabel: string
  available: boolean
  hasCandidates: boolean
  bookCount: number
  books: readonly TextbookRowViewModel[]
  subjectGroups: readonly TextbookSubjectGroupViewModel[]
  priority: number
}

export interface TextbookShareViewModel {
  kind: 'normal' | 'current_share' | 'preview_share'
  source: ProductSource
  mode?: TextbookViewMode
  target?: TextbookTargetId
  showPreviewSocialHint: boolean
}

export interface TextbookDeskViewModel {
  productName: string
  screen: 'first_setup' | 'semester_desk'
  user: {
    hasHomeGrade: boolean
    homeGrade?: TextbookGradeId
  }
  academicPhase: AcademicPhase | null
  seasonalLabel: string
  gradeOptions: readonly TextbookGradeOptionViewModel[]
  current: TextbookBookSetViewModel | null
  nextTerm: TextbookBookSetViewModel | null
  nextGrade: TextbookBookSetViewModel | null
  layout: {
    hero: TextbookBookSetViewModel | null
    secondary: readonly TextbookBookSetViewModel[]
    history: readonly TextbookBookSetViewModel[]
  }
  share: TextbookShareViewModel
}

export interface BuildTextbookDeskViewModelOptions {
  route: ProductRouteOptions
  preference: TextbookPreference | null
  now: Date
}

export const textbookGradeOptions: readonly TextbookGradeOptionViewModel[] = TEXTBOOK_GRADE_IDS.map((id) => ({
  id,
  label: gradeLabels[id],
}))

const subjectLabels: Partial<Record<TextbookSubjectId, string>> = { chinese: '语文', mathematics: '数学', english: '英语', morality_law: '道德与法治', history: '历史', geography: '地理', biology: '生物学', science: '科学', physics: '物理', chemistry: '化学' }
const selectionLabels: Record<RegionSuggestionState, string> = {
  suggested: '武汉优先版本，请以学校发书为准', pending: '版本待核对，确认实体教材后可选择', unavailable: '推荐版本暂未整理',
  unconfigured: '该年级版本待整理', expired: '地区版本需要重新核对', user_selected: '使用你选择的版本', override_unavailable: '你选择的版本本册暂未整理，请核对后更换',
}
function rowViewModel(book: TextbookRecord, state: TextbookRowViewModel['regionSuggestionState']): TextbookRowViewModel {
  return { id: book.id, title: book.title, subject: book.subject, variantId: book.variant.id, publisherLabel: book.publisher,
    editionLabel: book.variant.label === '外研社版（主编：刘兆义）' ? 'Join In · 刘兆义主编（三年级起点）' : book.variant.label,
    sourceLabel: '国家中小学智慧教育平台', regionSuggestionState: state,
    readerAction: { kind: 'copy_official_url', bookId: book.id, label: '前往国家平台阅读' }, mayRequireLogin: true, requiresExternalBrowser: true }
}
function toBookSet(recommendation: TextbookRecommendation, preference: TextbookPreference | null, date: string): TextbookBookSetViewModel {
  const target = getTextbookTarget(recommendation.target)
  const candidates = getBooksForTarget(recommendation.target)
  const subjects = [...new Set([...wuhanProfile.filter((rule) => rule.grades.includes(target.grade) && (!rule.term || rule.term === target.term)).flatMap((rule) => rule.subjects), ...candidates.map((book) => book.subject)])]
  const subjectGroups = subjects.map((subject): TextbookSubjectGroupViewModel => {
    const options = candidates.filter((book) => book.subject === subject)
    const selection = resolveWuhanSelection(target.grade, subject, options, preference, date)
    return { subject, label: subjectLabels[subject] ?? subject, state: selection.state, statusLabel: selectionLabels[selection.state],
      selectedBookId: selection.book?.id ?? null, books: options.map((book) => rowViewModel(book, book.id === selection.book?.id || selection.state === 'pending' ? selection.state : 'alternative')), canSelectVariant: preference !== null }
  })
  const books = subjectGroups.flatMap((group) => group.books.filter((book) => book.id === group.selectedBookId))
  const termLabel = target.term === 'upper' ? '上册' : '下册'
  return {
    key: recommendation.target,
    kind: recommendation.kind,
    mode: recommendation.mode,
    target,
    title: `${gradeLabels[target.grade]}${termLabel}`,
    relationLabel: recommendationLabels[recommendation.kind],
    available: books.length > 0,
    hasCandidates: candidates.length > 0,
    bookCount: books.length,
    books,
    subjectGroups,
    priority: recommendation.priority,
  }
}

function shareBookSet(mode: TextbookViewMode, targetId: TextbookTargetId, date: string): TextbookBookSetViewModel {
  return toBookSet({
    kind: mode === 'current' ? 'current' : 'next_grade',
    mode,
    target: targetId,
    priority: 1,
  }, null, date)
}

function emptyViewModel(source: ProductSource): TextbookDeskViewModel {
  return {
    productName,
    screen: 'first_setup',
    user: { hasHomeGrade: false },
    academicPhase: null,
    seasonalLabel: '请先选择年级',
    gradeOptions: textbookGradeOptions,
    current: null,
    nextTerm: null,
    nextGrade: null,
    layout: { hero: null, secondary: [], history: [] },
    share: { kind: 'normal', source, showPreviewSocialHint: false },
  }
}

export function buildTextbookDeskViewModel(options: BuildTextbookDeskViewModelOptions): TextbookDeskViewModel {
  const date = `${options.now.getFullYear()}-${String(options.now.getMonth() + 1).padStart(2, '0')}-${String(options.now.getDate()).padStart(2, '0')}`
  const shared = parseTextbookShareState(options.route)
  if (shared) {
    const hero = shareBookSet(shared.mode, shared.target, date)
    return {
      ...emptyViewModel('share'),
      screen: 'semester_desk',
      seasonalLabel: '分享查看',
      layout: { hero, secondary: [], history: [] },
      current: shared.mode === 'current' ? hero : null,
      nextTerm: null,
      nextGrade: null,
      share: {
        kind: shared.mode === 'current' ? 'current_share' : 'preview_share',
        source: 'share',
        mode: shared.mode,
        target: shared.target,
        showPreviewSocialHint: shared.mode === 'preview',
      },
    }
  }

  const source: ProductSource = options.route.source === 'share' ? 'share' : 'normal'
  if (!options.preference) return emptyViewModel(source)

  const academicPhase = resolveAcademicPhase(options.now)
  const sets = buildSemesterDeskRecommendations(options.preference.homeGrade, options.now).map((recommendation) => toBookSet(recommendation, options.preference, date))
  const hero = sets[0] ?? null
  const current = sets.find((set) => set.kind === 'current')
    ?? sets.find((set) => set.kind === 'history')
    ?? null
  const nextTerm = sets.find((set) => set.kind === 'next_term') ?? null
  const nextGrade = sets.find((set) => set.kind === 'next_grade') ?? null

  return {
    productName,
    screen: 'semester_desk',
    user: { hasHomeGrade: true, homeGrade: options.preference.homeGrade },
    academicPhase,
    seasonalLabel: phaseLabels[academicPhase],
    gradeOptions: textbookGradeOptions,
    current,
    nextTerm,
    nextGrade,
    layout: {
      hero,
      secondary: sets.slice(1).filter((set) => set.kind !== 'history'),
      history: sets.filter((set) => set.kind === 'history' && set !== hero),
    },
    share: { kind: 'normal', source, showPreviewSocialHint: false },
  }
}
