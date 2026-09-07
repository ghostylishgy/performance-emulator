import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EXPERIENCE_STORAGE_KEY as KEY, emptyExperience, inspectExperience, loadExperience, recordTextbookOpened, toggleTextbookFavorite } from '../../miniprogram/pages/textbook-desk/experience-storage'
import { textbookCatalog } from '../../miniprogram/pages/textbook-desk/catalog'
import { buildTextbookDeskViewModel as build } from '../../miniprogram/pages/textbook-desk/ui/state-adapter'
import { loadTextbookPage, openTextbookReader, resolveReadableBookSet, resolveTextbookPageState, shareTextbookBookSet, toggleFavoriteForView } from '../../miniprogram/pages/textbook-desk/ui/actions'
import type { TextbookPreference } from '../../miniprogram/pages/textbook-desk/types'

const preference: TextbookPreference = { schemaVersion: 2, homeGrade: 'primary_6', copyHelpSeen: false }
const now = new Date(2026, 8, 7, 10, 32)
const ids = textbookCatalog.slice(0, 7).map(b => b.id)
let stored: Map<string, unknown>
beforeEach(() => {
  stored = new Map()
  vi.stubGlobal('wx', {
    getStorageSync: vi.fn((key: string) => stored.get(key)),
    setStorageSync: vi.fn((key: string, value: unknown) => stored.set(key, value)),
    setClipboardData: vi.fn((options: { success(): void }) => options.success()),
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('independent local textbook experience', () => {
  it('records first copy and moves repeated books to the front without duplicates', () => {
    expect(recordTextbookOpened(ids[0]!, 100)).toBe(true)
    recordTextbookOpened(ids[1]!, 200)
    recordTextbookOpened(ids[0]!, 300)
    expect(loadExperience().state.recentlyOpened).toEqual([{ bookId: ids[0], lastOpenedAt: 300 }, { bookId: ids[1], lastOpenedAt: 200 }])
  })
  it('limits recents to five distinct books and ignores unknown ids', () => {
    ids.forEach((id, i) => recordTextbookOpened(id, i))
    expect(loadExperience().state.recentlyOpened.map(r => r.bookId)).toEqual(ids.slice(2).reverse())
    expect(recordTextbookOpened('missing', 100)).toBe(false)
    expect(recordTextbookOpened(ids[0]!, NaN)).toBe(false)
  })
  it.each(['{broken', '[]', '{"schemaVersion":3}', '{"schemaVersion":1,"favorites":[],"recentlyOpened":[{}]}'])('preserves corrupt or future storage: %s', raw => {
    stored.set(KEY, raw)
    expect(loadExperience()).toEqual({ state: emptyExperience(), writable: false })
    expect(recordTextbookOpened(ids[0]!)).toBe(false)
    expect(toggleTextbookFavorite(ids[0]!)).toBe('failed')
    expect(stored.get(KEY)).toBe(raw)
  })
  it('survives read and write exceptions without touching preference v2', () => {
    stored.set('preference-sentinel', 'keep')
    wx.setStorageSync = vi.fn(() => { throw Error('quota') })
    expect(recordTextbookOpened(ids[0]!)).toBe(false)
    expect(toggleTextbookFavorite(ids[0]!)).toBe('failed')
    expect(stored.get('preference-sentinel')).toBe('keep')
    wx.getStorageSync = () => { throw Error('unavailable') }
    expect(loadExperience().writable).toBe(false)
  })
  it('persists favorites, enforces max five, and permits removal at the limit', () => {
    for (const id of ids.slice(0, 5)) expect(toggleTextbookFavorite(id)).toBe('saved')
    expect(toggleTextbookFavorite(ids[5]!)).toBe('limit')
    expect(loadExperience().state.favorites).toEqual(ids.slice(0, 5))
    expect(toggleTextbookFavorite(ids[0]!)).toBe('saved')
    expect(toggleTextbookFavorite(ids[5]!)).toBe('saved')
    expect(loadExperience().state.favorites).toEqual([...ids.slice(1, 5), ids[5]])
    expect(toggleTextbookFavorite('missing')).toBe('failed')
  })
  it('filters missing records and off-grade/term favorites without deleting stored choices', () => {
    const upper = textbookCatalog.find(b => b.grade === 'primary_6' && b.term === 'upper')!
    const lower = textbookCatalog.find(b => b.grade === 'primary_6' && b.term === 'lower')!
    const state = { ...emptyExperience(), favorites: [upper.id, lower.id, ids[0]!, 'missing'], recentlyOpened: [{ bookId: 'missing', lastOpenedAt: 1 }] }
    const before = JSON.stringify(state)
    const vm = build({ route: {}, preference, now, experience: state })
    expect(vm.personal.favorites.map(b => b.id)).toEqual([upper.id])
    expect(vm.personal.recent).toEqual([])
    expect(JSON.stringify(state)).toBe(before)
  })
  it('formats today/yesterday and keeps old-grade recent links unambiguous', () => {
    const state = { ...emptyExperience(), recentlyOpened: [{ bookId: ids[0]!, lastOpenedAt: now.getTime() }, { bookId: ids[1]!, lastOpenedAt: new Date(2026, 8, 6, 9).getTime() }] }
    const vm = build({ route: {}, preference, now, experience: state })
    expect(vm.personal.recent.map(b => b.timeLabel)).toEqual(['今天 10:32', '昨天'])
    expect(vm.personal.recent[0]?.contextLabel).toMatch(/年级[上下]册/)
  })
  it('records only successful copies, including shortcut retries through the same reader', async () => {
    const vm = build({ route: {}, preference, now })
    const book = vm.current!.books[0]!
    expect(stored.has(KEY)).toBe(false)
    wx.setClipboardData = (o: { fail(): void }) => o.fail()
    expect((await openTextbookReader(book.id, vm.current!, vm)).status).toBe('failure')
    expect(stored.has(KEY)).toBe(false)
    wx.setClipboardData = vi.fn((o: { success(): void }) => o.success())
    expect((await openTextbookReader(book.id, vm.current!, vm)).status).toBe('copied')
    expect(loadExperience().state.recentlyOpened[0]?.bookId).toBe(book.id)
    const refreshed = resolveTextbookPageState({}, preference, now)
    const set = resolveReadableBookSet(refreshed, book.id, vm.current!.key)!
    await openTextbookReader(book.id, set, refreshed)
    expect(wx.setClipboardData.mock.calls[0][0].data).toBe(wx.setClipboardData.mock.calls[1][0].data)
    wx.setStorageSync = () => { throw Error('quota') }
    expect((await openTextbookReader(book.id, set, refreshed)).status).toBe('copied')
  })
  it('allows old-grade recents through the reader but rejects forged shortcuts', async () => {
    const old = textbookCatalog.find(b => b.grade === 'primary_1')!
    recordTextbookOpened(old.id)
    const vm = resolveTextbookPageState({}, preference, now)
    const recent = vm.personal.recent[0]!
    const set = resolveReadableBookSet(vm, recent.id, recent.target)!
    expect((await openTextbookReader(recent.id, set, vm)).status).toBe('copied')
    expect(resolveReadableBookSet(vm, 'forged', 'junior_7_upper')).toBeNull()
    expect(toggleFavoriteForView('forged', vm)).toBe('failed')
  })
  it.each(['current', 'preview'])('never reads, writes or shares personal data for %s shares', async mode => {
    stored.set(KEY, JSON.stringify({ ...emptyExperience(), favorites: ids.slice(0, 5) }))
    const page = loadTextbookPage({ source: 'share', mode, target: 'primary_6_upper' }, now)
    expect(wx.getStorageSync).not.toHaveBeenCalled()
    expect(page.viewModel.personal).toEqual({ favorites: [], recent: [], versions: [] })
    const set = page.viewModel.layout.hero!
    expect((await openTextbookReader(set.books[0]!.id, set, page.viewModel)).status).toBe('copied')
    expect(wx.setStorageSync).not.toHaveBeenCalled()
    expect(toggleFavoriteForView(set.books[0]!.id, page.viewModel)).toBe('failed')
    const shared = JSON.stringify(shareTextbookBookSet(set, page.viewModel))
    expect(shared).not.toMatch(/favorites|recentlyOpened|lastOpenedAt/)
    const poisoned = build({ route: { source: 'share', mode, target: 'primary_6_upper' }, preference, now, experience: { ...emptyExperience(), favorites: ids.slice(0, 5) } })
    expect(poisoned.personal.favorites).toEqual([])
  })
  it('shows recommended, explicit, pending and unavailable versions using existing selection', () => {
    const vm = build({ route: {}, preference, now })
    expect(vm.personal.versions.find(g => g.subject === 'english')?.statusLabel).toBe('推荐版本')
    const chosen = vm.current!.books.find(b => b.subject === 'english')!
    const manual = build({ route: {}, preference: { ...preference, selectedVariants: { 'primary_6:english': chosen.variantId } }, now })
    expect(manual.personal.versions.find(g => g.subject === 'english')?.statusLabel).toBe('已按你的选择')
    const pending = build({ route: {}, preference: { ...preference, homeGrade: 'primary_1' }, now })
    expect(pending.personal.versions.find(g => g.subject === 'science')).toMatchObject({ statusLabel: '需要确认', selectedBookId: null })
    const unavailable = build({ route: {}, preference: { ...preference, selectedVariants: { 'primary_6:english': 'edition_00000000000000000000' } }, now })
    expect(unavailable.personal.versions.find(g => g.subject === 'english')).toMatchObject({ statusLabel: '需要确认', selectedBookId: null })
    expect(inspectExperience({ schemaVersion: 9 }).writable).toBe(false)
  })
})
