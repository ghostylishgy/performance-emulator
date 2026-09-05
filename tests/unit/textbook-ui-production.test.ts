import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const root = 'miniprogram/pages/textbook-desk'

describe('textbook production UI contract', () => {
  it('applies standard Chinese subject monogram mapping in textbook-row', () => {
    const rowSource = readFileSync(`${root}/components/textbook-row/index.ts`, 'utf8')
    expect(rowSource).toContain("chinese: '语'")
    expect(rowSource).toContain("mathematics: '数'")
    expect(rowSource).toContain("english: '英'")
    expect(rowSource).toContain("morality_law: '道'")
    expect(rowSource).toContain("science: '科'")
  })

  it('uses open textbook CTA in textbook-row markup', () => {
    const rowWxml = readFileSync(`${root}/components/textbook-row/index.wxml`, 'utf8')
    expect(rowWxml).toContain('打开课本')
    expect(rowWxml).not.toContain('复制 URL')
  })

  it('provides desktop hint and honest reader status in reader sheet', () => {
    const pageWxml = readFileSync(`${root}/index.wxml`, 'utf8')
    expect(pageWxml).toContain('手机上可以直接看')
    expect(pageWxml).toContain('文件传输助手')
    expect(pageWxml).toContain('电脑端浏览器打开')
    expect(pageWxml).toContain('官方课本链接已复制')
  })

  it('provides grade switching sheet and onboarding notice', () => {
    const pageWxml = readFileSync(`${root}/index.wxml`, 'utf8')
    expect(pageWxml).toContain('选择孩子现在的年级')
    expect(pageWxml).toContain('切换年级')
    expect(pageWxml).toContain('首发已核验武汉')
  })

  it('preserves semester desk token specifications', () => {
    const tokens = readFileSync(`${root}/styles/tokens.wxss`, 'utf8')
    expect(tokens).toContain('--td-page: #F6F5F2')
    expect(tokens).toContain('--td-surface: #FFFFFF')
    expect(tokens).toContain('--td-text: #1D2129')
    expect(tokens).toContain('--td-brand: #1A4B36')
    expect(tokens).toContain('--td-brand-soft: #E8F0EC')
    expect(tokens).toContain('--td-radius-sheet: 28rpx')
  })
})
