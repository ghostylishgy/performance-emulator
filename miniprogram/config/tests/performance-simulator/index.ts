import type { V3TestDefinition } from '../../v3-types'
import { pairRelationships } from './pair-relationships'
import { evidenceSynthesisRules } from './evidence-synthesis'
import { personaTieBreak, personas } from './personas'
import { questions } from './questions'

export const performanceSimulator: V3TestDefinition = {
  id: 'performance-simulator', version: 'v3', evaluationVersion: 'engine-v3',
  title: '大厂绩效模拟器', subtitle: '2026 年终校准｜25 题，测测你的工位物种。', description: '哪个像你就点哪个。',
  disclaimer: '仅供职场娱乐，请勿过度认真。',
  resultDisclaimer: '仅供娱乐，不代表真实绩效或职业建议。',
  questions,
  outcomeScale: ['3.25', '3.5-', '3.5', '3.5+', '3.75'],
  outcomeThresholds: [
    { min: 0, outcome: '3.25' }, { min: 42, outcome: '3.5-' }, { min: 50, outcome: '3.5' },
    { min: 67, outcome: '3.5+' }, { min: 77, outcome: '3.75' },
  ],
  outcomeSubtitles: {
    '3.25': '工位空气开始变冷', '3.5-': '苦劳拉满，但老板没看见', '3.5': '高性价比核心耗材',
    '3.5+': '差半张 PPT 就上去了', '3.75': '明年加活重点关照对象', '4.0': '全村希望，也是明年最贵靶子',
  },
  organization: {
    values: {
      L: { Q22A: 100, Q22B: 85, Q22C: 60, Q22D: 35, Q24A: 95, Q24B: 80, Q24C: 55, Q24D: 70 },
      S: { Q19A: 100, Q19B: 80, Q19C: 55, Q19D: 25 },
      R: { Q14A: 45, Q14B: 50, Q14C: 90, Q14D: 35, Q21A: 100, Q21B: 60, Q21C: 40, Q21D: 25 },
      N: { Q24A: 70, Q24B: 55, Q24C: 25, Q24D: 10 },
    },
    weights: { L: .35, S: .30, R: .25, N: .10 },
    upThreshold: 78, downThreshold: 42,
    upwardBlockSignals: ['strategy_faded', 'credit_unclear', 'quota_tight'],
  },
  personas, fallbackPersonaId: 'stable_worker', personaTieBreak,
  deathCauseLabels: {
    strategy_faded: '战略突然过期', credit_unclear: '功劳进入公共区域', quota_tight: '名额发生自然现象',
    visibility_lag: '成果被当成自然规律', civilized_boundary: '边界感过于文明', impact_not_enough: '分量还差一点', none: '暂无明显死因',
  },
  deathCauseRecords: {
    strategy_faded: '判定记录：活按计划全干完了，可惜大老板昨晚刚爱上下一个风口。',
    credit_unclear: '判定记录：脏活苦活你全包圆，经各级汇报层层稀释，功劳现已划为公摊面积。',
    quota_tight: '判定记录：浑身上下没查出毛病，纯属降本增效后优秀名额发生了物理塌缩。',
    visibility_lag: '判定记录：活被你干得太稳太顺，组织一度以为这事本来就会自己发生。',
    civilized_boundary: '判定记录：既不抢无主之功，也不甩烫手之锅，在年终校准现场显得过于体面。',
    impact_not_enough: '判定记录：工作密度早已爆表，只是汇报里少了点能让大老板拍桌惊呼的戏剧性。',
    none: '判定记录：本周期未检出致命硬伤。系统建议稳住阵脚，切勿主动加戏。',
  },
  mascotSignalNotes: { credit_unclear: '干活有你，合影没你。行，我记着了。' },
  aiReplaceNotes: {
    single_point_failure: '替代难度 99%：大模型读完你那堆口头对齐的祖传包袱，当场申请辞职。',
    invisible_contributor: '替代难度 88%：脏活累活 AI 干不了，但它很擅长帮别人把你的功劳润色成 PPT。',
    result_captioner: '替代预警：极低。不是你离不开 AI，是 AI 写年终汇报还得管你叫师傅。',
    wild_middleware: '替代难度 95%：接口文档全在你脑子里和微信私聊里，大模型根本爬不到。',
    reality_patcher: '替代难度 92%：你三年前糊的临时方案连你自己都不敢动，AI 更不敢碰。',
    desk_firewall: '替代难度 85%：想让 AI 接你的活，它得先学会走完你设的 8 级确认审批。',
    org_weather_station: '替代难度 90%：AI 只懂字面意思，读不懂老板发“？”背后的降本杀气。',
    stable_worker: '替代预警：待定。财务算完账发现，买 AI 算力比给你发工资还贵。',
  },
  bossTranslations: {
    '3.25': { boss: '“希望你明年找准发力点，多突破一下自己。”', truth: '简历模板可以先挑起来了。' },
    '3.5-': { boss: '“今年很努力，只是结果还可以再聚焦一点。”', truth: '活干了，但我实在没记住。' },
    '3.5': { boss: '“你很稳定，是团队不可或缺的中坚力量。”', truth: '明年继续按 3.75 干，钱按 3.5 发。' },
    '3.5+': { boss: '“今年很亮眼，差一点点就上去了，明年一定重点推你。”', truth: '优秀名额早内定了，先吃块明年的饼。' },
    '3.75': { boss: '“今年扛了不少硬仗，辛苦了，明年给你更大舞台。”', truth: '干得不错，离职同事的活顺手也接一下。' },
    '4.0': { boss: '“你是整个部门的标杆，大家都以你为榜样。”', truth: '全村的希望，也是明年最贵的目标靶子。' },
  },
  personaShareTitles: {
    single_point_failure: '笑死，2026 绩效判我 {outcome}「单点故障型」，系统说 AI 看了我的烂摊子连夜拒接',
    invisible_contributor: '谁在我工位装监控了？2026 测出 {outcome}「隐形苦劳型」，干活精准到我、合影自动马赛克',
    result_captioner: '刚测完 2026 年终绩效：{outcome}「成果字幕师」，系统说 AI 写周报都要喊我师傅',
    wild_middleware: '测出 {outcome}「野生中间件」：架构图查无此人，全公司靠我私聊续命',
    reality_patcher: '笑死，系统判我 {outcome}「现实补丁师」：三年前糊的临时方案还在养活整个部门',
    desk_firewall: '2026 职场鉴定 {outcome}「工位防火墙」：想顺手塞活？双手已离开键盘',
    org_weather_station: '系统判我 {outcome}「组织气象台」：从老板一个“？”里读出了下季度预算',
    stable_worker: '破防了！测出 {outcome}「稳定牛马型」，系统说买 AI 算力比给我发工资还贵',
  },
  evidenceSynthesisRules,
  pairRelationships,
  calculation: {
    materialPool: [
      '正在核算你的工位还能扛住几轮 AI 降本……',
      '正在翻找这一年到底哪些功劳还记得写你的名字……',
      '正在核对年初吹过的战略现在还算不算数……',
      '正在偷偷代入一些不能写进公式的办公室玄学……',
      '正在用显微镜检测你周报里的“含金量”与“水分比”……',
      '正在比对部门卷王人数与砍半后的优秀名额……',
    ],
    materialLineCount: 2,
    endingLines: ['两项数据存在轻微分歧。', '组织进行了必要的工作……', '计算完成。大概。'],
    durationMs: 3600,
  },
  reflection: {
    title: '嘴毒完了，系统认真说一句',
    paragraphs: [
      '前面嘴欠创飞了所有人，这里认个错——都是打工同路人，你肯定懂的。',
      '这 25 道题的分数全是编的，但你这一年深夜下楼的冷风、默默咽下的委屈，全是真的。',
      '明知道公司少了谁都照转，你还是把烂摊子兜住、把“收到”发出去，一个人扛过了一整年。',
      '把活干漂亮很重要，让价值被看见同样重要；但别让一张绩效表，定义你的全部价值。',
      '班是上不完的，自己是唯一的。今年，真的辛苦了。',
    ],
    footer: '如果你笑完以后，还顺手想起了点什么，这个测试就没白做。', button: '我知道了',
  },
  share: { titleTemplate: '刚测完 2026 年终绩效：{outcome}，系统判我是「{persona}」', path: '/pages/product-entry/index?product_id=performance&source=share' },
  pairing: { codeLength: 5, algorithmVersion: 3 },
  theme: { accent: '#007aff', background: '#e2e8f0' },
}
