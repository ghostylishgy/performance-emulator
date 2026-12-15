const MUTE_STORAGE_KEY = 'assessment_lab_sfx_muted_v1'

export type SoundEffectId = 'click' | 'beep' | 'stamp'

const SFX_PATHS: Record<SoundEffectId, string> = {
  click: '/assets/sfx/click.wav',
  beep: '/assets/sfx/beep.wav',
  stamp: '/assets/sfx/stamp.wav',
}

interface InnerAudioLike {
  src: string
  volume?: number
  obeyMuteSwitch?: boolean
  play: () => void
  stop?: () => void
  seek?: (position: number) => void
  destroy?: () => void
  onError?: (cb: (err?: unknown) => void) => void
}

let cachedMuted: boolean | null = null
const pool: Partial<Record<SoundEffectId, InnerAudioLike>> = {}

export function isSoundMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted
  try {
    cachedMuted = Boolean(typeof wx !== 'undefined' && wx.getStorageSync?.(MUTE_STORAGE_KEY))
  } catch {
    cachedMuted = false
  }
  return cachedMuted
}

export function setSoundMuted(muted: boolean): boolean {
  cachedMuted = Boolean(muted)
  try {
    if (typeof wx !== 'undefined') wx.setStorageSync?.(MUTE_STORAGE_KEY, cachedMuted)
  } catch { /* 忽略本地存储写入失败 */ }
  return cachedMuted
}

export function toggleSoundMuted(): boolean {
  return setSoundMuted(!isSoundMuted())
}

function resetAudioSlot(effect: SoundEffectId): void {
  const existing = pool[effect]
  if (existing) {
    try { existing.destroy?.() } catch { /* 忽略销毁异常 */ }
    delete pool[effect]
  }
}

/** 播放极轻量本地工业音效（默认遵守手机物理静音开关，零网络、零报错、兼容 Android 连点与中断重建） */
export function playSound(effect: SoundEffectId): void {
  if (isSoundMuted()) return
  if (typeof wx === 'undefined' || typeof wx.createInnerAudioContext !== 'function') return
  try {
    let audio = pool[effect]
    if (!audio) {
      audio = wx.createInnerAudioContext() as InnerAudioLike
      audio.obeyMuteSwitch = true
      audio.volume = effect === 'click' ? 0.52 : 0.72
      audio.src = SFX_PATHS[effect]
      // 被来电/后台打断或解码出错时自动清理句柄，下次触发无感重建
      audio.onError?.(() => resetAudioSlot(effect))
      pool[effect] = audio
    } else {
      // 仅 seek(0) 避免 Android 同 tick 内 stop()+play() 吞音
      audio.seek?.(0)
    }
    audio.play()
  } catch {
    resetAudioSlot(effect)
  }
}

export function disposeSoundPool(): void {
  for (const key of Object.keys(pool) as SoundEffectId[]) {
    resetAudioSlot(key)
  }
}
