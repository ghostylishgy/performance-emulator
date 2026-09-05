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
      observer(this: any, book: { subject?: string; editionLabel?: string; title?: string } | null) {
        this.updateDerivedFields(book, this.data.termTitle)
      },
    },
    termTitle: {
      type: String,
      value: '',
      observer(this: any, val: string) {
        this.updateDerivedFields(this.data.book, val)
      },
    },
  },
  data: {
    monogram: '书',
    subjectName: '',
    termLabel: '',
  },
  methods: {
    updateDerivedFields(this: any, book: any, termTitle: string) {
      if (!book) return
      const subject = book.subject ?? ''
      const monogram = subjectMonogramMap[subject] || (subject ? subject.slice(0, 1).toUpperCase() : '书')
      let subjectName = subjectNameMap[subject] || subject || '课本'
      if (subject === 'english' && book.editionLabel?.includes('Join In')) {
        subjectName = '英语 Join In'
      }

      let termLabel = termTitle || ''
      if (!termLabel && typeof book.title === 'string') {
        const match = book.title.match(/(?:一|二|三|四|五|六|七|八|九)年级(?:上|下)册/)
        if (match) termLabel = match[0]
      }

      this.setData({ monogram, subjectName, termLabel })
    },
    onCopy(this: any) {
      if (this.data.book?.id) {
        this.triggerEvent('copy', { bookId: this.data.book.id })
      }
    },
  },
})
