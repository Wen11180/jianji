import type { AiRecommendation, ClipTemplateId, ProductClip } from './types'

interface TemplateDefinition {
  id: ClipTemplateId
  name: string
  summary: string
  recommendations: Array<Pick<AiRecommendation, 'title' | 'reason' | 'startMs' | 'endMs'>>
}

export const CLIP_TEMPLATES: TemplateDefinition[] = [
  {
    id: 'talking-head',
    name: '口播切片',
    summary: '适合知识口播、课程切片、访谈内容',
    recommendations: [
      { startMs: 12_000, endMs: 45_000, title: '普通人怎么用 AI 做副业', reason: '开头冲突强，适合短视频传播' },
      { startMs: 70_000, endMs: 112_000, title: '新手最容易踩的坑', reason: '适合知识类账号切片' },
      { startMs: 200_000, endMs: 250_000, title: '这个方法很多人不知道', reason: '信息密度高，适合做爆点内容' }
    ]
  },
  {
    id: 'ecommerce-mix',
    name: '商品混剪',
    summary: '适合电商产品、带货视频、外贸素材',
    recommendations: [
      { startMs: 8_000, endMs: 36_000, title: '产品卖点三连击', reason: '信息集中，适合做开场钩子' },
      { startMs: 48_000, endMs: 88_000, title: '用户最关心的价格对比', reason: '转化意图明确，适合带货视频' },
      { startMs: 126_000, endMs: 170_000, title: '使用前后效果展示', reason: '视觉差异明显，适合混剪成片' }
    ]
  },
  {
    id: 'graphic-story',
    name: '图文成片',
    summary: '适合小红书笔记、情感文案、知识卡片',
    recommendations: [
      { startMs: 6_000, endMs: 34_000, title: '一句话讲清核心观点', reason: '主题明确，适合图文开篇' },
      { startMs: 42_000, endMs: 79_000, title: '三个步骤快速复盘', reason: '结构清晰，适合知识卡片' },
      { startMs: 96_000, endMs: 138_000, title: '结尾金句包装', reason: '情绪记忆点强，适合收尾传播' }
    ]
  }
]

export function getTemplateSummary(templateId: ClipTemplateId): string {
  return getTemplate(templateId).summary
}

export function getTemplateRecommendations(templateId: ClipTemplateId, durationMs: number): AiRecommendation[] {
  const duration = Math.max(durationMs, 30_000)
  const template = getTemplate(templateId)
  const clipCount = template.recommendations.length

  // 将视频时长分成 clipCount 个不重叠的区间
  const segmentLength = Math.floor(duration / (clipCount + 1))

  return template.recommendations.map((item, index) => {
    // 每个片段占据一个独立的时间区间
    const segmentStart = segmentLength * (index + 1) - segmentLength + 3_000
    const segmentEnd = segmentLength * (index + 1)

    const startMs = Math.max(0, Math.min(segmentStart, duration - 8_000))
    const endMs = Math.min(segmentEnd, duration)

    return {
      id: `${templateId}-${index + 1}`,
      templateId,
      startMs,
      endMs: Math.max(startMs + 8_000, endMs),
      title: item.title,
      reason: item.reason
    }
  })
}

export function productClipFromRecommendation(recommendation: AiRecommendation, index: number): ProductClip {
  return {
    id: createId(),
    name: `clip_${String(index + 1).padStart(2, '0')}`,
    title: recommendation.title,
    reason: recommendation.reason,
    startMs: recommendation.startMs,
    endMs: recommendation.endMs,
    status: 'pending',
    sourceRecommendationId: recommendation.id
  }
}

function getTemplate(templateId: ClipTemplateId): TemplateDefinition {
  return CLIP_TEMPLATES.find((template) => template.id === templateId) ?? CLIP_TEMPLATES[0]
}

function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `clip-${Date.now()}-${Math.random().toString(16).slice(2)}`
}
