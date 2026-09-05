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

Component({
  properties: {
    book: {
      type: Object,
      value: null,
      observer(this: any, book: { subject?: string } | null) {
        const subject = book?.subject ?? ''
        const monogram = subjectMonogramMap[subject] || (subject ? subject.slice(0, 1).toUpperCase() : '书')
        this.setData({ monogram })
      },
    },
  },
  data: {
    monogram: '书',
  },
  methods: {
    onCopy(this: any) {
      if (this.data.book?.id) {
        this.triggerEvent('copy', { bookId: this.data.book.id })
      }
    },
  },
})
