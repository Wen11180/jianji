# Media Ingest And Normalization Design

## Purpose

The full automatic editing goal needs a stable media skeleton before higher-level analysis can be reliable. The current app imports paths, probes basic video fields, and edits one main video. This slice adds a typed ingest layer that can accept video, audio, and images, extract richer metadata, and create normalized working assets without changing the original files.

## Current State

- `README.md` states the app is a single-main-video MVP.
- `MediaAsset` only stores `id`, `path`, `kind`, `durationMs`, `width`, `height`, and `fps`.
- `FfmpegService.probe()` assumes the asset is video because it only reads the first video stream.
- Existing export, subtitle, and product-clip workflows depend on the existing `MediaAsset.path` field.

## Scope

This slice implements the foundation for the objective's "multi-format compatibility and preprocessing" requirement.

In scope:

- Detect imported media kind from streams and file extensions: video, audio, image.
- Extract stable metadata: container, video codec, audio codec, duration, dimensions, fps, sample rate, channels, creation time, GPS if FFprobe exposes it.
- Add ingest state to each asset: original path, normalized working path, proxy/thumbnail path when available, and status.
- Normalize working copies:
  - Video: constant-frame-rate MP4, H.264 video, AAC audio.
  - Audio: 48 kHz stereo WAV working copy.
  - Image: timeline-safe still image record, with thumbnail generation when possible.
- Preserve backward compatibility with existing `.veproj` files.
- Sort imported media by captured/created time when available, then by file name.
- Keep existing single-main-video UI and export behavior working.

Out of scope:

- Full multi-track compositing.
- Transition rendering.
- Audio ducking.
- Scene detection, OCR, face tracking, highlight scoring, or semantic B-roll matching.
- Text-based video editing.
- Smart vertical reframing.

## Data Model

`MediaAsset` remains the project-facing asset type and is extended in place:

```ts
export type MediaIngestStatus = 'original' | 'normalized' | 'failed'

export interface MediaMetadata {
  container?: string
  videoCodec?: string
  audioCodec?: string
  sampleRate?: number
  channels?: number
  createdAt?: string
  gps?: {
    latitude: number
    longitude: number
  }
}

export interface MediaWorkingFiles {
  normalizedPath?: string
  proxyPath?: string
  thumbnailPath?: string
}
```

`MediaAsset` gains optional `metadata`, `workingFiles`, and `ingestStatus` fields. Existing fields stay unchanged so old code can keep using `path`.

## Services

### MediaIngestService

Responsibilities:

- `inspect(inputPath)` returns a `MediaAsset` with kind and metadata.
- `normalize(asset, options)` creates a working asset when needed and returns the updated asset.
- `sortAssets(assets)` orders assets by metadata date and filename.

The service should use `FfmpegService` for process execution and path resolution rather than spawning FFmpeg directly from UI code.

### FfmpegService Additions

Add focused primitives:

- `probeDetailed(inputPath)` for stream/format metadata.
- `normalizeVideo(inputPath, outputPath, options)`.
- `normalizeAudio(inputPath, outputPath)`.
- `extractThumbnail(inputPath, outputPath)`.

Keep the existing `probe()` method behavior-compatible for current callers.

## Error Handling

- Unsupported files should return a clear unsupported-media error before project state is mutated.
- Normalization failure should keep the original asset usable when possible and set `ingestStatus: 'failed'`.
- Missing metadata is allowed; sorting falls back to filename.

## Testing

Unit tests:

- Kind detection from FFprobe stream shapes and file extensions.
- Metadata parsing for codecs, sample rate, channels, creation time, and GPS.
- Asset sorting by creation time and filename fallback.
- Project normalization/backward compatibility for old assets without ingest fields.

Integration tests:

- Existing sample video can be inspected.
- Existing sample audio can be inspected.
- A normalized video output can be probed and has a stable duration.

## Success Criteria

- Import paths can produce typed video/audio/image assets.
- The existing single-video workflow continues using `path`.
- New metadata fields persist through project save/load.
- Old project files without new fields still load.
- `npm run typecheck` and `npm test` pass.

## Follow-On Slices

1. Timeline composition contract for multiple track kinds and overlay order.
2. Audio mixing and ducking.
3. Shot boundary and visual quality analysis.
4. ASR-backed text editing and filler cleanup.
5. Vertical scenario modules: Vlog grouping, product clips, game highlights, live stream slicing.
