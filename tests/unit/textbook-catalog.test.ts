import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bookFamily, ingestSmartedu, normalizeSmarteduRecord, parseVersionIndex, type SourceRecord } from '../../scripts/textbook-catalog-source'
import { buildCatalog } from '../../scripts/build-textbook-catalog'
import { getBooksForTarget, groupBooksBySubject, textbookCatalog } from '../../miniprogram/pages/textbook-desk/catalog'
import { isSmarteduDetailUrl, smarteduDetailUrl } from '../../miniprogram/pages/textbook-desk/smartedu-url'

const snapshot = JSON.parse(readFileSync('scripts/data/smartedu-launch-snapshot.json', 'utf8')) as { parts: Array<{ records: SourceRecord[] }> }
const rawBook = snapshot.parts.flatMap((part) => part.records).find((book) => book.id === 'd8309204-6817-4c4f-9e23-6b410a5f55db')!
const context = { checkedAt: '2026-09-05', moduleVersion: '1973749793' }
const replacedTag = (dimension: string, name: string): SourceRecord => ({ ...rawBook, tag_list: rawBook.tag_list!.map((tag) => tag.tag_dimension_id === dimension ? { ...tag, tag_name: name } : tag) })

describe('SmartEdu catalog ingestion and identity', () => {
  it('normalizes real dimension tags, publisher and trustworthy curriculum claims', () => {
    const { book } = normalizeSmarteduRecord(rawBook, context)
    expect(book).toMatchObject({ stage: 'primary', grade: 'primary_6', term: 'upper', subject: 'english', publisher: '外语教学与研究出版社', variant: { label: '外研社版（主编：刘兆义）' }, curriculum: '2022', source: { provider: 'smartedu', contentId: rawBook.id, validation: { method: 'catalog-metadata' } } })
    expect(book.id).not.toContain(rawBook.id)
  })
  it('keeps identity across republication and tag order, but separates curricula', () => {
    const book = normalizeSmarteduRecord(rawBook, context).book
    const republished = normalizeSmarteduRecord({ ...rawBook, id: '11111111-2222-3333-4444-555555555555', title: ` ${rawBook.title} ` }, context).book
    expect(republished.id).toBe(book.id)
    expect(normalizeSmarteduRecord({ ...rawBook, tag_list: [...rawBook.tag_list!].reverse() }, context).book.id).toBe(book.id)
    expect(normalizeSmarteduRecord({ ...rawBook, title: '义务教育教科书·英语（三年级起点）六年级上册' }, context).book.id).not.toBe(book.id)
  })
  it.each([
    replacedTag('zxxxd', '初中'), replacedTag('zxxxd', '初中（五•四学制）'), replacedTag('zxxcc', '全一册'),
    { ...rawBook, title: '' }, { ...rawBook, provider_list: [] }, { ...rawBook, provider_list: [{ name: '人民教育出版社' }] },
    { ...rawBook, tag_list: [...rawBook.tag_list!, { tag_dimension_id: 'zxxxk', tag_name: '数学' }] },
    { ...rawBook, tag_list: rawBook.tag_list!.filter((tag) => tag.tag_dimension_id !== 'zxxbb') },
    { ...rawBook, title: '（根据2028年版课程标准修订）英语' },
  ])('reports unsupported, missing or contradictory metadata', (raw) => {
    const result = ingestSmartedu([raw], context)
    expect(result.books).toEqual([])
    expect(result.anomalies[0]?.code).toBe('invalid_metadata')
  })
  it('deduplicates exact IDs, quarantines conflicts, and requires explicit revision decisions', () => {
    const same = ingestSmartedu([rawBook, rawBook], context)
    expect(same.books).toHaveLength(1)
    expect(same.anomalies[0]?.code).toBe('duplicate_content_id')
    const conflicting = ingestSmartedu([rawBook, { ...rawBook, title: '另一版本' }], context)
    expect(conflicting.books).toEqual([])
    expect(conflicting.anomalies.some((item) => item.code === 'conflicting_content_id')).toBe(true)
    const parallel = { ...rawBook, id: '11111111-2222-3333-4444-555555555555', title: '旧教材英语' }
    const unresolved = ingestSmartedu([rawBook, parallel], context)
    expect(unresolved.books).toEqual([])
    expect(unresolved.candidates).toHaveLength(2)
    const family = bookFamily(normalizeSmarteduRecord(rawBook, context).book)
    const resolved = ingestSmartedu([parallel, rawBook], context, { [family]: { contentId: rawBook.id as string, reason: 'Explicit resource review' } })
    expect(resolved.books[0]?.source.contentId).toBe(rawBook.id)
    expect(resolved.anomalies[0]?.code).toBe('reviewed_resource_selection')
    expect(ingestSmartedu([rawBook], context, { [family]: { contentId: 'missing', reason: 'stale' } }).books).toEqual([])
  })
  it('keeps preview diagnostic only, preserving a valid detail entry even with conflicting coordinates', () => {
    expect(normalizeSmarteduRecord(rawBook, context).preview).toBeDefined()
    expect(normalizeSmarteduRecord({ ...rawBook, custom_properties: {} }, context).book.source.detailUrl).toBe(smarteduDetailUrl(rawBook.id as string))
    const result = ingestSmartedu([{ ...rawBook, custom_properties: { preview: { bad: 'https://example.com/1.jpg' } } }], context)
    expect(result.books).toHaveLength(1)
    expect(result.anomalies[0]?.code).toBe('preview_unusable')
  })
  it('validates the index, part allowlist and real calendar dates', () => {
    const index = JSON.parse(readFileSync('scripts/data/smartedu-launch-snapshot.json', 'utf8')).index
    expect(parseVersionIndex(index).urls).toHaveLength(4)
    for (const urls of ['', 'https://example.com/part_100.json', `${index.urls},${index.urls}`, 'https://s-file-1.ykt.cbern.com.cn/zxx/ndrs/resources/tch_material/../details/x.json']) expect(() => parseVersionIndex({ ...index, urls })).toThrow()
    expect(() => normalizeSmarteduRecord(rawBook, { ...context, checkedAt: '2026-02-30' })).toThrow()
  })
  it('rebuilds checked-in output offline and preserves multiple subject candidates', () => {
    expect(() => buildCatalog(true)).not.toThrow()
    expect(textbookCatalog).toHaveLength(127)
    expect(getBooksForTarget('primary_1_upper')).toHaveLength(5)
    expect(getBooksForTarget('junior_7_upper')).toHaveLength(7)
    expect(groupBooksBySubject(getBooksForTarget('primary_6_upper')).find((group) => group.subject === 'science')?.books).toHaveLength(2)
    expect(new Set(textbookCatalog.map((book) => book.id)).size).toBe(textbookCatalog.length)
    for (const book of textbookCatalog) expect(isSmarteduDetailUrl(book.source.contentId, book.source.detailUrl)).toBe(true)
  })
  it('rejects URL substitution, extras, fragments, credentials and alternate IDs', () => {
    const id = rawBook.id as string
    const url = smarteduDetailUrl(id)
    for (const bad of [url + '&redirect=https://example.com', url + '#anything', url.replace('https:', 'http:'), url.replace('basic.smartedu.cn', 'basic.smartedu.cn.evil.test'), url.replace('basic.', 'user@basic.'), url.replace(id, '11111111-2222-3333-4444-555555555555'), 'https://basic.smartedu.cn/']) expect(isSmarteduDetailUrl(id, bad)).toBe(false)
    expect(isSmarteduDetailUrl('../escape', url)).toBe(false)
  })
})
