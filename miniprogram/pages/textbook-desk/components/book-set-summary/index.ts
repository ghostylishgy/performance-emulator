Component({
  properties: {
    bookSet: { type: Object, value: null },
    emphasis: { type: String, value: 'secondary' },
  },
  methods: {
    onSelectVariant(this: any, event: any) {
      this.triggerEvent('selectvariant', { target: this.data.bookSet.target.id, subject: event.currentTarget.dataset.subject, variantId: event.currentTarget.dataset.variantId })
    },
    onCopy(this: any, event: any) {
      this.triggerEvent('copy', { ...event.detail, target: this.data.bookSet.target.id })
    },
    onShare(this: any) {
      this.triggerEvent('selectshare', { target: this.data.bookSet.target.id })
    },
  },
})
