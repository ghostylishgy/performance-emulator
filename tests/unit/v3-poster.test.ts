import { afterEach, describe, expect, it, vi } from 'vitest'
import { performanceSimulator as definition } from '../../miniprogram/config/tests/performance-simulator'
import { createResultViewModel, evaluateComplete } from '../../miniprogram/domain/v3-evaluation'
import {
  createPosterImage,
  createRelationshipPosterModel,
  createSinglePosterModel,
  drawPoster,
  savePosterToAlbum,
  wrapCanvasText,
} from '../../miniprogram/platform/poster'
import { allA, allB, allC, allD } from '../fixtures'

function fakeContext() {
  return {
    scale: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(),
    lineTo: vi.fn(), quadraticCurveTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
    save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(),
    measureText: (text: string) => ({ width: [...text].length * 8 }),
    fillStyle: '', font: '', textBaseline: '',
  }
}

describe('local Canvas result cards', () => {
  afterEach(() => {
    delete (globalThis as typeof globalThis & { wx?: unknown }).wx
    vi.restoreAllMocks()
  })

  it('builds single and relationship cards without requiring every field', () => {
    const single = createSinglePosterModel({
      outcome: '3.5+', personaName: '单点故障型', deathCauseLabel: '成果后知后觉',
      evidence: [{ id: 'e1', source: 'synthesis', questionIds: ['Q2', 'Q13'], answerKeys: ['Q2A', 'Q13D'], text: '事情出问题时站得靠前，做完后又自然退后。', category: 'expression_org' }],
    })
    expect(single.kind).toBe('single')
    expect(single.score).toBe('3.5+')
    expect(single.evidence).toHaveLength(1)

    const relationship = createRelationshipPosterModel({
      relationship: { title: '工位自救小组', copy: '一个负责接住，另一个负责问凭什么。' },
      ownPersonaName: '工位防火墙', peerPersonaName: '隐形苦劳型',
    })
    expect(relationship.kind).toBe('relationship')
    expect(relationship.participants).toEqual(['隐形苦劳型', '工位防火墙'])
    expect(() => createSinglePosterModel({})).not.toThrow()
    expect(() => createRelationshipPosterModel({})).not.toThrow()
  })

  it('wraps long Chinese copy and renders at high DPR', () => {
    const context = fakeContext()
    const lines = wrapCanvasText(context, '这是一段需要在不同手机宽度下稳定换行的很长中文结果文案', 64)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join('')).toContain('不同手机宽度')

    const canvas = { width: 0, height: 0, getContext: () => context }
    const size = drawPoster(canvas, createSinglePosterModel({ personaName: '单点故障型' }), 3)
    expect(size).toEqual({ width: 375, height: 600 })
    expect(canvas.width).toBe(1125)
    expect(canvas.height).toBe(1800)
    expect(context.scale).toHaveBeenCalledWith(3, 3)
    const drawnText = context.fillText.mock.calls.map((call) => call[0])
    expect(drawnText.indexOf('单点故障型')).toBeLessThan(drawnText.indexOf('—'))
  })

  it('normalizes WeChat device-scaled text metrics before wrapping', () => {
    const context = fakeContext() as ReturnType<typeof fakeContext> & { __posterPixelRatio?: number }
    context.__posterPixelRatio = 3
    context.font = '700 15px sans-serif'
    context.measureText = (text: string) => ({ width: [...text].length * 45 })
    const copy = '活确实干了，结果也确实有了；只是在组织记忆里，你偶尔被压缩成了团队。'
    const lines = wrapCanvasText(context, copy, 270, 10)
    expect(lines.join('')).toBe(copy)
    expect(lines.length).toBeLessThanOrEqual(3)
    for (const line of lines.slice(1)) {
      expect(line[0]).not.toMatch(/[，。！？；：、”’）」】]/)
    }

    // 真实字号测宽回归：验证系统抓包实录会先切回 11.5px 字体再测宽，不会沿用上方死因 20px 大字导致提前截断
    const fontAwareCtx = fakeContext()
    fontAwareCtx.measureText = (text: string) => {
      const size = Number((String(fontAwareCtx.font ?? '').match(/([\d.]+)px/) ?? [])[1] ?? 12)
      return { width: [...text].length * size }
    }
    const longEvidence = '干了一年杂活，愣是拼不出一个能吹进老板年底汇报的完整成果。'
    drawPoster(
      { width: 0, height: 0, getContext: () => fontAwareCtx },
      createSinglePosterModel({
        outcome: '3.5+',
        personaName: '组织气象台',
        personaCopy: '全员通知还没发，你光听老板关会议室门那一下的力道，就已经算出了下季度裁员名单。',
        deathCauseLabel: '战略突然过期',
        evidence: [{ id: 'e1', source: 'synthesis', questionIds: [], answerKeys: [], text: longEvidence, category: 'expression_org' }],
      }),
      2,
    )
    const renderedJoined = fontAwareCtx.fillText.mock.calls.map((c) => String(c[0])).join('')
    expect(renderedJoined).toContain(longEvidence)
  })

  it('creates a local PNG through the 2D canvas node', async () => {
    const context = fakeContext()
    const canvas = { width: 0, height: 0, getContext: () => context }
    const exportSizes: Array<[number, number]> = []
    ;(globalThis as typeof globalThis & { wx: unknown }).wx = {
      createSelectorQuery: () => ({
        in: () => ({
          select: () => ({
            fields: () => ({ exec: (callback: (items: unknown[]) => void) => callback([{ node: canvas }]) }),
          }),
        }),
      }),
      getWindowInfo: () => ({ pixelRatio: 6 }),
      canvasToTempFilePath: (options: any) => {
        exportSizes.push([options.destWidth, options.destHeight])
        options.success({ tempFilePath: 'local-result.png' })
      },
    }
    await expect(createPosterImage({}, createSinglePosterModel({ outcome: '4.0' }))).resolves.toBe('local-result.png')
    expect(exportSizes).toEqual([[1500, 2400]])
  })

  it('loads the local result mascot and mini-program code before exporting a single poster', async () => {
    const context = fakeContext()
    const loadedSources: string[] = []
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => context,
      createImage: () => {
        const image: Record<string, any> = {}
        Object.defineProperty(image, 'src', {
          set: (value: string) => {
            loadedSources.push(value)
            queueMicrotask(() => image.onload?.())
          },
        })
        return image
      },
    }
    ;(globalThis as typeof globalThis & { wx: unknown }).wx = {
      createSelectorQuery: () => ({
        in: () => ({
          select: () => ({
            fields: () => ({ exec: (callback: (items: unknown[]) => void) => callback([{ node: canvas }]) }),
          }),
        }),
      }),
      getWindowInfo: () => ({ pixelRatio: 3 }),
      canvasToTempFilePath: (options: any) => options.success({ tempFilePath: 'single-with-mascot.png' }),
    }
    await expect(createPosterImage({}, createSinglePosterModel({ outcome: '3.5+' }))).resolves.toBe('single-with-mascot.png')
    expect(loadedSources).toContain('/assets/mascot/result.png')
    expect(loadedSources).toContain('/assets/miniprogram-code.png')
    expect(context.drawImage).toHaveBeenCalled()
    const mascotCall = context.drawImage.mock.calls[0]
    expect(mascotCall).toBeDefined()
    expect(Number(mascotCall?.[1]) + Number(mascotCall?.[3])).toBeLessThanOrEqual(384)
    expect(Number(mascotCall?.[2]) + Number(mascotCall?.[4])).toBeLessThanOrEqual(384)
  })

  it('keeps all configured single and relationship copy inside the poster canvas', () => {
    const models = [allA, allB, allC, allD].map((answers) =>
      createSinglePosterModel(createResultViewModel(definition, evaluateComplete(definition, answers))))
    for (const relationship of definition.pairRelationships) {
      models.push(createRelationshipPosterModel({
        relationship, ownPersonaName: '工位防火墙', peerPersonaName: '隐形苦劳型',
      }))
    }
    for (const model of models) {
      const context = fakeContext()
      const canvas = { width: 0, height: 0, getContext: () => context }
      expect(() => drawPoster(canvas, model, 2)).not.toThrow()
      for (const call of context.fillText.mock.calls) {
        expect(Number(call[2])).toBeGreaterThanOrEqual(0)
        expect(Number(call[2])).toBeLessThan(590)
      }
    }
  })

  it('keeps the single poster hierarchy compact under long copy', () => {
    const context = fakeContext()
    const canvas = { width: 0, height: 0, getContext: () => context }
    const model = createSinglePosterModel({
      outcome: '3.5+',
      personaName: '一个特别特别长的职场人格名称测试',
      personaCopy: '这是一个很长很长的金句，用来验证单人结果海报在最长文案下依然能够稳定换行并且完整呈现。',
      deathCauseLabel: '成果后知后觉与沟通断层',
      evidence: [
        { id: 'e1', source: 'synthesis', questionIds: [], answerKeys: [], text: '第一条很长的抓包证据，用于验证系统抓包区域不会挤出海报底部。', category: 'expression_org' },
        { id: 'e2', source: 'single', questionIds: [], answerKeys: [], text: '第二条也比较长的抓包证据，应该保持清晰和完整。', category: 'expression_org' },
      ],
    })
    drawPoster(canvas, model, 4)
    const drawnText = context.fillText.mock.calls
    const labels = drawnText.map((call) => call[0])
    expect(labels).toContain('年度绩效校准等级')
    expect(labels).toContain('主要绩效死因')
    expect(labels).toContain('系统抓包实录')
    expect(labels.indexOf(model.title)).toBeLessThan(labels.indexOf('3.5+'))
    expect(labels.indexOf('3.5+')).toBeLessThan(labels.indexOf('系统抓包实录'))
    for (const call of drawnText) {
      if (!['大厂绩效模拟器', '烛'].includes(call[0]) && !/^同样是 .+，死法各不相同。$/.test(String(call[0]))) {
        expect(Number(call[2])).toBeLessThan(548)
      }
    }
  })

  it('recovers from album denial through settings and reports a refused retry', async () => {
    let saveCalls = 0
    ;(globalThis as typeof globalThis & { wx: unknown }).wx = {
      saveImageToPhotosAlbum: (options: any) => {
        saveCalls += 1
        if (saveCalls === 1) options.fail({ errMsg: 'saveImageToPhotosAlbum:fail auth deny' })
        else options.success({})
      },
      showModal: (options: any) => options.success({ confirm: true }),
      openSetting: (options: any) => options.success({ authSetting: { 'scope.writePhotosAlbum': true } }),
    }
    await expect(savePosterToAlbum('local-result.png')).resolves.toBe('saved')
    expect(saveCalls).toBe(2)

    ;(globalThis as typeof globalThis & { wx: unknown }).wx = {
      saveImageToPhotosAlbum: (options: any) => options.fail({ errMsg: 'fail permission deny' }),
      showModal: (options: any) => options.success({ confirm: false }),
    }
    await expect(savePosterToAlbum('local-result.png')).resolves.toBe('cancelled')

    // P2-B：微信隐私协议未同意报错含 "not authorized"，必须先走隐私提示而非误导去小程序设置页
    const openSetting = vi.fn()
    const showModal = vi.fn((options: any) => options.success({ confirm: true }))
    ;(globalThis as typeof globalThis & { wx: unknown }).wx = {
      saveImageToPhotosAlbum: (options: any) => options.fail({ errMsg: 'saveImageToPhotosAlbum:fail privacy permission is not authorized' }),
      showModal,
      openSetting,
    }
    await expect(savePosterToAlbum('local-result.png')).resolves.toBe('cancelled')
    expect(showModal).toHaveBeenCalledOnce()
    expect(openSetting).not.toHaveBeenCalled()
  })
})
