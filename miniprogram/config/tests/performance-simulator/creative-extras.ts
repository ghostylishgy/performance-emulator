export interface QuizPeekAlert {
  checkpoint: number
  sender: string
  badge: string
  message: string
  tone: 'cyan' | 'magenta' | 'gold'
}

export type BadgeSkinId = 'holo' | 'obsidian_gold' | 'cyber_lime'

export interface BadgeSkinOption {
  id: BadgeSkinId
  label: string
  tag: string
  previewColor: string
}

export type AppealReasonId = 'overtime' | 'ppt' | 'emotion' | 'unfair'

export interface AppealReason {
  id: AppealReasonId
  label: string
  userLine: string
  rejectReply: string
  easterEggReply: string
}

export interface AppealVerdict {
  status: 'rejected' | 'easter_egg'
  stampText: string
  stampSub: string
  reply: string
  reasonId: AppealReasonId
}

/** 答题中途触发节点：每答完 5 题滑出一条“组织偷窥通知”防流失 */
export const QUIZ_PEEK_CHECKPOINTS = [5, 10, 15, 20] as const

const PEEK_POOL: Record<number, readonly [QuizPeekAlert, QuizPeekAlert, QuizPeekAlert]> = {
  5: [
    {
      checkpoint: 5,
      sender: '绩效观察员',
      badge: '暗中记录',
      message: '这人前 5 题答得一脸纯爱打工人相，年底给 3.5 应该不会掀桌。',
      tone: 'cyan',
    },
    {
      checkpoint: 5,
      sender: '邻座同事',
      badge: '摸鱼雷达',
      message: '刚从隔壁偷瞄一眼，这哥们/姐们选得全是老油条神操作。',
      tone: 'magenta',
    },
    {
      checkpoint: 5,
      sender: '直属老板',
      badge: '正在输入',
      message: '很好，很有大局观，明年的脏活累活先默默放他篮子里。',
      tone: 'gold',
    },
  ],
  10: [
    {
      checkpoint: 10,
      sender: '邻座同事',
      badge: '甩锅警报',
      message: '完了，刚才那个线上黑锅好像顺着他工位丝滑飘走了。',
      tone: 'magenta',
    },
    {
      checkpoint: 10,
      sender: '人事伙伴',
      badge: '人才盘点',
      message: '小本本记好了：这人抗压拉满，性价比暂列部门前三。',
      tone: 'cyan',
    },
    {
      checkpoint: 10,
      sender: '跨部门对接',
      badge: '群聊偷窥',
      message: '别催了别催了，全公司现在就指望他私聊救命呢。',
      tone: 'gold',
    },
  ],
  15: [
    {
      checkpoint: 15,
      sender: '部门总监',
      badge: '汇报盯梢',
      message: '很好，明年述职汇报的抓手和颗粒度已经看到雏形了。',
      tone: 'gold',
    },
    {
      checkpoint: 15,
      sender: '绩效评委',
      badge: '校准中',
      message: '已答过半，正在核对他的功劳到底该算个人还是算团队。',
      tone: 'cyan',
    },
    {
      checkpoint: 15,
      sender: '匿名大群',
      badge: '吃瓜现场',
      message: '这答法一看就是被周报和对齐会毒打过的资深打工人。',
      tone: 'magenta',
    },
  ],
  20: [
    {
      checkpoint: 20,
      sender: '裁员办雷达',
      badge: '终审预警',
      message: '只剩最后 5 题，正在把你的回答喂给大模型测算替代折旧率……',
      tone: 'magenta',
    },
    {
      checkpoint: 20,
      sender: '绩效委员会',
      badge: '名额锁定',
      message: '前方高能：优秀名额所剩无几，你的工牌正在激光刻字中。',
      tone: 'cyan',
    },
    {
      checkpoint: 20,
      sender: '直属老板',
      badge: '提前画饼',
      message: '最后 5 题挺住！今年先打基础，明年给你画一张更大的饼。',
      tone: 'gold',
    },
  ],
}

export function pickQuizPeekAlert(
  answeredCount: number,
  answers: Record<string, string>,
): QuizPeekAlert | null {
  const candidates = PEEK_POOL[answeredCount]
  if (!candidates) return null
  let hash = answeredCount * 17
  for (const [qId, optId] of Object.entries(answers)) {
    for (const ch of `${qId}:${optId}`) hash = (hash * 31 + ch.charCodeAt(0)) % 9973
  }
  return candidates[hash % candidates.length] ?? candidates[0]
}

/** 30 个 2026 职场发疯花名池（零登录一键随机摇号） */
export const RANDOM_NICKNAMES: readonly string[] = [
  '静安区在逃牛马',
  '一级退堂鼓手',
  '工位防空洞长',
  '会议静音专家',
  '锅来我挡大师',
  '带薪喝水冠军',
  '凌晨改稿侠',
  '对齐受害者',
  '周一请假候补',
  '群聊收到机器',
  '精神股东预备役',
  '冰美式永动机',
  '闭环修补工',
  '年终画饼试吃员',
  '摸鱼雷达站长',
  '需求拦截炮台',
  '周报文学家',
  '临时方案守护神',
  '早八怨气集合体',
  '下班准点闪电侠',
  '文档失踪人口',
  '高情商已读不回',
  '情绪稳定标本',
  '算力折旧幸存者',
  '工牌续命专家',
  '甩锅物理学家',
  '无痛加班幻影',
  '热搜摸鱼特派员',
  '茶水间情报局长',
  '年终玄学体验官',
]

export function sanitizeBadgeNickname(raw: string): string {
  return [...String(raw ?? '').replace(/[\r\n\t]+/g, ' ').trim()].slice(0, 10).join('')
}

export function pickNextNickname(current: string, stepIndex: number): string {
  const normalized = sanitizeBadgeNickname(current)
  const start = Math.abs(stepIndex) % RANDOM_NICKNAMES.length
  const candidate = RANDOM_NICKNAMES[start]!
  if (candidate !== normalized) return candidate
  return RANDOM_NICKNAMES[(start + 1) % RANDOM_NICKNAMES.length]!
}

/** 3 套免费限定工牌皮肤（结果页 + 保存海报实时同步） */
export const BADGE_SKINS: readonly BadgeSkinOption[] = [
  { id: 'holo', label: '潮玩暖白', tag: '默认限定', previewColor: '#FFF4D1' },
  { id: 'obsidian_gold', label: '黑金裁员版', tag: '高管配色', previewColor: '#F0CA6A' },
  { id: 'cyber_lime', label: '废土摸鱼绿', tag: '暗夜机能', previewColor: '#A3FF12' },
]

/** HRBP 30 秒绩效复议听证会：4 大扎心申诉理由与高情商画饼驳回话术 */
export const APPEAL_REASONS: readonly AppealReason[] = [
  {
    id: 'overtime',
    label: '我今年通宵救了 5 次线上火！',
    userLine: '不服！今年线上每次炸锅都是我半夜爬起来救火，凭啥只给这个分？',
    rejectReply:
      '同学，你救火的背影组织都看在眼里。但今年我们更看重「体系化防火能力」而不是个人英雄主义，这次打分正是为了给你留出更大的成长抓手，希望你能拉齐一下格局。',
    easterEggReply:
      '经委员会紧急合议，你的救火战绩确实感人——现破格提拔你为「公司年度精神股东」，享有一切荣誉解释权，涨薪幅度 0 元，继续加油！',
  },
  {
    id: 'ppt',
    label: '部门年终汇报全是我熬夜调的！',
    userLine: '抗议！老板台上讲的那套年度汇报，从封面到动画全是我熬三个大夜磨出来的！',
    rejectReply:
      '非常认可你的交付质感！不过老板在台上讲得好，说明这是团队共同沉淀的平台红利。把光环让给团队，恰恰体现了你的成熟度，明年继续保持这个颗粒度。',
    easterEggReply:
      '复议居然通过了！老板决定授予你「年度御用排版大师」电子锦旗一面，并承诺明年所有重要汇报继续优先交给你历练（预算暂无新增）。',
  },
  {
    id: 'emotion',
    label: '我在大群每天都给老板发玫瑰和收到！',
    userLine: '我有意见！每次大群发通知我都 3 秒内回收到加玫瑰，情绪价值直接拉满啊！',
    rejectReply:
      '你的积极响应大家有目共睹，但绩效校准需要穿透表象看底层业务闭环。情绪价值属于基本盘，不能替代核心产出，建议复盘一下如何把「收到」转化为业务增量。',
    easterEggReply:
      '评委被你的忠诚度震惊了！特批「大群氛围组终身荣誉组长」头衔，免去你明年两次团建才艺表演，绩效等级维持原判但精神加冕！',
  },
  {
    id: 'unfair',
    label: '凭啥摸鱼的拿高分我拿这个？',
    userLine: '太离谱了！隔壁工位天天带薪喝咖啡拿高绩效，我干到秃头凭啥就这结果？',
    rejectReply:
      '同学请冷静，绩效是背靠背综合校准的结果，不要只看局部动作要看全局站位。别人能拿高分说明人家「向上管理与结果显性化」做得更闭环，建议你多向优秀同事对齐。',
    easterEggReply:
      '系统检测到你的怨气值已击穿防火墙！为防你掀桌子，委员会紧急加封你为「2026 免锅金牌体验官」（有效期 3 分钟，涨薪 0 元）。',
  },
]

export function resolveAppealOutcome(
  reasonId: AppealReasonId,
  pairCode: string,
  outcome: string,
): AppealVerdict {
  const reason = APPEAL_REASONS.find((item) => item.id === reasonId) ?? APPEAL_REASONS[0]!
  let hash = 0
  for (const ch of `${pairCode}|${reasonId}|${outcome}`) {
    hash = (hash * 37 + ch.charCodeAt(0)) % 1000
  }
  // 约 15% 确定性触发“精神股东 / 涨薪 0 元”爆笑彩蛋，其余 85% 走经典高情商驳回
  const isEasterEgg = hash % 7 === 0
  if (isEasterEgg) {
    return {
      status: 'easter_egg',
      stampText: '复议成功 · 精神股东',
      stampSub: '涨薪 0 元 · 荣誉拉满',
      reply: reason.easterEggReply,
      reasonId: reason.id,
    }
  }
  return {
    status: 'rejected',
    stampText: '复议驳回 · 维持原判',
    stampSub: `建议对齐格局 · 仍为 ${outcome}`,
    reply: reason.rejectReply,
    reasonId: reason.id,
  }
}
