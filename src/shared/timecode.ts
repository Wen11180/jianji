export function formatFrameTimecode(timeMs: number, frameRate: number): string {
  const actualFrameRate = Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 30
  const nominalFrameRate = Math.max(1, Math.round(actualFrameRate))
  const safeTimeMs = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0
  const totalFrames = Math.floor((safeTimeMs / 1000) * actualFrameRate)
  const frames = totalFrames % nominalFrameRate
  const totalSeconds = Math.floor(totalFrames / nominalFrameRate)
  const seconds = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minutes = totalMinutes % 60
  const hours = Math.floor(totalMinutes / 60)

  return [hours, minutes, seconds, frames]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}
