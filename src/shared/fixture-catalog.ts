import type { MediaKind } from './types'

export interface TestFixture {
  id: string
  path: string
  kind: MediaKind
  durationMs: number
}

export const testFixtureCatalog: TestFixture[] = [
  {
    id: 'sample-10s-video',
    path: 'fixtures/sample-10s.mp4',
    kind: 'video',
    durationMs: 10_000
  },
  {
    id: 'sample-10s-audio',
    path: 'fixtures/sample-10s.wav',
    kind: 'audio',
    durationMs: 10_000
  }
]

export function listTestFixtures(kind?: MediaKind): TestFixture[] {
  return kind
    ? testFixtureCatalog.filter((fixture) => fixture.kind === kind)
    : [...testFixtureCatalog]
}

export function formatMissingFixtureMessage(path: string): string {
  return `Missing test fixture: ${path}. Run \`npm run fixtures\` before export regression or benchmark commands.`
}
