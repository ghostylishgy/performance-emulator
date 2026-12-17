import type { SquadDiagnosis, SquadMember } from '../../domain/v3-squad'
import { POSTER_COLORS, wrapCanvasText } from '../../platform/poster'

export interface SquadPosterModel {
  members: SquadMember[]
  diagnosis: SquadDiagnosis | null
}

function roundedRect(context: any, x: number, y: number, w: number, h: number, r: number): void {
  context.beginPath()
  context.moveTo(x + r, y)
  context.lineTo(x + w - r, y)
  context.quadraticCurveTo(x + w, y, x + w, y + r)
  context.lineTo(x + w, y + h - r)
  context.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  context.lineTo(x + r, y + h)
  context.quadraticCurveTo(x, y + h, x, y + h - r)
  context.lineTo(x, y + r)
  context.quadraticCurveTo(x, y, x + r, y)
  context.closePath()
}

function fillRectR(context: any, x: number, y: number, w: number, h: number, r: number, color: string): void {
  roundedRect(context, x, y, w, h, r)
  context.fillStyle = color
  context.fill()
}

function drawCoverComic(context: any, img: any, x: number, y: number, w: number, h: number): void {
  const srcW = Number(img.width) || 520
  const srcH = Number(img.height) || 364
  const dstRatio = w / h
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
  context.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

const ROLE_ACCENTS = ['#00d4ff', '#ff6fa5', '#f0ca6a', '#a3ff12'] as const

export function drawSquadPoster(
  canvas: any,
  model: SquadPosterModel,
  pixelRatio: number,
  assets: { comics?: Array<any | null>; qrCode?: any | null } = {},
): { width: number; height: number } {
  const width = 375
  const height = 660
  const dpr = Math.max(1, Math.min(4, Number(pixelRatio) || 1))
  canvas.width = width * dpr
  canvas.height = height * dpr
  const context = canvas.getContext('2d')
  context.scale(dpr, dpr)
  context.__posterPixelRatio = dpr
  context.textBaseline = 'top'

  // 外层钛灰底 + 全息金属工牌框
  context.fillStyle = POSTER_COLORS.page
  context.fillRect(0, 0, width, height)
  fillRectR(context, 10, 10, 355, 640, 22, POSTER_COLORS.paperEdge)
  fillRectR(context, 13, 13, 349, 634, 19, POSTER_COLORS.card)
  // 顶部挂孔
  fillRectR(context, 157, 20, 61, 10, 5, POSTER_COLORS.paperEdge)
  fillRectR(context, 159, 22, 57, 6, 3, POSTER_COLORS.paperLayer)

  // 头部 IC 芯片 + 标题 + 满编徽章
  fillRectR(context, 24, 36, 30, 22, 5, POSTER_COLORS.paperEdge)
  fillRectR(context, 26, 38, 26, 18, 4, POSTER_COLORS.accent)
  context.fillStyle = POSTER_COLORS.primaryStrong
  context.font = '900 11px sans-serif'
  context.fillText('烛龙实验室｜2026 草台班子批文', 62, 41)

  const isFull = model.members.length >= 4
  fillRectR(context, 250, 34, 102, 24, 6, POSTER_COLORS.paperEdge)
  if (!isFull) fillRectR(context, 252, 36, 98, 20, 5, POSTER_COLORS.primaryPale)
  context.fillStyle = isFull ? POSTER_COLORS.accent : POSTER_COLORS.primaryStrong
  context.font = '900 10px sans-serif'
  context.fillText(isFull ? '✦ 4/4 满编完整版' : `✦ ${model.members.length}/4 成员架构`, 258, 41)

  // 班子大称号
  context.fillStyle = POSTER_COLORS.secondaryStrong
  context.font = '900 10px sans-serif'
  context.fillText(isFull ? '2026 满编草台班子 · 终极架构鉴定' : '2026 草台班子雏形 · 实时架构快照', 24, 68)

  const squadTitle = model.diagnosis ? `《${model.diagnosis.title}》` : '《单枪匹马孤勇牛马专班》'
  context.fillStyle = POSTER_COLORS.ink
  context.font = '900 21px sans-serif'
  const titleLines = wrapCanvasText(context, squadTitle, 327, 2)
  titleLines.forEach((line, idx) => context.fillText(line, 24, 86 + idx * 26))

  // 2×2 四宫格高清波普漫画舞台
  const gridTop = titleLines.length > 1 ? 142 : 118
  const cellW = 158
  const cellH = 148
  const gap = 11
  for (let i = 0; i < 4; i += 1) {
    const col = i % 2
    const row = Math.floor(i / 2)
    const cx = 24 + col * (cellW + gap)
    const cy = gridTop + row * (cellH + gap)
    const member = model.members[i]
    if (!member) {
      fillRectR(context, cx, cy, cellW, cellH, 12, POSTER_COLORS.border)
      fillRectR(context, cx + 2, cy + 2, cellW - 4, cellH - 4, 10, '#f8fafc')
      context.fillStyle = POSTER_COLORS.muted
      context.font = '900 13px sans-serif'
      context.fillText(`虚位以待 #${i + 1}`, cx + 38, cy + 56)
      context.font = '700 10px sans-serif'
      context.fillText('扫码测完自动占坑', cx + 36, cy + 78)
      continue
    }

    fillRectR(context, cx, cy, cellW, cellH, 12, POSTER_COLORS.paperEdge)
    const imgBoxH = 104
    const comicImg = assets.comics?.[i]
    if (comicImg && typeof context.drawImage === 'function') {
      try {
        drawCoverComic(context, comicImg, cx + 2, cy + 2, cellW - 4, imgBoxH)
      } catch {
        fillRectR(context, cx + 2, cy + 2, cellW - 4, imgBoxH, 10, '#1e293b')
      }
    } else {
      fillRectR(context, cx + 2, cy + 2, cellW - 4, imgBoxH, 10, '#1e293b')
    }

    // 实权封官角标
    const accent = ROLE_ACCENTS[i] ?? '#00d4ff'
    fillRectR(context, cx + 6, cy + imgBoxH - 22, 104, 18, 5, 'rgba(15,19,28,0.92)')
    context.fillStyle = accent
    context.font = '900 10px sans-serif'
    context.fillText([...member.roleTitle].slice(0, 8).join(''), cx + 11, cy + imgBoxH - 18)

    // 底部成员信息条
    context.fillStyle = '#ffffff'
    context.font = '900 11px sans-serif'
    context.fillText([...member.displayName].slice(0, 10).join(''), cx + 8, cy + imgBoxH + 8)
    context.fillStyle = '#94a3b8'
    context.font = '700 9.5px sans-serif'
    context.fillText(`${member.personaName} · ${member.score}`, cx + 8, cy + imgBoxH + 24)
  }

  // 3 项荒诞财务指标条
  const statsY = gridTop + cellH * 2 + gap + 12
  if (model.diagnosis) {
    const stats = [
      { v: model.diagnosis.survivalDays, k: '预计存活天数', c: '#00d4ff' },
      { v: model.diagnosis.hypeRatio, k: '汇报吹牛倍率', c: '#f0ca6a' },
      { v: model.diagnosis.aiBudgetSave, k: 'AI 可省预算', c: '#ff6fa5' },
    ]
    const sw = 104
    stats.forEach((st, idx) => {
      const sx = 24 + idx * (sw + 7)
      fillRectR(context, sx, statsY, sw, 48, 10, POSTER_COLORS.paperEdge)
      context.fillStyle = st.c
      context.font = '900 15px sans-serif'
      context.fillText(st.v, sx + 10, statsY + 8)
      context.fillStyle = '#94a3b8'
      context.font = '700 9.5px sans-serif'
      context.fillText(st.k, sx + 10, statsY + 30)
    })

    // 小烛龙毒舌批复卡
    const roastY = statsY + 56
    fillRectR(context, 24, roastY, 327, 66, 10, POSTER_COLORS.secondary)
    fillRectR(context, 26, roastY + 2, 323, 62, 8, POSTER_COLORS.secondaryPale)
    context.fillStyle = POSTER_COLORS.secondaryStrong
    context.font = '900 11px sans-serif'
    const roastLines = wrapCanvasText(context, `✦ 烛龙终审：${model.diagnosis.roast}`, 303, 3)
    roastLines.forEach((line, idx) => context.fillText(line, 36, roastY + 10 + idx * 17))
  } else {
    // 单人光杆司令保存海报时补足底部招人提示卡，避免大面积留白
    fillRectR(context, 24, statsY + 6, 327, 92, 12, POSTER_COLORS.paperEdge)
    fillRectR(context, 26, statsY + 8, 323, 88, 10, POSTER_COLORS.primaryPale)
    context.fillStyle = POSTER_COLORS.ink
    context.font = '900 14px sans-serif'
    context.fillText('现在还是光杆司令（1/4 成员待补齐）', 48, statsY + 28)
    context.fillStyle = POSTER_COLORS.inkSecondary
    context.font = '700 11px sans-serif'
    context.fillText('拉上 1~3 位同事扫码测完，自动生成荒诞财务批文！', 48, statsY + 56)
  }

  // 底部暗黑磁条 + 小程序码
  const footerY = 590
  fillRectR(context, 13, footerY, 349, 57, 16, POSTER_COLORS.paperEdge)
  context.fillStyle = POSTER_COLORS.paperEdge
  context.fillRect(13, footerY, 349, 20)
  context.fillStyle = '#e2e8f0'
  context.font = '800 11px sans-serif'
  context.fillText('长按扫码测工位物种 · 申请挤进下一桌草台班子', 26, footerY + 13)
  context.fillStyle = POSTER_COLORS.tape
  context.font = '900 11px sans-serif'
  context.fillText('大厂绩效模拟器 · 答案仅存本机', 26, footerY + 33)

  if (assets.qrCode && typeof context.drawImage === 'function') {
    try {
      fillRectR(context, 304, footerY + 4, 49, 49, 24, POSTER_COLORS.card)
      context.drawImage(assets.qrCode, 306, footerY + 6, 45, 45)
    } catch { /* 忽略二维码绘制异常 */ }
  }
  return { width, height }
}

function loadLocalImage(canvas: any, src: string, timeoutMs = 3000): Promise<any | null> {
  if (typeof canvas?.createImage !== 'function' || !src) return Promise.resolve(null)
  return new Promise((resolve) => {
    let settled = false
    const done = (value: any | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => done(null), timeoutMs)
    const img = canvas.createImage()
    img.onload = () => done(img)
    img.onerror = () => done(null)
    img.src = src
  })
}

export function createSquadPosterImage(page: any, model: SquadPosterModel): Promise<string> {
  return new Promise((resolve, reject) => {
    wx.createSelectorQuery().in(page).select('#squadPosterCanvas').fields({ node: true, size: true }).exec(async (res: any[]) => {
      const canvas = res?.[0]?.node
      if (!canvas) return reject(new Error('草台班子画布初始化失败'))
      try {
        const rawDpr = wx.getWindowInfo?.().pixelRatio ?? wx.getSystemInfoSync?.().pixelRatio ?? 2
        const pixelRatio = Math.max(1, Math.min(4, Number(rawDpr) || 1))
        const [qrCode, ...comics] = await Promise.all([
          loadLocalImage(canvas, '/assets/miniprogram-code.png'),
          ...model.members.slice(0, 4).map((m) => loadLocalImage(canvas, m.comicImageUrl)),
        ])
        const size = drawSquadPoster(canvas, model, pixelRatio, { comics, qrCode })
        wx.canvasToTempFilePath({
          canvas,
          x: 0,
          y: 0,
          width: size.width,
          height: size.height,
          destWidth: size.width * pixelRatio,
          destHeight: size.height * pixelRatio,
          fileType: 'png',
          quality: 1,
          success: (response: { tempFilePath: string }) => resolve(response.tempFilePath),
          fail: (err: unknown) => reject(err),
        })
      } catch (err) {
        reject(err)
      }
    })
  })
}
