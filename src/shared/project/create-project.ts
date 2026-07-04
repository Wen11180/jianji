import type {
  ProjectAudioAnalysis,
  ProjectFile,
  ProjectSmartEditMode,
  ProjectSmartEditState
} from '../types'

export function createDefaultAudioAnalysisResult(): ProjectAudioAnalysis {
  return {
    bpm: 0,
    beatMarkersMs: [],
    lowEnergyRanges: [],
    events: [],
    chorusOrClimaxRanges: [],
    waveformPeaks: [],
    duckingAutomation: {
      enabled: false,
      reductionDb: 0,
      fadeMs: 0,
      keyframes: []
    },
    enhancementSummary: []
  }
}

export function createDefaultSmartEditState(mode: ProjectSmartEditMode = 'vlog'): ProjectSmartEditState {
  return {
    mode,
    highlightScores: [],
    narrativeArc: [],
    titleSuggestions: [],
    roughCutPlans: []
  }
}

export function createEmptyProject(name: string): ProjectFile {
  const now = new Date().toISOString()

  return {
    version: 2,
    name,
    createdAt: now,
    updatedAt: now,
    selectedTemplateId: 'talking-head',
    outputSettings: {
      aspectRatio: '9:16',
      aspectRatios: ['9:16'],
      durationLabel: '30-60 秒',
      transitionKind: 'cut',
      subtitlesEnabled: true,
      watermarkEnabled: true,
      platformPresetId: 'douyin',
      safeFrameEnabled: true,
      performanceMode: 'balanced'
    },
    runtimeSettings: {
      modelMode: 'local',
      gpuAcceleration: 'off',
      telemetryEnabled: false
    },
    media: [],
    tracks: [],
    markers: [],
    subtitles: [],
    speakers: [],
    multicam: {
      speakerCameraMediaIds: {}
    },
    productClips: [],
    exportHistory: [],
    audioAnalysis: createDefaultAudioAnalysisResult(),
    smartEdit: createDefaultSmartEditState(),
    settings: {
      width: 1920,
      height: 1080,
      frameRate: 30
    }
  }
}
