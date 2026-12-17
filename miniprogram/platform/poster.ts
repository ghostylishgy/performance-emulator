import type { PairRelationship, ResultViewModel } from '../config/v3-types'
import type { BadgeSkinId } from '../config/tests/performance-simulator/creative-extras'

export interface PosterModel {
  kind: 'single' | 'relationship'
  brand: string
  eyebrow: string
  score?: string
  title: string
  subtitle: string
  quote: string
  evidence: string[]
  participants?: string[]
  footer: string
  comicImageUrl?: string
  nickname?: string
  skin?: BadgeSkinId
  appealStamp?: string
}

export interface SinglePosterInput extends Partial<ResultViewModel> {
  comicImageUrl?: string
  nickname?: string
  skin?: BadgeSkinId
  appealStamp?: string
}

export interface RelationshipPosterInput {
  relationship: Pick<PairRelationship, 'title' | 'copy'>
  ownPersonaName: string
  peerPersonaName: string
  skin?: BadgeSkinId
}

export function createSinglePosterModel(result: SinglePosterInput): PosterModel {
  const available = (result.evidence ?? []).filter((item) => Boolean(item?.text))
  const pickedEvidence = [
    ...available.filter((item) => item.source === 'synthesis'),
    ...available.filter((item) => item.source !== 'synthesis'),
  ].map((item) => item.text).slice(0, result.bossTruth ? 1 : 2)
  const evidence = result.bossTruth
    ? [...pickedEvidence, `老板人话翻译：${result.bossTruth}`]
    : pickedEvidence
  return {
    kind: 'single', brand: '烛龙实验室｜绩效内测会', eyebrow: '职场鉴定结果',
    score: result.outcome ?? '—', title: result.personaName ?? '待识别职场本体',
    subtitle: `主要死因：${result.deathCauseLabel ?? '暂无明显死因'}`,
    quote: result.personaCopy ?? '系统暂时没有形成稳定判断。', evidence,
    footer: `同样是 ${result.outcome ?? '3.5'}，死法各不相同。\n大厂绩效模拟器`,
    comicImageUrl: result.comicImageUrl,
    nickname: result.nickname?.trim() || undefined,
    skin: result.skin ?? 'holo',
    appealStamp: result.appealStamp?.trim() || undefined,
  }
}

export function createRelationshipPosterModel(input: Partial<RelationshipPosterInput>): PosterModel {
  return {
    kind: 'relationship', brand: '烛龙实验室｜绩效内测会', eyebrow: '你们的职场关系',
    title: input.relationship?.title ?? '关系暂未识别', subtitle: '',
    quote: input.relationship?.copy ?? '系统暂时没能读懂这组关系。', evidence: [],
    participants: [input.peerPersonaName ?? '对方人格', input.ownPersonaName ?? '我的人格'],
    footer: '你俩凑一起，系统是这么看的。\n大厂绩效模拟器',
    skin: input.skin ?? 'holo',
  }
}

function measureCanvasTextWidth(context: any, value: string): number {
  const rawWidth = context.measureText(value).width
  const pixelRatio = Math.max(1, Number(context.__posterPixelRatio) || 1)
  const fontSize = Number((String(context.font ?? '').match(/([\d.]+)px/) ?? [])[1] ?? 0)
  if (pixelRatio <= 1 || !fontSize) return rawWidth
  const probeWidth = context.measureText('测').width
  return probeWidth > fontSize * 1.65 ? rawWidth / pixelRatio : rawWidth
}

const LEADING_PUNCTUATION = new Set(['，', '。', '！', '？', '；', '：', '、', '”', '’', '）', '」', '】', '》', '…', '—'])

export function wrapCanvasText(context: any, text: string, maxWidth: number, maxLines = 20): string[] {
  const lines: string[] = []
  for (const paragraph of String(text ?? '').split('\n')) {
    if (!paragraph) { lines.push(''); continue }
    let line = ''
    for (const char of [...paragraph]) {
      const candidate = `${line}${char}`
      // 中文避头标点：标点本身微挂行尾，绝不孤零零掉到下一行行首
      const isLeadingPunct = LEADING_PUNCTUATION.has(char)
      if (line && !isLeadingPunct && measureCanvasTextWidth(context, candidate) > maxWidth) {
        lines.push(line)
        line = char
        if (lines.length >= maxLines) return lines
      } else line = candidate
    }
    if (line) lines.push(line)
    if (lines.length >= maxLines) return lines
  }
  return lines
}

function roundedRect(context: any, x: number, y: number, width: number, height: number, radius: number): void {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.lineTo(x + width - radius, y)
  context.quadraticCurveTo(x + width, y, x + width, y + radius)
  context.lineTo(x + width, y + height - radius)
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
  context.lineTo(x + radius, y + height)
  context.quadraticCurveTo(x, y + height, x, y + height - radius)
  context.lineTo(x, y + radius)
  context.quadraticCurveTo(x, y, x + radius, y)
  context.closePath()
}

function drawLines(context: any, lines: string[], x: number, startY: number, lineHeight: number): number {
  lines.forEach((line, index) => context.fillText(line, x, startY + index * lineHeight))
  return startY + lines.length * lineHeight
}

export const POSTER_COLORS = {
  page: '#e2e8f0', card: '#ffffff', ink: '#0f131c', inkSecondary: '#475569', muted: '#526075',
  primary: '#007aff', primaryStrong: '#005fcc', primaryPale: '#e8f4ff',
  secondary: '#ff176b', secondaryStrong: '#c80e53', secondaryPale: '#ffeaf2',
  accent: '#f0ca6a', accentSoft: '#fff4d1', border: '#cbd5e1',
  paperEdge: '#0f131c', paperLayer: '#d4dde8', paperFiber: '#dbe3ee', tape: '#00c8ff', causeInk: '#c80e53',
} as const

function fillRoundedRect(context: any, x: number, y: number, width: number, height: number, radius: number, color: string): void {
  roundedRect(context, x, y, width, height, radius)
  context.fillStyle = color
  context.fill()
}

function withRotation(context: any, x: number, y: number, angle: number, draw: () => void): void {
  if (typeof context.save !== 'function' || typeof context.restore !== 'function') {
    draw()
    return
  }
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  context.translate(-x, -y)
  draw()
  context.restore()
}

interface PosterSkinPalette {
  outerBg: string
  frameBorder: string
  cardBg: string
  scanline: string
  titleInk: string
  bodyInk: string
  accent: string
  footerBg: string
  footerText: string
  footerAccent: string
  quoteBg: string
}

function resolvePosterSkin(skin?: BadgeSkinId): PosterSkinPalette {
  if (skin === 'obsidian_gold') {
    return {
      outerBg: '#0d1017',
      frameBorder: '#f0ca6a',
      cardBg: '#161b26',
      scanline: '#1f2636',
      titleInk: '#fdf4d7',
      bodyInk: '#cbd5e1',
      accent: '#f0ca6a',
      footerBg: '#d4a648',
      footerText: '#0f131c',
      footerAccent: '#0f131c',
      quoteBg: '#1f2533',
    }
  }
  if (skin === 'cyber_lime') {
    return {
      outerBg: '#0b110d',
      frameBorder: '#a3ff12',
      cardBg: '#131b16',
      scanline: '#1b2720',
      titleInk: '#f0fdf4',
      bodyInk: '#bbf7d0',
      accent: '#a3ff12',
      footerBg: '#a3ff12',
      footerText: '#0f131c',
      footerAccent: '#0f131c',
      quoteBg: '#1a271f',
    }
  }
  return {
    outerBg: POSTER_COLORS.page,
    frameBorder: POSTER_COLORS.paperEdge,
    cardBg: POSTER_COLORS.card,
    scanline: POSTER_COLORS.paperFiber,
    titleInk: POSTER_COLORS.primaryStrong,
    bodyInk: POSTER_COLORS.ink,
    accent: POSTER_COLORS.tape,
    footerBg: POSTER_COLORS.paperEdge,
    footerText: '#e2e8f0',
    footerAccent: POSTER_COLORS.tape,
    quoteBg: POSTER_COLORS.primaryPale,
  }
}

function drawSinglePaper(context: any, skin: PosterSkinPalette): void {
  context.fillStyle = skin.outerBg
  context.fillRect(0, 0, 375, 600)
  // Metallic lanyard pass outer border & crisp body
  fillRoundedRect(context, 10, 10, 355, 580, 22, skin.frameBorder)
  fillRoundedRect(context, 13, 13, 349, 574, 19, skin.cardBg)
  // Top badge slot punch hole
  fillRoundedRect(context, 157, 20, 61, 10, 5, skin.frameBorder)
  fillRoundedRect(context, 159, 22, 57, 6, 3, skin.outerBg)
  // Subtle titanium scanline accents
  context.fillStyle = skin.scanline
  for (let index = 0; index < 36; index += 1) {
    context.fillRect(16, 40 + index * 14, 343, 1)
  }
}

function drawPosterHeader(context: any, model: PosterModel, spineColor: string, skin: PosterSkinPalette): void {
  if (model.kind === 'single') {
    // Smart IC Chip (gold)
    fillRoundedRect(context, 24, 36, 30, 22, 5, POSTER_COLORS.paperEdge)
    fillRoundedRect(context, 26, 38, 26, 18, 4, POSTER_COLORS.accent)
    context.fillStyle = skin.bodyInk
    context.font = '900 11px sans-serif'
    context.fillText(model.brand, 62, 39)

    withRotation(context, 314, 48, -0.04, () => {
      fillRoundedRect(context, 274, 34, 80, 26, 6, skin.frameBorder)
      fillRoundedRect(context, 276, 36, 76, 22, 5, skin.quoteBg)
      context.fillStyle = skin.accent === POSTER_COLORS.tape ? POSTER_COLORS.primaryStrong : skin.accent
      context.font = '900 10px sans-serif'
      context.fillText('2026 限定', 289, 42)
    })

    context.fillStyle = skin.accent === POSTER_COLORS.tape ? POSTER_COLORS.primaryStrong : skin.accent
    context.font = '800 11px sans-serif'
    const headerSub = model.nickname ? `持牌花名 · ${model.nickname}` : '2026 年度限定工牌'
    context.fillText(headerSub, 28, 67)
    return
  }

  context.fillStyle = spineColor
  context.fillRect(0, 0, 9, 600)
  // 与单人海报对齐的全息工牌头部（避开顶部 y=20..30 挂孔）
  fillRoundedRect(context, 24, 36, 30, 22, 5, POSTER_COLORS.paperEdge)
  fillRoundedRect(context, 26, 38, 26, 18, 4, POSTER_COLORS.accent)
  context.fillStyle = skin.bodyInk
  context.font = '900 11px sans-serif'
  context.fillText(model.brand, 62, 39)
  context.fillStyle = POSTER_COLORS.secondaryStrong
  context.font = '800 11px sans-serif'
  context.fillText('职场关系鉴定 · V3', 28, 67)
  fillRoundedRect(context, 282, 34, 70, 24, 6, POSTER_COLORS.paperEdge)
  context.fillStyle = POSTER_COLORS.tape
  context.font = '900 10px sans-serif'
  context.fillText('2026 限定', 292, 41)
}

const SINGLE_POSTER_LAYOUT = {
  titleX: 28,
  titleY: 91,
  titleWidth: 228,
  titleLineHeight: 39,
  quoteX: 22,
  quoteWidth: 331,
  quoteMinY: 158,
  quotePaddingX: 34,
  quoteTopPadding: 24,
  quoteLineHeight: 18,
  quoteMaxLines: 4,
  factsGap: 16,
  scoreX: 26,
  scoreWidth: 158,
  scoreHeight: 82,
  causeX: 200,
  causeWidth: 151,
  causeHeight: 82,
  evidenceGap: 98,
} as const

interface PosterDrawAssets {
  mascot?: any
  comic?: any
  qrCode?: any
}

function drawSingleUnderline(context: any, y: number): void {
  context.fillStyle = POSTER_COLORS.primary
  context.fillRect(29, y, 196, 2)
  context.fillRect(221, y - 1, 14, 3)
}

function drawSingleMascot(context: any, mascot: any): void {
  if (!mascot || typeof context.drawImage !== 'function') return
  try {
    // 动态读取本地透明吉祥物真实尺寸（384x384），杜绝真机 Canvas 源坐标越界导致空白或报错
    const srcW = Number(mascot.width) || 384
    const srcH = Number(mascot.height) || 384
    context.drawImage(mascot, 0, 0, srcW, srcH, 250, 74, 108, 108)
  } catch {
    // The poster remains complete if a device cannot decode the optional local asset.
  }
}

function drawQuotePaper(context: any, x: number, y: number, width: number, height: number): void {
  // 全息工牌金句卡片：曜石黑细框 + 钛灰冰蓝浅底 + 顶部电光青高光条
  fillRoundedRect(context, x, y, width, height, 12, POSTER_COLORS.paperEdge)
  fillRoundedRect(context, x + 2, y + 2, width - 4, height - 4, 10, POSTER_COLORS.primaryPale)
  fillRoundedRect(context, x + 2, y + 2, width - 4, 5, 3, POSTER_COLORS.tape)
}

function drawScoreStamp(context: any, model: PosterModel, y: number): void {
  const { scoreX, scoreWidth, scoreHeight } = SINGLE_POSTER_LAYOUT
  const scoreText = model.score ?? '—'

  // 双层硬投影实体衬底卡（左右卡等高 82px，视觉立体度拉满）
  fillRoundedRect(context, scoreX + 3, y + 3, scoreWidth, scoreHeight, 12, POSTER_COLORS.accent)
  fillRoundedRect(context, scoreX, y, scoreWidth, scoreHeight, 12, POSTER_COLORS.paperEdge)
  fillRoundedRect(context, scoreX + 2, y + 2, scoreWidth - 4, scoreHeight - 4, 10, '#162033')
  // 顶部电光青微光装饰条
  fillRoundedRect(context, scoreX + 12, y + 7, 46, 3, 2, POSTER_COLORS.tape)

  // 分数专属发光衬底托盘 + 双层立体字（底层钴蓝重影 + 顶层高对比冰青大字）
  fillRoundedRect(context, scoreX + 10, y + 14, 96, 42, 8, 'rgba(0, 200, 255, 0.14)')
  context.font = '900 36px sans-serif'
  const scoreW = measureCanvasTextWidth(context, scoreText)
  const scoreTextX = scoreX + 10 + Math.max(4, (96 - scoreW) / 2)
  context.fillStyle = '#005fcc'
  context.fillText(scoreText, scoreTextX + 2, y + 19)
  context.fillStyle = '#7afcff'
  context.fillText(scoreText, scoreTextX, y + 17)

  // 底部纯中文清晰说明
  context.fillStyle = '#cbd5e1'
  context.font = '800 9.5px sans-serif'
  context.fillText('年度绩效校准等级', scoreX + 14, y + 63)

  // 右下角：倾斜双圈复古「核准」实体公章（外粗圈 + 内细圈 + 五角星 + 居中印文）
  const sealCx = scoreX + scoreWidth - 26
  const sealCy = y + scoreHeight - 25
  withRotation(context, sealCx, sealCy, -0.22, () => {
    fillRoundedRect(context, sealCx - 22, sealCy - 22, 44, 44, 22, POSTER_COLORS.accent)
    fillRoundedRect(context, sealCx - 20, sealCy - 20, 40, 40, 20, '#162033')
    fillRoundedRect(context, sealCx - 18, sealCy - 18, 36, 36, 18, '#d4a648')
    fillRoundedRect(context, sealCx - 16.5, sealCy - 16.5, 33, 33, 16.5, '#3b1525')
    context.fillStyle = POSTER_COLORS.accent
    context.font = '900 8px sans-serif'
    context.fillText('★', sealCx - 4, sealCy - 15)
    context.fillStyle = '#fff4d1'
    context.font = '900 11px sans-serif'
    const stampW = measureCanvasTextWidth(context, '核准')
    context.fillText('核准', sealCx - stampW / 2, sealCy - 5)
    context.fillStyle = POSTER_COLORS.accent
    context.font = '800 7px sans-serif'
    const yearW = measureCanvasTextWidth(context, '2026')
    context.fillText('2026', sealCx - yearW / 2, sealCy + 8)
  })
}

function drawCauseMemo(context: any, model: PosterModel, y: number): void {
  const { causeX, causeWidth, causeHeight } = SINGLE_POSTER_LAYOUT
  const cause = model.subtitle.replace(/^主要死因：/, '') || '暂无明显死因'

  // 双层硬投影实体警示卡
  fillRoundedRect(context, causeX + 3, y + 3, causeWidth, causeHeight, 12, POSTER_COLORS.secondaryStrong)
  fillRoundedRect(context, causeX, y, causeWidth, causeHeight, 12, POSTER_COLORS.secondary)
  fillRoundedRect(context, causeX + 2, y + 2, causeWidth - 4, causeHeight - 4, 10, POSTER_COLORS.secondaryPale)
  // 顶部居中装饰短条
  fillRoundedRect(context, causeX + (causeWidth - 36) / 2, y + 10, 36, 3, 2, POSTER_COLORS.secondaryStrong)

  // 动态大号粗体 + 水平垂直双居中排版（告别挤在左上角）
  const charCount = [...cause].length
  const fontSize = charCount <= 6 ? 20 : 17
  const lineHeight = charCount <= 6 ? 25 : 22
  context.fillStyle = POSTER_COLORS.causeInk
  context.font = `900 ${fontSize}px sans-serif`
  const lines = wrapCanvasText(context, cause, causeWidth - 20, 2)
  const totalHeight = lines.length * lineHeight
  const contentTop = y + 17
  const contentHeight = causeHeight - 23
  const startY = contentTop + Math.max(0, (contentHeight - totalHeight) / 2)

  lines.forEach((line, idx) => {
    const lineWidth = measureCanvasTextWidth(context, line)
    const lineX = causeX + Math.max(10, (causeWidth - lineWidth) / 2)
    context.fillText(line, lineX, startY + idx * lineHeight)
  })
}

function drawEvidenceMemo(context: any, model: PosterModel, y: number): void {
  const evidence = model.evidence.slice(0, 2)
  // 必须先切回正文 11.5px 字体再测宽折行，避免沿用上方死因卡片的 20px 粗体导致提前折行、右侧大留白与截断
  context.font = '600 11.5px sans-serif'
  const wrapped = evidence.map((item) => wrapCanvasText(context, item, 274, 2))
  const itemHeight = wrapped.reduce((total, lines) => total + Math.max(1, lines.length) * 16 + 7, 0)
  const cardHeight = Math.max(74, 35 + itemHeight)

  fillRoundedRect(context, 22, y, 331, cardHeight, 7, POSTER_COLORS.card)
  context.fillStyle = POSTER_COLORS.secondaryStrong
  context.fillRect(22, y, 331, 4)
  context.fillStyle = POSTER_COLORS.secondaryStrong
  context.font = '900 11px sans-serif'
  context.fillText('系统抓包实录', 36, y + 14)

  let itemY = y + 35
  for (const [index, lines] of wrapped.entries()) {
    fillRoundedRect(context, 36, itemY, 22, 22, 3, POSTER_COLORS.secondaryStrong)
    context.fillStyle = POSTER_COLORS.card
    context.font = '900 10px sans-serif'
    context.fillText(String(index + 1).padStart(2, '0'), 40, itemY + 6)
    context.fillStyle = POSTER_COLORS.inkSecondary
    context.font = '600 11.5px sans-serif'
    itemY = drawLines(context, lines.length ? lines : ['暂无抓包证据'], 66, itemY + 2, 16) + 7
    if (index === 0 && wrapped.length > 1) {
      context.fillStyle = POSTER_COLORS.border
      context.fillRect(66, itemY - 4, 274, 1)
    }
  }
}

function drawSingleFooter(context: any, model: PosterModel, assets: PosterDrawAssets, skin: PosterSkinPalette): void {
  const y = 532
  // Brushed obsidian / gold / lime magnetic stripe footer
  fillRoundedRect(context, 13, y, 349, 55, 16, skin.footerBg)
  context.fillStyle = skin.footerBg
  context.fillRect(13, y, 349, 20)

  const footerLines = String(model.footer).split('\n')
  context.fillStyle = skin.footerText
  context.font = '700 11px sans-serif'
  context.fillText(footerLines[0] ?? '', 28, y + 13)
  context.fillStyle = skin.footerAccent
  context.font = '900 12px sans-serif'
  context.fillText(footerLines[1] ?? '', 28, y + 32)

  if (assets.qrCode && typeof context.drawImage === 'function') {
    try {
      fillRoundedRect(context, 304, y + 3, 49, 49, 24, POSTER_COLORS.card)
      context.drawImage(assets.qrCode, 306, y + 5, 45, 45)
      return
    } catch {
      // Fall back to the local brand seal if drawing the QR asset fails.
    }
  }

  fillRoundedRect(context, 311, y + 8, 38, 38, 19, POSTER_COLORS.primary)
  fillRoundedRect(context, 316, y + 13, 28, 28, 14, POSTER_COLORS.paperEdge)
  context.fillStyle = POSTER_COLORS.tape
  context.font = '900 12px sans-serif'
  context.fillText('烛', 324, y + 20)
}

function drawAppealOverlayStamp(context: any, stampText: string, x: number, y: number): void {
  const isGold = stampText.includes('精神股东')
  withRotation(context, x + 64, y + 18, -0.1, () => {
    fillRoundedRect(context, x, y, 134, 34, 8, isGold ? POSTER_COLORS.accent : POSTER_COLORS.secondary)
    fillRoundedRect(context, x + 2.5, y + 2.5, 129, 29, 6, isGold ? POSTER_COLORS.paperEdge : '#fff1f2')
    context.fillStyle = isGold ? POSTER_COLORS.accent : POSTER_COLORS.secondaryStrong
    context.font = '900 11px sans-serif'
    context.fillText(stampText.slice(0, 11), x + 10, y + 11)
  })
}

function drawComicShowcase(context: any, comic: any, x: number, y: number, width: number, height: number, skin: PosterSkinPalette): void {
  fillRoundedRect(context, x, y, width, height, 12, skin.frameBorder)
  try {
    const srcW = Number(comic.width) || 520
    const srcH = Number(comic.height) || 364
    const innerW = width - 4
    const innerH = height - 4
    const dstRatio = innerW / innerH
    const srcRatio = srcW / srcH
    let sx = 0
    let sy = 0
    let sw = srcW
    let sh = srcH
    if (srcRatio > dstRatio) {
      sw = Math.round(srcH * dstRatio)
      sx = Math.round((srcW - sw) / 2)
    } else {
      sh = Math.round(srcW / dstRatio)
      sy = Math.round((srcH - sh) * 0.45)
    }
    context.drawImage(comic, sx, sy, sw, sh, x + 2, y + 2, innerW, innerH)
  } catch {
    // Keep poster rendering resilient if the comic image fails to decode.
  }
}

function drawSinglePoster(context: any, model: PosterModel, assets: PosterDrawAssets, skin: PosterSkinPalette): void {
  context.fillStyle = skin.titleInk
  context.font = '900 38px sans-serif'
  const titleLines = wrapCanvasText(context, model.title, SINGLE_POSTER_LAYOUT.titleWidth, 2)
  const titleEnd = drawLines(
    context,
    titleLines,
    SINGLE_POSTER_LAYOUT.titleX,
    SINGLE_POSTER_LAYOUT.titleY,
    SINGLE_POSTER_LAYOUT.titleLineHeight,
  )
  const underlineY = titleEnd + 7
  drawSingleUnderline(context, underlineY)
  drawSingleMascot(context, assets.mascot)

  let factY: number
  if (assets.comic && typeof context.drawImage === 'function') {
    // 完整视觉爆点版：在全息工牌大海报中嵌入高清讽刺漫画神图
    const comicY = Math.max(146, underlineY + 10)
    const comicHeight = 140
    drawComicShowcase(context, assets.comic, SINGLE_POSTER_LAYOUT.quoteX, comicY, SINGLE_POSTER_LAYOUT.quoteWidth, comicHeight, skin)
    if (model.appealStamp) {
      drawAppealOverlayStamp(context, model.appealStamp, SINGLE_POSTER_LAYOUT.quoteX + SINGLE_POSTER_LAYOUT.quoteWidth - 144, comicY + comicHeight - 40)
    }
    const compactQuoteY = comicY + comicHeight + 8
    fillRoundedRect(context, SINGLE_POSTER_LAYOUT.quoteX, compactQuoteY, SINGLE_POSTER_LAYOUT.quoteWidth, 44, 10, skin.quoteBg)
    context.fillStyle = skin.bodyInk
    context.font = '700 12px sans-serif'
    const compactLines = wrapCanvasText(context, `“${model.quote}”`, SINGLE_POSTER_LAYOUT.quoteWidth - 28, 2)
    drawLines(context, compactLines, SINGLE_POSTER_LAYOUT.quoteX + 14, compactQuoteY + 8, 15)
    factY = compactQuoteY + 52
  } else {
    const quote = `“${model.quote}”`
    context.font = '700 13px sans-serif'
    let quoteLines = wrapCanvasText(context, quote, SINGLE_POSTER_LAYOUT.quoteWidth - SINGLE_POSTER_LAYOUT.quotePaddingX * 2, 20)
    if (quoteLines.length > SINGLE_POSTER_LAYOUT.quoteMaxLines) {
      context.font = '700 12px sans-serif'
      quoteLines = wrapCanvasText(context, quote, SINGLE_POSTER_LAYOUT.quoteWidth - SINGLE_POSTER_LAYOUT.quotePaddingX * 2, 20)
    }
    quoteLines = quoteLines.slice(0, SINGLE_POSTER_LAYOUT.quoteMaxLines)
    const quoteY = Math.max(SINGLE_POSTER_LAYOUT.quoteMinY, underlineY + 13)
    const quoteHeight = Math.max(96, SINGLE_POSTER_LAYOUT.quoteTopPadding + quoteLines.length * SINGLE_POSTER_LAYOUT.quoteLineHeight + 18)
    drawQuotePaper(context, SINGLE_POSTER_LAYOUT.quoteX, quoteY, SINGLE_POSTER_LAYOUT.quoteWidth, quoteHeight)
    context.fillStyle = POSTER_COLORS.secondary
    context.font = '900 27px sans-serif'
    context.fillText('“', 38, quoteY + 9)
    context.fillText('”', 316, quoteY + quoteHeight - 34)
    context.fillStyle = POSTER_COLORS.ink
    drawLines(
      context,
      quoteLines,
      SINGLE_POSTER_LAYOUT.quoteX + SINGLE_POSTER_LAYOUT.quotePaddingX,
      quoteY + SINGLE_POSTER_LAYOUT.quoteTopPadding,
      SINGLE_POSTER_LAYOUT.quoteLineHeight,
    )
    if (model.appealStamp) {
      drawAppealOverlayStamp(context, model.appealStamp, 212, quoteY + quoteHeight - 38)
    }
    factY = quoteY + quoteHeight + SINGLE_POSTER_LAYOUT.factsGap
  }

  context.fillStyle = skin.accent === POSTER_COLORS.tape ? POSTER_COLORS.muted : skin.bodyInk
  context.font = '900 11px sans-serif'
  context.fillText('最终绩效', 28, factY)
  context.fillStyle = POSTER_COLORS.accent
  context.fillRect(80, factY + 5, 102, 1.5)
  context.fillStyle = POSTER_COLORS.secondaryStrong
  context.font = '900 11px sans-serif'
  context.fillText('主要绩效死因', 200, factY)
  context.fillStyle = POSTER_COLORS.accent
  context.fillRect(274, factY + 5, 75, 1.5)

  const scoreY = factY + 16
  drawScoreStamp(context, model, scoreY)
  drawCauseMemo(context, model, scoreY)

  const evidenceY = Math.min(448, scoreY + SINGLE_POSTER_LAYOUT.evidenceGap - (assets.comic ? 6 : 0))
  const compactModel = assets.comic
    ? { ...model, evidence: model.evidence.slice(0, 1) }
    : model
  drawEvidenceMemo(context, compactModel, evidenceY)
  drawSingleFooter(context, model, assets, skin)
}

function drawRelationshipPoster(context: any, model: PosterModel, skin: PosterSkinPalette): void {
  context.fillStyle = skin.titleInk === POSTER_COLORS.primaryStrong ? POSTER_COLORS.secondaryStrong : skin.titleInk
  context.font = '900 38px sans-serif'
  const titleEnd = drawLines(context, wrapCanvasText(context, model.title, 319, 2), 28, 86, 45)
  const quoteY = Math.max(182, titleEnd + 14)
  fillRoundedRect(context, 24, quoteY, 327, 166, 18, POSTER_COLORS.secondaryPale)
  context.fillStyle = POSTER_COLORS.ink
  context.font = '700 16px sans-serif'
  drawLines(context, wrapCanvasText(context, `“${model.quote}”`, 283, 5), 46, quoteY + 24, 25)

  const participantsY = quoteY + 188
  const participants = model.participants ?? ['对方人格', '我的人格']
  for (const [index, name] of participants.slice(0, 2).entries()) {
    const x = index === 0 ? 28 : 193
    fillRoundedRect(context, x, participantsY, 154, 66, 13, skin.frameBorder)
    fillRoundedRect(context, x + 2, participantsY + 2, 150, 62, 11, index === 0 ? POSTER_COLORS.primaryPale : POSTER_COLORS.secondaryPale)
    context.fillStyle = index === 0 ? POSTER_COLORS.primaryStrong : POSTER_COLORS.secondaryStrong
    context.font = '900 11px sans-serif'
    context.fillText(index === 0 ? 'A / 对方' : 'B / 我', x + 14, participantsY + 12)
    context.fillStyle = POSTER_COLORS.ink
    context.font = '800 15px sans-serif'
    drawLines(context, wrapCanvasText(context, name, 126, 2), x + 14, participantsY + 31, 18)
  }
}

export function drawPoster(
  canvas: any,
  model: PosterModel,
  pixelRatio: number,
  assets: PosterDrawAssets = {},
): { width: number; height: number } {
  const width = 375
  const height = 600
  const dpr = Math.max(1, Math.min(4, Number(pixelRatio) || 1))
  canvas.width = width * dpr
  canvas.height = height * dpr
  const context = canvas.getContext('2d')
  context.scale(dpr, dpr)
  context.__posterPixelRatio = dpr
  const skin = resolvePosterSkin(model.skin)
  context.fillStyle = skin.outerBg
  context.fillRect(0, 0, width, height)
  context.textBaseline = 'top'
  drawSinglePaper(context, skin)
  drawPosterHeader(context, model, model.kind === 'single' ? POSTER_COLORS.primary : POSTER_COLORS.secondary, skin)
  if (model.kind === 'single') drawSinglePoster(context, model, assets, skin)
  else drawRelationshipPoster(context, model, skin)

  if (model.kind === 'relationship') {
    drawSingleFooter(context, model, assets, skin)
  }
  return { width, height }
}

function loadLocalCanvasImage(canvas: any, source: string, timeoutMs = 3000): Promise<any | null> {
  if (typeof canvas?.createImage !== 'function') return Promise.resolve(null)
  return new Promise((resolve) => {
    let settled = false
    const done = (value: any | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => done(null), timeoutMs)
    const image = canvas.createImage()
    image.onload = () => done(image)
    image.onerror = () => done(null)
    image.src = source
  })
}

export function createPosterImage(page: any, model: PosterModel): Promise<string> {
  return new Promise((resolve, reject) => {
    wx.createSelectorQuery().in(page).select('#posterCanvas').fields({ node: true, size: true }).exec(async (result: any[]) => {
      const canvas = result?.[0]?.node
      if (!canvas) return reject(new Error('本地画布初始化失败'))
      try {
        const rawPixelRatio = wx.getWindowInfo?.().pixelRatio ?? wx.getSystemInfoSync?.().pixelRatio ?? 2
        const pixelRatio = Math.max(1, Math.min(4, Number(rawPixelRatio) || 1))
        const [mascot, comic, qrCode] = await Promise.all([
          model.kind === 'single' ? loadLocalCanvasImage(canvas, '/assets/mascot/result.png') : Promise.resolve(null),
          model.kind === 'single' && model.comicImageUrl ? loadLocalCanvasImage(canvas, model.comicImageUrl) : Promise.resolve(null),
          loadLocalCanvasImage(canvas, '/assets/miniprogram-code.png'),
        ])
        const size = drawPoster(canvas, model, pixelRatio, { mascot, comic, qrCode })
        wx.canvasToTempFilePath({
          canvas, x: 0, y: 0, width: size.width, height: size.height,
          destWidth: size.width * pixelRatio, destHeight: size.height * pixelRatio,
          fileType: 'png', quality: 1,
          success: (response: { tempFilePath: string }) => resolve(response.tempFilePath),
          fail: (error: unknown) => reject(error),
        })
      } catch (error) {
        reject(error)
      }
    })
  })
}

function callWx(method: string, options: Record<string, unknown> = {}): Promise<any> {
  return new Promise((resolve, reject) => wx[method]({ ...options, success: resolve, fail: reject }))
}

const isPrivacyOrSystemAlbumError = (error: unknown): boolean => /privacy|system deny|permission deny/i.test(String((error as { errMsg?: string })?.errMsg ?? error))
const isScopeAlbumDenyError = (error: unknown): boolean => /auth deny|authorize/i.test(String((error as { errMsg?: string })?.errMsg ?? error))

export async function savePosterToAlbum(tempFilePath: string): Promise<'saved' | 'cancelled' | 'failed'> {
  try {
    await callWx('saveImageToPhotosAlbum', { filePath: tempFilePath })
    return 'saved'
  } catch (error) {
    // 优先拦截微信隐私协议未同意与 iOS 系统级相册拒绝（报错常含 privacy ... not authorized，不能误导去小程序设置页）
    if (isPrivacyOrSystemAlbumError(error)) {
      await callWx('showModal', {
        title: '系统或隐私相册权限未开',
        content: '请在隐私提示中点击同意，或在手机「系统设置 → 微信 → 照片」里允许写入相册后再保存。',
        showCancel: false,
        confirmText: '我知道了',
      }).catch(() => null)
      return 'cancelled'
    }
    if (!isScopeAlbumDenyError(error)) return 'failed'
  }
  const decision = await callWx('showModal', {
    title: '需要相册权限', content: '工牌只存进你手机相册，绝不乱传。点「去设置」给一下相册权限就行。',
    confirmText: '去设置', cancelText: '暂不保存',
  }).catch(() => ({ confirm: false }))
  if (!decision.confirm) return 'cancelled'
  const setting = await callWx('openSetting').catch(() => null)
  if (!setting?.authSetting?.['scope.writePhotosAlbum']) return 'cancelled'
  try {
    await callWx('saveImageToPhotosAlbum', { filePath: tempFilePath })
    return 'saved'
  } catch {
    return 'failed'
  }
}
