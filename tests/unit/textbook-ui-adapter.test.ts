import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TextbookPreference } from '../../miniprogram/pages/textbook-desk/types'
import { buildTextbookDeskViewModel } from '../../miniprogram/pages/textbook-desk/ui/state-adapter'
import { loadTextbookPage, openTextbookReader, selectTextbookVariant, setTextbookHomeGrade, textbookReaderState } from '../../miniprogram/pages/textbook-desk/ui/actions'
import { getBooksForTarget } from '../../miniprogram/pages/textbook-desk/catalog'
import { resolveWuhanSelection } from '../../miniprogram/pages/textbook-desk/wuhan-profile'

const preference: TextbookPreference = {
  schemaVersion: 2,
  homeGrade: 'primary_6',
  copyHelpSeen: false,
}

afterEach(() => {
  delete (globalThis as { wx?: unknown }).wx
})

describe('textbook UI state adapter', () => {
  it('selects confirmed Wuhan upper-term science without changing Join In or other core subjects', () => {
    const scienceRecord = getBooksForTarget('primary_6_upper').find((book) => book.subject === 'science' && book.publisher === '教育科学出版社')!
    expect(scienceRecord).toMatchObject({
      stage: 'primary',
      grade: 'primary_6',
      term: 'upper',
      subject: 'science',
      publisher: '教育科学出版社',
      variant: { label: '教科版' },
      curriculum: '2022',
      source: {
        contentId: '89bce7a4-35e0-48a0-a29a-f9b97f14354d',
        detailUrl: 'https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&contentId=89bce7a4-35e0-48a0-a29a-f9b97f14354d&catalogType=tchMaterial&subCatalog=tchMaterial',
      },
    })
    const vm = buildTextbookDeskViewModel({ route: {}, preference, now: new Date(2026, 8, 5) })
    expect(vm.current?.books).toHaveLength(5)
    expect(vm.current?.books.find((book) => book.subject === 'english')).toMatchObject({ editionLabel: 'Join In · 刘兆义主编（三年级起点）', publisherLabel: '外语教学与研究出版社', mayRequireLogin: true, requiresExternalBrowser: true })
    expect(vm.current?.books.find((book) => book.subject === 'science')).toMatchObject({
      editionLabel: '教科版',
      publisherLabel: '教育科学出版社',
      regionSuggestionState: 'suggested',
    })
    expect(vm.current?.subjectGroups.find((group) => group.subject === 'science')).toMatchObject({ state: 'suggested' })
    expect(vm.nextTerm?.subjectGroups.find((group) => group.subject === 'science')).toMatchObject({ state: 'pending', selectedBookId: null })
    expect(vm.nextGrade?.books).toHaveLength(7)
    const serialized = JSON.stringify(vm)
    for (const value of ['contentId', 'https://', 'moduleVersion', 'previewCoordinate']) expect(serialized).not.toContain(value)
  })
  it('persists manual variants per grade and subject above confirmed regional suggestions', () => {
    const setStorageSync = vi.fn()
    ;(globalThis as { wx?: unknown }).wx = { setStorageSync }
    const science = getBooksForTarget('primary_6_upper').find((book) => book.subject === 'science' && book.publisher === '教育科学出版社')!
    const next = selectTextbookVariant('primary_6', 'science', science.variant.id, preference)!
    expect(setStorageSync).toHaveBeenCalledTimes(1)
    expect(next.selectedVariants?.['primary_6:science']).toBe(science.variant.id)
    const vm = buildTextbookDeskViewModel({ route: {}, preference: next, now: new Date(2026, 8, 5) })
    expect(vm.current?.books.find((book) => book.subject === 'science')).toMatchObject({ regionSuggestionState: 'user_selected' })
    expect(vm.nextTerm?.books.find((book) => book.subject === 'science')).toMatchObject({ regionSuggestionState: 'user_selected' })
    expect(vm.current?.books.find((book) => book.subject === 'english')?.editionLabel).toContain('Join In')
    expect(selectTextbookVariant('primary_6', 'english', science.variant.id, preference)).toBeNull()
    expect(selectTextbookVariant('primary_1', 'science', science.variant.id, preference)).toMatchObject({ selectedVariants: { 'primary_1:science': science.variant.id } })
    ;(globalThis as { wx?: unknown }).wx = { setStorageSync: () => { throw new Error('quota') } }
    expect(selectTextbookVariant('primary_6', 'science', science.variant.id, preference)).toBeNull()
    expect(preference.selectedVariants).toBeUndefined()
  })
  it('does not replace a missing user choice with another edition or use an expired profile', () => {
    const candidates = getBooksForTarget('primary_6_upper').filter((book) => book.subject === 'english')
    expect(resolveWuhanSelection('primary_6', 'english', candidates, { ...preference, selectedVariants: { 'primary_6:english': 'edition_00000000000000000000' } }, '2026-09-05')).toEqual({ state: 'override_unavailable', book: null })
    expect(resolveWuhanSelection('primary_6', 'english', [], null, '2026-09-05')).toEqual({ state: 'unavailable', book: null })
    expect(resolveWuhanSelection('primary_6', 'english', candidates, null, '2027-09-01')).toEqual({ state: 'expired', book: null })
    expect(resolveWuhanSelection('primary_6', 'science', getBooksForTarget('primary_6_upper').filter((book) => book.subject === 'science'), null, '2027-09-01').state).toBe('expired')
    expect(resolveWuhanSelection('primary_6', 'science', getBooksForTarget('primary_6_lower').filter((book) => book.subject === 'science'), null, '2026-09-05').state).toBe('pending')
  })
  it('never reads, migrates or writes receiver storage for valid shares', () => {
    const getStorageSync = vi.fn(() => { throw new Error('must not read') })
    const setStorageSync = vi.fn()
    ;(globalThis as { wx?: unknown }).wx = { getStorageSync, setStorageSync }
    const page = loadTextbookPage({ source: 'share', mode: 'preview', target: 'junior_7_upper' }, new Date(2026, 8, 5))
    expect(page.preference).toBeNull()
    expect(page.viewModel.layout.hero?.books).toHaveLength(7)
    expect(getStorageSync).not.toHaveBeenCalled()
    expect(setStorageSync).not.toHaveBeenCalled()
  })
  it('offers same-book retry, copy and return without claiming to observe external login or reader failures', async () => {
    const vm = buildTextbookDeskViewModel({ route: {}, preference, now: new Date(2026, 8, 5) })
    const set = vm.current!
    const id = set.books[0]!.id
    const setClipboardData = vi.fn((options: { fail(): void }) => options.fail())
    ;(globalThis as { wx?: unknown }).wx = { setClipboardData }
    const failed = await openTextbookReader(id, set, vm)
    expect(failed).toMatchObject({ status: 'failure', actions: ['retry', 'copy_official_url', 'return_to_backpack'] })
    const url = setClipboardData.mock.calls[0]![0]
    ;(globalThis as { wx?: unknown }).wx = { setClipboardData: vi.fn((options: { success(): void }) => options.success()) }
    expect((await openTextbookReader(id, set, vm)).status).toBe('copied')
    expect(wx.setClipboardData).toHaveBeenCalledWith(expect.objectContaining({ data: (url as unknown as { data: string }).data }))
    expect((await openTextbookReader('forged-book-id', set, vm)).status).toBe('failure')
    expect(textbookReaderState('failure').message).not.toMatch(/403|WAF|Referer|contentId|教材不存在/)
  })
  it('returns a setup-only model without a saved grade', () => {
    const viewModel = buildTextbookDeskViewModel({ route: {}, preference: null, now: new Date(2026, 8, 3) })
    expect(viewModel).toMatchObject({
      productName: '第二书包',
      screen: 'first_setup',
      user: { hasHomeGrade: false },
      academicPhase: null,
      share: { kind: 'normal', showPreviewSocialHint: false },
    })
    expect(viewModel.gradeOptions).toHaveLength(9)
  })

  it('derives current, next-term, next-grade and layout roles for upper term', () => {
    const viewModel = buildTextbookDeskViewModel({ route: {}, preference, now: new Date(2026, 8, 3) })
    expect(viewModel.academicPhase).toBe('upper_term')
    expect(viewModel.seasonalLabel).toBe('上学期')
    expect(viewModel.current?.target.id).toBe('primary_6_upper')
    expect(viewModel.nextTerm?.target.id).toBe('primary_6_lower')
    expect(viewModel.nextGrade?.target.id).toBe('junior_7_upper')
    expect(viewModel.layout.hero?.target.id).toBe('primary_6_upper')
    expect(viewModel.layout.secondary.map((set) => set.target.id)).toEqual(['primary_6_lower', 'junior_7_upper'])
  })

  it('lets the academic model change hero priority without page month rules', () => {
    const winter = buildTextbookDeskViewModel({ route: {}, preference, now: new Date(2026, 0, 15) })
    expect(winter.academicPhase).toBe('winter_break')
    expect(winter.layout.hero?.target.id).toBe('primary_6_lower')
    expect(winter.current?.target.id).toBe('primary_6_upper')
    expect(winter.layout.history.map((set) => set.target.id)).toEqual(['primary_6_upper'])

    const summer = buildTextbookDeskViewModel({ route: {}, preference, now: new Date(2026, 6, 15) })
    expect(summer.academicPhase).toBe('summer_break')
    expect(summer.layout.hero?.target.id).toBe('junior_7_upper')
    expect(summer.layout.history.map((set) => set.target.id)).toEqual(['primary_6_lower', 'primary_6_upper'])
  })

  it('creates a cache-independent transient preview share model', () => {
    const before = JSON.stringify(preference)
    const viewModel = buildTextbookDeskViewModel({
      route: { source: 'share', mode: 'preview', target: 'junior_7_upper' },
      preference,
      now: new Date(2026, 8, 3),
    })
    expect(viewModel).toMatchObject({
      screen: 'semester_desk',
      user: { hasHomeGrade: false },
      academicPhase: null,
      share: {
        kind: 'preview_share',
        source: 'share',
        mode: 'preview',
        target: 'junior_7_upper',
        showPreviewSocialHint: true,
      },
    })
    expect(viewModel.layout.hero?.target.id).toBe('junior_7_upper')
    expect(viewModel.nextGrade).toBeNull()
    expect(viewModel.share.target).toBe('junior_7_upper')
    expect(JSON.stringify(preference)).toBe(before)
  })

  it('rejects invalid share targets and accepts explicit grade changes only', () => {
    const invalid = buildTextbookDeskViewModel({
      route: { source: 'share', mode: 'preview', target: '../../secret' },
      preference: null,
      now: new Date(2026, 8, 3),
    })
    expect(invalid.screen).toBe('first_setup')
    expect(invalid.share.kind).toBe('normal')

    const setStorageSync = vi.fn()
    ;(globalThis as { wx?: unknown }).wx = { setStorageSync }
    expect(setTextbookHomeGrade('PRIMARY_6', null)).toBeNull()
    expect(setTextbookHomeGrade('primary_6', null)).toMatchObject({ homeGrade: 'primary_6' })
    expect(setStorageSync).toHaveBeenCalledTimes(1)
  })
})
