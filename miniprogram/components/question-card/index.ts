Component({
  properties: {
    question: { type: Object, value: {} },
    questionNumber: { type: Number, value: 1 },
    total: { type: Number, value: 25 },
    selected: { type: String, value: '' },
    disabled: { type: Boolean, value: false },
  },
  methods: {
    choose(this: any, event: any) { this.triggerEvent('choose', event.detail) },
  },
})
