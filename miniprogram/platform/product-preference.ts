import { getProduct, type ProductId } from '../config/products'

// Container-only history. Never store a target, share query or product preference here.
export const LAST_ACTIVE_PRODUCT_STORAGE_KEY = 'assessment-lab:container:last-active-product:v1'

export function inspectLastActiveProduct(raw: unknown): ProductId | null {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) as unknown : raw
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const record = value as Record<string, unknown>
    if (record.schemaVersion !== 1 || typeof record.productId !== 'string') return null
    const product = getProduct(record.productId)
    return product?.enabled ? product.product_id : null
  } catch { return null }
}

export function loadLastActiveProduct(): ProductId | null {
  try { return inspectLastActiveProduct(wx.getStorageSync(LAST_ACTIVE_PRODUCT_STORAGE_KEY)) } catch { return null }
}

// Called by successfully displayed product pages, never by the entry router/guard.
export function rememberActiveProduct(productId: ProductId): boolean {
  if (!getProduct(productId)?.enabled) return false
  try {
    wx.setStorageSync(LAST_ACTIVE_PRODUCT_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, productId }))
    return true
  } catch { return false }
}
