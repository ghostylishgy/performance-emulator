import type { TextbookRecord, TextbookSubjectId, TextbookTargetId } from './types'
import { getTextbookTarget } from './targets'
import { textbookCatalog } from './catalog.generated'
export { textbookCatalog } from './catalog.generated'

export interface TextbookSubjectGroup {
  subject: TextbookSubjectId
  books: readonly TextbookRecord[]
}

export function getBooksForTarget(targetId: TextbookTargetId): readonly TextbookRecord[] {
  const target = getTextbookTarget(targetId)
  return textbookCatalog.filter((book) => book.grade === target.grade && book.term === target.term)
}

export function groupBooksBySubject(books: readonly TextbookRecord[]): readonly TextbookSubjectGroup[] {
  const groups = new Map<TextbookSubjectId, TextbookRecord[]>()
  for (const book of books) {
    const group = groups.get(book.subject) ?? []
    group.push(book)
    groups.set(book.subject, group)
  }
  return [...groups].map(([subject, groupedBooks]) => ({ subject, books: groupedBooks }))
}
