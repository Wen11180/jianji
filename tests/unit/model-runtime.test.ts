import { describe, expect, it } from 'vitest'
import { resolveModelRuntime } from '@shared/model-runtime'

describe('model runtime settings', () => {
  it('defaults to local CPU inference', () => {
    expect(resolveModelRuntime()).toMatchObject({
      mode: 'local',
      ready: true,
      device: 'cpu',
      computeType: 'int8'
    })
  })

  it('maps the GPU acceleration switch to a CUDA local runtime', () => {
    expect(resolveModelRuntime({ gpuAcceleration: 'on' })).toMatchObject({
      mode: 'local',
      ready: true,
      device: 'cuda',
      computeType: 'float16'
    })
  })

  it('keeps cloud mode explicit and does not expose the API key in resolved config', () => {
    const runtime = resolveModelRuntime({
      modelMode: 'cloud',
      cloudEndpoint: 'https://example.invalid/asr',
      cloudApiKey: 'secret-token'
    })

    expect(runtime).toMatchObject({
      mode: 'cloud',
      ready: true,
      endpoint: 'https://example.invalid/asr'
    })
    expect(JSON.stringify(runtime)).not.toContain('secret-token')
  })

  it('marks cloud mode as not ready when endpoint or key is missing', () => {
    expect(resolveModelRuntime({ modelMode: 'cloud', cloudEndpoint: 'https://example.invalid/asr' })).toMatchObject({
      mode: 'cloud',
      ready: false
    })
  })
})
