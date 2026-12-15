import { existsSync, readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { performanceSimulator as definition } from '../../miniprogram/config/tests/performance-simulator'
import { encodePairCode } from '../../miniprogram/domain/v3-pairing'
import {
  PERFORMANCE_QR_CODE_ASSET,
  performanceShareAssets,
} from '../../miniprogram/platform/performance-share-assets'

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

function readJpegDimensions(buffer: Buffer) {
  expect(buffer.subarray(0, 3).toString('hex')).toBe('ffd8ff')
  let offset = 2
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) { offset += 1; continue }
    const marker = buffer[offset + 1]
    if (marker === undefined) break
    if (marker === 0xd8 || marker === 0xd9) { offset += 2; continue }
    const length = buffer.readUInt16BE(offset + 2)
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) }
    }
    offset += 2 + length
  }
  throw new Error('JPEG dimensions not found')
}

describe('performance 2026 share assets and public timeline mode', () => {
  it('ships all 24 persona comic & share JPGs with channel-correct dimensions plus compact PNG cards and local QR asset', () => {
    for (const persona of definition.personas) {
      const assets = performanceShareAssets[persona.id]
      expect(assets).toBeDefined()
      for (const channel of ['friend', 'timeline', 'comic'] as const) {
        const filePath = `miniprogram${assets[channel]}`
        expect(existsSync(filePath), filePath).toBe(true)
        const dimensions = readJpegDimensions(readFileSync(filePath))
        const expected = channel === 'friend'
          ? { width: 750, height: 600 }
          : channel === 'timeline'
            ? { width: 750, height: 750 }
            : { width: 520, height: 364 }
        expect(dimensions).toEqual(expected)
      }
    }
    for (const pngCard of ['miniprogram/assets/share-single.png', 'miniprogram/assets/share-relationship.png']) {
      expect(readFileSync(pngCard).byteLength).toBeLessThan(128 * 1024)
    }
    const appConfig = JSON.parse(readFileSync('miniprogram/app.json', 'utf8')) as {
      preloadRule?: Record<string, { packages?: string[] }>
    }
    expect(appConfig.preloadRule?.['pages/quiz/index']?.packages).toContain('pages/result')
    const qrPath = `miniprogram${PERFORMANCE_QR_CODE_ASSET}`
    expect(existsSync(qrPath), qrPath).toBe(true)
    const qrBuf = readFileSync(qrPath)
    expect(qrBuf.subarray(1, 4).toString()).toBe('PNG')
  })

  it('routes a valid shared publicCode through product-entry to the public result page', async () => {
    vi.resetModules()
    let entryPage: any
    const reLaunch = vi.fn()
    vi.stubGlobal('wx', { reLaunch, getStorageSync: vi.fn(), setStorageSync: vi.fn() })
    vi.stubGlobal('Page', (page: unknown) => { entryPage = page })
    await import('../../miniprogram/pages/product-entry/index')

    const code = encodePairCode({
      algorithmVersion: 3,
      persona: 'desk_firewall',
      performanceScore: '3.5',
      deathCause: 'civilized_boundary',
    })
    entryPage.onLoad({ product_id: 'performance', source: 'share', publicCode: code })
    expect(reLaunch).toHaveBeenCalledExactlyOnceWith({
      url: `/pages/result/index?publicCode=${code}&product_id=performance&source=share`,
    })
  })

  it('renders public timeline result without touching receiver storage and forwards pairCode when starting own test', async () => {
    vi.resetModules()
    let resultPage: any
    const reLaunch = vi.fn()
    const getStorageSync = vi.fn()
    const setStorageSync = vi.fn()
    vi.stubGlobal('wx', { reLaunch, getStorageSync, setStorageSync })
    vi.stubGlobal('Page', (page: unknown) => { resultPage = page })
    await import('../../miniprogram/pages/result/index')

    const code = encodePairCode({
      algorithmVersion: 3,
      persona: 'result_captioner',
      performanceScore: '3.75',
      deathCause: 'quota_tight',
    })
    const instance = { ...resultPage, data: { ...resultPage.data }, setData(data: object) { Object.assign(this.data, data) } }
    instance.onLoad({ product_id: 'performance', source: 'share', publicCode: code })
    expect(instance.data.ready).toBe(true)
    expect(instance.data.isPublicResult).toBe(true)
    expect(instance.data.publicResult.personaName).toBe('成果字幕师')
    expect(instance.data.publicResult.outcome).toBe('3.75')
    expect(instance.data.publicResult.shareImageUrl).toBe('/pages/result/assets/share/03_result_captioner_friend.jpg')
    expect(instance.data.publicResult.comicImageUrl).toBe('/pages/result/assets/share/03_result_captioner_comic.jpg')
    expect(getStorageSync).not.toHaveBeenCalled()
    expect(setStorageSync).not.toHaveBeenCalled()

    const timeline = instance.onShareTimeline()
    expect(timeline.imageUrl).toBe('/pages/result/assets/share/03_result_captioner_timeline.jpg')
    expect(timeline.query).toContain(`publicCode=${code}`)

    instance.startOwnTest()
    expect(reLaunch).toHaveBeenCalledWith({
      url: `/pages/home/index?pairCode=${code}&product_id=performance&source=share`,
    })
    instance.onUnload()
  })

  it('exposes home friend and timeline share handlers with product_id=performance', async () => {
    vi.resetModules()
    let homePage: any
    vi.stubGlobal('wx', { getStorageSync: vi.fn(), setStorageSync: vi.fn(), reLaunch: vi.fn() })
    vi.stubGlobal('Page', (page: unknown) => { homePage = page })
    await import('../../miniprogram/pages/home/index')

    const friend = homePage.onShareAppMessage()
    const timeline = homePage.onShareTimeline()
    expect(friend.path).toBe('/pages/product-entry/index?product_id=performance&source=share')
    expect(friend.imageUrl).toBe('/assets/share-single.png')
    expect(timeline.query).toBe('product_id=performance&source=share')
  })

  it('guards against banned routing calls in WeChat Moments single-page mode (scene 1154)', async () => {
    vi.resetModules()
    let resultPage: any
    const reLaunch = vi.fn()
    const showToast = vi.fn()
    const showShareMenu = vi.fn()
    vi.stubGlobal('wx', {
      reLaunch,
      showToast,
      showShareMenu,
      getLaunchOptionsSync: () => ({ scene: 1154 }),
      getStorageSync: vi.fn(),
      setStorageSync: vi.fn(),
    })
    vi.stubGlobal('Page', (page: unknown) => { resultPage = page })
    await import('../../miniprogram/pages/result/index')

    const code = encodePairCode({
      algorithmVersion: 3,
      persona: 'stable_worker',
      performanceScore: '3.5',
      deathCause: 'quota_tight',
    })
    const instance = { ...resultPage, data: { ...resultPage.data }, setData(data: object) { Object.assign(this.data, data) } }
    instance.onLoad({ product_id: 'performance', source: 'share', publicCode: code })
    expect(showShareMenu).toHaveBeenCalledWith({ menus: ['shareAppMessage', 'shareTimeline'] })
    expect(instance.data.isSinglePageMode).toBe(true)

    instance.startOwnTest()
    expect(reLaunch).not.toHaveBeenCalled()
    expect(showToast).toHaveBeenCalled()
    instance.onUnload()

    // 非法 publicCode 在单页模式下渲染兜底卡而非停在计算页或调 reLaunch
    const invalidInstance = { ...resultPage, data: { ...resultPage.data }, setData(data: object) { Object.assign(this.data, data) } }
    invalidInstance.onLoad({ product_id: 'performance', source: 'share', publicCode: 'BAD99' })
    expect(reLaunch).not.toHaveBeenCalled()
    expect(invalidInstance.data.loading).toBe(false)
    expect(invalidInstance.data.ready).toBe(true)
    expect(invalidInstance.data.invalidPublicShare).toBe(true)
    invalidInstance.onUnload()
  })

  it('guards home page against banned routing calls in Moments single-page mode (scene 1154)', async () => {
    vi.resetModules()
    let homePage: any
    const navigateTo = vi.fn()
    vi.stubGlobal('wx', {
      navigateTo,
      reLaunch: vi.fn(),
      getLaunchOptionsSync: () => ({ scene: 1154 }),
      getStorageSync: vi.fn(() => ''),
      setStorageSync: vi.fn(),
    })
    vi.stubGlobal('Page', (page: unknown) => { homePage = page })
    await import('../../miniprogram/pages/home/index')
    const instance = { ...homePage, data: { ...homePage.data }, setData(data: object) { Object.assign(this.data, data) } }
    instance.onLoad({ product_id: 'performance', source: 'share' })
    expect(instance.data.isSinglePageMode).toBe(true)
    expect(instance.data.openingVisible).toBe(false)
    instance.start()
    instance.beginTest()
    expect(navigateTo).not.toHaveBeenCalled()
    instance.onUnload()
  })
})
