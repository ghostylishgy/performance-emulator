import type { EvaluationResult, PairRelationship, PersonaId, V3TestDefinition } from '../config/v3-types'
import { getProductByTestId } from '../config/products'
import { buildProductSharePath, buildProductShareQuery } from './product-routing'
import {
  getPerformanceShareAsset,
  PERFORMANCE_DEFAULT_SINGLE_SHARE,
  PERFORMANCE_RELATIONSHIP_SHARE,
} from './performance-share-assets'

export interface ShareMessage {
  title: string
  path: string
  imageUrl: string
}

export interface TimelineShareMessage {
  title: string
  query: string
  imageUrl: string
}

function sharePathFor(definition: V3TestDefinition): string {
  const product = getProductByTestId(definition.id)
  if (!product) throw new Error(`No product is registered for test: ${definition.id}`)
  return buildProductSharePath(product.product_id)
}

function shareQueryFor(definition: V3TestDefinition, extra: Record<string, string | undefined> = {}): string {
  const product = getProductByTestId(definition.id)
  if (!product) throw new Error(`No product is registered for test: ${definition.id}`)
  return buildProductShareQuery(product.product_id, extra)
}

function resolvePersonaName(definition: V3TestDefinition, personaId: PersonaId): string {
  const personaName = definition.personas.find((item) => item.id === personaId)?.name
    ?? definition.personas.find((item) => item.id === definition.fallbackPersonaId)?.name
  if (!personaName) throw new Error('Fallback persona display name is missing')
  return personaName
}

export function createHomeShareMessage(definition: V3TestDefinition): ShareMessage {
  return {
    title: 'MBTI 过时了，快来测 2026 大厂绩效模拟器，看你算哪路工位牛马！',
    path: sharePathFor(definition),
    imageUrl: PERFORMANCE_DEFAULT_SINGLE_SHARE,
  }
}

export function createHomeTimelineShareMessage(definition: V3TestDefinition): TimelineShareMessage {
  return {
    title: 'MBTI 退下！25 题测出你的 2026 职场工位物种与真实绩效',
    query: shareQueryFor(definition),
    imageUrl: PERFORMANCE_DEFAULT_SINGLE_SHARE,
  }
}

function buildPersonaShareTitle(
  definition: V3TestDefinition,
  personaId: PersonaId,
  outcome: string,
): string {
  const custom = definition.personaShareTitles?.[personaId]
  if (custom) return custom.replace('{outcome}', outcome)
  const personaName = resolvePersonaName(definition, personaId)
  return definition.share.titleTemplate
    .replace('{outcome}', outcome)
    .replace('{persona}', personaName)
}

export function createShareMessage(definition: V3TestDefinition, result: EvaluationResult): ShareMessage {
  return {
    title: buildPersonaShareTitle(definition, result.primaryPersona, result.finalOutcome),
    path: sharePathFor(definition),
    imageUrl: getPerformanceShareAsset(result.primaryPersona, 'friend'),
  }
}

export function createTimelineShareMessage(
  definition: V3TestDefinition,
  result: Pick<EvaluationResult, 'primaryPersona' | 'finalOutcome'>,
  publicCode?: string,
): TimelineShareMessage {
  return {
    title: buildPersonaShareTitle(definition, result.primaryPersona, result.finalOutcome),
    query: shareQueryFor(definition, publicCode ? { publicCode } : {}),
    imageUrl: getPerformanceShareAsset(result.primaryPersona, 'timeline'),
  }
}

export function createRelationshipShareMessage(
  definition: V3TestDefinition,
  relationship: PairRelationship,
): ShareMessage {
  return {
    title: `笑死，跟同事对完口径，系统判我俩是「${relationship.title}」！`,
    path: sharePathFor(definition),
    imageUrl: PERFORMANCE_RELATIONSHIP_SHARE,
  }
}

export function appendPairCode(path: string, pairCode: string): string {
  const separator = path.includes('?') ? '&' : '?'
  return `${path}${separator}pairCode=${encodeURIComponent(pairCode)}`
}
