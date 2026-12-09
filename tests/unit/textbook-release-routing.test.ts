import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

async function loadPage(path: string, history?: string) {
  vi.resetModules()
  let page: any
  const reLaunch = vi.fn()
  const getStorageSync = vi.fn(() => history ? JSON.stringify({ schemaVersion: 1, productId: history }) : undefined)
  const setStorageSync = vi.fn()
  const removeStorageSync = vi.fn()
  vi.stubGlobal('wx', { reLaunch, getStorageSync, setStorageSync, removeStorageSync })
  vi.stubGlobal('Page', (value: unknown) => { page = value })
  await import(`../../miniprogram/pages/${path}/index.ts`)
  const instance = { ...page, data: { ...page.data }, setData(data: object) { Object.assign(this.data, data) } }
  return { instance, reLaunch, getStorageSync, setStorageSync, removeStorageSync }
}

describe('actual production registry: performance 2026 year-end release, no enable override', () => {
  it.each([undefined, 'love_accident', 'textbook_desk'])('cold launch ignores inactive history %s', async (history) => {
    const { instance, reLaunch } = await loadPage('product-entry', history)
    instance.onLoad({})
    expect(reLaunch).toHaveBeenCalledExactlyOnceWith({ url: '/pages/home/index?product_id=performance&source=normal' })
  })

  it.each(['love-accident', 'love-quiz', 'love-result', 'textbook-desk'])('blocks inactive direct %s before mutating progress', async (path) => {
    const { instance, reLaunch, getStorageSync, setStorageSync, removeStorageSync } = await loadPage(path)
    instance.onLoad({ product_id: path === 'textbook-desk' ? 'textbook_desk' : 'love_accident', source: 'share', persona: 'AUDIT' })
    instance.onShow?.()
    expect(reLaunch).toHaveBeenCalledExactlyOnceWith({ url: '/pages/home/index?product_id=performance&source=share' })
    expect(getStorageSync).not.toHaveBeenCalled()
    expect(setStorageSync).not.toHaveBeenCalled()
    expect(removeStorageSync).not.toHaveBeenCalled()
    instance.onUnload?.()
  })

  it('rejects an old love share without forwarding its payload to the performance default', async () => {
    const { instance, reLaunch } = await loadPage('product-entry', 'love_accident')
    instance.onLoad({ product_id: 'love_accident', source: 'share', persona: 'AUDIT', target: 'junior_7_upper' })
    expect(reLaunch).toHaveBeenCalledExactlyOnceWith({ url: '/pages/home/index?product_id=performance&source=normal' })
  })

  it('routes a performance pairCode share cleanly to the performance home page', async () => {
    const { instance, reLaunch } = await loadPage('product-entry', 'textbook_desk')
    instance.onLoad({ product_id: 'performance', source: 'share', pairCode: '23456' })
    expect(reLaunch).toHaveBeenCalledExactlyOnceWith({ url: '/pages/home/index?pairCode=23456&product_id=performance&source=share' })
  })
})
