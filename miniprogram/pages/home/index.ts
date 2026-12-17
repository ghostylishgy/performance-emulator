import { defaultTestId, getTestDefinition } from '../../config/test-registry'
import { getProduct, PERFORMANCE_PRODUCT_ID } from '../../config/products'
import {
  BADGE_SKINS,
  pickNextNickname,
  sanitizeBadgeNickname,
  type BadgeSkinId,
} from '../../config/tests/performance-simulator/creative-extras'
import { createProgress } from '../../domain/session'
import { analytics } from '../../platform/analytics'
import { rememberActiveProduct } from '../../platform/product-preference'
import { pairCodeFromShareOptions } from '../../domain/v3-pairing'
import { parseSquadCodes, parseSquadTags } from '../../domain/v3-squad'
import { showProgressSaveWarning } from '../../platform/progress-recovery'
import { buildProductPagePath, guardProductAccess, isWechatSinglePageMode, normalizeProductSource, type ProductRouteOptions, type ProductSource } from '../../platform/product-routing'
import { playSound, preloadSounds } from '../../platform/sound'
import {
  clearProgress,
  loadBadgePreferences,
  loadProgress,
  saveBadgePreferences,
  savePendingPairCode,
  savePendingSquadCodes,
  saveProgress,
} from '../../platform/storage'
import { createHomeShareMessage, createHomeTimelineShareMessage } from '../../platform/sharing'

const definition = getTestDefinition(defaultTestId)
const product = getProduct(PERFORMANCE_PRODUCT_ID)!
const OPENING_DURATION_MS = 1050
const OPENING_EXIT_MS = 180
let openingShown = false
let openingTimer: ReturnType<typeof setTimeout> | undefined
let pageSource: ProductSource = 'normal'
let accessAllowed = false
let nicknameRollStep = Math.floor(Date.now() / 1000) % 29

function vibrateLight(): void {
  try { wx.vibrateShort?.({ type: 'light' }) } catch { /* 忽略不支持短震动的运行环境 */ }
}

Page({
  data: {
    openingVisible: true,
    openingLeaving: false,
    isSinglePageMode: false,
    introVisible: false,
    title: definition.title,
    subtitle: definition.subtitle,
    description: definition.description,
    disclaimer: definition.disclaimer,
    hasResume: false,
    resumeLabel: '',
    resumeActionLabel: '接着测完',
    versionNotice: '',
    pairInviteVisible: false,
    squadInviteCount: 0,
    badgeNickname: '',
    badgeSkin: 'holo' as BadgeSkinId,
    badgeSkins: BADGE_SKINS,
  },
  onLoad(options: ProductRouteOptions) {
    pageSource = normalizeProductSource(options.source)
    accessAllowed = guardProductAccess(product.product_id, options)
    if (!accessAllowed) return
    try { wx.showShareMenu?.({ menus: ['shareAppMessage', 'shareTimeline'] }) } catch { /* 兼容不支持双菜单的基础库 */ }
    preloadSounds(['click'])
    const singlePageMode = isWechatSinglePageMode()
    // 读取本机已存的工牌偏好；仅在从未自定义过时自动随机派发初始花名（尊重用户主动清空）
    const savedPrefs = loadBadgePreferences()
    const initialNickname = savedPrefs.customized
      ? savedPrefs.nickname
      : (savedPrefs.nickname || pickNextNickname('', nicknameRollStep))
    if (!savedPrefs.customized && initialNickname) {
      saveBadgePreferences({ nickname: initialNickname, skin: savedPrefs.skin, customized: false })
    }
    this.setData({
      isSinglePageMode: singlePageMode,
      badgeNickname: initialNickname,
      badgeSkin: savedPrefs.skin,
    })
    if (singlePageMode) {
      this.setData({ openingVisible: false, openingLeaving: false })
      return
    }
    const pairCode = pairCodeFromShareOptions(options)
    if (pairCode) {
      if (savePendingPairCode(pairCode)) this.setData({ pairInviteVisible: true })
      else wx.showToast({ title: '对口径邀请暂存失败，可稍后手动输码', icon: 'none' })
    }
    const squadCodes = parseSquadCodes(options.squad)
    if (squadCodes.length > 0) {
      const squadTags = parseSquadTags(options.sqt, squadCodes.length)
      savePendingSquadCodes(squadCodes.join(','), squadTags.some(Boolean) ? squadTags.join(',') : '')
      this.setData({ squadInviteCount: squadCodes.length })
    }
    if (openingShown) {
      this.setData({ openingVisible: false, openingLeaving: false })
      return
    }
    openingShown = true
    openingTimer = setTimeout(() => this.dismissOpening(), OPENING_DURATION_MS)
  },
  onUnload() {
    if (openingTimer) clearTimeout(openingTimer)
    openingTimer = undefined
    accessAllowed = false
    pageSource = 'normal'
  },
  onShow() {
    if (!accessAllowed) return
    rememberActiveProduct(product.product_id)
    analytics.track('page_view', { product_id: product.product_id, testId: definition.id, testVersion: definition.version, page: 'home', source: pageSource })
    // 从结果页返回时同步最新定制的花名与皮肤（支持用户主动清空花名后不再复活）
    const latestPrefs = loadBadgePreferences()
    const prefUpdate: Record<string, unknown> = {}
    if (latestPrefs.customized && latestPrefs.nickname !== this.data.badgeNickname) {
      prefUpdate.badgeNickname = latestPrefs.nickname
    }
    if (latestPrefs.skin !== this.data.badgeSkin) {
      prefUpdate.badgeSkin = latestPrefs.skin
    }
    const stored = loadProgress(definition)
    if (stored.status === 'current') {
      const answered = Object.keys(stored.progress.answers).length
      this.setData({
        ...prefUpdate,
        hasResume: true,
        resumeLabel: stored.progress.stage === 'complete'
          ? '上次结果已经算完'
          : `上次答到第 ${answered} / ${definition.questions.length} 题，工牌还没印完`,
        resumeActionLabel: stored.progress.stage === 'complete' ? '查看绩效' : '接着测完',
        versionNotice: '',
      })
      return
    }
    this.setData({
      ...prefUpdate,
      hasResume: false,
      resumeLabel: '',
      resumeActionLabel: '接着测完',
      versionNotice: stored.status === 'version-mismatch' ? '2026 新考纲上线了，旧卷作废，咱们重开一局。' : '',
    })
  },
  dismissOpening() {
    if (!this.data.openingVisible || this.data.openingLeaving) return
    if (openingTimer) clearTimeout(openingTimer)
    this.setData({ openingLeaving: true })
    openingTimer = setTimeout(() => {
      openingTimer = undefined
      this.setData({ openingVisible: false, openingLeaving: false })
    }, OPENING_EXIT_MS)
  },
  skipOpening() {
    this.dismissOpening()
  },
  onNicknameInput(event: { detail?: { value?: string } }) {
    const nickname = sanitizeBadgeNickname(String(event?.detail?.value ?? ''))
    this.setData({ badgeNickname: nickname })
    saveBadgePreferences({ nickname, skin: this.data.badgeSkin as BadgeSkinId, customized: true })
  },
  rollRandomNickname() {
    playSound('click')
    vibrateLight()
    nicknameRollStep += 1
    const nextName = pickNextNickname(String(this.data.badgeNickname ?? ''), nicknameRollStep)
    this.setData({ badgeNickname: nextName })
    saveBadgePreferences({ nickname: nextName, skin: this.data.badgeSkin as BadgeSkinId, customized: true })
  },
  selectBadgeSkin(event: { currentTarget?: { dataset?: { skin?: string } } }) {
    const skin = String(event?.currentTarget?.dataset?.skin ?? 'holo') as BadgeSkinId
    if (!BADGE_SKINS.some((item) => item.id === skin)) return
    playSound('click')
    vibrateLight()
    this.setData({ badgeSkin: skin })
    saveBadgePreferences({ nickname: String(this.data.badgeNickname ?? ''), skin, customized: true })
  },
  noop() {
    // 防止点击规则弹窗内部时误触关闭
  },
  start() {
    if (this.data.isSinglePageMode) return
    saveBadgePreferences({
      nickname: sanitizeBadgeNickname(String(this.data.badgeNickname ?? '')),
      skin: this.data.badgeSkin as BadgeSkinId,
      customized: true,
    })
    this.setData({ introVisible: true })
  },
  closeIntro() {
    this.setData({ introVisible: false })
  },
  beginTest() {
    if (this.data.isSinglePageMode) return
    clearProgress(definition.id)
    if (!saveProgress(createProgress(definition))) showProgressSaveWarning()
    analytics.track('test_start', { product_id: product.product_id, testId: definition.id, testVersion: definition.version, source: pageSource })
    wx.navigateTo({ url: buildProductPagePath(product.routes.test!, product.product_id, pageSource) })
  },
  resume() {
    const stored = loadProgress(definition)
    if (stored.status !== 'current') return this.start()
    analytics.track('resume_test', { product_id: product.product_id, testId: definition.id, stage: stored.progress.stage, source: pageSource })
    const route = stored.progress.stage === 'complete' ? product.routes.result! : product.routes.test!
    const url = buildProductPagePath(route, product.product_id, pageSource)
    wx.navigateTo({ url })
  },
  restart() {
    analytics.track('retry_click', { product_id: product.product_id, testId: definition.id, source: pageSource })
    this.start()
  },
  onShareAppMessage() {
    analytics.track('share_click', { product_id: product.product_id, testId: definition.id, page: 'home', share_channel: 'friend', source: pageSource })
    return createHomeShareMessage(definition)
  },
  onShareTimeline() {
    analytics.track('share_click', { product_id: product.product_id, testId: definition.id, page: 'home', share_channel: 'timeline', source: pageSource })
    return createHomeTimelineShareMessage(definition)
  },
})
