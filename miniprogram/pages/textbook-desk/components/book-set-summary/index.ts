export {}

Component({
  properties: {
    bookSet: {
      type: Object,
      value: null,
      observer(this: any, val: any) {
        this.updateVariantStatus(val)
      },
    },
    emphasis: { type: String, value: 'secondary' },
  },
  data: {
    isVariantExpanded: false,
    hasVariantOptions: false,
  },
  methods: {
    onFavorite(this: any, event: any) {
      this.triggerEvent('favorite', event.detail)
    },
    expandVariants(this: any) {
      this.setData({ isVariantExpanded: true })
    },
    updateVariantStatus(this: any, bookSet: any) {
      const groups = bookSet?.subjectGroups || []
      const hasVariantOptions = groups.some(
        (g: any) => g.canSelectVariant && (g.books?.length > 1 || !g.selectedBookId)
      )
      this.setData({ hasVariantOptions })
    },
    toggleVariantExpand(this: any) {
      this.setData({ isVariantExpanded: !this.data.isVariantExpanded })
    },
    onSelectVariant(this: any, event: any) {
      this.triggerEvent('selectvariant', {
        target: this.data.bookSet.target.id,
        subject: event.currentTarget.dataset.subject,
        variantId: event.currentTarget.dataset.variantId,
      })
    },
    onCopy(this: any, event: any) {
      this.triggerEvent('copy', { ...event.detail, target: this.data.bookSet.target.id })
    },
    onShare(this: any) {
      this.triggerEvent('selectshare', { target: this.data.bookSet.target.id })
    },
  },
})
