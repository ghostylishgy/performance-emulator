---
version: alpha
name: Holo Lanyard Pass
description: "烛龙实验室 · 大厂绩效模拟器 2026 年终版：限量金属全息工牌视觉系统（Titanium Mist + Electric Cyan + Hyper Magenta + Mirror Black）"
colors:
  primary: "#005FCC"
  primary-cyan: "#00C8FF"
  primary-pale: "#E8F4FF"
  secondary: "#C80E53"
  secondary-pale: "#FFEAF2"
  accent: "#F0CA6A"
  accent-soft: "#FFF4D1"
  neutral-page: "#E2E8F0"
  neutral-card: "#FFFFFF"
  ink-primary: "#0F131C"
  ink-secondary: "#475569"
  ink-inverse: "#FFFFFF"
typography:
  display:
    fontFamily: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif
    fontSize: 38px
    fontWeight: 900
    lineHeight: 1.1
    letterSpacing: -0.02em
  headline:
    fontFamily: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif
    fontSize: 30px
    fontWeight: 900
    lineHeight: 1.15
  title:
    fontFamily: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif
    fontSize: 21px
    fontWeight: 800
    lineHeight: 1.25
  body:
    fontFamily: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.6
  caption:
    fontFamily: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif
    fontSize: 12px
    fontWeight: 700
    lineHeight: 1.4
spacing:
  xs: 6px
  sm: 10px
  md: 14px
  lg: 20px
  xl: 28px
  2xl: 40px
rounded:
  tag: 6px
  control: 12px
  card: 18px
  pass: 24px
  full: 999px
components:
  primary-button:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.ink-inverse}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
  electric-button:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.ink-inverse}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
  secondary-button:
    backgroundColor: "{colors.neutral-card}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
  pass-card:
    backgroundColor: "{colors.neutral-card}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.pass}"
  page-surface:
    backgroundColor: "{colors.neutral-page}"
    textColor: "{colors.ink-secondary}"
  ai-callout:
    backgroundColor: "{colors.primary-pale}"
    textColor: "{colors.primary}"
    rounded: "{rounded.card}"
  boss-roast:
    backgroundColor: "{colors.secondary-pale}"
    textColor: "{colors.secondary}"
    rounded: "{rounded.card}"
  ic-chip:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.tag}"
  death-note:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.tag}"
  mag-stripe:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.primary-cyan}"
    typography: "{typography.caption}"
---

# Holo Lanyard Pass · 限量金属全息工牌设计系统

## Overview

本设计系统服务于微信原生小程序 **《大厂绩效模拟器 · 2026 年终版》**（烛龙实验室）。核心视觉隐喻为**“一块挂在脖子上的潮流金属全息 VIP 工牌（Holo Lanyard Pass）”**：融合大厂工牌的实体工业细节（编织挂绳、金属弹簧扣、顶部椭圆打孔、金色智能 IC 芯片、底部拉丝黑磁条）与潮牌音乐节通行证的动态彩虹全息防伪贴，以零服务器成本、纯原生 WXSS 打造高辨识度、强晒单欲望的年轻职场自嘲体验。

## Colors

系统以**冷调拉丝钛银**为画布，配合**镜面黑曜石**建立工业精密感，并以**极光电蓝**与**激光玫红**作为高能视觉锚点：

- **Neutral Page (`#E2E8F0`) / Card (`#FFFFFF`)**：拉丝钛银桌面与高透亚克力工牌本体，衬托冰雾蓝“班味烛龙”插画。
- **Ink Primary (`#0F131C`) / Secondary (`#475569`)**：镜面黑曜石用于主文字、2px 工业轮廓框与底部拉丝磁条，保证高对比度可读性。
- **Primary (`#007AFF`) / Cyan (`#00C8FF`) / Pale (`#E8F4FF`)**：极光电蓝用于门禁刷卡高亮、进度脉冲条、绩效等级角标与防替代检测区块。
- **Secondary (`#FF176B`) / Pale (`#FFEAF2`)**：激光玫红用于“主要绩效死因”、老板人话翻译机高亮与关键警示标签。
- **Accent (`#F0CA6A`) / Soft (`#FFF4D1`)**：暖金用于智能门禁 IC 芯片与纸张批注点缀。

## Typography

严格使用各终端原生系统无衬线字体（`-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`），零外部字体包体积开销。绩效分数、题号、匿名对口径码使用等宽数字排版，强化工牌与门禁终端的精密感。

## Layout

页面遵循单列移动端舒适呼吸节奏（左右边距 `20px` / `40rpx`），首页与结果页顶部预留编织挂绳与金属扣空间，使整张工牌自然垂挂在视野中心；关键轻交互触控区保持至少 `44px` 高度。

## Elevation & Depth

使用两级明确景深：
- **工牌主悬浮层**：`2px` 镜面黑实线描边 + 柔和冷灰弥散阴影，模拟透明亚克力工牌悬在金属桌面上的厚度。
- **全息防伪贴与刷卡选中态**：通过轻微旋转（`-3deg`）与极光蓝光晕产生层次跳脱感，禁止滥用廉价霓虹发光。

## Shapes

- 工牌大外框：`24px`（`48rpx`）圆角配顶部 `54px × 12px` 椭圆打孔。
- 内部内容块与感应选项条：`12px`～`18px` 圆角。
- 状态胶囊与全息贴纸：`6px`～`8px` 锐利小圆角。

## Components

- **实体工牌头（Lanyard Header）**：纯 CSS 绘制编织挂绳、金属扣环、椭圆挂孔与金色 IC 芯片，零图片依赖。
- **动态全息防伪贴（Holo Foil Badge）**：多色渐变流光贴纸（`background-size: 240%` 轻量位移动画），仅用于每页 1 处核心标签（如 `✦ 比 AI 便宜`）。
- **门禁刷卡选项（Access Option）**：默认高透白底细边框；选中瞬间反转为镜面黑底 `#0F131C` + 极光蓝亮边框 `#00C8FF` + 左侧蓝红双色光条。
- **底部拉丝磁条（Magnetic Stripe）**：深黑金属拉丝条，展示匿名对口径码与年份状态。

## Do's and Don'ts

- **Do**：用极光蓝代表系统核验与科技感，用激光玫红制造毒舌反讽高光，保持大面积钛银与纯白的透气感。
- **Do**：确保结果页优先露出对应人格的“班味烛龙”高清吐槽漫画，形成强烈的年度限定工牌晒单欲。
- **Don't**：禁止引入黑底荧光绿赛博模板、外部字体文件或任何云端网络请求。
- **Don't**：禁止在同一屏幕内堆叠超过 2 处全息彩虹渐变，避免视觉噪音。
