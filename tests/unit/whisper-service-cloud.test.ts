import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import { WhisperService } from '@main/services/whisper-service'

describe('WhisperService cloud mode', () => {
  it('reports configured cloud transcription as ready', async () => {
    const service = createCloudService(async () => new Response())

    await expect(service.getStatus()).resolves.toMatchObject({
      ready: true,
      engine: 'cloud',
      executablePath: 'https://cloud.example/transcribe'
    })
  })

  it('uploads media and accepts cloud subtitle cues', async () => {
    const workDir = join(tmpdir(), `whisper-cloud-test-${Date.now()}`)
    const mediaPath = join(workDir, 'sample.wav')
    await mkdir(workDir, { recursive: true })
    await writeFile(mediaPath, new Uint8Array([1, 2, 3, 4]))

    try {
      let authorization = ''
      let uploadedFileName = ''
      const service = createCloudService(async (_input, init) => {
        authorization = new Headers(init?.headers).get('authorization') ?? ''
        const body = init?.body as FormData
        uploadedFileName = (body.get('file') as unknown as { name: string }).name

        return Response.json({
          cues: [
            { id: 'cloud-1', startMs: 0, endMs: 1500, text: '云端字幕' }
          ]
        })
      })

      await expect(service.transcribe(mediaPath)).resolves.toMatchObject({
        engine: 'cloud',
        quality: 'good',
        cues: [
          { id: 'cloud-1', startMs: 0, endMs: 1500, text: '云端字幕' }
        ]
      })
      expect(authorization).toBe('Bearer cloud-secret')
      expect(uploadedFileName).toBe('sample.wav')
    } finally {
      await rm(workDir, { recursive: true, force: true })
    }
  })
})

function createCloudService(fetchImplementation: typeof fetch): WhisperService {
  return new WhisperService({} as never, {} as never, {
    settings: {
      modelMode: 'cloud',
      cloudEndpoint: 'https://cloud.example/transcribe',
      cloudApiKey: 'cloud-secret',
      language: 'zh'
    },
    fetch: fetchImplementation
  })
}
