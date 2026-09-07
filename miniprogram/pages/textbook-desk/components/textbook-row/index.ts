Component({
  properties: { book: { type: Object, value: null } },
  methods: {
    onCopy(this: any) {
      if (this.data.book?.id) this.triggerEvent('copy', { bookId: this.data.book.id })
    },
    onFavorite(this: any) {
      if (this.data.book?.canFavorite) this.triggerEvent('favorite', { bookId: this.data.book.id })
    },
  },
})
