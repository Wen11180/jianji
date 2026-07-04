# Full Version Gap Execution Plan

Date: 2026-06-30

Objective: close the gap between the current Windows MVP and a tool that lets non-editors reliably produce professional-looking videos.

## Current State

The product already has a strong editing workbench foundation:

- Electron/React/TypeScript desktop shell with typed IPC boundaries.
- FFmpeg-backed ingest, normalization, probing, thumbnails, subtitles, timeline export, transitions, and audio mixing.
- Subtitle import/editing, filler cleanup, pause compression, speaker detection, interview structure, and multicam planning.
- Smart Edit primitives for highlight scoring, narrative arc, title suggestions, cover selection, B-roll matching, pacing, and quality scoring.
- Knowledge Creator data model, validation, preview rendering, apply transaction, and fixed short-plan commands.
- Platform presets, multi-ratio export, safe frame settings, export history, task center, cancellation, autosave, tests, E2E, benchmark, and release artifact scripts.

The missing part is not a single feature. The product needs a stronger generation spine, a simpler novice path, professional final-review gates, and release-grade validation.

## Product Positioning

Do not try to become a full CapCut/Jianying clone first. The realistic wedge is:

> A local, explainable long-video-to-short-video workbench for knowledge creators, course creators, interview/podcast editors, and product demo teams.

This gives the product a reason to exist:

- Local-first processing for privacy-sensitive creators.
- Explainable decisions: every keep/delete/B-roll/title decision should show evidence.
- Batch output for creators who need multiple publishable clips from one source.
- Professional review gates before export.

## P0 Backbone

### 1. Analysis Snapshot

Problem: ASR, subtitle, audio, visual, scene, and recommendation signals are scattered.

Build:

- `src/shared/generation-snapshot.ts`
- `buildAnalysisSnapshot(project, activeMediaId)`

Snapshot should include:

- active media and normalized media path
- subtitle tracks, cues, words, speakers
- audio analysis: beats, events, waveform, low-energy ranges, climax ranges, ducking
- visual/scene analysis when available
- platform/output settings
- smart edit mode and target duration
- source fingerprint

Success criteria:

- Pure function, no renderer dependency.
- Unit tests cover missing media, no subtitles, word-level captions, audio analysis present, and stale/missing analysis states.

### 2. Knowledge Creator Generator

Problem: Knowledge Creator can validate, preview, apply, and edit existing plans, but production code does not generate `knowledgeCreatorVersions`.

Build:

- `src/shared/knowledge-creator-generation.ts`
- `generateKnowledgeCreatorVersions(snapshot, options)`

Pipeline:

1. Split transcript into fact units.
2. Assign conservative roles: hook, context, claim, evidence, example, risk, conclusion.
3. Build `mainPlan` from all valid facts in source order.
4. Build `shortPlan` by preserving hook/claim/evidence and dropping lower-value context first.
5. Emit evidence and warnings for deleted risk/context, low-confidence subtitles, missing media, or empty fact trunk.

Success criteria:

- Clicking Knowledge Creator never lands on a dead “no plan” state when valid subtitles exist.
- Generated plans pass `validateKnowledgeCreatorVersions`.
- Preview stays non-destructive.
- Apply remains one undoable transaction.

### 3. Novice Main Flow

Problem: the UI has many strong panels, but no single “do this next” path for a beginner.

Build a guided spine:

`Import -> Analyze/Transcribe -> Choose Goal -> Generate Draft -> Review Decisions -> Export Package`

Minimum UI:

- One primary CTA at a time.
- Clear blocker reason when the next step is disabled.
- Jump links to the exact panel/action needed to fix the blocker.
- Knowledge Creator and Smart Edit routes both use the same step model.

Success criteria:

- Empty project shows a single next action.
- Imported video with no subtitles points to transcribe/import SRT.
- Valid subtitles expose “Generate first draft”.
- Generated draft exposes preview, command edits, and export.

### 4. Explainable Draft Review

Problem: beginners do not trust automatic cuts if they cannot see what was removed.

Build:

- retained facts/segments
- removed facts/segments
- warnings
- reason per decision
- preview before apply
- fixed command buttons

Reuse Knowledge Creator evidence model where possible.

Success criteria:

- User can answer: “why did it keep this?” and “what did it delete?”
- No segment IDs or internal jargon appear in the default beginner view.

## P1 Professional Quality Layer

### 5. Finished Edit Review

Problem: current quality score is useful but not yet a professional export gate.

Build:

- `src/shared/finished-edit-review.ts`
- `reviewFinishedEdit(project, previewOrTimeline, options)`

Review dimensions:

- first 3 seconds hook
- retention risk / low-energy dead zones
- narrative completeness
- subtitle readability
- platform safe area
- audio loudness and clipping risk
- B-roll coverage and evidence quality
- title and cover readiness
- export preflight status

Success criteria:

- Export can show “Ready / Needs review / Blocking”.
- Each issue has a fix action or at least a target panel.

### 6. Subtitle Delivery QC

Problem: professional-looking short videos fail fast when subtitles are hard to read.

Build:

- line length and reading speed checks
- safe-frame collision checks
- speaker/word timing sanity checks
- keyword highlight candidates
- style pack compatibility checks

Success criteria:

- Export review catches unreadable subtitles before rendering.

### 7. Audio Final Mix QC

Problem: existing ducking and waveform analysis do not yet prove the final mix is publishable.

Build:

- loudness range estimate
- clipping warning
- voice/music balance estimate
- silent gaps in final timeline
- ducking coverage report

Success criteria:

- Final review can block obviously silent, clipped, or voice-buried exports.

### 8. Semantic B-roll Coverage

Problem: current B-roll matching is conservative and often filename/text based.

Build in stages:

1. Evidence-based B-roll index from filename, transcript, OCR, object labels, and scene labels.
2. Match fact/segment to B-roll candidates with explicit evidence.
3. Insert B-roll windows without breaking source dialogue.
4. Warn when evidence is weak instead of pretending to understand visuals.

Success criteria:

- Every B-roll recommendation includes a human-readable reason and confidence.
- No UI claims visual understanding when the evidence only comes from filenames.

## P2 Packaging, Migration, and Retention

### 9. Template Pack System

Problem: beginner users expect styles and repeatable looks, not only raw algorithms.

Minimum pack fields:

- content type
- platform
- target duration
- pacing profile
- subtitle style
- title/cover rules
- B-roll policy
- transition policy
- finished-review thresholds

Start with 10 high-quality local templates:

- knowledge short
- course clip
- interview highlight
- podcast debate
- product demo
- live selling clip
- local shop review
- travel recap
- vlog day recap
- sports/game highlight

### 10. Publish Package Export

Build a folder export containing:

- MP4 per selected aspect ratio
- cover image
- SRT
- title candidates
- platform caption/hashtags
- quality report
- source evidence summary

This is a better wedge than “just another editor export”.

### 11. Jianying/CapCut Migration Assist

Minimum migration version:

- import MP4 + SRT + asset folder
- detect exported subtitle and cover assets
- rebuild a local project with media, subtitle track, and publish metadata
- optional “reverse clip” from an existing finished video into candidate segments

Do not attempt full proprietary project import until the simple exported-asset workflow is reliable.

### 12. Release Gate

Add a single release gate after the P0 generator lands:

- `npm run fixtures`
- `npm test`
- `npm run typecheck`
- `npm run build`
- `npm run test:e2e`
- `npm run test:e2e:export`
- `npm run test:export-regression`
- `npm run bench`
- `npx electron-builder --win --x64 --dir`
- `npm run release:verify-artifacts`

Then add missing gates:

- packaged app launch/export smoke
- long-video regression
- crash recovery E2E
- project migration fixture matrix
- Windows compatibility smoke

## Engineering Foundations

Do these only when they unblock the product spine. Avoid broad refactors.

### Renderer Workflow Extraction

Extract from `App.tsx` into workflow modules:

- media import/preprocess workflow
- analysis/transcription workflow
- export workflow
- generation workflow

Keep UI unchanged first.

### Store Mutation Boundaries

Keep Zustand, but move pure mutation helpers out of `editor-store.ts`:

- timeline mutations
- subtitle mutations
- smart edit mutations
- knowledge creator mutations

### IPC Runtime Validation

Add runtime validation for:

- media paths
- export paths
- timeline segments
- subtitle payloads
- ASR params
- task ids

This is required before broader release.

### FFmpeg Command Planner

Separate command planning from execution:

- pure command plan builders
- service execution and temp-file lifecycle
- unit tests for command plans
- integration tests for real FFmpeg

## Integrated Priority Order

1. `AnalysisSnapshot`
2. `generateKnowledgeCreatorVersions`
3. Store/UI entry: Generate first Knowledge Creator draft
4. Novice main-flow CTA
5. Explainable draft review
6. Finished edit review v1
7. Subtitle delivery QC
8. Audio final mix QC
9. Semantic B-roll coverage
10. Template pack system
11. Publish package export
12. Release gate and packaged smoke
13. Migration assist

## Next Implementation Slice

Start with the smallest P0 slice:

### Slice: Knowledge Creator Automatic Draft v1

Files:

- `src/shared/generation-snapshot.ts`
- `src/shared/knowledge-creator-generation.ts`
- `src/renderer/src/store/editor-store.ts`
- `src/renderer/src/components/KnowledgeCreatorPanel.tsx`
- `src/renderer/src/App.tsx`
- `tests/unit/generation-snapshot.test.ts`
- `tests/unit/knowledge-creator-generation.test.ts`
- existing Knowledge Creator/store/panel tests

Behavior:

1. Build an analysis snapshot from active project inputs.
2. Generate fact trunk from subtitles.
3. Generate main and short plans.
4. Persist `project.knowledgeCreatorVersions`.
5. Show a “生成第一版” action when a plan is missing.
6. Preview short draft automatically after generation.
7. Preserve all existing command edits and apply behavior.

Verification:

- focused unit tests for snapshot and generation
- focused Knowledge Creator panel/store tests
- `npm test`
- `npm run typecheck`
- `npm run build`

This slice makes the final objective materially more true: a beginner can move from valid subtitles to a usable professional draft without needing a pre-existing hidden plan.
