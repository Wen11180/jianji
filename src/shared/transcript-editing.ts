import type { SpeakerProfile, SubtitleCue, SubtitleWord, TimeRange } from './types'

const DEFAULT_FILLER_WORDS = ['嗯', '啊', '然后']

export interface FillerCleanupResult {
  cues: SubtitleCue[]
  cutRanges: TimeRange[]
  removedWordCount: number
}

export interface PauseCompressionOptions {
  minPauseMs: number
  targetPauseMs: number
}

export interface PauseCompressionResult {
  cutRanges: TimeRange[]
  compressedCount: number
  totalRemovedMs: number
}

export type SpeechMistakeKind = 'repeated-sentence' | 'restart' | 'fragment'

export interface SpeechMistake extends TimeRange {
  cueId: string
  kind: SpeechMistakeKind
  label: string
  reason: string
  confidence: number
}

export interface SpeakerDiarizationResult {
  cues: SubtitleCue[]
  speakers: SpeakerProfile[]
}

export function cleanFillerWords(cues: SubtitleCue[], fillerWords: string[] = DEFAULT_FILLER_WORDS): FillerCleanupResult {
  const cleanedCues: SubtitleCue[] = []
  const cutRanges: TimeRange[] = []
  let removedWordCount = 0

  for (const cue of cues) {
    if (cue.words?.length) {
      const keptWords = cue.words.filter((word) => {
        const isFiller = isFillerWord(word.text, fillerWords)
        if (isFiller) {
          cutRanges.push({ startMs: word.startMs, endMs: word.endMs })
          removedWordCount += 1
        }
        return !isFiller
      })

      if (keptWords.length === 0) {
        continue
      }

      cleanedCues.push({
        ...cue,
        startMs: Math.min(...keptWords.map((word) => word.startMs)),
        endMs: Math.max(...keptWords.map((word) => word.endMs)),
        text: joinSubtitleWords(keptWords, /\s/.test(cue.text)),
        words: keptWords
      })
      continue
    }

    const text = removeFillerWords(cue.text, fillerWords)
    if (!text) {
      cutRanges.push({ startMs: cue.startMs, endMs: cue.endMs })
      removedWordCount += 1
      continue
    }

    cleanedCues.push({ ...cue, text })
  }

  return {
    cues: cleanedCues,
    cutRanges,
    removedWordCount
  }
}

export function detectSpeechMistakes(cues: SubtitleCue[]): SpeechMistake[] {
  const issues: SpeechMistake[] = []
  const sortedCues = [...cues].sort((left, right) => left.startMs - right.startMs)

  for (let index = 0; index < sortedCues.length; index += 1) {
    const cue = sortedCues[index]
    const previous = sortedCues[index - 1]
    const text = normalizeTranscriptText(cue.text)
    const previousText = previous ? normalizeTranscriptText(previous.text) : ''

    if (previous && text.length >= 2 && text === previousText) {
      issues.push({
        cueId: cue.id,
        kind: 'repeated-sentence',
        label: '重复句',
        startMs: cue.startMs,
        endMs: cue.endMs,
        reason: '与上一句内容重复',
        confidence: 0.95
      })
      continue
    }

    if (previous && previousText.length >= 4 && text.startsWith(previousText) && text.length - previousText.length >= 2) {
      issues.push({
        cueId: previous.id,
        kind: 'restart',
        label: '重说句',
        startMs: previous.startMs,
        endMs: previous.endMs,
        reason: '下一句像是对这一句的完整重说',
        confidence: 0.8
      })
    }

    if (isLikelyFragment(text)) {
      issues.push({
        cueId: cue.id,
        kind: 'fragment',
        label: '半句话',
        startMs: cue.startMs,
        endMs: cue.endMs,
        reason: '短句缺少完整语义，可能是半句话',
        confidence: 0.65
      })
    }
  }

  return dedupeSpeechIssues(issues)
}

export function diarizeTranscriptSpeakers(cues: SubtitleCue[]): SpeakerDiarizationResult {
  const speakerIdsByName = new Map<string, string>()
  const cueCountsById = new Map<string, number>()
  const speakerNamesById = new Map<string, string>()

  const nextCues = cues.map((cue) => {
    const match = cue.text.match(/^([^：:\n]{1,12})[：:]\s*(.+)$/)
    if (!match) {
      return cue
    }

    const name = match[1].trim()
    const text = match[2].trim()
    const speakerId = speakerIdsByName.get(name) ?? `speaker-${speakerIdsByName.size + 1}`
    speakerIdsByName.set(name, speakerId)
    speakerNamesById.set(speakerId, name)
    cueCountsById.set(speakerId, (cueCountsById.get(speakerId) ?? 0) + 1)

    return {
      ...cue,
      text,
      speakerId,
      speakerName: name
    }
  })

  const speakers = [...speakerNamesById.entries()].map(([id, name]) => ({
    id,
    name,
    cueCount: cueCountsById.get(id) ?? 0
  }))

  return { cues: nextCues, speakers }
}

export function buildPauseCompressionRanges(cues: SubtitleCue[], options: PauseCompressionOptions = { minPauseMs: 800, targetPauseMs: 500 }): PauseCompressionResult {
  const items = cues
    .flatMap((cue) => cue.words?.length ? cue.words : [cue])
    .map((item) => ({ startMs: item.startMs, endMs: item.endMs }))
    .filter((item) => item.endMs > item.startMs)
    .sort((left, right) => left.startMs - right.startMs)

  const cutRanges: TimeRange[] = []
  for (let index = 1; index < items.length; index += 1) {
    const previous = items[index - 1]
    const current = items[index]
    const pauseMs = current.startMs - previous.endMs
    if (pauseMs <= options.minPauseMs || pauseMs <= options.targetPauseMs) {
      continue
    }

    cutRanges.push({
      startMs: previous.endMs + options.targetPauseMs,
      endMs: current.startMs
    })
  }

  return {
    cutRanges,
    compressedCount: cutRanges.length,
    totalRemovedMs: cutRanges.reduce((sum, range) => sum + range.endMs - range.startMs, 0)
  }
}

export function buildKeepRangesFromDeletedTranscriptRanges(durationMs: number, deletedRanges: TimeRange[]): TimeRange[] {
  if (durationMs <= 0) {
    return []
  }

  const mergedDeletedRanges = mergeRanges(deletedRanges, durationMs)
  const keepRanges: TimeRange[] = []
  let cursorMs = 0

  for (const range of mergedDeletedRanges) {
    if (range.startMs > cursorMs) {
      keepRanges.push({ startMs: cursorMs, endMs: range.startMs })
    }
    cursorMs = Math.max(cursorMs, range.endMs)
  }

  if (cursorMs < durationMs) {
    keepRanges.push({ startMs: cursorMs, endMs: durationMs })
  }

  return keepRanges
}

export function removeRangesFromKeepRanges(keepRanges: TimeRange[], deletedRanges: TimeRange[]): TimeRange[] {
  const normalizedKeepRanges = mergeOpenRanges(keepRanges)
  const normalizedDeletedRanges = mergeOpenRanges(deletedRanges)

  return normalizedKeepRanges.flatMap((keepRange) => {
    let fragments = [keepRange]

    for (const deletedRange of normalizedDeletedRanges) {
      fragments = fragments.flatMap((fragment) => subtractRange(fragment, deletedRange))
    }

    return fragments
  })
}

function removeFillerWords(text: string, fillerWords: string[]): string {
  let cleaned = text
  for (const word of fillerWords) {
    cleaned = cleaned.replace(new RegExp(escapeRegExp(word), 'g'), '')
  }

  return cleaned
    .replace(/[，,。.!！?？、]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function isFillerWord(text: string, fillerWords: string[]): boolean {
  const normalized = text.replace(/[，,。.!！?？、\s]+/g, '')
  return fillerWords.includes(normalized)
}

function normalizeTranscriptText(text: string): string {
  return text.replace(/[，,。.!！?？、\s]+/g, '')
}

function isLikelyFragment(text: string): boolean {
  return ['但是', '然后', '所以', '因为', '就是', '那个', '这个'].includes(text)
}

function dedupeSpeechIssues(issues: SpeechMistake[]): SpeechMistake[] {
  const seen = new Set<string>()
  return issues.filter((issue) => {
    const key = `${issue.cueId}:${issue.kind}`
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

function joinSubtitleWords(words: SubtitleWord[], preserveSpaces: boolean): string {
  const containsLatinText = words.some((word) => /[A-Za-z0-9]/.test(word.text))
  return words.map((word) => word.text).join(preserveSpaces || containsLatinText ? ' ' : '')
}

function mergeRanges(ranges: TimeRange[], durationMs: number): TimeRange[] {
  const sorted = ranges
    .map((range) => ({
      startMs: Math.max(0, Math.min(durationMs, range.startMs)),
      endMs: Math.max(0, Math.min(durationMs, range.endMs))
    }))
    .filter((range) => range.endMs > range.startMs)
    .sort((a, b) => a.startMs - b.startMs)

  const merged: TimeRange[] = []
  for (const range of sorted) {
    const previous = merged.at(-1)
    if (previous && range.startMs <= previous.endMs) {
      previous.endMs = Math.max(previous.endMs, range.endMs)
      continue
    }

    merged.push({ ...range })
  }

  return merged
}

function mergeOpenRanges(ranges: TimeRange[]): TimeRange[] {
  const sorted = ranges
    .filter((range) => range.endMs > range.startMs)
    .sort((a, b) => a.startMs - b.startMs)

  const merged: TimeRange[] = []
  for (const range of sorted) {
    const previous = merged.at(-1)
    if (previous && range.startMs <= previous.endMs) {
      previous.endMs = Math.max(previous.endMs, range.endMs)
      continue
    }

    merged.push({ ...range })
  }

  return merged
}

function subtractRange(range: TimeRange, deletedRange: TimeRange): TimeRange[] {
  if (deletedRange.endMs <= range.startMs || deletedRange.startMs >= range.endMs) {
    return [range]
  }

  const result: TimeRange[] = []
  if (deletedRange.startMs > range.startMs) {
    result.push({ startMs: range.startMs, endMs: Math.min(deletedRange.startMs, range.endMs) })
  }
  if (deletedRange.endMs < range.endMs) {
    result.push({ startMs: Math.max(deletedRange.endMs, range.startMs), endMs: range.endMs })
  }

  return result
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
