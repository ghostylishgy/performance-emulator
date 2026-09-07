import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getDefaultProduct,
  getProduct,
  LOVE_ACCIDENT_PRODUCT_ID,
  PERFORMANCE_PRODUCT_ID,
  TEXTBOOK_DESK_PRODUCT_ID,
  productRegistry,
  validateProductRegistry,
} from '../../miniprogram/config/products'
import { getActiveAdSlot, adSlots } from '../../miniprogram/platform/advertising'
import {
  buildProductHomePath,
  buildProductShareQuery,
  buildProductSharePath,
  normalizeProductSource,
  resolveProduct,
  resolveContainerProduct,
} from '../../miniprogram/platform/product-routing'
import { inspectLastActiveProduct, LAST_ACTIVE_PRODUCT_STORAGE_KEY, loadLastActiveProduct, rememberActiveProduct } from '../../miniprogram/platform/product-preference'
import { createRelationshipShareMessage } from '../../miniprogram/platform/sharing'
import { performanceSimulator } from '../../miniprogram/config/tests/performance-simulator'

afterEach(() => {
  vi.unstubAllGlobals()
  getProduct(TEXTBOOK_DESK_PRODUCT_ID)!.enabled = true
  getProduct(LOVE_ACCIDENT_PRODUCT_ID)!.enabled = false
  getProduct(PERFORMANCE_PRODUCT_ID)!.enabled = false
})

describe('multi-product routing infrastructure', () => {
  it('prioritizes explicit enabled routes without reading history, then valid history, then default', () => {
    getProduct(LOVE_ACCIDENT_PRODUCT_ID)!.enabled = true
    const getStorageSync = vi.fn(() => JSON.stringify({ schemaVersion: 1, productId: 'textbook_desk' }))
    vi.stubGlobal('wx', { getStorageSync })
    expect(resolveContainerProduct(LOVE_ACCIDENT_PRODUCT_ID)).toMatchObject({ reason: 'requested', product: { product_id: 'love_accident' } })
    expect(getStorageSync).not.toHaveBeenCalled()
    expect(resolveContainerProduct()).toMatchObject({ reason: 'last_active', product: { product_id: 'textbook_desk' } })
    expect(resolveContainerProduct('unknown')).toMatchObject({ reason: 'last_active', product: { product_id: 'textbook_desk' } })
    expect(resolveContainerProduct(PERFORMANCE_PRODUCT_ID)).toMatchObject({ reason: 'last_active', product: { product_id: 'textbook_desk' } })
    getStorageSync.mockReturnValue('')
    expect(resolveContainerProduct()).toMatchObject({ reason: 'default', product: { product_id: 'textbook_desk' } })
    expect(getDefaultProduct().product_id).toBe('textbook_desk')
  })
  it('fails closed for corrupt, disabled, unknown or future history and swallows storage failures', () => {
    for (const raw of ['', null, '{broken', [], true, 'textbook_desk', { schemaVersion: 2, productId: 'love_accident' }, { schemaVersion: 1, productId: 'unknown' }, { schemaVersion: 1, productId: 'love_accident' }]) expect(inspectLastActiveProduct(raw)).toBeNull()
    expect(inspectLastActiveProduct({ schemaVersion: 1, productId: 'textbook_desk' })).toBe('textbook_desk')
    vi.stubGlobal('wx', { getStorageSync: () => { throw new Error('unavailable') }, setStorageSync: () => { throw new Error('quota') } })
    expect(loadLastActiveProduct()).toBeNull()
    expect(rememberActiveProduct(LOVE_ACCIDENT_PRODUCT_ID)).toBe(false)
    expect(resolveContainerProduct().product.product_id).toBe('textbook_desk')
  })
  it('writes only the separate container key and never records disabled entries', () => {
    const setStorageSync = vi.fn()
    vi.stubGlobal('wx', { setStorageSync })
    expect(rememberActiveProduct(LOVE_ACCIDENT_PRODUCT_ID)).toBe(false)
    expect(setStorageSync).not.toHaveBeenCalled()
    expect(rememberActiveProduct(TEXTBOOK_DESK_PRODUCT_ID)).toBe(true)
    expect(setStorageSync).toHaveBeenCalledExactlyOnceWith(LAST_ACTIVE_PRODUCT_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, productId: 'textbook_desk' }))
  })
  it('redirects retired love shares and preserves only accepted textbook target parameters', async () => {
    vi.resetModules()
    let page: { onLoad(options: Record<string, string>): void } | undefined
    const getStorageSync = vi.fn(() => JSON.stringify({ schemaVersion: 1, productId: 'textbook_desk' }))
    const setStorageSync = vi.fn()
    const reLaunch = vi.fn()
    vi.stubGlobal('wx', { getStorageSync, setStorageSync, reLaunch })
    vi.stubGlobal('Page', (definition: typeof page) => { page = definition })
    await import('../../miniprogram/pages/product-entry/index')
    const registry = await import('../../miniprogram/config/products')
    registry.getProduct('textbook_desk')!.enabled = true
    try {
      page!.onLoad({ product_id: 'love_accident', source: 'share', persona: 'AUDIT' })
      expect(reLaunch).toHaveBeenLastCalledWith({ url: '/pages/textbook-desk/index?product_id=textbook_desk&source=normal' })
      page!.onLoad({ product_id: 'textbook_desk', source: 'share', mode: 'preview', target: 'junior_7_upper' })
      expect(reLaunch).toHaveBeenLastCalledWith({ url: '/pages/textbook-desk/index?mode=preview&target=junior_7_upper&product_id=textbook_desk&source=share' })
      page!.onLoad({ source: 'share', mode: 'preview', target: 'junior_7_upper' })
      expect(reLaunch).toHaveBeenLastCalledWith({ url: '/pages/textbook-desk/index?product_id=textbook_desk&source=normal' })
      expect(setStorageSync).not.toHaveBeenCalled()
    } finally { registry.getProduct('textbook_desk')!.enabled = true }
  })
  it('records a direct textbook share only after the enabled page is shown, without reading textbook preferences', async () => {
    vi.resetModules()
    let page: any
    const getStorageSync = vi.fn()
    const setStorageSync = vi.fn()
    const reLaunch = vi.fn()
    vi.stubGlobal('wx', { getStorageSync, setStorageSync, reLaunch })
    vi.stubGlobal('Page', (definition: unknown) => { page = definition })
    await import('../../miniprogram/pages/textbook-desk/index')
    const registry = await import('../../miniprogram/config/products')
    const instance = { ...page, data: { ...page.data }, setData(data: Record<string, unknown>) { Object.assign(this.data, data) } }
    // Explicitly test the disabled branch without leaving the default disabled.
    registry.getProduct('textbook_desk')!.enabled = false
    registry.getProduct('textbook_desk')!.isDefault = false
    registry.getProduct('love_accident')!.enabled = true
    registry.getProduct('love_accident')!.isDefault = true
    instance.onLoad({ source: 'share', mode: 'preview', target: 'junior_7_upper' })
    instance.onShow()
    expect(setStorageSync).not.toHaveBeenCalled()
    expect(reLaunch).toHaveBeenCalledTimes(1)
    registry.getProduct('textbook_desk')!.enabled = true
    registry.getProduct('textbook_desk')!.isDefault = true
    registry.getProduct('love_accident')!.enabled = false
    registry.getProduct('love_accident')!.isDefault = false
    try {
      instance.onLoad({ source: 'share', mode: 'preview', target: 'junior_7_upper' })
      expect(setStorageSync).not.toHaveBeenCalled()
      instance.onShow()
      expect(setStorageSync).toHaveBeenCalledExactlyOnceWith(LAST_ACTIVE_PRODUCT_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, productId: 'textbook_desk' }))
      expect(getStorageSync).not.toHaveBeenCalled()
    } finally { instance.onUnload(); registry.getProduct('textbook_desk')!.enabled = true }
  })
  it('keeps one enabled default and soft-disables performance', () => {
    expect(() => validateProductRegistry(productRegistry)).not.toThrow()
    expect(getDefaultProduct().product_id).toBe(TEXTBOOK_DESK_PRODUCT_ID)
    expect(getProduct(LOVE_ACCIDENT_PRODUCT_ID)).toMatchObject({ enabled: false, isDefault: false, featured: false })
    expect(getProduct(PERFORMANCE_PRODUCT_ID)).toMatchObject({ enabled: false, isDefault: false, featured: false })
    expect(getProduct(TEXTBOOK_DESK_PRODUCT_ID)).toMatchObject({
      enabled: true,
      isDefault: true,
      featured: true,
      routes: { home: '/pages/textbook-desk/index', test: null, result: null, shareEntry: '/pages/textbook-desk/index' },
    })
  })

  it('falls back safely for disabled, unknown, and missing product ids', () => {
    expect(resolveProduct(PERFORMANCE_PRODUCT_ID)).toMatchObject({ reason: 'disabled', product: { product_id: TEXTBOOK_DESK_PRODUCT_ID } })
    expect(resolveProduct('retired-product')).toMatchObject({ reason: 'unknown', product: { product_id: TEXTBOOK_DESK_PRODUCT_ID } })
    expect(resolveProduct()).toMatchObject({ reason: 'default', product: { product_id: TEXTBOOK_DESK_PRODUCT_ID } })
  })

  it('builds stable product-aware home and share paths', () => {
    expect(buildProductHomePath(LOVE_ACCIDENT_PRODUCT_ID)).toBe('/pages/love-accident/index?product_id=love_accident&source=normal')
    expect(buildProductSharePath(LOVE_ACCIDENT_PRODUCT_ID)).toBe('/pages/product-entry/index?product_id=love_accident&source=share')
    expect(buildProductSharePath(LOVE_ACCIDENT_PRODUCT_ID, { persona: 'AUDIT' })).toBe('/pages/product-entry/index?product_id=love_accident&source=share&persona=AUDIT')
    expect(buildProductShareQuery(LOVE_ACCIDENT_PRODUCT_ID, { persona: 'AUDIT' })).toBe('product_id=love_accident&source=share&persona=AUDIT')
    expect(buildProductSharePath(TEXTBOOK_DESK_PRODUCT_ID, { mode: 'preview', target: 'junior_7_upper' }))
      .toBe('/pages/textbook-desk/index?product_id=textbook_desk&source=share&mode=preview&target=junior_7_upper')
    expect(normalizeProductSource('share')).toBe('share')
    expect(normalizeProductSource('unexpected')).toBe('normal')
  })

  it('routes existing performance share messages through product_id', () => {
    const message = createRelationshipShareMessage(performanceSimulator, { key: 'x', title: '测试关系', copy: '测试' })
    expect(message.path).toBe('/pages/product-entry/index?product_id=performance&source=share')
  })

  it('keeps ads fully inactive without IDs or layout', () => {
    expect(adSlots).toEqual([])
    expect(getActiveAdSlot(LOVE_ACCIDENT_PRODUCT_ID, 'result')).toBeNull()
    expect(getActiveAdSlot(PERFORMANCE_PRODUCT_ID, 'result')).toBeNull()
    expect(readFileSync('miniprogram/components/ad-slot/index.wxml', 'utf8')).toContain('wx:if="{{visible}}"')
  })

  it('uses a non-visual router as the launch page and guards every legacy performance page', () => {
    const app = JSON.parse(readFileSync('miniprogram/app.json', 'utf8')) as { pages: string[] }
    expect(app.pages[0]).toBe('pages/product-entry/index')
    expect(app.pages).toContain('pages/love-accident/index')
    for (const page of ['home', 'quiz', 'result']) {
      expect(readFileSync(`miniprogram/pages/${page}/index.ts`, 'utf8')).toContain('guardProductAccess(product.product_id, options)')
    }
  })

  it('defines the required shared analytics fields and event names', () => {
    const source = readFileSync('miniprogram/platform/analytics.ts', 'utf8')
    for (const field of ['product_id', 'question_id', 'option_id', 'timestamp', 'duration', 'source']) expect(source).toContain(field)
    for (const event of ['page_view', 'test_start', 'question_view', 'question_answer', 'test_complete', 'result_view', 'share_click', 'retry_click']) {
      expect(source).toContain(`'${event}'`)
    }
  })
})
