import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ingestSmartedu, isLaunchSource, parseVersionIndex, sha256, SMARTEDU_VERSION_URL, type SourceRecord, type ResourceDecision } from './textbook-catalog-source'
import { wuhanProfile, resolveWuhanSelection } from '../miniprogram/pages/textbook-desk/wuhan-profile'
import { TEXTBOOK_TARGET_IDS } from '../miniprogram/pages/textbook-desk/types'
import { getTextbookTarget } from '../miniprogram/pages/textbook-desk/targets'

const snapshotPath = 'scripts/data/smartedu-launch-snapshot.json'
const decisionsPath = 'scripts/data/smartedu-resource-decisions.json'
const outputPath = 'miniprogram/pages/textbook-desk/catalog.generated.ts'
const reportPath = 'reports/textbook-catalog-build.json'
interface Snapshot {
  checkedAt: string
  index: unknown
  parts: Array<{ url: string; sha256: string; recordCount: number; records: SourceRecord[] }>
}
function project(raw: SourceRecord): SourceRecord {
  // Preserve every preview coordinate for conflict detection, but no page images.
  // Repeated coordinates become one representative URL in the audited snapshot.
  const urls = Object.values(raw.custom_properties?.preview ?? {})
  const unique = [...new Map(urls.map((url) => [typeof url === 'string' ? url.replace(/\/image\/\d+\.jpg$/, '/image/1.jpg').replace(/\/r[123]-ndr/, '/r1-ndr') : JSON.stringify(url), url])).values()]
  return { id: raw.id, title: raw.title, status: raw.status, tag_list: raw.tag_list, provider_list: raw.provider_list?.map(({ name }) => ({ name })), custom_properties: { preview: Object.fromEntries(unique.map((url, i) => [`coordinate${i}`, url])) } }
}
async function publicJson(url: string): Promise<string> {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60_000) })
  if (!response.ok) throw new Error(`Catalog request failed: ${response.status} ${url}`)
  return response.text()
}
export async function refreshSnapshot(localDirectory?: string): Promise<void> {
  const index = JSON.parse(localDirectory ? readFileSync(`${localDirectory}/data_version.json`, 'utf8') : await publicJson(SMARTEDU_VERSION_URL)) as unknown
  const parsed = parseVersionIndex(index)
  const snapshot: Snapshot = { checkedAt: new Date().toISOString().slice(0, 10), index, parts: [] }
  const fullRecords: SourceRecord[] = []
  for (const url of parsed.urls) {
    const text = localDirectory ? readFileSync(`${localDirectory}/${basename(url)}`, 'utf8') : await publicJson(url)
    const rows = JSON.parse(text) as SourceRecord[]
    if (!Array.isArray(rows) || !rows.length) throw new Error(`Invalid/empty part: ${url}`)
    fullRecords.push(...rows)
    snapshot.parts.push({ url, sha256: sha256(text), recordCount: rows.length, records: rows.filter(isLaunchSource).map(project) })
  }
  const audit = ingestSmartedu(fullRecords, { checkedAt: snapshot.checkedAt, moduleVersion: parsed.moduleVersion })
  mkdirSync('artifacts/smartedu', { recursive: true })
  writeFileSync('artifacts/smartedu/canonical-audit.json', JSON.stringify(audit, null, 2) + '\n')
  mkdirSync('scripts/data', { recursive: true })
  writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2) + '\n')
}
export function buildCatalog(check = false): void {
  const snapshotText = readFileSync(snapshotPath, 'utf8')
  const snapshot = JSON.parse(snapshotText) as Snapshot
  const index = parseVersionIndex(snapshot.index)
  if (snapshot.parts.length !== index.urls.length || snapshot.parts.some((part, i) => part.url !== index.urls[i] || !/^[a-f0-9]{64}$/.test(part.sha256) || part.recordCount < part.records.length)) throw new Error('Incomplete snapshot provenance')
  const decisions = JSON.parse(readFileSync(decisionsPath, 'utf8')) as Record<string, ResourceDecision>
  const result = ingestSmartedu(snapshot.parts.flatMap((part) => part.records), { checkedAt: snapshot.checkedAt, moduleVersion: index.moduleVersion }, decisions)
  const coverage = TEXTBOOK_TARGET_IDS.flatMap((targetId) => {
    const target = getTextbookTarget(targetId)
    const subjects = [...new Set(wuhanProfile
      .filter((rule) => rule.grades.includes(target.grade) && (!rule.term || rule.term === target.term))
      .flatMap((rule) => rule.subjects))]
    return subjects.map((subject) => {
      const books = result.books.filter((book) => book.grade === target.grade && book.term === target.term && book.subject === subject)
      const selection = resolveWuhanSelection(target.grade, subject, books, null, snapshot.checkedAt)
      return { target: targetId, subject, state: selection.state, bookId: selection.book?.id ?? null }
    })
  })
  const report = JSON.stringify({ moduleVersion: index.moduleVersion, checkedAt: snapshot.checkedAt, snapshotSha256: sha256(snapshotText), sourceRecordCount: snapshot.parts.reduce((sum, part) => sum + part.recordCount, 0), launchInputCount: snapshot.parts.reduce((sum, part) => sum + part.records.length, 0), canonicalCount: result.candidates.length, runtimeCount: result.books.length, anomalies: result.anomalies, coverage, previewDiagnostics: result.candidates.map((candidate) => ({ contentId: candidate.book.source.contentId, coordinate: candidate.preview ?? null, status: 'metadata-only; production reader disabled' })) }, null, 2) + '\n'
  const blocking = result.anomalies.some((item) => !['duplicate_content_id', 'reviewed_resource_selection', 'preview_unusable'].includes(item.code)) || coverage.some((item) => !['suggested', 'pending'].includes(item.state))
  if (blocking) {
    mkdirSync('artifacts/smartedu', { recursive: true })
    writeFileSync('artifacts/smartedu/blocked-build.json', report)
    throw new Error('Catalog needs review; see artifacts/smartedu/blocked-build.json. Runtime was not changed.')
  }
  const output = "// Generated by npm run build:textbook. Do not edit.\nimport type { TextbookRecord } from './types'\n\nexport const textbookCatalog: readonly TextbookRecord[] = [\n" + result.books.map((book) => `  ${JSON.stringify(book)},`).join('\n') + '\n]\n'
  for (const [path, content] of [[outputPath, output], [reportPath, report]] as const) {
    if (check) { if (readFileSync(path, 'utf8') !== content) throw new Error(`Generated file is stale: ${path}`) }
    else writeFileSync(path, content)
  }
  console.log(`SmartEdu ${index.moduleVersion}: ${result.books.length} runtime books, ${result.anomalies.length} reviewed anomalies; ${check ? 'reproducible' : 'generated'}`)
}
async function main() {
  const local = process.argv.find((arg) => arg.startsWith('--from='))?.slice(7)
  if (process.argv.includes('--refresh') || local) await refreshSnapshot(local)
  buildCatalog(process.argv.includes('--check'))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((error: unknown) => { console.error(String(error)); process.exitCode = 1 })
