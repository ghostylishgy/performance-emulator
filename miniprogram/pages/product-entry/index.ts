import { LOVE_ACCIDENT_PRODUCT_ID, PERFORMANCE_PRODUCT_ID } from '../../config/products'
import { parseLovePublicPersona } from '../../config/tests/love-accident/public-persona'
import { decodePairCode } from '../../domain/v3-pairing'
import { analytics } from '../../platform/analytics'
import {
  buildProductHomePath,
  buildProductPagePath,
  normalizeProductSource,
  resolveContainerProduct,
  type ProductRouteOptions,
} from '../../platform/product-routing'

Page({
  onLoad(options: ProductRouteOptions) {
    const source = normalizeProductSource(options.source)
    const resolution = resolveContainerProduct(options.product_id)
    analytics.track('page_view', {
      product_id: resolution.product.product_id,
      page: 'product_entry',
      source,
      route_reason: resolution.reason,
    })
    const publicPersona = resolution.reason === 'requested'
      && resolution.product.product_id === LOVE_ACCIDENT_PRODUCT_ID
      && source === 'share'
      ? parseLovePublicPersona(options.persona)
      : null
    if (publicPersona && resolution.product.routes.result) {
      wx.reLaunch({
        url: buildProductPagePath(resolution.product.routes.result, resolution.product.product_id, source, {
          persona: publicPersona,
        }),
      })
      return
    }
    const performancePublicCode = resolution.reason === 'requested'
      && resolution.product.product_id === PERFORMANCE_PRODUCT_ID
      && source === 'share'
      && options.publicCode
      ? decodePairCode(options.publicCode)
      : null
    if (performancePublicCode?.ok && resolution.product.routes.result) {
      wx.reLaunch({
        url: buildProductPagePath(resolution.product.routes.result, resolution.product.product_id, source, {
          publicCode: options.publicCode,
        }),
      })
      return
    }
    // Only an explicit accepted product can carry transient share/deep-link data.
    // Destination products validate their own parameters; the main package does
    // not import subpackage parsers or turn historical launches into shared views.
    wx.reLaunch({ url: resolution.reason === 'requested'
      ? buildProductPagePath(resolution.product.routes.home, resolution.product.product_id, source, {
        mode: options.mode, target: options.target, pairCode: options.pairCode,
      })
      : buildProductHomePath(resolution.product.product_id, 'normal') })
  },
})
