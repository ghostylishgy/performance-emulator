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

describe('actual production registry: textbook release, no enable override', () => {
  it.each([undefined, 'love_accident', 'performance'])('cold launch ignores retired history %s', async (history) => {
    const { instance, reLaunch } = await loadPage('product-entry', history)
    instance.onLoad({})
    expect(reLaunch).toHaveBeenCalledExactlyOnceWith({ url: '/pages/textbook-desk/index?product_id=textbook_desk&source=normal' })
  })
  it.each(['love-accident', 'love-quiz', 'love-result'])('blocks retired direct %s before reading or mutating its progress', async (path) => {
    const { instance, reLaunch, getStorageSync, setStorageSync, removeStorageSync } = await loadPage(path)
    instance.onLoad({ product_id: 'love_accident', source: 'share', persona: 'AUDIT' })
    instance.onShow?.()
    expect(reLaunch).toHaveBeenCalledExactlyOnceWith({ url: '/pages/textbook-desk/index?product_id=textbook_desk&source=share' })
    expect(getStorageSync).not.toHaveBeenCalled()
    expect(setStorageSync).not.toHaveBeenCalled()
    expect(removeStorageSync).not.toHaveBeenCalled()
    instance.onUnload?.()
  })
  it('rejects an old love share without forwarding its payload to the new default', async () => {
    const { instance, reLaunch } = await loadPage('product-entry', 'love_accident')
    instance.onLoad({ product_id: 'love_accident', source: 'share', persona: 'AUDIT', target: 'junior_7_upper' })
    expect(reLaunch).toHaveBeenCalledExactlyOnceWith({ url: '/pages/textbook-desk/index?product_id=textbook_desk&source=normal' })
  })
  it('opens a textbook share transiently and records history only after onShow', async () => {
    const { instance, reLaunch, getStorageSync, setStorageSync } = await loadPage('textbook-desk', 'love_accident')
    instance.onLoad({ product_id: 'textbook_desk', source: 'share', mode: 'preview', target: 'primary_1_upper' })
    expect(instance.data.ready).toBe(true)
    expect(instance.data.viewModel.layout.hero.target.id).toBe('primary_1_upper')
    expect(reLaunch).not.toHaveBeenCalled()
    expect(getStorageSync).not.toHaveBeenCalled()
    expect(setStorageSync).not.toHaveBeenCalled()
    instance.onShow()
    expect(setStorageSync).toHaveBeenCalledTimes(1)
    instance.onUnload()
  })
})
