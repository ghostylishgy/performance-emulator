import { getProduct, TEXTBOOK_DESK_PRODUCT_ID } from '../../../config/products'
import type { ProductRouteOptions, ProductSource } from '../../../platform/product-routing'
import { buildSemesterDeskRecommendations, resolveAcademicPhase, type AcademicPhase } from '../academic-phase'
import { getBooksForTarget, textbookCatalog } from '../catalog'
import { emptyExperience, type TextbookExperience } from '../experience-storage'
import { bookPresentation, subjectName } from './book-presentation'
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

export interface TextbookRowViewModel extends ReturnType<typeof bookPresentation> {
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
  favorite: boolean
  canFavorite: boolean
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
  deskHint: string
  personal: {
    favorites: TextbookShortcut[]
    recent: TextbookShortcut[]
    versions: TextbookSubjectGroupViewModel[]
  }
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
  experience?: TextbookExperience
}

export interface TextbookShortcut extends TextbookRowViewModel {
  target: TextbookTargetId
  contextLabel: string
  timeLabel: string
}

export const textbookGradeOptions: readonly TextbookGradeOptionViewModel[] = TEXTBOOK_GRADE_IDS.map((id) => ({
  id,
  label: gradeLabels[id],
}))

const selectionLabels: Record<RegionSuggestionState, string> = {
  suggested: '武汉优先版本，请以学校发书为准', pending: '版本待核对，确认实体教材后可选择', unavailable: '推荐版本暂未整理',
  unconfigured: '该年级版本待整理', expired: '地区版本需要重新核对', user_selected: '使用你选择的版本', override_unavailable: '你选择的版本本册暂未整理，请核对后更换',
}
function rowViewModel(book: TextbookRecord, state: TextbookRowViewModel['regionSuggestionState']): TextbookRowViewModel {
  return { ...bookPresentation(book), favorite: false, canFavorite: false, id: book.id, title: book.title, subject: book.subject, variantId: book.variant.id, publisherLabel: book.publisher,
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
    return { subject, label: subjectName(subject), state: selection.state, statusLabel: selectionLabels[selection.state],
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
    deskHint: '',
    personal: { favorites: [], recent: [], versions: [] },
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

function buildBaseViewModel(options: BuildTextbookDeskViewModelOptions): TextbookDeskViewModel {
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
    deskHint: '',
    personal: { favorites: [], recent: [], versions: [] },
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

function openedTime(timestamp: number, now: Date): string {
  const date = new Date(timestamp)
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (timestamp >= midnight && timestamp <= now.getTime()) return `今天 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime()
  if (timestamp >= yesterday && timestamp < midnight) return '昨天'
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`
}

export function buildTextbookDeskViewModel(options: BuildTextbookDeskViewModelOptions): TextbookDeskViewModel {
  const vm = buildBaseViewModel(options)
  if (vm.share.kind !== 'normal' || !vm.user.hasHomeGrade) return vm
  const experience = options.experience ?? emptyExperience()
  const sets = [...new Set([vm.current, vm.nextTerm, vm.nextGrade, vm.layout.hero, ...vm.layout.secondary, ...vm.layout.history])].filter((s): s is TextbookBookSetViewModel => s !== null)
  for (const set of sets) for (const group of set.subjectGroups) for (const book of group.books) {
    book.favorite = experience.favorites.includes(book.id)
    book.canFavorite = true
  }
  const shortcut = (id: string, timestamp?: number): TextbookShortcut | null => {
    const book = textbookCatalog.find(b => b.id === id)
    if (!book) return null
    return { ...rowViewModel(book, 'alternative'), favorite: experience.favorites.includes(id), canFavorite: true,
      target: `${book.grade}_${book.term}`, contextLabel: `${gradeLabels[book.grade]}${book.term === 'upper' ? '上册' : '下册'}`,
      timeLabel: timestamp === undefined ? '' : openedTime(timestamp, options.now) }
  }
  vm.personal.favorites = experience.favorites.flatMap(id => {
    const row = shortcut(id)
    return row && row.target === vm.current?.key ? [row] : []
  })
  vm.personal.recent = experience.recentlyOpened.flatMap(r => {
    const row = shortcut(r.bookId, r.lastOpenedAt)
    return row ? [row] : []
  }).slice(0, 5)
  vm.personal.versions = (vm.current?.subjectGroups ?? []).map(g => ({ ...g,
    statusLabel: g.state === 'user_selected' ? '已按你的选择' : g.selectedBookId ? '推荐版本' : '需要确认',
  }))
  vm.deskHint = vm.academicPhase === 'winter_break' ? '下册已经替你放好了，按自己的节奏预习。'
    : vm.academicPhase === 'summer_break' ? (vm.nextGrade ? `${vm.nextGrade.title}已备好，当前年级仍由你确认。` : '本学年的课本还在，随时回来翻一翻。')
      : vm.academicPhase === 'lower_term' ? '新一页，从这个学期的课本开始。' : '这个学期常用的课本，都放在这里。'
  return vm
}
