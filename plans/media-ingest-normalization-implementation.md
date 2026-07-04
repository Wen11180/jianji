# Media Ingest And Normalization Implementation Plan

## Phase 0: Current API References

Existing files to follow:

- `src/shared/types.ts`: project-facing media and timeline types.
- `src/main/services/ffmpeg-service.ts`: FFprobe/FFmpeg process boundary.
- `src/main/services/path-utils.ts`: binary path resolution.
- `src/main/ipc/register.ts`: IPC handler style and path assertions.
- `src/renderer/src/store/editor-store.ts`: import flow currently adds one `MediaAsset` at a time.
- `tests/integration/ffmpeg-service.test.ts`: real fixture integration style.

Anti-pattern guards:

- Do not replace the renderer workflow wholesale.
- Do not make UI depend on FFprobe JSON.
- Do not remove `MediaAsset.path`; existing export and preview code depend on it.
- Do not add AI/vision/multitrack behavior in this slice.

## Phase 1: Shared Types And Pure Helpers

What to implement:

- Extend `MediaAsset` with optional ingest metadata and working file fields.
- Add pure helper module for media kind detection, metadata parsing, and asset sorting.

Tests first:

- `detectMediaKind` returns `video`, `audio`, or `image` from probe stream data and extensions.
- `parseDetailedProbe` extracts container/codecs/sample rate/channels/creation time.
- `sortMediaAssets` sorts by `metadata.createdAt`, then filename.
- Old assets without new fields remain valid.

Verification:

- `npm test -- tests/unit/media-ingest.test.ts`

## Phase 2: FFmpeg Service Primitives

What to implement:

- Add a detailed probe method that returns raw-enough format/stream data for the ingest helper.
- Add normalization methods for video and audio.
- Add thumbnail extraction method.
- Keep `probe()` returning a backward-compatible `MediaAsset`.

Tests first:

- Integration test can inspect `fixtures/sample-10s.mp4`.
- Integration test can inspect `fixtures/sample-10s.wav`.
- Integration test can normalize a short video and probe the output duration.

Verification:

- `npm test -- tests/integration/ffmpeg-service.test.ts`

## Phase 3: MediaIngestService

What to implement:

- Add `src/main/services/media-ingest-service.ts`.
- `inspect(inputPath)` builds a full `MediaAsset`.
- `normalize(asset, options)` updates `workingFiles` and `ingestStatus`.
- `ingestMany(paths)` inspects and sorts assets.

Tests first:

- Service returns sorted assets from stubbed detailed probe results.
- Unsupported stream shapes produce a clear error.

Verification:

- `npm test -- tests/unit/media-ingest-service.test.ts`

## Phase 4: IPC And Import Flow

What to implement:

- Add IPC contract for ingesting selected media paths, or replace the internals of existing `probeMedia` with ingest inspection while keeping the API stable.
- Update renderer import flow to receive typed assets and add them in sorted order.
- Keep existing preview/export behavior using the first video asset.

Tests first:

- Store test proves adding audio/image does not create invalid video clips.
- Store test proves first imported video remains active media.

Verification:

- `npm test -- tests/unit/workbench.test.ts tests/unit/media-ingest.test.ts`

## Phase 5: Full Verification

Run:

- `npm run typecheck`
- `npm test`

Completion notes must include:

- What part of the full objective this advances.
- What remains incomplete: multitrack composition, transitions, ducking, visual/audio intelligence, and vertical scenario modules.
