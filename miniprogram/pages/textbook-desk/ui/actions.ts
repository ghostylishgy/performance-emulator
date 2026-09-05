import type { ProductRouteOptions } from '../../../platform/product-routing'
import { getProduct, TEXTBOOK_DESK_PRODUCT_ID } from '../../../config/products'
import { buildProductSharePath, buildProductShareQuery } from '../../../platform/product-routing'
import { trackBookSetOpen, trackOfflineInterest, trackTextbookShare, type TextbookAnalyticsContext } from '../analytics'
import { copyOfficialReaderUrl } from '../official-reader'
import { buildTextbookSharePayload } from '../share'
import { loadTextbookPreference, saveTextbookPreference } from '../storage'
import { textbookCatalog } from '../catalog'
import { isTextbookGradeId } from '../targets'
import { textbookVariantKey, type TextbookGradeId, type TextbookOfflineReason, type TextbookPreference, type TextbookSubjectId } from '../types'
import { buildTextbookDeskViewModel, type TextbookBookSetViewModel, type TextbookDeskViewModel } from './state-adapter'

export function createTextbookPreference(homeGrade: TextbookGradeId): TextbookPreference {
  return { schemaVersion: 2, homeGrade, copyHelpSeen: false }
}

export function setTextbookHomeGrade(value: unknown, current: TextbookPreference | null): TextbookPreference | null {
  if (!isTextbookGradeId(value)) return null
  const next: TextbookPreference = current
    ? { ...current, homeGrade: value }
    : createTextbookPreference(value)
  return saveTextbookPreference(next) ? next : null
}

export function selectTextbookVariant(
  grade: TextbookGradeId,
  subject: TextbookSubjectId,
  variantId: string,
  current: TextbookPreference,
): TextbookPreference | null {
  if (!textbookCatalog.some((book) => book.grade === grade && book.subject === subject && book.variant.id === variantId)) return null
  const next: TextbookPreference = {
    ...current,
    selectedVariants: { ...current.selectedVariants, [textbookVariantKey(grade, subject)]: variantId },
  }
  return saveTextbookPreference(next) ? next : null
}

export function resolveTextbookPageState(route: ProductRouteOptions, preference: TextbookPreference | null, now: Date): TextbookDeskViewModel {
  return buildTextbookDeskViewModel({ route, preference, now })
}

export function analyticsContextForSet(set: TextbookBookSetViewModel, viewModel: TextbookDeskViewModel): TextbookAnalyticsContext {
  return {
    mode: set.mode,
    viewerGrade: viewModel.user.homeGrade,
    contentStage: set.target.stage,
    contentGrade: set.target.grade,
    term: set.target.term,
    source: viewModel.share.source,
    target: set.target.id,
  }
}

export function openTextbookBookSet(set: TextbookBookSetViewModel, viewModel: TextbookDeskViewModel): void {
  trackBookSetOpen(analyticsContextForSet(set, viewModel))
}

export function copyTextbookOfficialUrl(bookId: string, set: TextbookBookSetViewModel, viewModel: TextbookDeskViewModel): Promise<boolean> {
  const visible = set.books.some((item) => item.id === bookId)
  const book = visible ? textbookCatalog.find((item) => item.id === bookId && item.grade === set.target.grade && item.term === set.target.term) : null
  if (!book) return Promise.resolve(false)
  return copyOfficialReaderUrl(book, analyticsContextForSet(set, viewModel))
}

export function loadTextbookPage(route: ProductRouteOptions, now: Date): { preference: TextbookPreference | null; viewModel: TextbookDeskViewModel } {
  const shared = resolveTextbookPageState(route, null, now)
  if (shared.share.kind !== 'normal') return { preference: null, viewModel: shared }
  const stored = loadTextbookPreference()
  const preference = stored.status === 'current' ? stored.preference : null
  return { preference, viewModel: resolveTextbookPageState(route, preference, now) }
}

export interface TextbookReaderState {
  status: 'ready' | 'copied' | 'failure'
  message: string
  actions: readonly ('retry' | 'copy_official_url' | 'return_to_backpack')[]
}
export function textbookReaderState(status: TextbookReaderState['status']): TextbookReaderState {
  return { status, message: status === 'failure'
    ? '官方入口暂时未能打开。可以重试，或复制同一本教材的官方链接到浏览器打开。'
    : '请将官方链接粘贴到浏览器打开。首次使用国家平台可能需要登录；若登录后没有回到这本教材，请重新打开同一链接。',
  actions: status === 'failure' ? ['retry', 'copy_official_url', 'return_to_backpack'] : ['copy_official_url', 'return_to_backpack'] }
}
export async function openTextbookReader(bookId: string, set: TextbookBookSetViewModel, viewModel: TextbookDeskViewModel): Promise<TextbookReaderState> {
  return textbookReaderState(await copyTextbookOfficialUrl(bookId, set, viewModel) ? 'copied' : 'failure')
}

export function shareTextbookBookSet(set: TextbookBookSetViewModel, viewModel: TextbookDeskViewModel) {
  trackTextbookShare(analyticsContextForSet(set, viewModel))
  return buildTextbookSharePayload(set.mode, set.target.id)
}

export function defaultTextbookSharePayload(): { title: string; path: string; query: string } {
  const product = getProduct(TEXTBOOK_DESK_PRODUCT_ID)
  if (!product) throw new Error('Missing textbook product registry entry')
  return {
    title: product.title,
    path: buildProductSharePath(product.product_id),
    query: buildProductShareQuery(product.product_id),
  }
}

export function recordTextbookOfflineInterest(reason: TextbookOfflineReason, set: TextbookBookSetViewModel, viewModel: TextbookDeskViewModel): void {
  trackOfflineInterest(analyticsContextForSet(set, viewModel), reason)
}
