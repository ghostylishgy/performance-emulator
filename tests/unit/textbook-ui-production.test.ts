import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildTextbookDeskViewModel } from '../../miniprogram/pages/textbook-desk/ui/state-adapter'
import type { TextbookPreference } from '../../miniprogram/pages/textbook-desk/types'

const root = 'miniprogram/pages/textbook-desk'

const preference: TextbookPreference = {
  schemaVersion: 2,
  homeGrade: 'primary_6',
  copyHelpSeen: false,
}

describe('textbook production UI contract and visual rework', () => {
  it('centralizes subject monograms in the presentation adapter, not components', () => {
    const rowSource = readFileSync(`${root}/ui/book-presentation.ts`, 'utf8')
    const component = readFileSync(`${root}/components/textbook-row/index.ts`, 'utf8')
    expect(component).not.toMatch(/Join In|刘兆义|subjectNameMap|subjectMonogramMap/)
    expect(rowSource).toContain("chinese: '语'")
    expect(rowSource).toContain("mathematics: '数'")
    expect(rowSource).toContain("english: '英'")
    expect(rowSource).toContain("morality_law: '道'")
    expect(rowSource).toContain("science: '科'")
    expect(rowSource).toContain("history: '史'")
    expect(rowSource).toContain("geography: '地'")
    expect(rowSource).toContain("biology: '生'")
  })

  it('uses open textbook CTA in textbook-row markup and expands touch target', () => {
    const rowWxml = readFileSync(`${root}/components/textbook-row/index.wxml`, 'utf8')
    expect(rowWxml).toContain('打开课本')
    expect(rowWxml).not.toContain('复制 URL')

    const rowWxss = readFileSync(`${root}/components/textbook-row/index.wxss`, 'utf8')
    expect(rowWxss).toContain('min-height: 72rpx')
  })

  it('drives hero section title dynamically via viewModel.layout.hero.relationLabel in winter and summer breaks', () => {
    const pageWxml = readFileSync(`${root}/index.wxml`, 'utf8')
    expect(pageWxml).toContain('viewModel.layout.hero.relationLabel')
    expect(pageWxml).not.toContain('<text class="textbook-desk__section-title">这个学期</text>')

    // 验证冬假和暑假时的 hero.relationLabel 表现
    const winterVm = buildTextbookDeskViewModel({ route: {}, preference, now: new Date(2026, 0, 15) })
    expect(winterVm.layout.hero?.relationLabel).toBe('下册预习')

    const summerVm = buildTextbookDeskViewModel({ route: {}, preference, now: new Date(2026, 6, 15) })
    expect(summerVm.layout.hero?.relationLabel).toBe('下一年级')
  })

  it('honestly limits evidence scope and presents clean onboarding copy', () => {
    const pickerWxml = readFileSync(`${root}/components/grade-picker/index.wxml`, 'utf8')
    expect(pickerWxml).not.toContain('has-coverage')
    expect(pickerWxml).not.toContain('现行版本')
    expect(pickerWxml).not.toContain('primary_6')

    const pageWxml = readFileSync(`${root}/index.wxml`, 'utf8')
    expect(pageWxml).not.toContain('首发已核验武汉')
    expect(pageWxml).toContain('先告诉我孩子现在几年级')
    expect(pageWxml).toContain('选一次就好')
    expect(pageWxml).toContain('版本以学校实际使用为准')
    expect(pageWxml).toContain('课本来自国家中小学智慧教育平台 · 请以学校实际发放为准')

    const summaryWxml = readFileSync(`${root}/components/book-set-summary/index.wxml`, 'utf8')
    expect(summaryWxml).not.toContain('各区学校实际在用版本')
    expect(summaryWxml).toContain('当前目录尚未覆盖，请以学校实际发放为准')
  })

  it('provides honest reader failure action without claiming to open externally', () => {
    const pageWxml = readFileSync(`${root}/index.wxml`, 'utf8')
    expect(pageWxml).toContain('重新复制官方链接')
    expect(pageWxml).not.toContain('重试打开')
  })

  it('disables variant correction section in share mode where canSelectVariant is false', () => {
    const summaryWxml = readFileSync(`${root}/components/book-set-summary/index.wxml`, 'utf8')
    expect(summaryWxml).toContain('hasVariantOptions')

    // 验证在分享态下，所有 subjectGroup 的 canSelectVariant 均为 false
    const shareVm = buildTextbookDeskViewModel({
      route: { source: 'share', mode: 'preview', target: 'junior_7_upper' },
      preference: null,
      now: new Date(2026, 8, 5),
    })
    const groups = shareVm.layout.hero?.subjectGroups ?? []
    expect(groups.length).toBeGreaterThan(0)
    expect(groups.every((g) => !g.canSelectVariant)).toBe(true)
  })

  it('accommodates custom navigation bar safe area and expands touch targets', () => {
    const pageWxss = readFileSync(`${root}/index.wxss`, 'utf8')
    expect(pageWxss).toContain('env(safe-area-inset-top')

    const sheetWxss = readFileSync(`${root}/components/scaffold-sheet/index.wxss`, 'utf8')
    expect(sheetWxss).toContain('min-height: 72rpx')

    const summaryWxss = readFileSync(`${root}/components/book-set-summary/index.wxss`, 'utf8')
    expect(summaryWxss).toContain('min-height: 80rpx')
  })

  it('enforces strict zero overflow box-sizing on grade-picker options', () => {
    const pickerWxss = readFileSync(`${root}/components/grade-picker/index.wxss`, 'utf8')
    expect(pickerWxss).toContain('box-sizing: border-box !important')
    expect(pickerWxss).toContain('min-width: 0 !important')
    expect(pickerWxss).toContain('width: 100% !important')
  })

  it('structures clean textbook-row without term duplicate and renders card source footer', () => {
    const rowWxml = readFileSync(`${root}/components/textbook-row/index.wxml`, 'utf8')
    expect(rowWxml).toContain('textbook-row__monogram')
    expect(rowWxml).toContain('textbook-row__title-line')
    expect(rowWxml).toContain('textbook-row__action')
    expect(rowWxml).not.toContain('textbook-row__term')

    const summaryWxml = readFileSync(`${root}/components/book-set-summary/index.wxml`, 'utf8')
    expect(summaryWxml).toContain('book-set__source-footer')
    expect(summaryWxml).toContain('课本来源于国家中小学智慧教育平台')
    expect(summaryWxml).not.toContain('book-set__relation-badge')
  })

  it('correctly calculates capsule safe area and aligns header top insets', async () => {
    if (typeof (globalThis as any).Page === 'undefined') {
      ;(globalThis as any).Page = () => {}
    }
    const { resolveHeaderTopInset } = await import('../../miniprogram/pages/textbook-desk/index')

    // Scenario 1: Native getMenuButtonBoundingClientRect available (e.g. iPhone 13)
    const originalWx = (globalThis as any).wx
    ;(globalThis as any).wx = {
      getMenuButtonBoundingClientRect: () => ({
        top: 54,
        bottom: 86,
        left: 290,
        right: 377,
        width: 87,
        height: 32,
      }),
    }
    expect(resolveHeaderTopInset()).toEqual({
      capsuleBottomPx: 86,
      fromMenuButton: true,
    })

    // Scenario 2: Fallback to getWindowInfo on iOS (e.g. iPhone 14 Pro, statusBarHeight = 54)
    ;(globalThis as any).wx = {
      getWindowInfo: () => ({
        statusBarHeight: 54,
        platform: 'ios',
      }),
    }
    expect(resolveHeaderTopInset()).toEqual({
      capsuleBottomPx: 94,
      fromMenuButton: false,
    })

    // Scenario 3: Fallback on Android (statusBarHeight = 32)
    ;(globalThis as any).wx = {
      getWindowInfo: () => ({
        statusBarHeight: 32,
        platform: 'android',
      }),
    }
    expect(resolveHeaderTopInset()).toEqual({
      capsuleBottomPx: 76,
      fromMenuButton: false,
    })

    // Scenario 4: No wx runtime available
    ;(globalThis as any).wx = undefined
    expect(resolveHeaderTopInset()).toEqual({
      capsuleBottomPx: 84,
      fromMenuButton: false,
    })

    // Restore wx
    ;(globalThis as any).wx = originalWx

    // Check template and style contracts
    const indexWxml = readFileSync(`${root}/index.wxml`, 'utf8')
    expect(indexWxml).toContain('--td-header-top-inset: {{headerTopInset}}px')

    const indexWxss = readFileSync(`${root}/index.wxss`, 'utf8')
    expect(indexWxss).toContain('var(--td-header-top-inset')
    expect(indexWxss).toContain('+ 24rpx')
    expect(indexWxss).toMatch(/\.textbook-desk__setup\s*\{[\s\S]*?padding-top:\s*0;/)

    const semesterHeaderWxss = readFileSync(`${root}/components/semester-header/index.wxss`, 'utf8')
    expect(semesterHeaderWxss).toContain('padding: 0 0 24rpx;')
  })
})
