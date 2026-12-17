import { existsSync, readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  APPEAL_REASONS,
  BADGE_SKINS,
  QUIZ_PEEK_CHECKPOINTS,
  RANDOM_NICKNAMES,
  pickNextNickname,
  pickQuizPeekAlert,
  resolveAppealOutcome,
  sanitizeBadgeNickname,
} from '../../miniprogram/config/tests/performance-simulator/creative-extras'
import { createSinglePosterModel, drawPoster } from '../../miniprogram/platform/poster'
import { disposeSoundPool, isSoundMuted, playSound, setSoundMuted, toggleSoundMuted } from '../../miniprogram/platform/sound'
import { loadBadgePreferences, saveBadgePreferences } from '../../miniprogram/platform/storage'

afterEach(() => {
  disposeSoundPool()
  delete (globalThis as typeof globalThis & { wx?: unknown }).wx
  vi.restoreAllMocks()
})

function fakeContext() {
  return {
    scale: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(),
    lineTo: vi.fn(), quadraticCurveTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
    save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(),
    measureText: (text: string) => ({ width: [...text].length * 8 }),
    fillStyle: '', font: '', textBaseline: '',
  }
}

describe('performance 2026 creative upgrades (peek alerts, badge DIY, appeal hearing, comic poster)', () => {
  it('triggers deterministic peek alerts only at 5/10/15/20 checkpoints', () => {
    for (const cp of QUIZ_PEEK_CHECKPOINTS) {
      const alert = pickQuizPeekAlert(cp, { Q1: 'A', Q2: 'B' })
      expect(alert).not.toBeNull()
      expect(alert?.checkpoint).toBe(cp)
      expect(alert?.message.length).toBeGreaterThan(8)
    }
    expect(pickQuizPeekAlert(1, { Q1: 'A' })).toBeNull()
    expect(pickQuizPeekAlert(25, { Q25: 'D' })).toBeNull()
  })

  it('sanitizes badge nicknames, cycles random nicknames without immediate repeat, and exposes 3 skins', () => {
    expect(sanitizeBadgeNickname('  静安区\n在逃超级无敌大牛马  ')).toBe('静安区 在逃超级无敌')
    expect(RANDOM_NICKNAMES.length).toBeGreaterThanOrEqual(25)
    const first = pickNextNickname('', 0)
    const second = pickNextNickname(first, 0)
    expect(second).not.toBe(first)
    expect(BADGE_SKINS.map((skin) => skin.id)).toEqual(['holo', 'obsidian_gold', 'cyber_lime'])
  })

  it('resolves deterministic HR appeal hearing verdicts covering both rejection and easter egg', () => {
    expect(APPEAL_REASONS).toHaveLength(4)
    const verdicts = new Set<string>()
    for (let i = 0; i < 40; i += 1) {
      const reason = APPEAL_REASONS[i % APPEAL_REASONS.length]!
      const verdict = resolveAppealOutcome(reason.id, `A${i}X9Z`, '3.5')
      verdicts.add(verdict.status)
      expect(verdict.stampText.length).toBeGreaterThan(4)
      expect(verdict.reply.length).toBeGreaterThan(15)
    }
    expect(verdicts.has('rejected')).toBe(true)
    expect(verdicts.has('easter_egg')).toBe(true)
  })

  it('renders comic-embedded single posters across all 3 skins with nickname and appeal stamp inside canvas bounds', () => {
    for (const skin of ['holo', 'obsidian_gold', 'cyber_lime'] as const) {
      const context = fakeContext()
      const canvas = { width: 0, height: 0, getContext: () => context }
      const model = createSinglePosterModel({
        personaName: '工位防火墙',
        personaCopy: '想顺手甩锅？没拍板人没邮件谁都不好使。',
        outcome: '3.5',
        deathCauseLabel: '文明边界过强',
        evidence: [{ id: 'e1', source: 'synthesis', questionIds: [], answerKeys: [], text: '每次口头需求都能三秒转成书面确认。', category: 'expression_org' }],
        comicImageUrl: '/pages/result/assets/share/06_desk_firewall_comic.jpg',
        nickname: '静安区在逃牛马',
        skin,
        appealStamp: '复议驳回 · 维持原判',
      })
      drawPoster(canvas, model, 2, {
        mascot: { width: 384, height: 384 },
        comic: { width: 520, height: 364 },
        qrCode: { width: 280, height: 280 },
      })
      const drawnLabels = context.fillText.mock.calls.map((call) => String(call[0]))
      expect(drawnLabels).toContain('持牌花名 · 静安区在逃牛马')
      expect(drawnLabels.some((label) => label.includes('复议驳回'))).toBe(true)
      expect(context.drawImage).toHaveBeenCalledTimes(3)
      for (const call of context.fillText.mock.calls) {
        expect(Number(call[2])).toBeGreaterThanOrEqual(0)
        expect(Number(call[2])).toBeLessThan(590)
      }
    }
  })

  it('ships three compact local WAV sound effects and respects mute state without network calls', () => {
    let totalBytes = 0
    for (const file of ['click.wav', 'beep.wav', 'stamp.wav']) {
      const path = `miniprogram/assets/sfx/${file}`
      expect(existsSync(path), path).toBe(true)
      const buf = readFileSync(path)
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF')
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WAVE')
      totalBytes += buf.byteLength
    }
    expect(totalBytes).toBeLessThan(25 * 1024)

    const created: Array<{
      src: string
      obeyMuteSwitch?: boolean
      play: ReturnType<typeof vi.fn>
      stop: ReturnType<typeof vi.fn>
      seek: ReturnType<typeof vi.fn>
      destroy: ReturnType<typeof vi.fn>
      triggerError?: () => void
    }> = []
    const createOptions: unknown[] = []
    const store = new Map<string, unknown>()
    ;(globalThis as typeof globalThis & { wx: unknown }).wx = {
      getStorageSync: (k: string) => store.get(k),
      setStorageSync: (k: string, v: unknown) => store.set(k, v),
      createInnerAudioContext: (opt?: unknown) => {
        createOptions.push(opt)
        let onErr: (() => void) | undefined
        const ctx = {
          src: '',
          obeyMuteSwitch: false,
          play: vi.fn(),
          stop: vi.fn(),
          seek: vi.fn(),
          destroy: vi.fn(),
          onError: (cb: () => void) => { onErr = cb },
          triggerError: () => onErr?.(),
        }
        created.push(ctx)
        return ctx
      },
    }
    setSoundMuted(false)
    expect(isSoundMuted()).toBe(false)
    playSound('beep')
    playSound('beep')
    expect(created).toHaveLength(1)
    expect(createOptions[0]).toEqual({ useWebAudioImplement: true })
    expect(created[0]?.src).toBe('/assets/sfx/beep.wav')
    expect(created[0]?.obeyMuteSwitch).toBe(true)
    expect(created[0]?.play).toHaveBeenCalledTimes(2)
    expect(created[0]?.stop).not.toHaveBeenCalled()
    expect(created[0]?.seek).toHaveBeenCalledWith(0)

    // WebAudio 报错后自动清理句柄并降级为无参原生 InnerAudioContext 无感重建
    created[0]?.triggerError?.()
    expect(created[0]?.destroy).toHaveBeenCalledTimes(1)
    playSound('beep')
    expect(created).toHaveLength(2)
    expect(createOptions[1]).toBeUndefined()

    expect(toggleSoundMuted()).toBe(true)
    playSound('stamp')
    expect(created).toHaveLength(2)
  })

  it('persists badge nickname and skin preferences locally with emoji-safe truncation and empty-nickname preservation', () => {
    const store = new Map<string, unknown>()
    ;(globalThis as typeof globalThis & { wx: unknown }).wx = {
      getStorageSync: (k: string) => store.get(k),
      setStorageSync: (k: string, v: unknown) => store.set(k, v),
    }
    expect(loadBadgePreferences()).toEqual({ nickname: '', skin: 'holo', customized: false })
    expect(saveBadgePreferences({ nickname: '🔥静安区在逃牛马超长测试名', skin: 'obsidian_gold' })).toBe(true)
    expect(loadBadgePreferences()).toEqual({ nickname: '🔥静安区在逃牛马超长', skin: 'obsidian_gold', customized: true })
    // 主动清空花名后保留 customized: true 标记，不会在冷启动时复活随机花名
    expect(saveBadgePreferences({ nickname: '', skin: 'cyber_lime', customized: true })).toBe(true)
    expect(loadBadgePreferences()).toEqual({ nickname: '', skin: 'cyber_lime', customized: true })
    store.set('assessment-lab:badge-prefs', '{broken json')
    expect(loadBadgePreferences()).toEqual({ nickname: '', skin: 'holo', customized: false })
  })
})
