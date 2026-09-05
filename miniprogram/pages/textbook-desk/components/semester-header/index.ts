Component({
  properties: {
    title: { type: String, value: '' },
    seasonalLabel: { type: String, value: '' },
    subtitle: { type: String, value: '' },
    currentGradeLabel: { type: String, value: '' },
    canChangeGrade: { type: Boolean, value: false },
  },
  methods: {
    onChangeGrade(this: any) {
      this.triggerEvent('changegrade')
    },
  },
})
