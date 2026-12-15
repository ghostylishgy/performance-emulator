import { defaultTestId, getTestDefinition } from '../../config/test-registry'
import { getProduct, PERFORMANCE_PRODUCT_ID } from '../../config/products'
import type { EvaluationResult, PairCodeResult, PairRelationship, PersonaId, ResultViewModel } from '../../config/v3-types'
import { createResultViewModel, evaluateComplete } from '../../domain/v3-evaluation'
import { decodePairCode, encodePairCode, normalizePairCode, pairCodeErrorMessage, resolvePairRelationship } from '../../domain/v3-pairing'
import { getPerformanceShareAsset } from '../../platform/performance-share-assets'
import { analytics } from '../../platform/analytics'
import { rememberActiveProduct } from '../../platform/product-preference'
import {
  createPosterImage,
  createRelationshipPosterModel,
  createSinglePosterModel,
  savePosterToAlbum,
} from '../../platform/poster'
import type { PosterModel } from '../../platform/poster'
import { recoverCorruptProgress } from '../../platform/progress-recovery'
import { appendPairCode, createRelationshipShareMessage, createShareMessage, createTimelineShareMessage } from '../../platform/sharing'
import { buildProductPagePath, buildProductSharePath, guardProductAccess, isWechatSinglePageMode, normalizeProductSource, type ProductRouteOptions, type ProductSource } from '../../platform/product-routing'
import { clearPendingPairCode, clearProgress, getOrCreateLocalSquadTag, loadBadgePreferences, loadPendingPairCode, loadPendingSquadCodes, loadPendingSquadTags, loadProgress, loadSquadRosterEntries, saveBadgePreferences } from '../../platform/storage'
import { combineSquadEntries, mergeSquadPeerEntries, parseSquadCodes, parseSquadTags } from '../../domain/v3-squad'
import { isSoundMuted, playSound, toggleSoundMuted } from '../../platform/sound'
import {
  APPEAL_REASONS,
  BADGE_SKINS,
  pickNextNickname,
  resolveAppealOutcome,
  sanitizeBadgeNickname,
  type AppealReasonId,
  type AppealVerdict,
  type BadgeSkinId,
} from '../../config/tests/performance-simulator/creative-extras'

const definition = getTestDefinition(defaultTestId)
const product = getProduct(PERFORMANCE_PRODUCT_ID)!
const RESULT_SETTLE_DELAY_MS = 300
const SCORE_STAMP_DELAY_MS = 180
const EVIDENCE_REVEAL_DELAY_MS = 620
const ACTIONS_REVEAL_DELAY_MS = 820
let evaluation: EvaluationResult | null = null
let viewModel: ResultViewModel | null = null
let resultTimers: Array<ReturnType<typeof setTimeout>> = []
let currentCalculationLines: string[] = []
let hasShownOnce = false
let pageSource: ProductSource = 'normal'
let accessAllowed = false
let publicSharePayload: PairCodeResult | null = null
let publicShareCode = ''
let nicknameStep = 0
let appealTimer: ReturnType<typeof setTimeout> | undefined
let flipTimer: ReturnType<typeof setTimeout> | undefined
let holoListenerActive = false
let lastHoloUpdateAt = 0
let lastHoloStyle = ''
let holoMotionHandler: ((res: { x?: number; y?: number }) => void) | null = null

const PERSONA_STAMPS: Record<PersonaId, string> = {
  single_point_failure: '✦ AI 连夜拒接',
  invisible_contributor: '✦ 功劳公摊户',
  result_captioner: '✦ PPT 炼金术',
  wild_middleware: '✦ 纯靠私聊救命',
  reality_patcher: '✦ 临时永久化',
  desk_firewall: '✦ 双手离键盘',
  org_weather_station: '✦ 人间风向标',
  stable_worker: '✦ 比 AI 便宜',
}

interface RelationshipView extends PairRelationship {
  ownPersonaName: string
  peerPersonaName: string
}

function personaName(personaId: PersonaId): string {
  const configured = definition.personas.find((item) => item.id === personaId)?.name
    ?? definition.personas.find((item) => item.id === definition.fallbackPersonaId)?.name
  if (!configured) throw new Error('Fallback persona display name is missing')
  return configured
}

function currentPairResult(): PairCodeResult {
  if (!evaluation) throw new Error('Result is not ready')
  return {
    algorithmVersion: definition.pairing.algorithmVersion,
    persona: evaluation.primaryPersona,
    performanceScore: evaluation.finalOutcome,
    deathCause: evaluation.deathCause,
  }
}

function clearResultTimers(): void {
  resultTimers.forEach((timer) => clearTimeout(timer))
  resultTimers = []
  if (appealTimer) clearTimeout(appealTimer)
  appealTimer = undefined
  if (flipTimer) clearTimeout(flipTimer)
  flipTimer = undefined
}

function vibrate(type: 'light' | 'medium' | 'heavy' = 'light'): void {
  try { wx.vibrateShort?.({ type }) } catch { /* 忽略不支持短震动的运行环境 */ }
}

function schedule(callback: () => void, delay: number): void {
  resultTimers.push(setTimeout(callback, delay))
}

function calculationLines(result: EvaluationResult): string[] {
  const pool = definition.calculation.materialPool
  const start = Math.round(result.baseScore) % pool.length
  const materials = Array.from({ length: definition.calculation.materialLineCount }, (_, offset) => pool[(start + offset) % pool.length]!)
  return [...materials, ...definition.calculation.endingLines]
}

function relationshipView(relationship: PairRelationship, peerPersona: PersonaId): RelationshipView {
  if (!evaluation) throw new Error('Result is not ready')
  return {
    ...relationship,
    ownPersonaName: personaName(evaluation.primaryPersona),
    peerPersonaName: personaName(peerPersona),
  }
}

function countSquadColleagues(ownPairCode: string): number {
  const ownTag = getOrCreateLocalSquadTag()
  const pendingCodes = parseSquadCodes(loadPendingSquadCodes())
  const pendingTags = parseSquadTags(loadPendingSquadTags(), pendingCodes.length)
  const pendingEntries = combineSquadEntries(pendingCodes, pendingTags)
  const persistedEntries = loadSquadRosterEntries()
  return mergeSquadPeerEntries(ownPairCode, ownTag, pendingEntries, persistedEntries).peers.length
}

Page({
  data: {
    ready: false,
    loading: true,
    isPublicResult: false,
    invalidPublicShare: false,
    isSinglePageMode: false,
    publicResult: null,
    result: {},
    revealStage: 0,
    resultTransition: { lines: [] },
    activeCalculationLine: '',
    resultLineIndex: 0,
    reflection: definition.reflection,
    reflectionVisible: false,
    pairCode: '',
    pairInput: '',
    pairMessage: '',
    pairMessageTone: '',
    manualPairExpanded: false,
    pairRelationship: null,
    posterSaving: false,
    // 刷闸机状态 & 陀螺仪实时全息反光样式 & 3D 翻面 & 音效静音
    gateSwiping: false,
    gateUnlocked: false,
    cardFlipped: false,
    cardFlipping: false,
    soundMuted: false,
    holoStyle: '--holo-x: 50%; --holo-y: 35%; --holo-angle: 118deg;',
    // 工牌 DIY：花名 + 3 套限定皮肤
    badgeNickname: '',
    badgeSkin: 'holo' as BadgeSkinId,
    badgeSkins: BADGE_SKINS,
    // 绩效复议 30 秒听证会彩蛋
    appealVisible: false,
    appealStage: 'pick' as 'pick' | 'typing' | 'verdict',
    appealReasons: APPEAL_REASONS,
    appealUserLine: '',
    appealVerdict: null as AppealVerdict | null,
    // 2~4 人草台班子待空降人数
    pendingSquadCount: 0,
  },
  onLoad(options: ProductRouteOptions) {
    pageSource = normalizeProductSource(options.source)
    accessAllowed = guardProductAccess(product.product_id, options)
    if (!accessAllowed) return
    try { wx.showShareMenu?.({ menus: ['shareAppMessage', 'shareTimeline'] }) } catch { /* 兼容不支持双菜单的基础库 */ }
    const singlePageMode = isWechatSinglePageMode()
    clearResultTimers()
    hasShownOnce = false
    evaluation = null
    viewModel = null
    publicSharePayload = null
    publicShareCode = ''
    if (options.publicCode) {
      const normalizedPublicCode = normalizePairCode(options.publicCode)
      const decoded = decodePairCode(normalizedPublicCode)
      if (!decoded.ok) {
        if (!singlePageMode) {
          wx.reLaunch({ url: buildProductPagePath(product.routes.home, product.product_id, pageSource) })
          return
        }
        // 单页模式下禁用路由跳转，直接渲染静态兜底引导卡避免白屏或停在计算动画
        this.setData({
          loading: false,
          ready: true,
          isPublicResult: true,
          invalidPublicShare: true,
          isSinglePageMode: true,
          publicResult: null,
        })
        return
      }
      const persona = definition.personas.find((item) => item.id === decoded.result.persona)
        ?? definition.personas.find((item) => item.id === definition.fallbackPersonaId)!
      publicSharePayload = decoded.result
      publicShareCode = normalizedPublicCode
      this.setData({
        loading: false,
        ready: true,
        isPublicResult: true,
        invalidPublicShare: false,
        isSinglePageMode: singlePageMode,
        publicResult: {
          personaName: persona.name,
          personaCopy: persona.copy,
          outcome: decoded.result.performanceScore,
          outcomeSubtitle: definition.outcomeSubtitles[decoded.result.performanceScore],
          deathCauseLabel: definition.deathCauseLabels[decoded.result.deathCause],
          deathCauseRecord: definition.deathCauseRecords[decoded.result.deathCause],
          aiReplaceNote: definition.aiReplaceNotes[persona.id],
          bossSaid: definition.bossTranslations[decoded.result.performanceScore].boss,
          bossTruth: definition.bossTranslations[decoded.result.performanceScore].truth,
          stampText: PERSONA_STAMPS[decoded.result.persona] ?? '✦ 2026 限定版',
          shareImageUrl: getPerformanceShareAsset(decoded.result.persona, 'friend'),
          comicImageUrl: getPerformanceShareAsset(decoded.result.persona, 'comic'),
          resultDisclaimer: definition.resultDisclaimer,
        },
      })
      analytics.track('result_view', {
        product_id: product.product_id,
        testId: definition.id,
        testVersion: definition.version,
        outcome: decoded.result.performanceScore,
        persona: decoded.result.persona,
        source: pageSource,
      })
      return
    }
    const stored = loadProgress(definition)
    if (stored.status === 'corrupt') return recoverCorruptProgress(definition)
    if (stored.status !== 'current' || stored.progress.stage !== 'complete') {
      wx.reLaunch({ url: buildProductPagePath(product.routes.home, product.product_id, pageSource) })
      return
    }
    try {
      evaluation = evaluateComplete(definition, stored.progress.answers)
      viewModel = createResultViewModel(definition, evaluation)
      currentCalculationLines = calculationLines(evaluation)
      const initialPairCode = encodePairCode(currentPairResult())
      const pendingPairCode = loadPendingPairCode()
      const pendingSquadCount = countSquadColleagues(initialPairCode)
      let pairRelationship: RelationshipView | null = null
      let pairMessage = ''
      if (pendingPairCode) {
        const resolved = resolvePairRelationship(definition, evaluation.primaryPersona, pendingPairCode)
        clearPendingPairCode()
        if (resolved.ok) {
          pairRelationship = relationshipView(resolved.relationship, resolved.peer.persona)
          analytics.track('pair_resolve', { product_id: product.product_id, testId: definition.id, relation: resolved.relationship.key, pair_source: 'share', source: pageSource })
        }
      }
      const savedBadgePrefs = loadBadgePreferences()
      this.setData({
        isSinglePageMode: singlePageMode,
        badgeNickname: savedBadgePrefs.nickname,
        badgeSkin: savedBadgePrefs.skin,
        result: {
          ...viewModel,
          stampText: PERSONA_STAMPS[evaluation.primaryPersona] ?? '✦ 2026 限定版',
          shareImageUrl: getPerformanceShareAsset(evaluation.primaryPersona, 'friend'),
          comicImageUrl: getPerformanceShareAsset(evaluation.primaryPersona, 'comic'),
        },
        pairCode: initialPairCode,
        resultTransition: { lines: currentCalculationLines },
        pairInput: '',
        pairRelationship,
        pairMessage,
        pendingSquadCount,
      })
      this.playCalculation()
    } catch {
      recoverCorruptProgress(definition)
    }
  },
  onShow() {
    if (!accessAllowed) return
    if (viewModel || publicSharePayload) rememberActiveProduct(product.product_id)
    const updates: Record<string, unknown> = { soundMuted: isSoundMuted() }
    if (!this.data.isPublicResult && this.data.pairCode) {
      updates.pendingSquadCount = countSquadColleagues(String(this.data.pairCode))
    }
    this.setData(updates)
    // 仅在本人完整工牌已揭晓后才启动加速度计，避免加载动画期间弹窗或公开页空跑
    if (!this.data.isPublicResult && this.data.ready && Number(this.data.revealStage) >= 1) {
      this.startHoloSensor()
    }
    if (!hasShownOnce) {
      hasShownOnce = true
      return
    }
    if (this.data.isPublicResult) return
    if (this.data.loading) this.playCalculation()
    else if (this.data.ready && Number(this.data.revealStage) < 4) this.setData({ revealStage: 4 })
  },
  onHide() {
    clearResultTimers()
    this.stopHoloSensor()
    // 切后台清空定时器时同步复位中间过渡态，防止返回后翻面或复议弹窗卡死
    const resetPatch: Record<string, unknown> = {}
    if (this.data.cardFlipping) resetPatch.cardFlipping = false
    if (this.data.appealStage === 'typing') resetPatch.appealStage = 'pick'
    if (Object.keys(resetPatch).length > 0) this.setData(resetPatch)
  },
  onUnload() {
    clearResultTimers()
    this.stopHoloSensor()
    lastHoloStyle = ''
    hasShownOnce = false
    evaluation = null
    viewModel = null
    currentCalculationLines = []
    accessAllowed = false
    pageSource = 'normal'
    publicSharePayload = null
    publicShareCode = ''
  },
  startHoloSensor() {
    if (holoListenerActive || typeof wx === 'undefined' || typeof wx.onAccelerometerChange !== 'function') return
    holoListenerActive = true
    holoMotionHandler = (res: { x?: number; y?: number }) => {
      const now = Date.now()
      if (now - lastHoloUpdateAt < 85) return
      lastHoloUpdateAt = now
      const gx = Math.max(-0.8, Math.min(0.8, Number(res?.x) || 0))
      const gy = Math.max(-0.8, Math.min(0.8, Number(res?.y) || 0))
      const px = Math.round(50 + gx * 48)
      const py = Math.round(45 - gy * 42)
      const angle = Math.round(118 + gx * 45)
      const nextStyle = `--holo-x: ${px}%; --holo-y: ${py}%; --holo-angle: ${angle}deg;`
      if (nextStyle === lastHoloStyle) return
      lastHoloStyle = nextStyle
      this.setData({ holoStyle: nextStyle })
    }
    try {
      wx.startAccelerometer?.({ interval: 'ui' })
      wx.onAccelerometerChange(holoMotionHandler)
    } catch {
      holoListenerActive = false
      holoMotionHandler = null
    }
  },
  stopHoloSensor() {
    if (!holoListenerActive) return
    holoListenerActive = false
    try {
      if (holoMotionHandler && typeof wx !== 'undefined') wx.offAccelerometerChange?.(holoMotionHandler)
      if (typeof wx !== 'undefined') wx.stopAccelerometer?.()
    } catch { /* 忽略传感器停止异常 */ }
    holoMotionHandler = null
  },
  toggleSound() {
    const muted = toggleSoundMuted()
    this.setData({ soundMuted: muted })
    if (!muted) playSound('click')
  },
  toggleCardFlip() {
    if (this.data.cardFlipping) return
    playSound('click')
    vibrate('light')
    this.setData({ cardFlipping: true })
    if (flipTimer) clearTimeout(flipTimer)
    flipTimer = setTimeout(() => {
      flipTimer = undefined
      this.setData({
        cardFlipped: !this.data.cardFlipped,
        cardFlipping: false,
      })
    }, 150)
  },
  completeGateUnlock() {
    if (!this.data.loading) return
    clearResultTimers()
    playSound('beep')
    vibrate('medium')
    this.setData({ gateSwiping: false, gateUnlocked: true })
    schedule(() => {
      this.revealDossierNow()
    }, 180)
  },
  startGateSwipe() {
    if (!this.data.loading || this.data.gateUnlocked) return
    vibrate('light')
    this.setData({ gateSwiping: true })
    schedule(() => {
      if (this.data.gateSwiping && this.data.loading) this.completeGateUnlock()
    }, 420)
  },
  endGateSwipe() {
    if (this.data.gateSwiping && !this.data.gateUnlocked) this.setData({ gateSwiping: false })
  },
  tapGateSwipe() {
    if (!this.data.loading || this.data.gateUnlocked) return
    this.completeGateUnlock()
  },
  revealDossierNow() {
    this.setData({ loading: false, ready: true, revealStage: 1, gateSwiping: false, gateUnlocked: false })
    this.startHoloSensor()
    analytics.track('result_view', {
      product_id: product.product_id,
      testId: definition.id,
      testVersion: definition.version,
      outcome: evaluation?.finalOutcome,
      persona: evaluation?.primaryPersona,
      source: pageSource,
    })
    schedule(() => {
      vibrate('light')
      this.setData({ revealStage: 2 })
    }, SCORE_STAMP_DELAY_MS)
    schedule(() => this.setData({ revealStage: 3 }), EVIDENCE_REVEAL_DELAY_MS)
    schedule(() => this.setData({ revealStage: 4 }), ACTIONS_REVEAL_DELAY_MS)
  },
  onNicknameInput(event: any) {
    const nickname = sanitizeBadgeNickname(String(event?.detail?.value ?? ''))
    this.setData({ badgeNickname: nickname })
    saveBadgePreferences({ nickname, skin: this.data.badgeSkin as BadgeSkinId, customized: true })
  },
  rollRandomNickname() {
    playSound('click')
    vibrate('light')
    nicknameStep += 1
    const nextName = pickNextNickname(String(this.data.badgeNickname ?? ''), nicknameStep + String(this.data.pairCode ?? '').length)
    this.setData({ badgeNickname: nextName })
    saveBadgePreferences({ nickname: nextName, skin: this.data.badgeSkin as BadgeSkinId, customized: true })
  },
  selectBadgeSkin(event: any) {
    const skin = String(event?.currentTarget?.dataset?.skin ?? 'holo') as BadgeSkinId
    if (!BADGE_SKINS.some((item) => item.id === skin)) return
    playSound('click')
    vibrate('light')
    this.setData({ badgeSkin: skin })
    saveBadgePreferences({ nickname: String(this.data.badgeNickname ?? ''), skin, customized: true })
  },
  openAppeal() {
    vibrate('light')
    this.setData({
      appealVisible: true,
      appealStage: this.data.appealVerdict ? 'verdict' : 'pick',
    })
  },
  closeAppeal() {
    if (appealTimer) clearTimeout(appealTimer)
    appealTimer = undefined
    this.setData({ appealVisible: false })
  },
  submitAppealReason(event: any) {
    const reasonId = String(event?.currentTarget?.dataset?.reason ?? 'overtime') as AppealReasonId
    const reason = APPEAL_REASONS.find((item) => item.id === reasonId) ?? APPEAL_REASONS[0]!
    vibrate('light')
    if (appealTimer) clearTimeout(appealTimer)
    this.setData({
      appealStage: 'typing',
      appealUserLine: reason.userLine,
    })
    const code = String(this.data.pairCode || '00000')
    const outcome = String(evaluation?.finalOutcome || '3.5')
    appealTimer = setTimeout(() => {
      appealTimer = undefined
      const verdict = resolveAppealOutcome(reason.id, code, outcome)
      playSound('stamp')
      vibrate('heavy')
      this.setData({
        appealStage: 'verdict',
        appealVerdict: verdict,
      })
    }, 900)
  },
  resetAppealPick() {
    this.setData({ appealStage: 'pick' })
  },
  saveAppealPoster() {
    this.closeAppeal()
    return this.saveSinglePoster()
  },
  openSquadWorkbench() {
    playSound('click')
    vibrate('light')
    const nick = String(this.data.badgeNickname ?? '').trim()
    wx.navigateTo({
      url: buildProductPagePath('/pages/result/squad', product.product_id, pageSource, nick ? { nick } : {}),
    })
  },
  startOwnTest() {
    analytics.track('test_start', { product_id: product.product_id, testId: definition.id, testVersion: definition.version, source: pageSource })
    // 微信朋友圈单页模式（scene=1154）禁止直接调用路由跳转，提示用户点右下角「前往小程序」
    if (this.data.isSinglePageMode) {
      wx.showToast?.({ title: '请点击右下角「前往小程序」开始测试', icon: 'none', duration: 2400 })
      return
    }
    wx.reLaunch({
      url: buildProductPagePath(
        product.routes.home,
        product.product_id,
        pageSource,
        publicShareCode ? { pairCode: publicShareCode } : {},
      ),
    })
  },
  playCalculation() {
    clearResultTimers()
    const lines = currentCalculationLines
    const lineWindow = Math.max(0, definition.calculation.durationMs - RESULT_SETTLE_DELAY_MS)
    const interval = lineWindow / Math.max(1, lines.length - 1)
    this.setData({
      loading: true,
      ready: false,
      revealStage: 0,
      gateSwiping: false,
      gateUnlocked: false,
      resultLineIndex: 0,
      activeCalculationLine: lines[0] ?? '',
    })
    lines.slice(1).forEach((line, offset) => {
      schedule(() => this.setData({ resultLineIndex: offset + 1, activeCalculationLine: line }), interval * (offset + 1))
    })
    schedule(() => {
      playSound('beep')
      vibrate('medium')
      this.revealDossierNow()
    }, definition.calculation.durationMs)
  },
  shareIntent() {
    analytics.track('share_click', { product_id: product.product_id, testId: definition.id, outcome: evaluation?.finalOutcome, source: pageSource })
    this.revealReflection()
  },
  revealReflection() {
    if (this.data.reflectionVisible) return
    this.setData({ reflectionVisible: true })
    analytics.track('reflection_view', { product_id: product.product_id, testId: definition.id, source: pageSource })
  },
  closeReflection() { this.setData({ reflectionVisible: false }) },
  noop() { /* Absorb backdrop taps. */ },
  restart() {
    const executeRestart = () => {
      clearProgress(definition.id)
      analytics.track('retry_click', { product_id: product.product_id, testId: definition.id, source: pageSource })
      wx.reLaunch({ url: buildProductPagePath(product.routes.home, product.product_id, pageSource) })
    }
    if (typeof wx !== 'undefined' && typeof wx.showModal === 'function') {
      wx.showModal({
        title: '确认重新做 25 题？',
        content: '重测会覆盖你当前的 2026 年度工牌结果，确定要重来一局吗？',
        confirmText: '重新开测',
        cancelText: '再留会儿',
        success: (res: { confirm?: boolean }) => {
          if (res?.confirm) executeRestart()
        },
      })
      return
    }
    executeRestart()
  },
  onPairInput(event: any) {
    this.setData({
      pairInput: normalizePairCode(String(event.detail.value ?? '')),
      pairMessage: '',
      pairMessageTone: '',
      pairRelationship: null,
    })
  },
  toggleManualPair() {
    this.setData({ manualPairExpanded: !this.data.manualPairExpanded })
  },
  generatePairCode() {
    if (!evaluation) return
    try {
      const pairCode = encodePairCode(currentPairResult())
      this.setData({ pairCode, pairMessage: '匿名码印好了，直接甩去摸鱼群。', pairMessageTone: 'success' })
      analytics.track('pair_create', { product_id: product.product_id, testId: definition.id, source: pageSource })
    } catch (error) {
      this.setData({ pairMessage: error instanceof Error ? error.message : '生成失败，请稍后再试。', pairMessageTone: 'error' })
    }
  },
  copyPairCode() {
    const code = String(this.data.pairCode || '')
    if (!code) return
    wx.setClipboardData({
      data: code,
      success: () => {
        wx.showToast?.({ title: `已复制对口径码 ${code}`, icon: 'none' })
      },
    })
  },
  resolvePair() {
    if (!evaluation) return
    const resolved = resolvePairRelationship(definition, evaluation.primaryPersona, String(this.data.pairInput ?? ''))
    if (!resolved.ok) {
      this.setData({ pairRelationship: null, pairMessage: pairCodeErrorMessage(resolved.error), pairMessageTone: 'error' })
      return
    }
    clearPendingPairCode()
    const relation = relationshipView(resolved.relationship, resolved.peer.persona)
    this.setData({
      pairRelationship: relation,
      pairMessage: '',
      pairMessageTone: '',
      manualPairExpanded: false,
    })
    analytics.track('pair_resolve', { product_id: product.product_id, testId: definition.id, relation: resolved.relationship.key, pair_source: 'manual', source: pageSource })
  },
  async savePoster(model: PosterModel) {
    if (this.data.posterSaving) return
    this.setData({ posterSaving: true })
    try {
      const tempFilePath = await createPosterImage(this, model)
      const status = await savePosterToAlbum(tempFilePath)
      analytics.track('poster_save', {
        product_id: product.product_id,
        testId: definition.id,
        poster_kind: model.kind,
        action_result: status,
        source: pageSource,
      })
      if (status === 'saved') wx.showToast({ title: '工牌已存进相册', icon: 'success' })
      if (status === 'failed') wx.showToast({ title: '相册没接住，再点一次试试', icon: 'none' })
    } catch {
      wx.showToast({ title: '画布打了个盹，麻烦再戳一下', icon: 'none' })
    } finally {
      this.setData({ posterSaving: false })
    }
  },
  saveSinglePoster() {
    if (!viewModel) return
    const comicAsset = evaluation ? getPerformanceShareAsset(evaluation.primaryPersona, 'comic') : undefined
    const appeal = this.data.appealVerdict as AppealVerdict | null
    return this.savePoster(createSinglePosterModel({
      ...viewModel,
      comicImageUrl: comicAsset,
      nickname: String(this.data.badgeNickname ?? ''),
      skin: this.data.badgeSkin as BadgeSkinId,
      appealStamp: appeal?.stampText ?? '',
    }))
  },
  saveRelationshipPoster() {
    const relationship = this.data.pairRelationship as RelationshipView | null
    if (!relationship) return
    return this.savePoster(createRelationshipPosterModel({
      relationship,
      ownPersonaName: relationship.ownPersonaName,
      peerPersonaName: relationship.peerPersonaName,
      skin: this.data.badgeSkin as BadgeSkinId,
    }))
  },
  onShareAppMessage(options: { from?: string; target?: { dataset?: { shareMode?: string } } }) {
    if (this.data.isPublicResult && publicSharePayload) {
      const publicMessage = createShareMessage(definition, {
        primaryPersona: publicSharePayload.persona,
        finalOutcome: publicSharePayload.performanceScore,
      } as EvaluationResult)
      return { ...publicMessage, path: appendPairCode(publicMessage.path, publicShareCode) }
    }
    this.revealReflection()
    if (!evaluation) return { title: definition.title, path: buildProductSharePath(product.product_id), imageUrl: '/assets/share-single.png' }
    const inviteFromButton = options?.target?.dataset?.shareMode === 'invite'
    const relationship = this.data.pairRelationship as RelationshipView | null
    const message = !inviteFromButton && relationship
      ? createRelationshipShareMessage(definition, relationship)
      : createShareMessage(definition, evaluation)
    const pairCode = String(this.data.pairCode || encodePairCode(currentPairResult()))
    if (!this.data.pairCode) this.setData({ pairCode })
    return { ...message, path: appendPairCode(message.path, pairCode) }
  },
  onShareTimeline() {
    analytics.track('share_click', {
      product_id: product.product_id,
      testId: definition.id,
      outcome: evaluation?.finalOutcome ?? publicSharePayload?.performanceScore,
      persona: evaluation?.primaryPersona ?? publicSharePayload?.persona,
      share_channel: 'timeline',
      source: pageSource,
    })
    if (this.data.isPublicResult && publicSharePayload) {
      return createTimelineShareMessage(definition, {
        primaryPersona: publicSharePayload.persona,
        finalOutcome: publicSharePayload.performanceScore,
      }, publicShareCode)
    }
    if (!evaluation) {
      return {
        title: '2026 大厂绩效模拟器｜测测你的工位物种',
        query: `product_id=${product.product_id}&source=share`,
        imageUrl: '/assets/share-single.png',
      }
    }
    const pairCode = String(this.data.pairCode || encodePairCode(currentPairResult()))
    if (!this.data.pairCode) this.setData({ pairCode })
    return createTimelineShareMessage(definition, evaluation, pairCode)
  },
})
