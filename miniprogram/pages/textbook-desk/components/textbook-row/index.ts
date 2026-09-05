const subjectMonogramMap: Record<string, string> = {
  chinese: '语',
  mathematics: '数',
  english: '英',
  morality_law: '道',
  science: '科',
  history: '史',
  geography: '地',
  biology: '生',
  physics: '物',
  chemistry: '化',
}

const subjectNameMap: Record<string, string> = {
  chinese: '语文',
  mathematics: '数学',
  english: '英语',
  morality_law: '道德与法治',
  science: '科学',
  history: '历史',
  geography: '地理',
  biology: '生物学',
  physics: '物理',
  chemistry: '化学',
}

Component({
  properties: {
    book: {
      type: Object,
      value: null,
      observer(this: any, book: { subject?: string; editionLabel?: string; publisherLabel?: string } | null) {
        this.updateDerivedFields(book)
      },
    },
  },
  data: {
    monogram: '书',
    subjectName: '',
    editionTag: '',
    publisherLine: '',
    subMetaLine: '',
  },
  methods: {
    updateDerivedFields(this: any, book: any) {
      if (!book) return
      const subject = book.subject ?? ''
      const monogram = subjectMonogramMap[subject] || (subject ? subject.slice(0, 1).toUpperCase() : '书')
      const subjectName = subjectNameMap[subject] || subject || '课本'

      let editionTag = ''
      let publisherLine = book.publisherLabel || ''
      let subMetaLine = ''

      if (subject === 'english' && book.editionLabel?.includes('Join In')) {
        editionTag = 'Join In'
        publisherLine = book.publisherLabel || '外语教学与研究出版社'
        subMetaLine = '刘兆义主编 · 三年级起点'
      } else {
        if (book.editionLabel) {
          publisherLine = publisherLine ? `${publisherLine} · ${book.editionLabel}` : book.editionLabel
        }
      }

      this.setData({
        monogram,
        subjectName,
        editionTag,
        publisherLine,
        subMetaLine,
      })
    },
    onCopy(this: any) {
      if (this.data.book?.id) {
        this.triggerEvent('copy', { bookId: this.data.book.id })
      }
    },
  },
})
