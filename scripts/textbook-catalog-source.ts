import { createHash } from 'node:crypto'
import { smarteduDetailUrl } from '../miniprogram/pages/textbook-desk/smartedu-url'
import { TEXTBOOK_SCHOOL_SYSTEM, type TextbookGradeId, type TextbookRecord, type TextbookSubjectId } from '../miniprogram/pages/textbook-desk/types'

export const SMARTEDU_VERSION_URL = 'https://s-file-1.ykt.cbern.com.cn/zxx/ndrs/resources/tch_material/version/data_version.json'
export interface SourceRecord {
  id?: unknown
  title?: unknown
  status?: unknown
  tag_list?: Array<{ tag_name: string; tag_dimension_id: string }>
  provider_list?: Array<{ name: string }>
  custom_properties?: { preview?: Record<string, unknown> }
}
export interface SourceContext { checkedAt: string; moduleVersion: string }
export interface CatalogCandidate {
  book: TextbookRecord
  resourceYear?: string
  preview?: { assetId: string; timestamp: string }
  previewIssue?: string
}
export interface CatalogAnomaly { code: string; recordId: string; detail: string }
export interface ResourceDecision { contentId: string; reason: string }

const grades: Record<string, TextbookGradeId> = {
  一年级: 'primary_1', 二年级: 'primary_2', 三年级: 'primary_3', 四年级: 'primary_4', 五年级: 'primary_5', 六年级: 'primary_6',
  七年级: 'junior_7', 八年级: 'junior_8', 九年级: 'junior_9',
}
const subjects: Record<string, TextbookSubjectId> = {
  语文: 'chinese', 数学: 'mathematics', 英语: 'english', 道德与法治: 'morality_law', 历史: 'history', 地理: 'geography',
  生物学: 'biology', 科学: 'science', 物理: 'physics', 化学: 'chemistry', '艺术·美术': 'art', '艺术·音乐': 'music', 体育与健康: 'physical_education', 日语: 'japanese', 俄语: 'russian',
}
export function sha256(value: string): string { return createHash('sha256').update(value).digest('hex') }

// Hash only publisher + full edition label, never contentId/title/date/order.
// The family/revision remain readable in bookId; the full inputs live on each record.
export function editionIdentity(publisher: string, edition: string): string {
  return `edition_${sha256(JSON.stringify([publisher, edition])).slice(0, 20)}`
}
export function bookFamily(book: TextbookRecord): string {
  return `${book.schoolSystem}:${book.grade}:${book.subject}:${book.term}:${book.variant.id}`
}

export function parseVersionIndex(raw: unknown): { moduleVersion: string; urls: string[] } {
  const index = raw as Record<string, unknown> | null
  if (!index || index.module !== 'tch_material' || !/^\d+$/.test(String(index.module_version)) || typeof index.urls !== 'string') throw new Error('Invalid SmartEdu version index')
  const urls = index.urls.split(',').map((url) => url.trim())
  if (!urls.length || new Set(urls).size !== urls.length || urls.some((url) => !/^https:\/\/s-file-[12]\.ykt\.cbern\.com\.cn\/zxx\/ndrs\/resources\/tch_material\/part_\d+\.json$/.test(url))) throw new Error('Invalid SmartEdu catalog part URL')
  return { moduleVersion: String(index.module_version), urls }
}

export function normalizeSmarteduRecord(raw: SourceRecord, context: SourceContext): CatalogCandidate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(context.checkedAt) || new Date(context.checkedAt).toISOString().slice(0, 10) !== context.checkedAt || !/^\d+$/.test(context.moduleVersion)) throw new Error('Invalid validation metadata')
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || typeof raw.title !== 'string' || !raw.title.trim() || raw.status !== 'ONLINE') throw new Error('Missing identity/title/online status')
  const detailUrl = smarteduDetailUrl(raw.id)
  if (!Array.isArray(raw.tag_list) || raw.tag_list.some((tag) => typeof tag?.tag_name !== 'string' || typeof tag.tag_dimension_id !== 'string')) throw new Error('Invalid tags')
  const tags = raw.tag_list
  const dimension = (id: string): string => {
    const values = [...new Set(tags.filter((tag) => tag.tag_dimension_id === id).map((tag) => tag.tag_name))]
    if (values.length !== 1 || !values[0]?.trim()) throw new Error(`Missing/ambiguous tag dimension: ${id}`)
    return values[0]
  }
  const stageLabel = dimension('zxxxd')
  const grade = grades[dimension('zxxnj')]
  const stage = stageLabel === '小学' ? 'primary' : stageLabel === '初中' ? 'junior' : null
  if (!stage || !grade || !grade.startsWith(`${stage}_`) || /五[·•]?四|特殊教育|盲校|聋校|培智/.test(raw.title + tags.map((tag) => tag.tag_name).join('|'))) throw new Error('Outside ordinary six-three stage/grade')
  const subject = subjects[dimension('zxxxk')]
  const volume = dimension('zxxcc')
  const term = volume === '上册' ? 'upper' : volume === '下册' ? 'lower' : null
  if (!subject || !term) throw new Error('Unsupported subject/volume')
  const edition = dimension('zxxbb')
  const publishers = [...new Set(raw.provider_list?.map((item) => item.name))]
  const publisher = publishers[0]
  if (publishers.length !== 1 || typeof publisher !== 'string' || !publisher.endsWith('出版社') || publisher.trim() !== publisher) throw new Error('Missing/ambiguous publisher')
  const expectedPublisher = /^(人教版|统编版|人教鄂教版)/.test(edition) ? '人民教育出版社'
    : /^外研社版/.test(edition) ? '外语教学与研究出版社'
      : /^教科版/.test(edition) ? '教育科学出版社' : null
  if (expectedPublisher && publisher !== expectedPublisher) throw new Error('Publisher/edition conflict')
  const curriculumClaims = [...raw.title.matchAll(/根据(\d{4})年版课程标准修订/g)].map((match) => match[1])
  if (curriculumClaims.some((year) => year !== '2022')) throw new Error('Unreviewed curriculum standard')
  const curriculum = curriculumClaims.length ? '2022' : 'unspecified'
  const yearTags = [...new Set(tags.map((tag) => tag.tag_name).filter((tag) => /^\d{4}年度$/.test(tag)))]
  if (yearTags.length > 1) throw new Error('Conflicting resource year tags')
  const book: TextbookRecord = {
    id: '', title: raw.title.trim(), stage, grade, term, subject, schoolSystem: TEXTBOOK_SCHOOL_SYSTEM,
    publisher, variant: { id: editionIdentity(publisher, edition), label: edition }, curriculum,
    source: { provider: 'smartedu', contentId: raw.id, detailUrl, validation: { ...context, method: 'catalog-metadata' } },
  }
  book.id = `${bookFamily(book)}:cs_${curriculum}`
  try {
  const coordinates = new Map<string, { assetId: string; timestamp: string }>()
  for (const url of Object.values(raw.custom_properties?.preview ?? {})) {
    if (typeof url !== 'string') throw new Error('Invalid preview metadata')
    const match = /^https:\/\/r[123]-ndr\.ykt\.cbern\.com\.cn\/edu_product\/esp\/assets\/([a-f0-9-]{36})\.t\/zh-CN\/(\d+)\/transcode\/image\/[1-9]\d*\.jpg$/.exec(url)
    if (!match) throw new Error('Unrecognized preview coordinate')
    smarteduDetailUrl(match[1]!) // Validate coordinate UUID separately; it need not equal record id.
    coordinates.set(`${match[1]}:${match[2]}`, { assetId: match[1]!, timestamp: match[2]! })
  }
  if (coordinates.size > 1) throw new Error('Conflicting preview coordinates')
  return { book, resourceYear: yearTags[0]?.slice(0, 4), preview: [...coordinates.values()][0] }
  } catch (error) {
    // Preview is diagnostic only. Bad coordinates cannot invalidate a valid official detail entry.
    return { book, resourceYear: yearTags[0]?.slice(0, 4), previewIssue: String(error) }
  }
}

export function ingestSmartedu(records: readonly SourceRecord[], context: SourceContext, decisions: Readonly<Record<string, ResourceDecision>> = {}) {
  const anomalies: CatalogAnomaly[] = []
  const byContentId = new Map<string, CatalogCandidate>()
  const rejected = new Set<string>()
  for (const raw of records) {
    const recordId = typeof raw?.id === 'string' ? raw.id : '(missing)'
    try {
      const candidate = normalizeSmarteduRecord(raw, context)
      if (candidate.previewIssue) anomalies.push({ code: 'preview_unusable', recordId, detail: candidate.previewIssue })
      const previous = byContentId.get(recordId)
      if (previous) {
        const equal = JSON.stringify(previous) === JSON.stringify(candidate)
        anomalies.push({ code: equal ? 'duplicate_content_id' : 'conflicting_content_id', recordId, detail: equal ? 'Identical normalized record collapsed' : 'All records for this id quarantined' })
        if (!equal) rejected.add(recordId)
      } else byContentId.set(recordId, candidate)
    } catch (error) {
      rejected.add(recordId)
      anomalies.push({ code: 'invalid_metadata', recordId, detail: String(error) })
    }
  }
  const candidates = [...byContentId].filter(([id]) => !rejected.has(id)).map(([, candidate]) => candidate).sort((a, b) => a.book.source.contentId.localeCompare(b.book.source.contentId))
  const families = new Map<string, CatalogCandidate[]>()
  const variantInputs = new Map<string, string>()
  for (const candidate of candidates) {
    const book = candidate.book
    const input = JSON.stringify([book.publisher, book.variant.label])
    if (variantInputs.has(book.variant.id) && variantInputs.get(book.variant.id) !== input) throw new Error('Edition identity collision')
    variantInputs.set(book.variant.id, input)
    const family = bookFamily(book)
    families.set(family, [...(families.get(family) ?? []), candidate])
  }
  const books: TextbookRecord[] = []
  for (const [family, group] of families) {
    const decision = decisions[family]
    if (group.length > 1 || decision) {
      const selected = group.find((candidate) => candidate.book.source.contentId === decision?.contentId)
      anomalies.push({ code: selected && decision?.reason.trim() ? 'reviewed_resource_selection' : 'unresolved_resource_selection', recordId: family, detail: JSON.stringify({ candidates: group.map((candidate) => ({ id: candidate.book.source.contentId, curriculum: candidate.book.curriculum, resourceYear: candidate.resourceYear })), decision }) })
      if (selected && decision?.reason.trim()) books.push(selected.book)
    } else books.push(group[0]!.book)
  }
  for (const family of Object.keys(decisions)) if (!families.has(family)) anomalies.push({ code: 'stale_decision', recordId: family, detail: 'Pinned family absent from input' })
  return { candidates, books: books.sort((a, b) => a.id.localeCompare(b.id)), anomalies }
}

// Launch slice only. Source catalog and Wuhan adoption remain independent.
export function isLaunchSource(raw: SourceRecord): boolean {
  const tags = raw?.tag_list?.map((tag) => tag.tag_name) ?? []
  return Object.keys(grades).some((grade) => tags.includes(grade))
    && (tags.includes('小学') || tags.includes('初中'))
    && !tags.some((tag) => /特殊教育|盲校|聋校|培智/.test(tag))
    && !/五[·•]?四|特殊教育|盲校|聋校|培智/.test(String(raw.title) + tags.join('|'))
    && tags.some((tag) => ['上册', '下册'].includes(tag))
    && tags.some((tag) => ['语文', '数学', '英语', '道德与法治', '科学', '历史', '地理', '生物学', '物理', '化学'].includes(tag))
    && tags.some((tag) => ['统编版', '人教版', '外研社版（主编：刘兆义）', '人教版（主编：吴欣）', '人教版（主编：苗兴伟）', '人教版（主编：刘道义）', '教科版', '人教鄂教版'].includes(tag))
}
