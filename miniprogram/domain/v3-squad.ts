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

/** 合并来自链接的同事码：仅过滤“链接首位正是班主自己”的自点情况，允许其他同码同事入座 */
export function extractIncomingPeerCodes(rawCodes: readonly string[], ownCode: string): string[] {
  const normalizedOwn = normalizePairCode(ownCode)
  const list = parseSquadCodes(rawCodes.join(','), MAX_SQUAD_MEMBERS)
  if (list.length > 0 && list[0] === normalizedOwn) {
    return list.slice(1)
  }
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
