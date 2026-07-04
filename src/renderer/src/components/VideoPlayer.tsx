import { useEffect, useMemo, useRef, useState } from 'react'
import {
  nextShuttleRate,
  resolveTimelinePlaybackTarget,
  stepTimelineFrame,
  type ShuttleRate,
  type TimelinePlaybackItem,
  type TimelinePlaybackTarget,
  type TransportCommand
} from '@shared/timeline-playback'
import { toFileUrl } from '@renderer/utils/file-url'
import type { ProductClip } from '@shared/types'

interface VideoPlayerProps {
  program: TimelinePlaybackItem[]
  durationMs: number
  frameRate: number
  currentTimeMs: number
  transportCommand?: TransportCommand
  previewPath?: string
  onTimeUpdate: (timeMs: number) => void
  onStatusChange?: (status: string, tone?: 'normal' | 'success' | 'error') => void
  previewClip?: ProductClip | null
  onPreviewEnd?: () => void
}

export function VideoPlayer(props: VideoPlayerProps): JSX.Element {
  const videoRef = useRef<HTMLVideoElement>(null)
  const shuttleRateRef = useRef<ShuttleRate>(0)
  const reverseTimerRef = useRef<number>()
  const resumeAfterSourceChangeRef = useRef(false)
  const lastCommandIdRef = useRef<number>()
  const currentProjectTimeRef = useRef(props.currentTimeMs)
  const previousPreviewClipRef = useRef<ProductClip | null>(null)
  const missingStatusKeyRef = useRef<string>()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const timelineTarget = useMemo(() => {
    if (props.previewClip || props.program.length === 0) {
      return undefined
    }

    return resolveTimelinePlaybackTarget(props.program, props.currentTimeMs)
  }, [props.currentTimeMs, props.previewClip, props.program])

  const sourcePath = resolveSourcePath({
    previewClip: props.previewClip,
    previewPath: props.previewPath,
    program: props.program,
    target: timelineTarget
  })
  const videoSrc = sourcePath ? toFileUrl(sourcePath) : null
  const hasTimelineProgram = props.program.length > 0
  const isMissingTimelineSource = Boolean(timelineTarget && (timelineTarget.missingMedia || !timelineTarget.mediaPath))
  const isTimelineGap = hasTimelineProgram && !timelineTarget

  useEffect(() => {
    currentProjectTimeRef.current = props.currentTimeMs
  }, [props.currentTimeMs])

  useEffect(() => {
    setError(null)
    setIsLoading(Boolean(videoSrc))
  }, [videoSrc])

  useEffect(() => {
    if (!isMissingTimelineSource || !timelineTarget) {
      missingStatusKeyRef.current = undefined
      return
    }

    const key = `${timelineTarget.clipId}:${timelineTarget.timelineStartMs}`
    if (missingStatusKeyRef.current !== key) {
      missingStatusKeyRef.current = key
      props.onStatusChange?.('预览素材缺失', 'error')
    }
  }, [isMissingTimelineSource, props.onStatusChange, timelineTarget])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !videoSrc) {
      return
    }

    if (props.previewClip) {
      if (props.previewClip !== previousPreviewClipRef.current) {
        video.currentTime = props.previewClip.startMs / 1000
        void startVideo(1, `正在预览 ${props.previewClip.name}`)
      }
      previousPreviewClipRef.current = props.previewClip
      return
    }

    previousPreviewClipRef.current = null

    if (timelineTarget && !isMissingTimelineSource) {
      setVideoTime(video, timelineTarget.sourceTimeMs)
      return
    }

    if (!hasTimelineProgram) {
      setVideoTime(video, props.currentTimeMs)
    }
  }, [
    hasTimelineProgram,
    isMissingTimelineSource,
    props.currentTimeMs,
    props.previewClip,
    timelineTarget,
    videoSrc
  ])

  useEffect(() => {
    const command = props.transportCommand
    if (!command || props.previewClip || lastCommandIdRef.current === command.id) {
      return
    }

    lastCommandIdRef.current = command.id

    switch (command.type) {
      case 'pause':
        pauseTransport()
        break
      case 'toggle-play':
        if (shuttleRateRef.current === 0) {
          void startForward(1)
        } else {
          pauseTransport()
        }
        break
      case 'shuttle-forward': {
        const rate = nextShuttleRate(shuttleRateRef.current, 1)
        void startForward(rate === 1 || rate === 2 || rate === 4 ? rate : 1)
        break
      }
      case 'shuttle-reverse': {
        const rate = nextShuttleRate(shuttleRateRef.current, -1)
        startReverse(rate === -1 || rate === -2 || rate === -4 ? rate : -1)
        break
      }
      case 'step-frame':
        pauseTransport()
        seekProjectTime(stepTimelineFrame(props.currentTimeMs, command.direction, props.frameRate, props.durationMs))
        break
      case 'seek':
        seekProjectTime(command.timeMs)
        break
    }
  }, [props.currentTimeMs, props.durationMs, props.frameRate, props.previewClip, props.transportCommand])

  useEffect(() => () => stopReverse(), [])

  function clampProjectTime(timeMs: number): number {
    return Math.min(Math.max(0, props.durationMs), Math.max(0, timeMs))
  }

  function emitProjectTime(timeMs: number): void {
    const clampedTimeMs = clampProjectTime(timeMs)
    currentProjectTimeRef.current = clampedTimeMs
    props.onTimeUpdate(clampedTimeMs)
  }

  function seekProjectTime(timeMs: number): void {
    emitProjectTime(timeMs)
  }

  function stopReverse(): void {
    if (reverseTimerRef.current !== undefined) {
      window.clearInterval(reverseTimerRef.current)
      reverseTimerRef.current = undefined
    }
  }

  function pauseTransport(): void {
    stopReverse()
    shuttleRateRef.current = 0
    const video = videoRef.current
    if (video) {
      video.playbackRate = 1
      video.pause()
    }
  }

  async function startVideo(rate: 1 | 2 | 4, status?: string): Promise<void> {
    const video = videoRef.current
    if (!video) {
      return
    }

    video.playbackRate = rate
    try {
      await video.play()
      if (status) {
        props.onStatusChange?.(status, 'normal')
      }
    } catch {
      props.onStatusChange?.('视频播放失败', 'error')
    }
  }

  async function startForward(rate: 1 | 2 | 4): Promise<void> {
    stopReverse()
    shuttleRateRef.current = rate
    await startVideo(rate)
  }

  function startReverse(rate: -1 | -2 | -4): void {
    const video = videoRef.current
    if (video) {
      video.pause()
      video.playbackRate = 1
    }

    stopReverse()
    shuttleRateRef.current = rate
    let previousTickMs = Date.now()
    reverseTimerRef.current = window.setInterval(() => {
      const now = Date.now()
      const elapsedMs = Math.max(40, now - previousTickMs)
      previousTickMs = now
      const nextTimeMs = currentProjectTimeRef.current + elapsedMs * rate
      emitProjectTime(nextTimeMs)
      if (nextTimeMs <= 0) {
        pauseTransport()
      }
    }, 40)
  }

  function handleLoadedMetadata(): void {
    const video = videoRef.current
    if (!video) {
      return
    }

    setIsLoading(false)
    setError(null)

    if (props.previewClip) {
      video.currentTime = props.previewClip.startMs / 1000
    } else if (timelineTarget && !isMissingTimelineSource) {
      setVideoTime(video, timelineTarget.sourceTimeMs)
      if (resumeAfterSourceChangeRef.current) {
        resumeAfterSourceChangeRef.current = false
        const rate = shuttleRateRef.current > 0 ? shuttleRateRef.current : 1
        void startForward(rate as 1 | 2 | 4)
      }
    } else if (!hasTimelineProgram) {
      setVideoTime(video, props.currentTimeMs)
    }

    props.onStatusChange?.('视频已加载，可开始播放', 'success')
  }

  function handleCanPlay(): void {
    setIsLoading(false)
  }

  function handlePlay(): void {
    if (!props.previewClip) {
      props.onStatusChange?.('正在播放视频', 'normal')
    }
  }

  function handleTimeUpdate(event: React.SyntheticEvent<HTMLVideoElement>): void {
    const video = event.currentTarget
    const sourceTimeMs = video.currentTime * 1000

    if (props.previewClip) {
      props.onTimeUpdate(sourceTimeMs)
      if (sourceTimeMs >= props.previewClip.endMs) {
        video.pause()
        previousPreviewClipRef.current = null
        props.onPreviewEnd?.()
        props.onStatusChange?.('片段预览结束', 'success')
      }
      return
    }

    if (timelineTarget && !isMissingTimelineSource) {
      if (sourceTimeMs >= timelineTarget.sourceEndMs) {
        video.pause()
        resumeAfterSourceChangeRef.current = shuttleRateRef.current > 0
        emitProjectTime(timelineTarget.timelineEndMs)
        return
      }

      emitProjectTime(timelineTarget.timelineStartMs + sourceTimeMs - timelineTarget.sourceStartMs)
      return
    }

    if (!hasTimelineProgram) {
      props.onTimeUpdate(sourceTimeMs)
    }
  }

  function handleError(event: React.SyntheticEvent<HTMLVideoElement>): void {
    const video = event.currentTarget
    const errorCode = video.error?.code
    let friendlyError = '视频加载失败'
    if (errorCode === 1) friendlyError = '视频加载被中止'
    else if (errorCode === 2) friendlyError = '视频加载失败：网络错误'
    else if (errorCode === 3) friendlyError = '视频加载失败：解码错误'
    else if (errorCode === 4) friendlyError = '视频加载失败：格式不支持或路径不可访问'

    setError(friendlyError)
    setIsLoading(false)
    props.onStatusChange?.(friendlyError, 'error')
  }

  if (!videoSrc) {
    return (
      <div className="flex h-full items-center justify-center bg-stone-950 text-sm text-stone-300">
        {isTimelineGap || isMissingTimelineSource ? '暂无可预览画面' : '未导入视频'}
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center bg-stone-950">
        <div className="text-center">
          <div className="text-sm text-red-400">{error}</div>
          <div className="mt-2 max-w-md truncate text-xs text-stone-500">文件路径：{sourcePath}</div>
        </div>
      </div>
    )
  }

  return (
    <div className="video-stage">
      {isLoading ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0f172a]/80">
          <div className="text-sm text-stone-300">正在加载视频...</div>
        </div>
      ) : null}
      <video
        ref={videoRef}
        data-testid="program-monitor-video"
        src={videoSrc}
        controls
        preload="metadata"
        playsInline
        className="video-stage-player"
        onLoadedMetadata={handleLoadedMetadata}
        onCanPlay={handleCanPlay}
        onPlay={handlePlay}
        onPause={() => undefined}
        onError={handleError}
        onTimeUpdate={handleTimeUpdate}
      />
    </div>
  )
}

function resolveSourcePath(input: {
  previewClip?: ProductClip | null
  previewPath?: string
  program: TimelinePlaybackItem[]
  target?: TimelinePlaybackTarget
}): string | undefined {
  if (input.previewClip) {
    return input.previewPath
  }

  if (input.program.length > 0) {
    if (!input.target || input.target.missingMedia) {
      return undefined
    }

    return input.target.mediaPath
  }

  return input.previewPath
}

function setVideoTime(video: HTMLVideoElement, timeMs: number): void {
  const nextSeconds = Math.max(0, timeMs) / 1000
  if (Math.abs(video.currentTime - nextSeconds) > 0.02) {
    video.currentTime = nextSeconds
  }
}
