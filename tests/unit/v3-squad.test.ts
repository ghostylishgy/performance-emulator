import { afterEach, describe, expect, it, vi } from 'vitest'
import { performanceSimulator as definition } from '../../miniprogram/config/tests/performance-simulator'
import { createProgress, serializeProgress } from '../../miniprogram/domain/session'
import { encodePairCode } from '../../miniprogram/domain/v3-pairing'
import {
  buildReadonlySquadRoster,
  buildSquadRoster,
  combineSquadEntries,
  evaluateSquad,
  extractIncomingPeerCodes,
  extractSquadCodeFromText,
  mergeSquadPeerEntries,
  parseSquadCodes,
  parseSquadTags,
  serializeSquadCodes,
} from '../../miniprogram/domain/v3-squad'
import { drawSquadPoster } from '../../miniprogram/pages/result/squad-poster'
import { allA } from '../fixtures'

function fakeContext() {
  return {
    scale: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(),
    lineTo: vi.fn(), quadraticCurveTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
    save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn(),
    measureText: (text: string) => ({ width: [...text].length * 8 }),
    fillStyle: '', font: '', textBaseline: '',
  }
}

const makeCode = (persona: any, performanceScore: any = '3.5') =>
  encodePairCode({ algorithmVersion: 3, persona, performanceScore, deathCause: 'quota_tight' })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('2026 2x2 squad workbench (zero-backend snowball & poster)', () => {
  it('parses valid squad codes allowing duplicate result codes for twin colleagues, caps at 4 and extracts from chat text', () => {
    const c1 = makeCode('result_captioner', '3.75')
    const c2 = makeCode('invisible_contributor', '3.5-')
    const c3 = makeCode('desk_firewall', '3.5')
    const c4 = makeCode('org_weather_station', '3.5')
    const c5 = makeCode('stable_worker', '3.5')
    // 允许两位测试结果完全相同的同事（同 5 位码）同时占不同工位，仅限上限 4 人
    expect(parseSquadCodes(`${c1}, ${c2}, ${c1}, INVALID, ${c3}, ${c4}, ${c5}`)).toEqual([c1, c2, c1, c3])
    expect(serializeSquadCodes([c1, c2, c1])).toBe(`${c1},${c2},${c1}`)
    expect(extractIncomingPeerCodes([c1, c2, c1], c1)).toEqual([c2, c1])
    expect(extractSquadCodeFromText(`兄弟们快来组队！我的对口径码是 ${c3}，测完直接占坑`)).toBe(c3)
    expect(extractSquadCodeFromText('这里没有任何合法码')).toBeNull()

    const twinRoster = buildSquadRoster(definition, c1, [c1], '🔥双胞胎🔥')
    expect(twinRoster).toHaveLength(2)
    expect(twinRoster[0]?.isSelf).toBe(true)
    expect(twinRoster[1]?.isSelf).toBe(false)
    expect(twinRoster[0]?.roleTitle).not.toBe(twinRoster[1]?.roleTitle)
  })

  it('assigns distinct role titles even when multiple colleagues share the same persona', () => {
    const c1 = makeCode('desk_firewall', '3.5')
    const c2 = makeCode('desk_firewall', '3.5+')
    const c3 = makeCode('desk_firewall', '3.75')
    const roster = buildSquadRoster(definition, c1, [c2, c3], '防锅小王')
    expect(roster).toHaveLength(3)
    expect(roster[0]?.isSelf).toBe(true)
    expect(roster[0]?.displayName).toBe('我 · 防锅小王')
    const roles = new Set(roster.map((m) => m.roleTitle))
    expect(roles.size).toBe(3)
  })

  it('supports elastic 2-to-4 diagnosis and upgrades to full-squad titles at 4 members', () => {
    const c1 = makeCode('result_captioner', '3.75')
    const c2 = makeCode('invisible_contributor', '3.5-')
    const c3 = makeCode('desk_firewall', '3.5')
    const c4 = makeCode('org_weather_station', '3.5')

    expect(evaluateSquad(buildSquadRoster(definition, c1, []))).toBeNull()

    const duo = evaluateSquad(buildSquadRoster(definition, c1, [c2]))
    expect(duo?.isFull).toBe(false)
    expect(duo?.title).toBe('前厂画饼后厂硬扛搭子')

    const full = evaluateSquad(buildSquadRoster(definition, c1, [c2, c3, c4]))
    expect(full?.isFull).toBe(true)
    expect(full?.title).toBe('三张嘴吹牛一人累死联合体')
    expect(full?.survivalDays).toMatch(/天$/)
    expect(full?.hypeRatio).toMatch(/%$/)
    expect(full?.aiBudgetSave).toMatch(/%$/)

    const dodgeFull = evaluateSquad(buildSquadRoster(
      definition,
      makeCode('desk_firewall', '3.5'),
      [makeCode('org_weather_station', '3.5'), makeCode('desk_firewall', '3.5+'), makeCode('org_weather_station', '3.75')],
    ))
    expect(dodgeFull?.title).toBe('全员防锅零人干活有限公司')
  })

  it('renders 2x2 squad poster cleanly for both partial (2/4) and full (4/4) teams within canvas bounds', () => {
    const c1 = makeCode('result_captioner', '3.75')
    const c2 = makeCode('invisible_contributor', '3.5-')
    const c3 = makeCode('desk_firewall', '3.5')
    const c4 = makeCode('org_weather_station', '3.5')

    for (const peers of [[c2], [c2, c3, c4]]) {
      const members = buildSquadRoster(definition, c1, peers, '汇报狂魔')
      const diagnosis = evaluateSquad(members)
      const context = fakeContext()
      const canvas = { width: 0, height: 0, getContext: () => context }
      const size = drawSquadPoster(canvas, { members, diagnosis }, 2, {
        comics: members.map(() => ({ width: 520, height: 364 })),
        qrCode: { width: 280, height: 280 },
      })
      expect(size).toEqual({ width: 375, height: 660 })
      expect(context.drawImage).toHaveBeenCalledTimes(members.length + 1)
      const drawnTexts = context.fillText.mock.calls.map((call) => String(call[0]))
      expect(drawnTexts.some((text) => text.includes('封神'))).toBe(false)
      for (const call of context.fillText.mock.calls) {
        expect(Number(call[2])).toBeGreaterThanOrEqual(0)
        expect(Number(call[2])).toBeLessThan(650)
      }
    }
  })

  it('routes completed users directly to squad workbench and new users to home with pending squad codes', async () => {
    const c1 = makeCode('single_point_failure', '3.5+')
    const c2 = makeCode('reality_patcher', '3.5')

    // Case 1: new user (no completed progress) -> goes to home carrying squad
    vi.resetModules()
    let entryPage: any
    const reLaunch = vi.fn()
    vi.stubGlobal('wx', { reLaunch, getStorageSync: vi.fn(() => ''), setStorageSync: vi.fn() })
    vi.stubGlobal('Page', (page: unknown) => { entryPage = page })
    await import('../../miniprogram/pages/product-entry/index')
    entryPage.onLoad({ product_id: 'performance', source: 'share', squad: `${c1},${c2}` })
    expect(reLaunch).toHaveBeenCalledExactlyOnceWith({
      url: `/pages/home/index?squad=${encodeURIComponent(`${c1},${c2}`)}&product_id=performance&source=share`,
    })

    // Case 2: already completed user -> lands straight into /pages/result/squad
    vi.resetModules()
    const reLaunch2 = vi.fn()
    const completedPayload = serializeProgress({
      ...createProgress(definition),
      stage: 'complete',
      currentQuestionIndex: definition.questions.length - 1,
      answers: allA,
    })
    vi.stubGlobal('wx', { reLaunch: reLaunch2, getStorageSync: vi.fn(() => completedPayload), setStorageSync: vi.fn() })
    vi.stubGlobal('Page', (page: unknown) => { entryPage = page })
    await import('../../miniprogram/pages/product-entry/index')
    entryPage.onLoad({ product_id: 'performance', source: 'share', squad: `${c1},${c2}` })
    expect(reLaunch2).toHaveBeenCalledExactlyOnceWith({
      url: `/pages/result/squad?squad=${encodeURIComponent(`${c1},${c2}`)}&product_id=performance&source=share`,
    })
  })

  it('renders readonly squad roster in WeChat Moments single-page mode (scene 1154) without calling reLaunch', async () => {
    const c1 = makeCode('result_captioner', '3.75')
    const c2 = makeCode('invisible_contributor', '3.5-')
    const c3 = makeCode('desk_firewall', '3.5')

    expect(buildReadonlySquadRoster(definition, [c1, c2, c3]).every((m) => !m.isSelf)).toBe(true)
    const threeDiagnosis = evaluateSquad(buildReadonlySquadRoster(definition, [c1, c2, c3]))
    expect(threeDiagnosis?.title).not.toContain('二人')
    expect(threeDiagnosis?.statusBadge).not.toMatch(/解锁|封神/)

    vi.resetModules()
    let squadPage: any
    const reLaunch = vi.fn()
    vi.stubGlobal('wx', {
      reLaunch,
      getLaunchOptionsSync: () => ({ scene: 1154 }),
      getStorageSync: () => '',
      setStorageSync: vi.fn(),
    })
    vi.stubGlobal('Page', (page: any) => {
      squadPage = { ...page, data: { ...page.data }, setData(patch: Record<string, unknown>) { Object.assign(this.data, patch) } }
    })
    await import('../../miniprogram/pages/result/squad')
    squadPage.onLoad({ product_id: 'performance', source: 'share', squad: `${c1},${c2}` })
    expect(reLaunch).not.toHaveBeenCalled()
    expect(squadPage.data.ready).toBe(true)
    expect(squadPage.data.isSinglePageMode).toBe(true)
    expect(squadPage.data.members).toHaveLength(2)
  })

  it('persists squad members locally across reloads and allows twin-code colleague manual joins', async () => {
    const c1 = makeCode('single_point_failure', '3.5+')
    const c2 = makeCode('reality_patcher', '3.5')
    const store = new Map<string, unknown>()
    const completedPayload = serializeProgress({
      ...createProgress(definition),
      stage: 'complete',
      currentQuestionIndex: definition.questions.length - 1,
      answers: allA,
    })
    store.set(`assessment-lab:progress:${definition.id}`, completedPayload)

    const loadSquadPage = async () => {
      vi.resetModules()
      let squadPage: any
      vi.stubGlobal('wx', {
        reLaunch: vi.fn(),
        getLaunchOptionsSync: () => ({ scene: 1001 }),
        getStorageSync: (k: string) => store.get(k) ?? '',
        setStorageSync: (k: string, v: unknown) => store.set(k, v),
        removeStorageSync: (k: string) => store.delete(k),
      })
      vi.stubGlobal('Page', (page: any) => {
        squadPage = { ...page, data: { ...page.data }, setData(patch: Record<string, unknown>) { Object.assign(this.data, patch) } }
      })
      await import('../../miniprogram/pages/result/squad')
      return squadPage
    }

    const page1 = await loadSquadPage()
    page1.onLoad({ product_id: 'performance', squad: `${c1},${c2}` })
    expect(page1.data.members).toHaveLength(3)
    const ownCode = page1.data.members[0].code
    // 允许再手动加入一位和自己结果完全相同的同事（同码入伙）
    page1.addCodeString(ownCode)
    expect(page1.data.members).toHaveLength(4)

    // 离开后重新进入无参数 squad 页，名单必须从本机持久化恢复
    const page2 = await loadSquadPage()
    page2.onLoad({ product_id: 'performance' })
    expect(page2.data.members).toHaveLength(4)
  })

  it('prevents boomerang self-duplication (P0-A), persisted re-entry duplication (P1-A), supports twin-code single link (P1-B), and flags overflow (P2-E)', () => {
    const codeA = makeCode('result_captioner', '3.75')
    const codeB = makeCode('invisible_contributor', '3.5-')
    const codeC = makeCode('desk_firewall', '3.5')
    const codeD = makeCode('org_weather_station', '3.5')
    const codeE = makeCode('reality_patcher', '3.5')

    // P0-A（新版带短标）：A 打开 B 发回的 [B, A]，不分裂成 3 人
    const boomerangNew = mergeSquadPeerEntries(
      codeA,
      'AAAA',
      combineSquadEntries([codeB, codeA], ['BBBB', 'AAAA']),
      [],
    )
    expect(boomerangNew.peers).toEqual([{ code: codeB, tag: 'BBBB' }])

    // P0-A（旧版无短标）：A 打开老链接 [B, A]，依然精准剔除 A 不分裂
    const boomerangLegacy = mergeSquadPeerEntries(
      codeA,
      'AAAA',
      combineSquadEntries([codeB, codeA]),
      [],
    )
    expect(boomerangLegacy.peers).toEqual([{ code: codeB }])

    // P1-A（带短标 + 无短标）：已有本机名单 [B, C]，重复点群卡片绝不重复入座
    const reclickTagged = mergeSquadPeerEntries(
      codeA,
      'AAAA',
      combineSquadEntries([codeB, codeA], ['BBBB', 'AAAA']),
      combineSquadEntries([codeB, codeC], ['BBBB', 'CCCC']),
    )
    expect(reclickTagged.peers.map((p) => p.code)).toEqual([codeB, codeC])

    const reclickLegacy = mergeSquadPeerEntries(
      codeA,
      'AAAA',
      combineSquadEntries([codeB, codeC]),
      combineSquadEntries([codeB, codeC]),
    )
    expect(reclickLegacy.peers.map((p) => p.code)).toEqual([codeB, codeC])

    // P1-B：结果完全相同的同事 B 点 A 的单人链接 [A, sqt=AAAA] -> B 成功加入 A；A 自己点自己 -> 过滤掉
    const twinJoinsA = mergeSquadPeerEntries(
      codeA,
      'BBBB',
      combineSquadEntries([codeA], ['AAAA']),
      [],
    )
    expect(twinJoinsA.peers).toEqual([{ code: codeA, tag: 'AAAA' }])

    const selfClicksOwn = mergeSquadPeerEntries(
      codeA,
      'AAAA',
      combineSquadEntries([codeA], ['AAAA']),
      [],
    )
    expect(selfClicksOwn.peers).toEqual([])

    // P2-E：2 个新同事 + 2 个本机旧同事 = 4 > 3，必须截断为 3 位并标记 truncated=true
    const overflow = mergeSquadPeerEntries(
      codeA,
      'AAAA',
      combineSquadEntries([codeD, codeE], ['DDDD', 'EEEE']),
      combineSquadEntries([codeB, codeC], ['BBBB', 'CCCC']),
    )
    expect(overflow.peers.map((p) => p.code)).toEqual([codeD, codeE, codeB])
    expect(overflow.truncated).toBe(true)

    // 工具函数边界：parseSquadTags 清洗非法字符
    expect(parseSquadTags('aa-1, , X9Y2, !')).toEqual(['AA1', '', 'X9Y2', ''])

    // 终审 P1 往返验证：A 贴码拉 B（无短标）-> A 发群 [A(AAAA), B(无标)] -> B 点开只看到自己+A -> B 再转发 [B(BBBB), A(AAAA)] -> A 点开后升级 B 短标且仍只有 2 人
    const bOpensPastedLink = mergeSquadPeerEntries(
      codeB,
      'BBBB',
      combineSquadEntries([codeA, codeB], ['AAAA', '']),
      [],
    )
    expect(bOpensPastedLink.peers).toEqual([{ code: codeA, tag: 'AAAA' }])

    const aOpensReturnFromB = mergeSquadPeerEntries(
      codeA,
      'AAAA',
      combineSquadEntries([codeB, codeA], ['BBBB', 'AAAA']),
      [{ code: codeB }],
    )
    expect(aOpensReturnFromB.peers).toEqual([{ code: codeB, tag: 'BBBB' }])

    // 隐蔽交叉边界：C 本机已认识带真短标的 B(BBBB)，点开 A 贴码发出含无标 B 的链接 [A(AAAA), B(无标), C(CCCC)]
    // 必须原地补全 B 的短标为 BBBB，绝不把无标 B 和有标 B 拼成两个人！
    const cOpensMixedPastedLink = mergeSquadPeerEntries(
      codeC,
      'CCCC',
      combineSquadEntries([codeA, codeB, codeC], ['AAAA', '', 'CCCC']),
      [{ code: codeB, tag: 'BBBB' }],
    )
    expect(cOpensMixedPastedLink.peers).toEqual([
      { code: codeA, tag: 'AAAA' },
      { code: codeB, tag: 'BBBB' },
    ])
  })
})
