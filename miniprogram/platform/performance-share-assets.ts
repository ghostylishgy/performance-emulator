import type { PersonaId } from '../config/v3-types'

export type PerformanceShareChannel = 'friend' | 'timeline' | 'comic'

export type PerformanceShareAssetSet = Record<PerformanceShareChannel, string>

export const PERFORMANCE_QR_CODE_ASSET = '/assets/miniprogram-code.png'
export const PERFORMANCE_DEFAULT_SINGLE_SHARE = '/assets/share-single.png'
export const PERFORMANCE_RELATIONSHIP_SHARE = '/assets/share-relationship.png'

export const performanceShareAssets: Record<PersonaId, PerformanceShareAssetSet> = {
  single_point_failure: {
    friend: '/pages/result/assets/share/01_single_point_failure_friend.jpg',
    timeline: '/pages/result/assets/share/01_single_point_failure_timeline.jpg',
    comic: '/pages/result/assets/share/01_single_point_failure_comic.jpg',
  },
  invisible_contributor: {
    friend: '/pages/result/assets/share/02_invisible_contributor_friend.jpg',
    timeline: '/pages/result/assets/share/02_invisible_contributor_timeline.jpg',
    comic: '/pages/result/assets/share/02_invisible_contributor_comic.jpg',
  },
  result_captioner: {
    friend: '/pages/result/assets/share/03_result_captioner_friend.jpg',
    timeline: '/pages/result/assets/share/03_result_captioner_timeline.jpg',
    comic: '/pages/result/assets/share/03_result_captioner_comic.jpg',
  },
  wild_middleware: {
    friend: '/pages/result/assets/share/04_wild_middleware_friend.jpg',
    timeline: '/pages/result/assets/share/04_wild_middleware_timeline.jpg',
    comic: '/pages/result/assets/share/04_wild_middleware_comic.jpg',
  },
  reality_patcher: {
    friend: '/pages/result/assets/share/05_reality_patcher_friend.jpg',
    timeline: '/pages/result/assets/share/05_reality_patcher_timeline.jpg',
    comic: '/pages/result/assets/share/05_reality_patcher_comic.jpg',
  },
  desk_firewall: {
    friend: '/pages/result/assets/share/06_desk_firewall_friend.jpg',
    timeline: '/pages/result/assets/share/06_desk_firewall_timeline.jpg',
    comic: '/pages/result/assets/share/06_desk_firewall_comic.jpg',
  },
  org_weather_station: {
    friend: '/pages/result/assets/share/07_org_weather_station_friend.jpg',
    timeline: '/pages/result/assets/share/07_org_weather_station_timeline.jpg',
    comic: '/pages/result/assets/share/07_org_weather_station_comic.jpg',
  },
  stable_worker: {
    friend: '/pages/result/assets/share/08_stable_worker_friend.jpg',
    timeline: '/pages/result/assets/share/08_stable_worker_timeline.jpg',
    comic: '/pages/result/assets/share/08_stable_worker_comic.jpg',
  },
}

export function getPerformanceShareAsset(
  persona: PersonaId | null | undefined,
  channel: PerformanceShareChannel,
): string {
  if (!persona) return PERFORMANCE_DEFAULT_SINGLE_SHARE
  return performanceShareAssets[persona]?.[channel] ?? PERFORMANCE_DEFAULT_SINGLE_SHARE
}
