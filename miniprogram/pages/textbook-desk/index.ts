import { TEXTBOOK_DESK_PRODUCT_ID } from '../../config/products'
import { rememberActiveProduct } from '../../platform/product-preference'
import { guardProductAccess, type ProductRouteOptions } from '../../platform/product-routing'
import type { TextbookPreference, TextbookTargetId, TextbookSubjectId } from './types'
import {
  openTextbookReader,
  textbookReaderState,
  loadTextbookPage,
  selectTextbookVariant,
  defaultTextbookSharePayload,
  openTextbookBookSet,
  resolveTextbookPageState,
  setTextbookHomeGrade,
  shareTextbookBookSet,
} from './ui/actions'
import { resolveHeaderTopInset } from './safe-area'
import type { TextbookBookSetViewModel, TextbookDeskViewModel } from './ui/state-adapter'

let activeRoute: ProductRouteOptions = {}
let activePreference: TextbookPreference | null = null
let activeViewModel: TextbookDeskViewModel | null = null
let activeShareSet: TextbookBookSetViewModel | null = null

function allBookSets(viewModel: TextbookDeskViewModel): readonly TextbookBookSetViewModel[] {
  const sets = [viewModel.layout.hero, ...viewModel.layout.secondary, ...viewModel.layout.history]
  return sets.filter((set): set is TextbookBookSetViewModel => Boolean(set))
}

function findBookSet(viewModel: TextbookDeskViewModel, target: unknown): TextbookBookSetViewModel | null {
  if (typeof target !== 'string') return null
  return allBookSets(viewModel).find((set) => set.target.id === target) ?? null
}

function resolveGradeLabel(viewModel: TextbookDeskViewModel | null): string {
  if (!viewModel?.user.homeGrade) return ''
  return viewModel.gradeOptions.find((opt) => opt.id === viewModel.user.homeGrade)?.label ?? ''
}

Page({
  data: {
    ready: false,
    viewModel: null as TextbookDeskViewModel | null,
    currentGradeLabel: '',
    headerTopInset: 84,
    reader: null as ReturnType<typeof textbookReaderState> | null,
    readerBookId: '',
    readerTarget: '',
    gradeSheetOpen: false,
  },
  onLoad(options: ProductRouteOptions) {
    activeRoute = options
    activePreference = null
    activeViewModel = null
    activeShareSet = null
    if (!guardProductAccess(TEXTBOOK_DESK_PRODUCT_ID, options)) return

    const { capsuleBottomPx } = resolveHeaderTopInset()
    const loaded = loadTextbookPage(options, new Date())
    const viewModel = loaded.viewModel
    activePreference = loaded.preference

    activeViewModel = viewModel
    activeShareSet = viewModel.layout.hero
    this.setData({
      ready: true,
      viewModel,
      currentGradeLabel: resolveGradeLabel(viewModel),
      headerTopInset: capsuleBottomPx,
    })
    if (viewModel.layout.hero) openTextbookBookSet(viewModel.layout.hero, viewModel)
  },
  onResize() {
    const { capsuleBottomPx } = resolveHeaderTopInset()
    if (capsuleBottomPx !== this.data.headerTopInset) {
      this.setData({ headerTopInset: capsuleBottomPx })
    }
  },
  onShow() {
    if (this.data.ready) rememberActiveProduct(TEXTBOOK_DESK_PRODUCT_ID)
  },
  onUnload() {
    activeRoute = {}
    activePreference = null
    activeViewModel = null
    activeShareSet = null
  },
  onOpenGradeSheet() {
    this.setData({ gradeSheetOpen: true })
  },
  onCloseGradeSheet() {
    this.setData({ gradeSheetOpen: false })
  },
  onGradeSheetSelect(event: { detail: { gradeId?: unknown } }) {
    this.setData({ gradeSheetOpen: false })
    this.onGradeSelect(event)
  },
  onGradeSelect(event: { detail: { gradeId?: unknown } }) {
    const nextPreference = setTextbookHomeGrade(event.detail.gradeId, activePreference)
    if (!nextPreference) {
      wx.showToast({ title: '年级保存失败', icon: 'none' })
      return
    }
    activePreference = nextPreference
    activeRoute = { source: 'normal' }
    const viewModel = resolveTextbookPageState(activeRoute, activePreference, new Date())
    activeViewModel = viewModel
    activeShareSet = viewModel.layout.hero
    this.setData({ viewModel, currentGradeLabel: resolveGradeLabel(viewModel) })
    if (viewModel.layout.hero) openTextbookBookSet(viewModel.layout.hero, viewModel)
  },
  onCopyBook(event: { detail: { bookId?: unknown; target?: unknown } }) {
    if (!activeViewModel || typeof event.detail.bookId !== 'string') return
    const set = findBookSet(activeViewModel, event.detail.target)
    if (!set) return
    this.setData({ readerBookId: event.detail.bookId, readerTarget: set.target.id })
    void openTextbookReader(event.detail.bookId, set, activeViewModel).then((reader) => {
      this.setData({ reader })
    })
  },
  onReaderRetry() {
    this.onCopyBook({ detail: { bookId: this.data.readerBookId, target: this.data.readerTarget } })
  },
  onReaderFailed() {
    this.setData({ reader: textbookReaderState('failure') })
  },
  onReturnToBackpack() {
    this.setData({ reader: null, readerBookId: '', readerTarget: '' })
  },
  onVariantSelect(event: { detail: { target?: unknown; subject?: TextbookSubjectId; variantId?: string } }) {
    if (!activePreference || !activeViewModel || !event.detail.subject || !event.detail.variantId) return
    const set = findBookSet(activeViewModel, event.detail.target)
    if (!set) return
    const next = selectTextbookVariant(set.target.grade, event.detail.subject, event.detail.variantId, activePreference)
    if (!next) {
      wx.showToast({ title: '版本保存失败', icon: 'none' })
      return
    }
    activePreference = next
    activeViewModel = resolveTextbookPageState(activeRoute, next, new Date())
    activeShareSet = activeViewModel.layout.hero
    this.setData({ viewModel: activeViewModel, currentGradeLabel: resolveGradeLabel(activeViewModel), reader: null })
  },
  onSelectShare(event: { detail: { target?: TextbookTargetId } }) {
    if (!activeViewModel) return
    activeShareSet = findBookSet(activeViewModel, event.detail.target) ?? activeViewModel.layout.hero
  },
  onShareAppMessage() {
    if (!activeViewModel || !activeShareSet) {
      const share = defaultTextbookSharePayload()
      return { title: share.title, path: share.path }
    }
    const share = shareTextbookBookSet(activeShareSet, activeViewModel)
    return { title: share.title, path: share.path }
  },
  onShareTimeline() {
    if (!activeViewModel || !activeShareSet) {
      const share = defaultTextbookSharePayload()
      return { title: share.title, query: share.query }
    }
    const share = shareTextbookBookSet(activeShareSet, activeViewModel)
    return { title: share.title, query: share.query }
  },
})
