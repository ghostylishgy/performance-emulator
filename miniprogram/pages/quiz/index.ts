import { defaultTestId, getTestDefinition } from '../../config/test-registry'
import { getProduct, PERFORMANCE_PRODUCT_ID } from '../../config/products'
import { advanceProgress, createProgress, moveBack, setAnswer, type QuizProgress } from '../../domain/session'
import { analytics } from '../../platform/analytics'
import { rememberActiveProduct } from '../../platform/product-preference'
import { recoverCorruptProgress, showProgressSaveWarning } from '../../platform/progress-recovery'
import { buildProductPagePath, guardProductAccess, normalizeProductSource, type ProductRouteOptions, type ProductSource } from '../../platform/product-routing'
import { loadProgress, saveProgress } from '../../platform/storage'
import { isSoundMuted, playSound, toggleSoundMuted } from '../../platform/sound'
import { pickQuizPeekAlert, type QuizPeekAlert } from '../../config/tests/performance-simulator/creative-extras'

const definition = getTestDefinition(defaultTestId)
const product = getProduct(PERFORMANCE_PRODUCT_ID)!
let progress: QuizProgress | null = null
let transitionTimer: ReturnType<typeof setTimeout> | undefined
let peekTimer: ReturnType<typeof setTimeout> | undefined
let actionLocked = false
let storageWarningShown = false
let pageSource: ProductSource = 'normal'
let accessAllowed = false

function persistProgress(value: QuizProgress): void {
  if (saveProgress(value) || storageWarningShown) return
  storageWarningShown = true
  showProgressSaveWarning()
}

Page({
  data: { question: {}, questionNumber: 1, total: definition.questions.length, selectedId: '', interactionLocked: false, canGoBack: false, leavingQuiz: false, peekAlert: null as QuizPeekAlert | null, soundMuted: false },
  onLoad(options: ProductRouteOptions) {
    pageSource = normalizeProductSource(options.source)
    accessAllowed = guardProductAccess(product.product_id, options)
    if (!accessAllowed) return
    const stored = loadProgress(definition)
    if (stored.status === 'corrupt') return recoverCorruptProgress(definition)
    if (stored.status === 'version-mismatch') {
      wx.showToast({ title: '2026 新考纲上线了，旧卷作废，咱们重开一局', icon: 'none' })
      wx.reLaunch({ url: buildProductPagePath(product.routes.home, product.product_id, pageSource) })
      return
    }
    progress = stored.status === 'current' ? stored.progress : createProgress(definition)
    if (stored.status !== 'current') persistProgress(progress)
    if (progress.stage === 'complete') wx.redirectTo({ url: buildProductPagePath(product.routes.result!, product.product_id, pageSource) })
    else this.renderQuestion()
  },
  onShow() {
    this.setData({ soundMuted: isSoundMuted() })
    if (accessAllowed && this.data.question.id) rememberActiveProduct(product.product_id)
  },
  toggleSound() {
    const muted = toggleSoundMuted()
    this.setData({ soundMuted: muted })
    if (!muted) playSound('click')
  },
  onUnload() {
    if (transitionTimer) clearTimeout(transitionTimer)
    transitionTimer = undefined
    if (peekTimer) clearTimeout(peekTimer)
    peekTimer = undefined
    actionLocked = false
    storageWarningShown = false
    accessAllowed = false
    pageSource = 'normal'
  },
  dismissPeekAlert() {
    if (peekTimer) clearTimeout(peekTimer)
    peekTimer = undefined
    if (this.data.peekAlert) this.setData({ peekAlert: null })
  },
  triggerPeekAlert(answeredCount: number, answers: Record<string, string>) {
    const alert = pickQuizPeekAlert(answeredCount, answers)
    if (!alert) return
    if (peekTimer) clearTimeout(peekTimer)
    try { wx.vibrateShort?.({ type: 'light' }) } catch { /* 忽略不支持短震动的运行环境 */ }
    this.setData({ peekAlert: alert })
    peekTimer = setTimeout(() => {
      peekTimer = undefined
      this.setData({ peekAlert: null })
    }, 2900)
  },
  renderQuestion() {
    if (!progress) return
    const question = definition.questions[progress.currentQuestionIndex]
    if (!question) return
    actionLocked = false
    this.setData({ question, questionNumber: progress.currentQuestionIndex + 1, selectedId: progress.answers[question.id] ?? '', interactionLocked: false, canGoBack: progress.currentQuestionIndex > 0, leavingQuiz: false })
    analytics.track('question_view', { product_id: product.product_id, testId: definition.id, question_id: question.id, stage: 'continuous', source: pageSource })
  },
  selectOption(event: any) {
    if (!progress || actionLocked) return
    const question = definition.questions[progress.currentQuestionIndex]
    if (!question) return
    const optionId = String(event.detail.optionId)
    const previous = progress.answers[question.id]
    const isFinalQuestion = progress.currentQuestionIndex === definition.questions.length - 1
    actionLocked = true
    playSound('click')
    try { wx.vibrateShort?.({ type: 'light' }) } catch { /* 忽略不支持震动的运行环境 */ }
    progress = setAnswer(progress, definition, question.id, optionId)
    persistProgress(progress)
    this.setData({ selectedId: optionId, interactionLocked: true, leavingQuiz: isFinalQuestion })
    analytics.track('question_answer', {
      product_id: product.product_id,
      testId: definition.id,
      question_id: question.id,
      option_id: optionId,
      answer_action: previous ? 'change' : 'select',
      stage: 'continuous',
      source: pageSource,
    })
    transitionTimer = setTimeout(() => {
      if (!progress) return
      progress = advanceProgress(progress, definition)
      persistProgress(progress)
      if (progress.stage === 'complete') {
        this.dismissPeekAlert()
        analytics.track('test_complete', { product_id: product.product_id, testId: definition.id, source: pageSource })
        wx.redirectTo({ url: buildProductPagePath(product.routes.result!, product.product_id, pageSource) })
      }
      else {
        const answeredCount = progress.currentQuestionIndex
        this.renderQuestion()
        this.triggerPeekAlert(answeredCount, progress.answers)
      }
    }, 260)
  },
  goBack() {
    if (!progress || actionLocked) return
    progress = moveBack(progress)
    persistProgress(progress)
    analytics.track('back', { product_id: product.product_id, testId: definition.id, stage: 'continuous', source: pageSource })
    this.renderQuestion()
  },
})
