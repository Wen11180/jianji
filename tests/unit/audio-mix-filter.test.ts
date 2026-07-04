import { describe, expect, it } from 'vitest'
import { buildAudioMixFilter } from '@main/services/audio-mix-filter'

describe('audio mix filter', () => {
  it('builds ffmpeg filter_complex for delayed timeline audio segments', () => {
    const filter = buildAudioMixFilter([
      {
        inputPath: 'music.wav',
        startMs: 1000,
        endMs: 4000,
        timelineStartMs: 2000,
        volume: 0.35
      },
      {
        inputPath: 'sfx.wav',
        startMs: 0,
        endMs: 500,
        timelineStartMs: 4500
      }
    ])

    expect(filter.inputArgs).toEqual(['-i', 'music.wav', '-i', 'sfx.wav'])
    expect(filter.filterComplex).toBe([
      '[1:a]atrim=start=1:end=4,asetpts=PTS-STARTPTS,volume=0.35,adelay=2000|2000[a0]',
      '[2:a]atrim=start=0:end=0.5,asetpts=PTS-STARTPTS,volume=1,adelay=4500|4500[a1]',
      '[0:a][a0][a1]amix=inputs=3:duration=first:dropout_transition=0[aout]'
    ].join(';'))
    expect(filter.outputLabel).toBe('[aout]')
  })

  it('lowers timeline audio during overlapping voice windows', () => {
    const filter = buildAudioMixFilter([
      {
        inputPath: 'music.wav',
        startMs: 0,
        endMs: 5000,
        timelineStartMs: 2000,
        volume: 0.5,
        duckingWindows: [
          { startMs: 2500, endMs: 3400 },
          { startMs: 6000, endMs: 8000 }
        ]
      }
    ])

    expect(filter.filterComplex).toBe([
      "[1:a]atrim=start=0:end=5,asetpts=PTS-STARTPTS,volume='if(between(t,0.5,1.4)+between(t,4,5),0.175,0.5)':eval=frame,adelay=2000|2000[a0]",
      '[0:a][a0]amix=inputs=2:duration=first:dropout_transition=0[aout]'
    ].join(';'))
  })
})
