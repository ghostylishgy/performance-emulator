import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TEXTBOOK_GRADE_IDS, type TextbookPreference } from '../../miniprogram/pages/textbook-desk/types'
import { buildTextbookDeskViewModel as build } from '../../miniprogram/pages/textbook-desk/ui/state-adapter'
import { selectTextbookVariant } from '../../miniprogram/pages/textbook-desk/ui/actions'
import { textbookCatalog } from '../../miniprogram/pages/textbook-desk/catalog'
import { wuhanProfile } from '../../miniprogram/pages/textbook-desk/wuhan-profile'
import { isLaunchSource } from '../../scripts/textbook-catalog-source'

afterEach(() => vi.unstubAllGlobals())
describe('Wuhan full-grade release coverage', () => {
  for (const grade of TEXTBOOK_GRADE_IDS) {
    it.each(['upper', 'lower'] as const)(`${grade} %s is usable without automatic grade changes`, (term) => {
      const preference: TextbookPreference = { schemaVersion: 2, homeGrade: grade, copyHelpSeen: false }
      const before = JSON.stringify(preference)
      const vm = build({ route: {}, preference, now: term === 'upper' ? new Date(2026, 8, 7) : new Date(2027, 2, 1) })
      expect(vm.screen).toBe('semester_desk')
      expect(vm.gradeOptions.map(g => g.id)).toEqual([...TEXTBOOK_GRADE_IDS])
      expect(vm.current?.key).toBe(`${grade}_${term}`)
      expect(vm.current?.available).toBe(true)
      expect(vm.current!.bookCount).toBeGreaterThanOrEqual(3)
      if (term === 'upper') expect(vm.nextTerm?.key).toBe(`${grade}_lower`)
      if (grade === 'junior_9') expect(vm.nextGrade).toBeNull()
      else expect(vm.nextGrade?.target.grade).toBe(TEXTBOOK_GRADE_IDS[TEXTBOOK_GRADE_IDS.indexOf(grade) + 1])
      const share = build({ route: { source: 'share', mode: 'current', target: `${grade}_${term}` }, preference, now: new Date(2026, 8, 7) })
      expect(share.layout.hero?.available).toBe(true)
      expect(share.layout.hero?.subjectGroups.every(g => !g.canSelectVariant)).toBe(true)
      expect(JSON.stringify(preference)).toBe(before)
    })
  }
  it('keeps courses and evidence bounded instead of cloning every subject into every grade', () => {
    for (const book of textbookCatalog) {
      if (book.subject === 'english' && book.stage === 'primary') expect(['primary_3', 'primary_4', 'primary_5', 'primary_6']).toContain(book.grade)
      if (book.subject === 'physics') expect(['junior_8', 'junior_9']).toContain(book.grade)
      if (book.subject === 'chemistry') expect(book.grade).toBe('junior_9')
      if (['biology', 'geography'].includes(book.subject)) expect(['junior_7', 'junior_8']).toContain(book.grade)
    }
    const sciencePhysical = wuhanProfile.filter(r => r.subjects.includes('science') && r.verification === 'physical-book')
    expect(sciencePhysical).toHaveLength(1)
    expect(sciencePhysical[0]).toMatchObject({ grades: ['primary_6'], term: 'upper', confidence: 'high' })
    for (const grade of ['primary_3', 'primary_4', 'primary_5', 'primary_6'] as const) {
      const vm = build({ route: {}, preference: { schemaVersion: 2, homeGrade: grade, copyHelpSeen: false }, now: new Date(2026, 8, 7) })
      expect(vm.current?.books.find(b => b.subject === 'english')?.editionLabel).toContain('Join In')
    }
    expect(isLaunchSource({ title: '五四学制', tag_list: [{ tag_name: '一年级', tag_dimension_id: 'zxxnj' }] })).toBe(false)
  })
  it.each(['expired', 'unavailable', 'pending'] as const)('keeps %s candidate recovery reachable and persists an explicit selection', async (state) => {
    let component: any
    vi.stubGlobal('Component', (value: unknown) => { component = value })
    vi.stubGlobal('wx', { setStorageSync: vi.fn() })
    vi.resetModules()
    await import('../../miniprogram/pages/textbook-desk/components/book-set-summary/index')
    const preference: TextbookPreference = { schemaVersion: 2, homeGrade: 'primary_1', copyHelpSeen: false }
    if (state === 'unavailable') preference.selectedVariants = Object.fromEntries(['chinese', 'mathematics', 'morality_law', 'science'].map(s => [`primary_1:${s}`, 'edition_00000000000000000000']))
    const now = state === 'expired' ? new Date(2027, 8, 1) : new Date(2026, 8, 7)
    const set = build({ route: {}, preference, now }).current!
    expect(set.hasCandidates).toBe(true)
    if (state !== 'pending') expect(set.available).toBe(false)
    const instance = { ...component.methods, data: { ...component.data }, setData(value: object) { Object.assign(this.data, value) } }
    instance.updateVariantStatus(set)
    expect(instance.data.hasVariantOptions).toBe(true)
    instance.expandVariants()
    expect(instance.data.isVariantExpanded).toBe(true)
    const group = set.subjectGroups.find(g => !g.selectedBookId && g.books.length)!
    const choice = group.books[0]!
    const next = selectTextbookVariant('primary_1', group.subject, choice.variantId, preference)!
    expect(build({ route: {}, preference: next, now }).current?.books.some(b => b.id === choice.id)).toBe(true)
    const markup = readFileSync('miniprogram/pages/textbook-desk/components/book-set-summary/index.wxml', 'utf8')
    expect(markup).toContain('bookSet.hasCandidates && hasVariantOptions')
    expect(markup).not.toContain('bookSet.available && hasVariantOptions')
    expect(markup).toContain('版本需要确认')
  })
})
