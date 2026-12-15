import type { Outcome, PersonaId, V3TestDefinition } from '../config/v3-types'
import { decodePairCode, normalizePairCode } from './v3-pairing'
import { getPerformanceShareAsset } from '../platform/performance-share-assets'

export const MAX_SQUAD_MEMBERS = 4

export interface SquadMember {
  code: string
  persona: PersonaId
  personaName: string
  score: Outcome
  roleTitle: string
  displayName: string
  comicImageUrl: string
  isSelf: boolean
}

export interface SquadDiagnosis {
  memberCount: number
  isFull: boolean
  title: string
  statusBadge: string
  survivalDays: string
  hypeRatio: string
  aiBudgetSave: string
  roast: string
}

interface PersonaSquadProfile {
  primaryRole: string
  altRoles: readonly string[]
  work: number
  hype: number
  dodge: number
}

const SQUAD_PROFILES: Record<PersonaId, PersonaSquadProfile> = {
  single_point_failure: {
    primaryRole: '半夜救火背锅侠',
    altRoles: ['核心故障保姆', '全司救急主机', '不可替代冤种'],
    work: 95,
    hype: 15,
    dodge: 10,
  },
  invisible_contributor: {
    primaryRole: '唯一干活真冤种',
    altRoles: ['功劳公摊股东', '幕后代码矿工', '隐身核心交付'],
    work: 98,
    hype: 6,
    dodge: 8,
  },
  result_captioner: {
    primaryRole: '画饼首席官',
    altRoles: ['汇报炼金大师', '战略吹牛总监', '大盘叙事总编'],
    work: 26,
    hype: 98,
    dodge: 45,
  },
  wild_middleware: {
    primaryRole: '私聊救命接线员',
    altRoles: ['野生人工总线', '跨部门胶水长', '民间调度主任'],
    work: 74,
    hype: 36,
    dodge: 30,
  },
  reality_patcher: {
    primaryRole: '胶带糊系统总师',
    altRoles: ['临时方案转正官', '野路子架构师', '线上升维补丁手'],
    work: 86,
    hype: 28,
    dodge: 24,
  },
  desk_firewall: {
    primaryRole: '专业甩锅法务长',
    altRoles: ['审批流看门神', '边界合规总管', '口头需求拦截炮'],
    work: 40,
    hype: 30,
    dodge: 96,
  },
  org_weather_station: {
    primaryRole: '提桶跑路战略官',
    altRoles: ['茶水间情报局长', '风向预警大师', '老板微表情专家'],
    work: 36,
    hype: 56,
    dodge: 92,
  },
  stable_worker: {
    primaryRole: '9 块 9 永动机',
    altRoles: ['情绪稳定耗材', '出厂默认牛马', '全勤冰美式电池'],
    work: 78,
    hype: 18,
    dodge: 35,
  },
}

const DEFAULT_PEER_LABELS = ['班主 · 我', '二号冤种', '三号搭子', '四号外援'] as const

/** 解析逗号/空格分隔的 5 位对口径码列表（允许结果相同的两位同事同码入座，严格校验并限 4 人） */
export function parseSquadCodes(raw: string | undefined | null, maxCount = MAX_SQUAD_MEMBERS): string[] {
  if (!raw) return []
  const tokens = String(raw)
    .split(/[\s,，;；|/]+/)
    .map((item) => normalizePairCode(item))
    .filter((item) => item.length === 5)
  const valid: string[] = []
  for (const code of tokens) {
    if (valid.length >= maxCount) break
    const decoded = decodePairCode(code)
    if (decoded.ok) valid.push(code)
  }
  return valid
}

export interface SquadEntry {
  code: string
  tag?: string
}

export interface SquadMergeResult {
  peers: SquadEntry[]
  truncated: boolean
}

const TAG_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

/** 生成 4 位本机匿名防撞短标（纯随机数，不涉及设备/用户隐私，用于区分自点与同码同事） */
export function generateLocalSquadTag(): string {
  let out = ''
  for (let i = 0; i < 4; i += 1) {
    out += TAG_ALPHABET[Math.floor(Math.random() * TAG_ALPHABET.length)] ?? 'A'
  }
  return out
}

/** 校验并清洗单个匿名短标（仅允许 2~8 位大写字母/数字） */
export function normalizeSquadTag(raw: string | undefined | null): string {
  const cleaned = String(raw ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8)
  return cleaned.length >= 2 ? cleaned : ''
}

/** 解析逗号分隔的短标列表（保留空位以与 codes 按索引对齐） */
export function parseSquadTags(raw: string | undefined | null, maxCount = MAX_SQUAD_MEMBERS): string[] {
  if (!raw) return []
  return String(raw).split(/[,，]/).slice(0, maxCount).map((item) => normalizeSquadTag(item))
}

/** 将合法 5 位码列表与可选短标列表配对为结构化条目 */
export function combineSquadEntries(codes: readonly string[], tags: readonly string[] = []): SquadEntry[] {
  return codes.map((code, index) => {
    const tag = normalizeSquadTag(tags[index])
    return tag ? { code, tag } : { code }
  })
}

/**
 * 合并来自链接的成员与本机已存名单：
 * 1. 带短标时精准剔除 tag === ownTag 的自己（彻底解决回流分裂 P0-A 与同码同事单人链接 P1-B）；
 * 2. 无短标老链接时从任意位置剔除至多一次 ownCode（兜底老链接回流）；
 * 3. 与本机已存名单按 tag 去重 + 无标多重集并集，绝不重复入座（彻底解决 P1-A）；
 * 4. 任何原因超过 3 位同事时返回 truncated=true 供页面提示（解决 P2-E）。
 */
export function mergeSquadPeerEntries(
  ownCode: string,
  ownTag: string,
  incomingEntries: readonly SquadEntry[],
  persistedEntries: readonly SquadEntry[],
): SquadMergeResult {
  const normalizedOwnCode = normalizePairCode(ownCode)
  const normalizedOwnTag = normalizeSquadTag(ownTag)

  const cleanList = (entries: readonly SquadEntry[]): SquadEntry[] => {
    const out: SquadEntry[] = []
    for (const item of entries) {
      const code = normalizePairCode(item?.code ?? '')
      if (code.length !== 5 || !decodePairCode(code).ok) continue
      const tag = normalizeSquadTag(item?.tag)
      out.push(tag ? { code, tag } : { code })
    }
    return out
  }

  const incoming = cleanList(incomingEntries)
  const persisted = cleanList(persistedEntries)

  // Step 1: 从 incoming 中过滤“自己”
  // 优先按本机匿名短标精准剔除；若未命中本机短标，再剔除至多一条“无短标且等于本机码”的条目（兼容手动贴码加人 & 旧版无短标链接）
  const matchedOwnTag = Boolean(normalizedOwnTag) && incoming.some((item) => item.tag === normalizedOwnTag)
  let filteredIncoming: SquadEntry[]
  if (matchedOwnTag) {
    filteredIncoming = incoming.filter((item) => item.tag !== normalizedOwnTag)
  } else {
    filteredIncoming = [...incoming]
    const untaggedSelfIdx = filteredIncoming.findIndex((item) => !item.tag && item.code === normalizedOwnCode)
    if (untaggedSelfIdx !== -1) filteredIncoming.splice(untaggedSelfIdx, 1)
  }

  // Step 2: 合并 filteredIncoming（新链接优先）与 persisted（本机保留），杜绝重复入座
  const merged: SquadEntry[] = []
  const seenTags = new Set<string>()
  const mergedCodeCounts = new Map<string, number>()

  const pushEntry = (entry: SquadEntry) => {
    if (entry.tag) seenTags.add(entry.tag)
    mergedCodeCounts.set(entry.code, (mergedCodeCounts.get(entry.code) ?? 0) + 1)
    merged.push(entry)
  }

  for (const entry of filteredIncoming) {
    if (entry.tag && seenTags.has(entry.tag)) continue
    pushEntry(entry)
  }

  // 多重集并集追踪：区分新链接中无短标条目，既避免无标重复，又允许本机真短标原地补全无标条目
  const persistedSeenByCode = new Map<string, number>()
  const initialIncomingCodeCounts = new Map(mergedCodeCounts)
  const incomingUntaggedIndices = new Map<string, number[]>()
  merged.forEach((item, idx) => {
    if (!item.tag) {
      const bucket = incomingUntaggedIndices.get(item.code) ?? []
      bucket.push(idx)
      incomingUntaggedIndices.set(item.code, bucket)
    }
  })

  for (const entry of persisted) {
    if (entry.tag && entry.tag === normalizedOwnTag) continue
    if (entry.tag && seenTags.has(entry.tag)) {
      persistedSeenByCode.set(entry.code, (persistedSeenByCode.get(entry.code) ?? 0) + 1)
      continue
    }
    // 若新链接里含有一个贴码产生的无标同码条目，而本机已有带真短标的该成员，则原地补全其短标而不重复占座
    if (entry.tag) {
      const untaggedBucket = incomingUntaggedIndices.get(entry.code)
      if (untaggedBucket && untaggedBucket.length > 0) {
        const upgradeIdx = untaggedBucket.shift()!
        merged[upgradeIdx] = { code: entry.code, tag: entry.tag }
        seenTags.add(entry.tag)
        persistedSeenByCode.set(entry.code, (persistedSeenByCode.get(entry.code) ?? 0) + 1)
        continue
      }
    }
    const nextOrdinal = (persistedSeenByCode.get(entry.code) ?? 0) + 1
    persistedSeenByCode.set(entry.code, nextOrdinal)
    // 若本机该条无短标（如曾经手动贴码），用多重集并集避免与新链接里的同码成员拼成两人
    if (!entry.tag && nextOrdinal <= (initialIncomingCodeCounts.get(entry.code) ?? 0)) {
      continue
    }
    pushEntry(entry)
  }

  const maxPeers = MAX_SQUAD_MEMBERS - 1
  return {
    peers: merged.slice(0, maxPeers),
    truncated: merged.length > maxPeers,
  }
}

/** 合并来自链接的同事码（兼容无短标调用方：从任意位置剔除至多一次自身码） */
export function extractIncomingPeerCodes(rawCodes: readonly string[], ownCode: string): string[] {
  const normalizedOwn = normalizePairCode(ownCode)
  const list = parseSquadCodes(rawCodes.join(','), MAX_SQUAD_MEMBERS)
  const selfIdx = list.indexOf(normalizedOwn)
  if (selfIdx !== -1) list.splice(selfIdx, 1)
  return list
}

export function serializeSquadCodes(codes: readonly string[]): string {
  return parseSquadCodes(codes.join(',')).join(',')
}

/** 从任意粘贴文本（例如微信群聊整段消息）中提取合法 5 位匿名码 */
export function extractSquadCodeFromText(raw: string): string | null {
  const upper = String(raw ?? '').toUpperCase()
  const matches = upper.match(/[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}/g) ?? []
  for (const candidate of matches) {
    if (decodePairCode(candidate).ok) return candidate
  }
  return null
}

const READONLY_SEAT_LABELS = ['一号班主', '二号冤种', '三号搭子', '四号外援'] as const

function buildMembersFromOrderedCodes(
  definition: V3TestDefinition,
  orderedCodes: readonly string[],
  options: { markFirstAsSelf: boolean; ownNickname?: string },
): SquadMember[] {
  const usedRoles = new Set<string>()
  const nameOf = (personaId: PersonaId): string =>
    definition.personas.find((item) => item.id === personaId)?.name
      ?? definition.personas.find((item) => item.id === definition.fallbackPersonaId)?.name
      ?? '稳定牛马型'

  const cleanNick = [...String(options.ownNickname ?? '').trim()].slice(0, 10).join('')
  const members: SquadMember[] = []
  for (const [index, code] of orderedCodes.entries()) {
    const decoded = decodePairCode(code)
    if (!decoded.ok) continue
    const persona = decoded.result.persona
    const profile = SQUAD_PROFILES[persona] ?? SQUAD_PROFILES.stable_worker
    const roleCandidates = [profile.primaryRole, ...profile.altRoles]
    const pickedRole = roleCandidates.find((role) => !usedRoles.has(role)) ?? `${profile.primaryRole} #${index + 1}`
    usedRoles.add(pickedRole)

    const isSelf = options.markFirstAsSelf && index === 0
    const displayName = isSelf
      ? (cleanNick ? `我 · ${cleanNick}` : DEFAULT_PEER_LABELS[0])
      : options.markFirstAsSelf
        ? (DEFAULT_PEER_LABELS[index] ?? `同事 #${index + 1}`)
        : (READONLY_SEAT_LABELS[index] ?? `成员 #${index + 1}`)

    members.push({
      code,
      persona,
      personaName: nameOf(persona),
      score: decoded.result.performanceScore,
      roleTitle: pickedRole,
      displayName,
      comicImageUrl: getPerformanceShareAsset(persona, 'comic'),
      isSelf,
    })
  }
  return members
}

/** 构造 1~4 人草台班子花名册，支持同码同事占不同工位并确保岗位封号不撞车 */
export function buildSquadRoster(
  definition: V3TestDefinition,
  ownCode: string,
  peerCodes: readonly string[],
  ownNickname = '',
): SquadMember[] {
  const normalizedOwn = normalizePairCode(ownCode)
  const orderedCodes = parseSquadCodes([normalizedOwn, ...peerCodes].join(','), MAX_SQUAD_MEMBERS)
  return buildMembersFromOrderedCodes(definition, orderedCodes, { markFirstAsSelf: true, ownNickname })
}

/** 构造朋友圈单页模式只读草台班子花名册（不依赖本机测试进度） */
export function buildReadonlySquadRoster(
  definition: V3TestDefinition,
  codes: readonly string[],
): SquadMember[] {
  const orderedCodes = parseSquadCodes(codes.join(','), MAX_SQUAD_MEMBERS)
  return buildMembersFromOrderedCodes(definition, orderedCodes, { markFirstAsSelf: false })
}

/** 2~4 人弹性成团实时诊断引擎（100% 确定性算法，零随机） */
export function evaluateSquad(members: readonly SquadMember[]): SquadDiagnosis | null {
  const count = members.length
  if (count < 2) return null

  const profiles = members.map((member) => SQUAD_PROFILES[member.persona] ?? SQUAD_PROFILES.stable_worker)
  const avgWork = Math.round(profiles.reduce((sum, item) => sum + item.work, 0) / count)
  const avgHype = Math.round(profiles.reduce((sum, item) => sum + item.hype, 0) / count)
  const avgDodge = Math.round(profiles.reduce((sum, item) => sum + item.dodge, 0) / count)
  const ids = members.map((member) => member.persona)
  const isFull = count >= MAX_SQUAD_MEMBERS

  let days = Math.max(7, Math.round(avgWork * 2.5 - avgDodge * 1.15))
  let hypePct = Math.round(180 + avgHype * 11.2)
  let aiSaveNum = Math.min(99.6, Math.max(18.5, 98 - avgWork * 0.55 + avgHype * 0.28))

  let title = isFull ? '极限凑合运转专班' : '临时草台雏形小队'
  let roast = '看着像临时拉的微信群，居然靠几个狠人勉强维持了表面体面，老板目前还没看出破绽。'

  const hasCaptioner = ids.includes('result_captioner')
  const hasHardCarry = ids.includes('invisible_contributor') || ids.includes('single_point_failure')
  const hasPatcher = ids.includes('reality_patcher')
  const hasMiddleware = ids.includes('wild_middleware')

  if (avgDodge >= 72) {
    title = isFull ? '全员防锅零人干活有限公司' : count === 3 ? '高危甩锅互踢三人行' : '高危甩锅互踢雏形组'
    days = Math.max(3, Math.round(18 - avgDodge * 0.14))
    hypePct = Math.max(420, hypePct)
    aiSaveNum = 99.2
    roast = '需求掉进你们群里三秒就会被踢回发起人，项目存活全靠玄学，但全员工位极度安全。'
  } else if (hasCaptioner && hasHardCarry) {
    title = isFull ? '三张嘴吹牛一人累死联合体' : count === 3 ? '前厂画饼后厂硬扛铁三角' : '前厂画饼后厂硬扛搭子'
    days = Math.round(180 + avgWork * 1.6)
    hypePct = Math.max(980, hypePct + 320)
    roast = '一人半夜救火扛大盘，其余人在台上把漏水纸箱吹成纳斯达克火箭——老板看完当场鼓掌！'
  } else if (avgWork >= 82 && avgHype <= 28) {
    title = isFull ? '全员冤种硬扛大盘突击队' : '高性价比牛马攻坚队'
    days = 365
    aiSaveNum = 12.4
    roast = '财务看完你们组的投入产出比当场落泪，大模型读完你们的烂摊子连夜申请停服拒接。'
  } else if (avgHype >= 62) {
    title = isFull ? '明天就黄摊但汇报已上市集团' : '战略画饼先行试验组'
    days = 14
    hypePct = Math.max(1280, hypePct + 240)
    aiSaveNum = 96.8
    roast = '代码和落地一行没跑通，战略规划已经写到 2030 年了，建议立刻打包去给全司讲大课。'
  } else if (hasPatcher && hasMiddleware) {
    title = isFull ? '赛博胶带与私聊续命局' : count === 3 ? '野生流程邪修三人组' : '野生流程邪修二人组'
    days = 240
    aiSaveNum = 21.6
    roast = '没有一份正式文档，全靠强力胶带和微信私聊让整个业务线丝滑跑了三年，离了你们公司立瘫。'
  } else if (ids.every((id) => id === 'stable_worker')) {
    title = isFull ? '9 块 9 包邮满编永动机' : count === 3 ? '量产三连干电池小队' : '量产双拼干电池搭子'
    days = 365
    aiSaveNum = 38.5
    roast = '你们合体就像一排 9 块 9 包邮的 5 号碱性干电池：不起眼、不喊累，但公司停电全靠你们死撑。'
  }

  return {
    memberCount: count,
    isFull,
    title,
    statusBadge: isFull ? '✦ 4 人满编完整版' : `${count}/4 雏形版 · 4 人生成完整架构图`,
    survivalDays: `${days} 天`,
    hypeRatio: `${hypePct}%`,
    aiBudgetSave: `${aiSaveNum.toFixed(1)}%`,
    roast,
  }
}
