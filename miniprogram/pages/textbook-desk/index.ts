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
  resolveReadableBookSet,
  toggleFavoriteForView,
} from './ui/actions'
import type { TextbookBookSetViewModel, TextbookDeskViewModel } from './ui/state-adapter'

export interface HeaderTopInsetResult {
  /** 胶囊按钮底部距视口顶部的像素高度 (px) */
  capsuleBottomPx: number
  /** 是否由原生菜单按钮矩形直接计算 */
  fromMenuButton: boolean
}

/**
 * 获取微信小程序顶部 Header 应当避让的物理高度（以微信胶囊按钮 bottom 为基准）
 * 内置于页面内部，避免分包按需加载或条件编译时缺失模块导致 safe-area.js not defined
 */
export function resolveHeaderTopInset(): HeaderTopInsetResult {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getMenuButtonBoundingClientRect === 'function') {
      const rect = wx.getMenuButtonBoundingClientRect()
      if (rect && typeof rect.bottom === 'number' && rect.bottom > 0) {
        return {
          capsuleBottomPx: Math.round(rect.bottom),
          fromMenuButton: true,
        }
      }
    }
  } catch {}

  try {
    if (typeof wx !== 'undefined') {
      const windowInfo = typeof wx.getWindowInfo === 'function'
        ? wx.getWindowInfo()
        : typeof wx.getSystemInfoSync === 'function'
          ? wx.getSystemInfoSync()
          : null

      if (windowInfo && typeof windowInfo.statusBarHeight === 'number' && windowInfo.statusBarHeight > 0) {
        const statusBarHeight = windowInfo.statusBarHeight
        const isIOS = windowInfo.platform === 'ios'
        // iOS 默认导航条 44px，胶囊居中且高 32px，bottom 约为 statusBarHeight + 40px
        // Android 默认导航条 48px，胶囊 bottom 约为 statusBarHeight + 44px
        const navOffset = isIOS ? 40 : 44
        return {
          capsuleBottomPx: Math.round(statusBarHeight + navOffset),
          fromMenuButton: false,
        }
      }
    }
  } catch {}

  return {
    capsuleBottomPx: 84,
    fromMenuButton: false,
  }
}

let activeRoute: ProductRouteOptions = {}
let activePreference: TextbookPreference | null = null
let activeViewModel: TextbookDeskViewModel | null = null
let activeShareSet: TextbookBookSetViewModel | null = null
let readerRequest = 0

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
    versionsSheetOpen: false,
    versionSubject: '',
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
    if (this.data.ready) {
      this.refreshPersonalView()
      rememberActiveProduct(TEXTBOOK_DESK_PRODUCT_ID)
    }
  },
  refreshPersonalView() {
    if (!activeViewModel) return
    activeViewModel = resolveTextbookPageState(activeRoute, activePreference, new Date())
    activeShareSet = findBookSet(activeViewModel, activeShareSet?.key) ?? activeViewModel.layout.hero
    this.setData({ viewModel: activeViewModel })
  },
  onFavorite(event: { detail: { bookId?: unknown } }) {
    if (!activeViewModel) return
    const status = toggleFavoriteForView(event.detail.bookId, activeViewModel)
    if (status === 'saved') this.refreshPersonalView()
    else wx.showToast({ title: status === 'limit' ? '最多设为常用5本，请先取消一本' : '常用状态未能保存', icon: 'none' })
  },
  onOpenShortcut(event: { currentTarget: { dataset: { bookId?: unknown; target?: unknown } } }) {
    this.onCopyBook({ detail: event.currentTarget.dataset })
  },
  onOpenVersions() {
    if (!activeViewModel?.user.hasHomeGrade || activeViewModel.share.kind !== 'normal') return
    this.setData({ versionsSheetOpen: true, gradeSheetOpen: false, versionSubject: '' })
  },
  onCloseVersions() { this.setData({ versionsSheetOpen: false, versionSubject: '' }) },
  onVersionSubject(event: { currentTarget: { dataset: { subject: string } } }) {
    this.setData({ versionSubject: event.currentTarget.dataset.subject })
  },
  onMyVersionSelect(event: { currentTarget: { dataset: { target: string; subject: TextbookSubjectId; variantId: string } } }) {
    this.onVariantSelect({ detail: event.currentTarget.dataset })
  },
  onUnload() {
    readerRequest++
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
    readerRequest++
    activeRoute = { source: 'normal' }
    const viewModel = resolveTextbookPageState(activeRoute, activePreference, new Date())
    activeViewModel = viewModel
    activeShareSet = viewModel.layout.hero
    this.setData({ viewModel, currentGradeLabel: resolveGradeLabel(viewModel), reader: null, versionsSheetOpen: false })
    if (viewModel.layout.hero) openTextbookBookSet(viewModel.layout.hero, viewModel)
  },
  onCopyBook(event: { detail: { bookId?: unknown; target?: unknown } }) {
    if (!activeViewModel || typeof event.detail.bookId !== 'string') return
    const set = resolveReadableBookSet(activeViewModel, event.detail.bookId, event.detail.target)
    if (!set) return
    const request = ++readerRequest
    this.setData({ readerBookId: event.detail.bookId, readerTarget: set.target.id })
    void openTextbookReader(event.detail.bookId, set, activeViewModel).then((reader) => {
      if (request !== readerRequest) return
      this.setData({ reader })
      this.refreshPersonalView()
    })
  },
  onReaderRetry() {
    this.onCopyBook({ detail: { bookId: this.data.readerBookId, target: this.data.readerTarget } })
  },
  onReaderFailed() {
    this.setData({ reader: textbookReaderState('failure') })
  },
  onReturnToBackpack() {
    readerRequest++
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
