export interface HeaderTopInsetResult {
  /** 胶囊按钮底部距视口顶部的像素高度 (px) */
  capsuleBottomPx: number
  /** 是否由原生菜单按钮矩形直接计算 */
  fromMenuButton: boolean
}

/**
 * 获取微信小程序顶部 Header 应当避让的物理高度（以微信胶囊按钮 bottom 为基准）
 * 遵循微信规范：
 * 1. 优先使用 wx.getMenuButtonBoundingClientRect 获取胶囊按钮的真实 bottom 坐标
 * 2. 次选 wx.getWindowInfo / wx.getSystemInfoSync 获取 statusBarHeight 并推导胶囊底部
 * 3. 兜底回退至安全经验像素高度 (84px)
 */
export function resolveHeaderTopInset(): HeaderTopInsetResult {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getMenuButtonBoundingClientRect === 'function') {
      const rect = wx.getMenuButtonBoundingClientRect()
      if (rect && typeof rect.bottom === 'number' && rect.bottom > 0) {
        return {
          capsuleBottomPx: Math.round(rect.bottom),
          fromMenuButton: true,
        }
      }
    }
  } catch {
    // 忽略异常，降级到 windowInfo
  }

  try {
    if (typeof wx !== 'undefined') {
      const windowInfo = typeof wx.getWindowInfo === 'function'
        ? wx.getWindowInfo()
        : typeof wx.getSystemInfoSync === 'function'
          ? wx.getSystemInfoSync()
          : null

      if (windowInfo && typeof windowInfo.statusBarHeight === 'number' && windowInfo.statusBarHeight > 0) {
        const statusBarHeight = windowInfo.statusBarHeight
        const isIOS = windowInfo.platform === 'ios'
        // iOS 默认导航条 44px，胶囊居中且高 32px，bottom 约为 statusBarHeight + 40px
        // Android 默认导航条 48px，胶囊 bottom 约为 statusBarHeight + 44px
        const navOffset = isIOS ? 40 : 44
        return {
          capsuleBottomPx: Math.round(statusBarHeight + navOffset),
          fromMenuButton: false,
        }
      }
    }
  } catch {
    // 忽略异常，降级到默认
  }

  return {
    capsuleBottomPx: 84,
    fromMenuButton: false,
  }
}
