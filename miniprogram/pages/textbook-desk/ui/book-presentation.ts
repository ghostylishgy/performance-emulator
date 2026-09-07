import type { TextbookRecord, TextbookSubjectId } from '../types'

const subjectNames: Partial<Record<TextbookSubjectId, string>> = {
  chinese: '语文', mathematics: '数学', english: '英语', morality_law: '道德与法治', science: '科学',
  history: '历史', geography: '地理', biology: '生物学', physics: '物理', chemistry: '化学',
}
const monograms: Partial<Record<TextbookSubjectId, string>> = {
  chinese: '语', mathematics: '数', english: '英', morality_law: '道', science: '科',
  history: '史', geography: '地', biology: '生', physics: '物', chemistry: '化',
}
export const subjectName = (subject: TextbookSubjectId) => subjectNames[subject] ?? '课本'
export function bookPresentation(book: TextbookRecord) {
  const joinIn = book.variant.label === '外研社版（主编：刘兆义）'
  return {
    subjectName: subjectName(book.subject), monogram: monograms[book.subject] ?? '书',
    editionLabel: joinIn ? 'Join In · 刘兆义主编（三年级起点）' : book.variant.label,
    editionTag: joinIn ? 'Join In' : '',
    publisherLine: joinIn ? book.publisher : `${book.publisher} · ${book.variant.label}`,
    subMetaLine: joinIn ? '刘兆义主编 · 三年级起点' : '',
    shortcutLabel: `${subjectName(book.subject)} · ${joinIn ? 'Join In' : book.variant.label}`,
  }
}
