import type { TimeRange } from './types'

export type SmartEditMode =
  | 'vlog'
  | 'travel'
  | 'product-demo'
  | 'live-slice'
  | 'game-highlight'
  | 'course-slice'
  | 'podcast'
  | 'local-shop'
  | 'sports'

export interface SmartEditModePreset {
  id: SmartEditMode
  label: string
  targetSegmentCount: number
  targetSegmentMs: number
  keywords: string[]
  brollKeywords: string[]
}

export interface SmartEditSegment extends TimeRange {
  id: string
  transcript?: string
  visualLabels?: string[]
  energy?: number
  motion?: number
  productConfidence?: number
  faceConfidence?: number
  audioEvents?: string[]
}

export interface HighlightScore {
  segmentId: string
  score: number
  label: '高光' | '可用' | '普通'
  reasons: string[]
}

export type NarrativeRole = 'hook' | 'setup' | 'build' | 'climax' | 'resolution'

export interface NarrativeArcItem {
  role: NarrativeRole
  segmentId: string
}

export interface TitleSuggestionInput {
  topic: string
  mode: SmartEditMode
  highlightTexts: string[]
}

export interface CoverFrameCandidate {
  timeMs: number
  faceConfidence?: number
  productConfidence?: number
  textConfidence?: number
  sharpness?: number
  brightness?: number
}

export interface SelectedCoverFrame extends CoverFrameCandidate {
  score: number
}

export interface BrollCandidate extends TimeRange {
  id: string
  visualLabels?: string[]
  transcript?: string
}

export interface BrollMatch {
  brollId: string
  score: number
  reasons: string[]
}

export interface RoughCutPlan {
  mode: SmartEditMode
  title: string
  segmentIds: string[]
  score: number
  pacing: Array<{ segmentId: string; targetDurationMs: number; speed: number }>
}

export interface PacingPlanItem {
  segmentId: string
  targetDurationMs: number
  speed: number
}

export interface FinishedVideoScoreInput {
  durationMs: number
  selectedSegmentCount: number
  averageHighlightScore: number
  narrativeComplete: boolean
  hasTitle: boolean
  hasCover: boolean
  brollCoverage: number
  pacingVariance: number
}

export interface FinishedVideoScore {
  score: number
  grade: 'A' | 'B' | 'C' | 'D'
  issues: string[]
}

const MODE_PRESETS: SmartEditModePreset[] = [
  {
    id: 'vlog',
    label: 'Vlog 模式',
    targetSegmentCount: 5,
    targetSegmentMs: 5000,
    keywords: ['vlog', '日常', '今天', '感受', '生活', '朋友', '记录'],
    brollKeywords: ['street', 'food', 'room', 'daily', '环境', '路上']
  },
  {
    id: 'travel',
    label: '旅行模式',
    targetSegmentCount: 6,
    targetSegmentMs: 4500,
    keywords: ['旅行', '景点', '路线', '酒店', '出发', '攻略', '风景'],
    brollKeywords: ['landmark', 'landscape', 'hotel', 'map', '景点', '风景']
  },
  {
    id: 'product-demo',
    label: '商品讲解模式',
    targetSegmentCount: 4,
    targetSegmentMs: 4500,
    keywords: ['商品', '产品', '价格', '卖点', '一秒', '展开', '隔层', '效果', '收纳', '后备箱'],
    brollKeywords: ['product', 'hands', 'feature', 'price', 'before-after', 'detail']
  },
  {
    id: 'live-slice',
    label: '直播切片模式',
    targetSegmentCount: 6,
    targetSegmentMs: 3500,
    keywords: ['直播', '下单', '福利', '库存', '弹幕', '马上', '限时'],
    brollKeywords: ['product', 'chat', 'price', 'reaction']
  },
  {
    id: 'game-highlight',
    label: '游戏集锦模式',
    targetSegmentCount: 5,
    targetSegmentMs: 4000,
    keywords: ['击杀', '团战', '翻盘', '连招', '高能', '游戏', '胜利'],
    brollKeywords: ['kill', 'scoreboard', 'battle', 'skill', 'reaction']
  },
  {
    id: 'course-slice',
    label: '课程切片模式',
    targetSegmentCount: 4,
    targetSegmentMs: 6500,
    keywords: ['步骤', '方法', '重点', '案例', '公式', '课程', '总结'],
    brollKeywords: ['slide', 'diagram', 'note', 'screen', 'whiteboard']
  },
  {
    id: 'podcast',
    label: '播客模式',
    targetSegmentCount: 4,
    targetSegmentMs: 8000,
    keywords: ['观点', '故事', '问题', '嘉宾', '争议', '播客', '采访'],
    brollKeywords: ['speaker', 'reaction', 'wide', 'microphone']
  },
  {
    id: 'local-shop',
    label: '探店模式',
    targetSegmentCount: 5,
    targetSegmentMs: 4500,
    keywords: ['探店', '咖啡', '甜品', '环境', '门头', '推荐', '店'],
    brollKeywords: ['coffee', 'dessert', 'store', 'sign', 'menu', '环境', '甜品']
  },
  {
    id: 'sports',
    label: '体育模式',
    targetSegmentCount: 5,
    targetSegmentMs: 3500,
    keywords: ['进球', '得分', '冲刺', '防守', '比赛', '绝杀', '体育'],
    brollKeywords: ['score', 'goal', 'court', 'field', 'crowd', 'replay']
  }
]

export function listSmartEditModePresets(): SmartEditModePreset[] {
  return MODE_PRESETS.map((preset) => ({ ...preset, keywords: [...preset.keywords], brollKeywords: [...preset.brollKeywords] }))
}

export function scoreHighlights(segments: SmartEditSegment[], mode: SmartEditMode = 'vlog'): HighlightScore[] {
  const preset = getPreset(mode)

  return segments
    .map((segment) => {
      const keywordHits = countKeywordHits(segment, preset.keywords)
      const visualHits = countVisualHits(segment, preset.brollKeywords)
      const productScore = segment.productConfidence ?? (segment.visualLabels?.includes('product') ? 0.7 : 0)
      const eventScore = segment.audioEvents?.length ? 5 : 0
      const featureBonus = segment.visualLabels?.includes('feature') ? 10 : 0
      const score = Math.round(
        (segment.energy ?? 0) * 35
        + (segment.motion ?? 0) * 15
        + productScore * (mode === 'product-demo' ? 25 : 12)
        + keywordHits * 6
        + visualHits * 4
        + eventScore
        + featureBonus
      )

      const label: HighlightScore['label'] = score >= 75 ? '高光' : score >= 50 ? '可用' : '普通'

      return {
        segmentId: segment.id,
        score: clamp(score, 0, 100),
        label,
        reasons: highlightReasons(segment, keywordHits, visualHits, mode)
      }
    })
    .sort((left, right) => right.score - left.score || segmentStart(segments, left.segmentId) - segmentStart(segments, right.segmentId))
}

export function buildNarrativeArc(segments: SmartEditSegment[]): NarrativeArcItem[] {
  const sorted = [...segments].sort((left, right) => left.startMs - right.startMs)
  if (sorted.length === 0) {
    return []
  }

  const climax = [...sorted].sort((left, right) => climaxRank(right) - climaxRank(left))[0]
  const items: NarrativeArcItem[] = []
  addArcItem(items, 'hook', sorted[0])
  addArcItem(items, 'setup', sorted[1] ?? sorted[0])
  addArcItem(items, 'build', sorted[Math.max(0, sorted.findIndex((segment) => segment.id === climax.id) - 1)] ?? climax)
  addArcItem(items, 'climax', climax)
  addArcItem(items, 'resolution', sorted.at(-1) ?? climax)

  return items
}

export function suggestTitles(input: TitleSuggestionInput): string[] {
  const preset = getPreset(input.mode)
  const primaryHook = input.highlightTexts[0] ?? preset.label.replace('模式', '')
  const secondaryHook = input.highlightTexts[1] ?? '值得看完'

  return [
    `${input.topic}：${primaryHook}`,
    `${input.topic}｜${secondaryHook}`,
    `${preset.label.replace('模式', '')}：${input.topic}`
  ]
}

export function selectCoverFrame(candidates: CoverFrameCandidate[]): SelectedCoverFrame | undefined {
  return candidates
    .map((candidate) => {
      const brightnessScore = 1 - Math.min(1, Math.abs((candidate.brightness ?? 0.5) - 0.55) / 0.55)
      const confidenceBonus = (candidate.productConfidence ?? 0) >= 0.7 && (candidate.textConfidence ?? 0) >= 0.7 ? 5 : 0
      const score = Math.round(
        (candidate.faceConfidence ?? 0) * 15
        + (candidate.productConfidence ?? 0) * 35
        + (candidate.textConfidence ?? 0) * 20
        + (candidate.sharpness ?? 0) * 20
        + brightnessScore * 10
        + confidenceBonus
      )

      return { ...candidate, score: clamp(score, 0, 100) }
    })
    .sort((left, right) => right.score - left.score || left.timeMs - right.timeMs)[0]
}

export function matchBrollForSegment(
  segment: SmartEditSegment,
  candidates: BrollCandidate[],
  mode: SmartEditMode = 'vlog'
): BrollMatch[] {
  const preset = getPreset(mode)
  const sourceText = `${segment.transcript ?? ''} ${(segment.visualLabels ?? []).join(' ')}`.toLowerCase()

  return candidates
    .map((candidate) => {
      const candidateText = `${candidate.transcript ?? ''} ${(candidate.visualLabels ?? []).join(' ')}`.toLowerCase()
      const sharedLabels = (segment.visualLabels ?? []).filter((label) => candidate.visualLabels?.includes(label)).length
      const modeHits = preset.brollKeywords.filter((keyword) => {
        const normalizedKeyword = keyword.toLowerCase()
        return candidateText.includes(normalizedKeyword) && sourceText.includes(normalizedKeyword)
      }).length
      const transcriptHits = preset.keywords.filter((keyword) => sourceText.includes(keyword.toLowerCase()) && candidateText.includes(keyword.toLowerCase())).length
      const score = clamp(sharedLabels * 15 + modeHits * 12 + transcriptHits * 18, 0, 100)
      const reasons: string[] = []
      if (sharedLabels > 0) {
        reasons.push('视觉标签匹配')
      }
      if (modeHits > 0) {
        reasons.push('命中模式关键词')
      }
      if (transcriptHits > 0) {
        reasons.push('文案关键词匹配')
      }

      return { brollId: candidate.id, score, reasons }
    })
    .filter((match) => match.score > 0)
    .sort((left, right) => right.score - left.score || left.brollId.localeCompare(right.brollId))
}

export function compareRoughCutPlans(segments: SmartEditSegment[], modes: SmartEditMode[] = MODE_PRESETS.map((preset) => preset.id)): RoughCutPlan[] {
  return modes
    .map((mode) => {
      const preset = getPreset(mode)
      const scored = scoreHighlights(segments, mode)
      const selectedIds = scored
        .slice(0, preset.targetSegmentCount)
        .map((score) => score.segmentId)
      const orderedIds = [...segments]
        .sort((left, right) => left.startMs - right.startMs)
        .map((segment) => segment.id)
        .filter((id) => selectedIds.includes(id))
      const averageScore = average(scored.filter((score) => orderedIds.includes(score.segmentId)).map((score) => score.score))
      const modeFit = modeFitScore(segments, preset)

      return {
        mode,
        title: preset.label,
        segmentIds: orderedIds,
        score: Math.round(averageScore + modeFit),
        pacing: buildPacingPlan(segments.filter((segment) => orderedIds.includes(segment.id)), mode)
      }
    })
    .sort((left, right) => right.score - left.score || left.mode.localeCompare(right.mode))
}

export function buildPacingPlan(segments: SmartEditSegment[], mode: SmartEditMode): PacingPlanItem[] {
  const preset = getPreset(mode)

  return segments.map((segment) => {
    const originalDurationMs = Math.max(1, segment.endMs - segment.startMs)
    const targetDurationMs = Math.min(originalDurationMs, preset.targetSegmentMs)
    return {
      segmentId: segment.id,
      targetDurationMs,
      speed: rounded(originalDurationMs / targetDurationMs, 2)
    }
  })
}

export function scoreFinishedVideo(input: FinishedVideoScoreInput): FinishedVideoScore {
  const issues = finishedVideoIssues(input)
  const score = clamp(Math.round(
    input.averageHighlightScore * 0.5
    + (input.narrativeComplete ? 15 : 0)
    + (input.hasTitle ? 8 : 0)
    + (input.hasCover ? 8 : 0)
    + input.brollCoverage * 10
    + (1 - input.pacingVariance) * 8
    + (input.selectedSegmentCount >= 3 ? 4 : 0)
    - issues.length * 3
  ), 0, 100)

  return {
    score,
    grade: score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : 'D',
    issues
  }
}

function getPreset(mode: SmartEditMode): SmartEditModePreset {
  return MODE_PRESETS.find((preset) => preset.id === mode) ?? MODE_PRESETS[0]
}

function countKeywordHits(segment: SmartEditSegment, keywords: string[]): number {
  const text = (segment.transcript ?? '').toLowerCase()
  return keywords.filter((keyword) => text.includes(keyword.toLowerCase())).length
}

function countVisualHits(segment: SmartEditSegment, keywords: string[]): number {
  const labels = (segment.visualLabels ?? []).map((label) => label.toLowerCase())
  return keywords.filter((keyword) => labels.includes(keyword.toLowerCase())).length
}

function highlightReasons(segment: SmartEditSegment, keywordHits: number, visualHits: number, mode: SmartEditMode): string[] {
  const reasons: string[] = []
  if ((segment.energy ?? 0) >= 0.75) {
    reasons.push('能量高')
  }
  if (keywordHits > 0) {
    reasons.push('文案命中主题')
  }
  if (visualHits > 0) {
    reasons.push('画面素材匹配')
  }
  if (mode === 'product-demo' && ((segment.productConfidence ?? 0) >= 0.75 || segment.visualLabels?.includes('product'))) {
    reasons.push('商品信息清晰')
  }
  if (segment.audioEvents?.length) {
    reasons.push('音频事件突出')
  }

  return reasons
}

function segmentStart(segments: SmartEditSegment[], segmentId: string): number {
  return segments.find((segment) => segment.id === segmentId)?.startMs ?? 0
}

function climaxRank(segment: SmartEditSegment): number {
  return (segment.energy ?? 0) + (segment.motion ?? 0) * 0.2 + (segment.audioEvents?.length ? 0.25 : 0)
}

function addArcItem(items: NarrativeArcItem[], role: NarrativeRole, segment: SmartEditSegment): void {
  if (items.some((item) => item.segmentId === segment.id)) {
    return
  }

  items.push({ role, segmentId: segment.id })
}

function modeFitScore(segments: SmartEditSegment[], preset: SmartEditModePreset): number {
  const keywordHits = segments.reduce((sum, segment) => sum + countKeywordHits(segment, preset.keywords), 0)
  const visualHits = segments.reduce((sum, segment) => sum + countVisualHits(segment, preset.brollKeywords), 0)
  return Math.min(16, keywordHits * 1.5 + visualHits * 2)
}

function finishedVideoIssues(input: FinishedVideoScoreInput): string[] {
  const issues: string[] = []
  if (input.durationMs > 90_000) issues.push('成片时长偏长')
  if (input.averageHighlightScore < 60) issues.push('高光强度不足')
  if (!input.narrativeComplete) issues.push('叙事结构不完整')
  if (!input.hasTitle) issues.push('缺少标题')
  if (!input.hasCover) issues.push('缺少封面')
  if (input.brollCoverage < 0.35) issues.push('B-roll 覆盖不足')
  if (input.pacingVariance > 0.45) issues.push('节奏波动过大')

  return issues
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function rounded(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
