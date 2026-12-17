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
  onEnded?: (cb: () => void) => void
  onError?: (cb: (err?: unknown) => void) => void
}

interface PoolEntry {
  audio: InnerAudioLike
  ended: boolean
  webAudio: boolean
}

let cachedMuted: boolean | null = null
let preferWebAudio = true
const pool: Partial<Record<SoundEffectId, PoolEntry>> = {}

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
    try { existing.audio.destroy?.() } catch { /* 忽略销毁异常 */ }
    delete pool[effect]
  }
}

function createAudioContext(useWebAudio: boolean): InnerAudioLike {
  if (useWebAudio) {
    try {
      return (wx.createInnerAudioContext as (opt?: { useWebAudioImplement?: boolean }) => InnerAudioLike)({
        useWebAudioImplement: true,
      })
    } catch {
      preferWebAudio = false
    }
  }
  return wx.createInnerAudioContext() as InnerAudioLike
}

/**
 * 播放极轻量本地工业音效：
 * - 优先启用微信官方 useWebAudioImplement 低延迟短音效引擎，彻底解决 Android 答题无声/连点吞音
 * - 兼容老基础库与异常机型：若 WebAudio 报错自动降级为原生 InnerAudioContext 无感重建
 * - 默认遵守手机物理静音开关（obeyMuteSwitch = true），零网络、零报错
 */
export function playSound(effect: SoundEffectId): void {
  if (isSoundMuted()) return
  if (typeof wx === 'undefined' || typeof wx.createInnerAudioContext !== 'function') return
  try {
    let entry = pool[effect]
    if (!entry) {
      const useWebAudio = preferWebAudio
      const audio = createAudioContext(useWebAudio)
      audio.obeyMuteSwitch = true
      audio.volume = effect === 'click' ? 0.85 : 0.9
      audio.src = SFX_PATHS[effect]
      const createdEntry: PoolEntry = { audio, ended: false, webAudio: useWebAudio }
      audio.onEnded?.(() => {
        if (pool[effect] === createdEntry) createdEntry.ended = true
      })
      audio.onError?.(() => {
        if (useWebAudio) preferWebAudio = false
        resetAudioSlot(effect)
      })
      pool[effect] = createdEntry
      entry = createdEntry
    } else if (entry.webAudio || !entry.ended) {
      // WebAudio 或播放中途重触发时 seek(0)；原生 MediaPlayer 已播完状态直接 play() 防止 Android 吞音
      entry.audio.seek?.(0)
    }
    entry.ended = false
    entry.audio.play()
  } catch {
    resetAudioSlot(effect)
  }
}

/** 静默预热短音频句柄（只建上下文挂载本地路径不发声，解决部分安卓机型首题第一次点击解码慢吞音） */
export function preloadSounds(effects: readonly SoundEffectId[] = ['click', 'beep', 'stamp']): void {
  if (isSoundMuted()) return
  if (typeof wx === 'undefined' || typeof wx.createInnerAudioContext !== 'function') return
  for (const effect of effects) {
    if (pool[effect]) continue
    try {
      const useWebAudio = preferWebAudio
      const audio = createAudioContext(useWebAudio)
      audio.obeyMuteSwitch = true
      audio.volume = effect === 'click' ? 0.85 : 0.9
      audio.src = SFX_PATHS[effect]
      const createdEntry: PoolEntry = { audio, ended: true, webAudio: useWebAudio }
      audio.onEnded?.(() => {
        if (pool[effect] === createdEntry) createdEntry.ended = true
      })
      audio.onError?.(() => {
        if (useWebAudio) preferWebAudio = false
        resetAudioSlot(effect)
      })
      pool[effect] = createdEntry
    } catch {
      resetAudioSlot(effect)
    }
  }
}

export function disposeSoundPool(): void {
  for (const key of Object.keys(pool) as SoundEffectId[]) {
    resetAudioSlot(key)
  }
  preferWebAudio = true
}
