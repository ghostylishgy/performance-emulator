import { defaultTestId, getTestDefinition } from '../../config/test-registry'
import { getProduct, PERFORMANCE_PRODUCT_ID } from '../../config/products'
import { evaluateComplete } from '../../domain/v3-evaluation'
import { encodePairCode, normalizePairCode } from '../../domain/v3-pairing'
import {
  buildReadonlySquadRoster,
  buildSquadRoster,
  combineSquadEntries,
  evaluateSquad,
  extractSquadCodeFromText,
  generateLocalSquadTag,
  MAX_SQUAD_MEMBERS,
  mergeSquadPeerEntries,
  parseSquadCodes,
  parseSquadTags,
  serializeSquadCodes,
  type SquadDiagnosis,
  type SquadEntry,
  type SquadMember,
} from '../../domain/v3-squad'
import { analytics } from '../../platform/analytics'
import { PERFORMANCE_RELATIONSHIP_SHARE } from '../../platform/performance-share-assets'
import { savePosterToAlbum } from '../../platform/poster'
import {
  buildProductPagePath,
  buildProductSharePath,
  buildProductShareQuery,
  guardProductAccess,
  isWechatSinglePageMode,
  normalizeProductSource,
  type ProductRouteOptions,
  type ProductSource,
} from '../../platform/product-routing'
import { playSound } from '../../platform/sound'
import {
  clearPendingSquadCodes,
  getOrCreateLocalSquadTag,
  loadBadgePreferences,
  loadPendingSquadCodes,
  loadPendingSquadTags,
  loadProgress,
  loadSquadRosterEntries,
  saveSquadRosterEntries,
} from '../../platform/storage'
import { createSquadPosterImage } from './squad-poster'

const definition = getTestDefinition(defaultTestId)
const product = getProduct(PERFORMANCE_PRODUCT_ID)!

let pageSource: ProductSource = 'normal'
let ownCode = ''
let ownTag = ''
let ownNickname = ''
let currentPeerEntries: SquadEntry[] = []

interface SlotItem {
  index: number
  seatNo: number
  member: SquadMember | null
}

function toSlots(members: readonly SquadMember[]): SlotItem[] {
  return [0, 1, 2, 3].map((index) => ({
    index,
    seatNo: index + 1,
    member: members[index] ?? null,
  }))
}

function vibrate(type: 'light' | 'medium' = 'light'): void {
  try { wx.vibrateShort?.({ type }) } catch { /* 忽略不支持震动的环境 */ }
}

Page({
  data: {
    ready: false,
    isSinglePageMode: false,
    members: [] as SquadMember[],
    slots: toSlots([]),
    diagnosis: null as SquadDiagnosis | null,
    memberCount: 0,
    missingCount: MAX_SQUAD_MEMBERS,
    isFull: false,
    serializedCodes: '',
    codeInput: '',
    inputFocused: false,
    feedbackMsg: '',
    feedbackTone: '' as '' | 'error' | 'success',
    posterSaving: false,
  },

  onLoad(options: ProductRouteOptions) {
    pageSource = normalizeProductSource(options.source)
    const singlePageMode = isWechatSinglePageMode()
    if (!guardProductAccess(product.product_id, options)) return
    try { wx.showShareMenu?.({ menus: ['shareAppMessage', 'shareTimeline'] }) } catch { /* 忽略基础库兼容 */ }

    // 朋友圈单页模式：存储与正常模式隔离且禁用路由，直接用链接里的 squad 码渲染只读架构图
    if (singlePageMode) {
      const routeCodes = parseSquadCodes(options.squad, MAX_SQUAD_MEMBERS)
      const readonlyMembers = buildReadonlySquadRoster(definition, routeCodes)
      const diagnosis = evaluateSquad(readonlyMembers)
      const memberCount = readonlyMembers.length
      currentPeerEntries = []
      this.setData({
        ready: true,
        isSinglePageMode: true,
        members: readonlyMembers,
        slots: toSlots(readonlyMembers),
        diagnosis,
        memberCount,
        missingCount: Math.max(0, MAX_SQUAD_MEMBERS - memberCount),
        isFull: memberCount >= MAX_SQUAD_MEMBERS,
        serializedCodes: serializeSquadCodes(readonlyMembers.map((m) => m.code)),
        feedbackMsg: '',
        feedbackTone: '',
      })
      return
    }

    const stored = loadProgress(definition)
    if (stored.status !== 'current' || stored.progress.stage !== 'complete') {
      const forwardExtra: Record<string, string | undefined> = options.squad
        ? (options.sqt ? { squad: options.squad, sqt: options.sqt } : { squad: options.squad })
        : {}
      wx.reLaunch({ url: buildProductPagePath(product.routes.home, product.product_id, pageSource, forwardExtra) })
      return
    }

    const evaluation = evaluateComplete(definition, stored.progress.answers)
    ownCode = encodePairCode({
      algorithmVersion: definition.pairing.algorithmVersion,
      persona: evaluation.primaryPersona,
      performanceScore: evaluation.finalOutcome,
      deathCause: evaluation.deathCause,
    })
    ownTag = getOrCreateLocalSquadTag()
    const savedPrefs = loadBadgePreferences()
    ownNickname = savedPrefs.nickname || [...String(options.nick ?? '').trim()].slice(0, 10).join('')

    const fromRouteCodes = parseSquadCodes(options.squad, MAX_SQUAD_MEMBERS)
    const fromRouteTags = parseSquadTags(options.sqt, fromRouteCodes.length)
    const fromRouteEntries = combineSquadEntries(fromRouteCodes, fromRouteTags)

    const fromPendingCodes = parseSquadCodes(loadPendingSquadCodes(), MAX_SQUAD_MEMBERS)
    const fromPendingTags = parseSquadTags(loadPendingSquadTags(), fromPendingCodes.length)
    const fromPendingEntries = combineSquadEntries(fromPendingCodes, fromPendingTags)
    if (fromPendingCodes.length > 0) clearPendingSquadCodes()

    const fromPersisted = loadSquadRosterEntries()

    // 先合并路由与待加入邀请，再与本机持久化名单做精准去重/并集（彻底解决 P0-A、P1-A、P1-B、P2-E）
    const incomingAll = [...fromRouteEntries, ...fromPendingEntries]
    const merged = mergeSquadPeerEntries(ownCode, ownTag, incomingAll, fromPersisted)
    this.syncRoster(merged.peers, false)

    if (merged.truncated) {
      this.setData({
        feedbackMsg: '班子上限 4 人，已让你坐上班主位并保留最新入伙的 3 位同事。',
        feedbackTone: 'success',
      })
    }

    analytics.track('page_view', {
      product_id: product.product_id,
      testId: definition.id,
      page: 'squad',
      source: pageSource,
    })
  },

  syncRoster(peerEntries: readonly SquadEntry[], playEffect = true) {
    const cleanPeers = peerEntries.slice(0, MAX_SQUAD_MEMBERS - 1)
    currentPeerEntries = [...cleanPeers]
    saveSquadRosterEntries(cleanPeers)
    const members = buildSquadRoster(definition, ownCode, cleanPeers.map((e) => e.code), ownNickname)
    const diagnosis = evaluateSquad(members)
    const memberCount = members.length
    const isFull = memberCount >= MAX_SQUAD_MEMBERS
    const serializedCodes = serializeSquadCodes(members.map((m) => m.code))

    if (playEffect) {
      playSound(isFull ? 'beep' : 'click')
      vibrate(isFull ? 'medium' : 'light')
    }

    this.setData({
      ready: true,
      isSinglePageMode: false,
      members,
      slots: toSlots(members),
      diagnosis,
      memberCount,
      missingCount: Math.max(0, MAX_SQUAD_MEMBERS - memberCount),
      isFull,
      serializedCodes,
    })
  },

  onCodeInput(event: any) {
    this.setData({
      codeInput: normalizePairCode(String(event?.detail?.value ?? '')),
      feedbackMsg: '',
      feedbackTone: '',
    })
  },

  onCodeBlur() {
    if (this.data.inputFocused) this.setData({ inputFocused: false })
  },

  focusCodeInput() {
    if (this.data.isSinglePageMode) return
    playSound('click')
    this.setData({ inputFocused: true })
  },

  addCodeString(raw: string) {
    if (this.data.isSinglePageMode) return
    const currentMembers = this.data.members as SquadMember[]
    if (currentMembers.length >= MAX_SQUAD_MEMBERS) {
      this.setData({ feedbackMsg: '4 个工位已满编，点非班主卡片右上角 × 可先换座。', feedbackTone: 'error' })
      return
    }
    const extracted = extractSquadCodeFromText(raw)
    if (!extracted) {
      this.setData({ feedbackMsg: '这串字里没翻出 5 位码，再核对一眼？', feedbackTone: 'error' })
      return
    }
    // 手动/剪贴板加人时生成独立匿名短标，确保同码同事可正常入座且不被误去重
    const nextPeers: SquadEntry[] = [
      ...currentPeerEntries,
      { code: extracted, tag: generateLocalSquadTag() },
    ]
    const sameTip = extracted === ownCode
      ? '入伙成功！这位同事居然和你测出了一模一样的结果。'
      : '入伙成功！刚给 TA 封完官，你们班子更离谱了。'
    this.setData({ codeInput: '', inputFocused: false, feedbackMsg: sameTip, feedbackTone: 'success' })
    this.syncRoster(nextPeers, true)
    analytics.track('pair_resolve', {
      product_id: product.product_id,
      testId: definition.id,
      pair_source: 'squad_manual',
      source: pageSource,
    })
  },

  submitManualCode() {
    this.addCodeString(String(this.data.codeInput ?? ''))
  },

  pasteFromClipboard() {
    if (this.data.isSinglePageMode) return
    if (typeof wx === 'undefined' || typeof wx.getClipboardData !== 'function') return
    wx.getClipboardData({
      success: (res: { data?: string }) => {
        const text = String(res?.data ?? '')
        const extracted = extractSquadCodeFromText(text)
        if (!extracted) {
          this.setData({ feedbackMsg: '剪贴板里没翻出 5 位对口径码，先去群里复制一个吧。', feedbackTone: 'error' })
          return
        }
        this.addCodeString(extracted)
      },
      fail: () => {
        this.setData({ feedbackMsg: '剪贴板没给看，手敲 5 位码也一样快。', feedbackTone: 'error' })
      },
    })
  },

  removeMember(event: any) {
    if (this.data.isSinglePageMode) return
    const index = Number(event?.currentTarget?.dataset?.index ?? -1)
    if (index <= 0 || index > currentPeerEntries.length) return
    const nextPeers = currentPeerEntries.filter((_, idx) => idx !== index - 1)
    this.setData({ feedbackMsg: '工位腾出来了，下一位冤种请进场。', feedbackTone: '' })
    this.syncRoster(nextPeers, true)
  },

  backToResult() {
    if (this.data.isSinglePageMode) return
    if (typeof wx.navigateBack === 'function') {
      wx.navigateBack({
        fail: () => {
          wx.reLaunch({ url: buildProductPagePath(product.routes.result!, product.product_id, pageSource) })
        },
      })
    }
  },

  async saveSquadPoster() {
    if (this.data.isSinglePageMode || this.data.posterSaving) return
    const members = this.data.members as SquadMember[]
    const diagnosis = this.data.diagnosis as SquadDiagnosis | null
    this.setData({ posterSaving: true })
    try {
      const tempFilePath = await createSquadPosterImage(this, { members, diagnosis })
      const status = await savePosterToAlbum(tempFilePath)
      analytics.track('poster_save', {
        product_id: product.product_id,
        testId: definition.id,
        poster_kind: 'squad',
        action_result: status,
        source: pageSource,
      })
      if (status === 'saved') {
        playSound('stamp')
        vibrate('medium')
        wx.showToast({ title: '2×2 草台海报已存相册', icon: 'success' })
      }
      if (status === 'failed') wx.showToast({ title: '相册没接住，再点一次试试', icon: 'none' })
    } catch {
      wx.showToast({ title: '画布打了个盹，麻烦再戳一下', icon: 'none' })
    } finally {
      this.setData({ posterSaving: false })
    }
  },

  sharePayloadExtra(): Record<string, string> {
    const squad = String(this.data.serializedCodes || ownCode)
    const tags = [ownTag, ...currentPeerEntries.map((entry) => entry.tag ?? '')]
    return tags.some(Boolean) ? { squad, sqt: tags.join(',') } : { squad }
  },

  onShareAppMessage() {
    const count = Number(this.data.memberCount || 1)
    const diagnosis = this.data.diagnosis as SquadDiagnosis | null
    analytics.track('share_click', {
      product_id: product.product_id,
      testId: definition.id,
      page: 'squad',
      share_channel: 'friend',
      source: pageSource,
    })
    const title = count >= MAX_SQUAD_MEMBERS && diagnosis
      ? `笑死，我们 4 人凑出了《${diagnosis.title}》，预计存活 ${diagnosis.survivalDays}！`
      : diagnosis
        ? `我们凑出了《${diagnosis.title}》（${count}/4），来看看你的工位排第几！`
        : '我在拼 2026 大厂草台班子架构图，快测测你的工位物种一起看看！'
    return {
      title,
      path: buildProductSharePath(product.product_id, this.sharePayloadExtra()),
      imageUrl: PERFORMANCE_RELATIONSHIP_SHARE,
    }
  },

  onShareTimeline() {
    const count = Number(this.data.memberCount || 1)
    const diagnosis = this.data.diagnosis as SquadDiagnosis | null
    analytics.track('share_click', {
      product_id: product.product_id,
      testId: definition.id,
      page: 'squad',
      share_channel: 'timeline',
      source: pageSource,
    })
    return {
      title: diagnosis
        ? `2026 草台班子批文：《${diagnosis.title}》（${count}/4）`
        : '2026 大厂绩效模拟器｜拼一张同事 2×2 草台班子架构图',
      query: buildProductShareQuery(product.product_id, this.sharePayloadExtra()),
      imageUrl: PERFORMANCE_RELATIONSHIP_SHARE,
    }
  },
})
