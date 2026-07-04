import { describe, expect, it } from 'vitest'
import { formatMissingFixtureMessage, listTestFixtures, testFixtureCatalog } from '@shared/fixture-catalog'

describe('test fixture catalog', () => {
  it('documents the generated video and audio fixtures used by regression tests', () => {
    expect(testFixtureCatalog.map((fixture) => fixture.path)).toEqual([
      'fixtures/sample-10s.mp4',
      'fixtures/sample-10s.wav'
    ])
  })

  it('filters fixtures by media kind', () => {
    expect(listTestFixtures('video')).toEqual([
      expect.objectContaining({
        id: 'sample-10s-video',
        kind: 'video',
        durationMs: 10_000
      })
    ])
  })

  it('explains how to generate missing fixtures', () => {
    expect(formatMissingFixtureMessage('fixtures/sample-10s.mp4')).toBe(
      'Missing test fixture: fixtures/sample-10s.mp4. Run `npm run fixtures` before export regression or benchmark commands.'
    )
  })
})
