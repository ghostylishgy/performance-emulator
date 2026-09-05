// Exact public detail route only. No resource API or preview URL is a reader action.
export function smarteduDetailUrl(contentId: string): string {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(contentId)) throw new Error('Invalid source identity')
  return `https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&contentId=${contentId}&catalogType=tchMaterial&subCatalog=tchMaterial`
}

export function isSmarteduDetailUrl(contentId: string, url: string): boolean {
  try { return url === smarteduDetailUrl(contentId) } catch { return false }
}
