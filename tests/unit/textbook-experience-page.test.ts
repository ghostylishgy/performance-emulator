import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })
async function pageHarness() {
  vi.resetModules()
  const key = 'assessment-lab:preference:textbook-desk:v1'
  const original = JSON.stringify({ schemaVersion: 2, homeGrade: 'primary_6', copyHelpSeen: false })
  const storage = new Map([[key, original]])
  let definition: any
  vi.stubGlobal('wx', { getStorageSync: (k: string) => storage.get(k), setStorageSync: (k: string, v: string) => storage.set(k, v),
    setClipboardData: vi.fn((o: { success(): void }) => o.success()), showToast: vi.fn(), reLaunch: vi.fn() })
  vi.stubGlobal('Page', (value: unknown) => { definition = value })
  const registry = await import('../../miniprogram/config/products')
  registry.getProduct('textbook_desk')!.enabled = true
  await import('../../miniprogram/pages/textbook-desk/index')
  const page = { ...definition, data: { ...definition.data }, setData(data: object) { Object.assign(this.data, data) } }
  page.onLoad({})
  return { page, storage, key, original }
}
describe('personal shortcuts page wiring', () => {
  it('toggles favorites without opening Reader or changing preference, and refreshes on return', async () => {
    const { page, storage, key, original } = await pageHarness()
    const book = page.data.viewModel.current.books[0]
    page.onFavorite({ detail: { bookId: book.id } })
    expect(page.data.viewModel.personal.favorites[0].id).toBe(book.id)
    expect(page.data.viewModel.current.books[0].favorite).toBe(true)
    expect(wx.setClipboardData).not.toHaveBeenCalled()
    expect(storage.get(key)).toBe(original)
    page.onShow()
    expect(page.data.viewModel.personal.favorites[0].id).toBe(book.id)
    page.onFavorite({ detail: { bookId: book.id } })
    expect(page.data.viewModel.personal.favorites).toEqual([])
    expect(readFileSync('miniprogram/pages/textbook-desk/components/textbook-row/index.wxml', 'utf8')).toContain('catchtap="onFavorite"')
    page.onUnload()
  })
  it('opens a shortcut through the same reader and updates recents only after copy', async () => {
    const { page } = await pageHarness()
    const book = page.data.viewModel.current.books[0]
    page.onFavorite({ detail: { bookId: book.id } })
    const shortcut = page.data.viewModel.personal.favorites[0]
    page.onOpenShortcut({ currentTarget: { dataset: { bookId: shortcut.id, target: shortcut.target } } })
    for (let i = 0; i < 10; i++) await Promise.resolve()
    expect(page.data.reader.status).toBe('copied')
    expect(page.data.viewModel.personal.recent[0].id).toBe(book.id)
    page.onReturnToBackpack()
    expect(page.data.reader).toBeNull()
    page.onUnload()
  })
  it('jumps to a subject and saves through existing version selection', async () => {
    const { page, storage, key } = await pageHarness()
    page.onOpenVersions()
    expect(page.data.versionsSheetOpen).toBe(true)
    const group = page.data.viewModel.personal.versions.find((g: any) => g.subject === 'science')
    const choice = group.books.find((b: any) => b.id !== group.selectedBookId)
    page.onVersionSubject({ currentTarget: { dataset: { subject: 'science' } } })
    expect(page.data.versionSubject).toBe('science')
    page.onMyVersionSelect({ currentTarget: { dataset: { target: page.data.viewModel.current.key, subject: 'science', variantId: choice.variantId } } })
    expect(page.data.viewModel.personal.versions.find((g: any) => g.subject === 'science').statusLabel).toBe('已按你的选择')
    expect(JSON.parse(storage.get(key)!)).toMatchObject({ schemaVersion: 2, selectedVariants: { 'primary_6:science': choice.variantId } })
    page.onCloseVersions()
    expect(page.data.versionsSheetOpen).toBe(false)
    page.onUnload()
  })
})
