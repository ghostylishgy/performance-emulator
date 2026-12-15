import type { V3TestDefinition } from '../config/v3-types'
import { clearProgress } from './storage'

export function recoverCorruptProgress(definition: V3TestDefinition): void {
  clearProgress(definition.id)
  wx.showModal({
    title: '答题记录有点乱',
    content: '上次的草稿被工位玄学吞了，已经帮你清干净，重开一把不亏。',
    showCancel: false,
    confirmText: '重新开始',
    complete: () => wx.reLaunch({ url: '/pages/home/index' }),
  })
}

export function showProgressSaveWarning(): void {
  wx.showToast({ title: '手机空间有点紧，先放心往下答，不算白答', icon: 'none', duration: 2200 })
}
