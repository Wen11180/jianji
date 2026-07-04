# Multicam Switch Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate exportable timeline video clips from speaker-aware multicam switch plans.

**Architecture:** Reuse `planMulticamSwitches()` from `src/shared/talking-head-analysis.ts` as the decision engine. Add a narrow editor-store method that accepts an explicit camera mapping, validates that each camera maps to imported video media, and replaces the video track with synchronized source clips so the existing timeline composition export path works unchanged.

**Tech Stack:** TypeScript, Zustand, Vitest, existing Electron renderer store and shared timeline composition helpers.

---

### Task 1: Editor Store Multicam Application

**Files:**
- Modify: `tests/unit/editor-store.test.ts`
- Modify: `src/renderer/src/store/editor-store.ts`

- [x] **Step 1: Write the failing test**

Add this behavior test near the subtitle/speaker workflow tests in `tests/unit/editor-store.test.ts`:

```ts
it('applies multicam speaker switches as exportable timeline video clips', () => {
  resetStore()
  useEditorStore.getState().addMedia(media('cam-host', 'host.mp4', 'video', 10_000))
  useEditorStore.getState().addMedia(media('cam-guest', 'guest.mp4', 'video', 10_000))
  useEditorStore.getState().addMedia(media('cam-wide', 'wide.mp4', 'video', 10_000))
  useEditorStore.getState().setSubtitleCues([
    { id: 'cue-1', startMs: 0, endMs: 1000, text: '开场', speakerId: 'host' },
    { id: 'cue-2', startMs: 2200, endMs: 6800, text: '重点说明', speakerId: 'guest' },
    { id: 'cue-3', startMs: 8200, endMs: 9200, text: '总结', speakerId: 'host' }
  ])

  useEditorStore.getState().applyMulticamSwitches([
    { id: 'cam-host', kind: 'speaker', speakerId: 'host' },
    { id: 'cam-guest', kind: 'speaker', speakerId: 'guest' },
    { id: 'cam-wide', kind: 'wide' }
  ])

  const state = useEditorStore.getState()
  const videoTrack = state.project.tracks.find((track) => track.kind === 'video')
  expect(videoTrack?.name).toBe('自动多机位')
  expect(videoTrack?.clips.map((clip) => ({
    mediaId: clip.mediaId,
    sourceStartMs: clip.sourceStartMs,
    sourceEndMs: clip.sourceEndMs,
    timelineStartMs: clip.timelineStartMs,
    timelineEndMs: clip.timelineEndMs
  }))).toEqual([
    { mediaId: 'cam-host', sourceStartMs: 0, sourceEndMs: 1000, timelineStartMs: 0, timelineEndMs: 1000 },
    { mediaId: 'cam-wide', sourceStartMs: 1000, sourceEndMs: 2200, timelineStartMs: 1000, timelineEndMs: 2200 },
    { mediaId: 'cam-guest', sourceStartMs: 2200, sourceEndMs: 6200, timelineStartMs: 2200, timelineEndMs: 6200 },
    { mediaId: 'cam-wide', sourceStartMs: 6200, sourceEndMs: 6800, timelineStartMs: 6200, timelineEndMs: 6800 },
    { mediaId: 'cam-wide', sourceStartMs: 6800, sourceEndMs: 8200, timelineStartMs: 6800, timelineEndMs: 8200 },
    { mediaId: 'cam-host', sourceStartMs: 8200, sourceEndMs: 9200, timelineStartMs: 8200, timelineEndMs: 9200 }
  ])
  expect(getTimelineExportSegmentsFromProject(state.project)).toEqual([
    { inputPath: 'host.mp4', startMs: 0, endMs: 1000 },
    { inputPath: 'wide.mp4', startMs: 1000, endMs: 2200 },
    { inputPath: 'guest.mp4', startMs: 2200, endMs: 6200 },
    { inputPath: 'wide.mp4', startMs: 6200, endMs: 6800 },
    { inputPath: 'wide.mp4', startMs: 6800, endMs: 8200 },
    { inputPath: 'host.mp4', startMs: 8200, endMs: 9200 }
  ])
  expect(state.status).toBe('已生成 6 段多机位切换')
})
```

- [x] **Step 2: Run test to verify it fails**

Run:

```powershell
npm test -- tests/unit/editor-store.test.ts
```

Expected: FAIL because `applyMulticamSwitches` does not exist on the editor store yet.

- [x] **Step 3: Write minimal implementation**

In `src/renderer/src/store/editor-store.ts`:

```ts
import { planMulticamSwitches, type CameraAngle, type MulticamSwitchOptions } from '@shared/talking-head-analysis'
```

Add this method to `EditorStore`:

```ts
applyMulticamSwitches: (cameras: CameraAngle[], options?: MulticamSwitchOptions) => void
```

Add the store action after `detectSpeakers`:

```ts
applyMulticamSwitches: (cameras, options) => set((state) => {
  const subtitleTrack = state.project.subtitles[0]
  if (!subtitleTrack?.cues.length) {
    return { status: '暂无字幕可生成多机位', statusTone: 'normal' }
  }

  const videoMediaById = new Map(state.project.media.filter((item) => item.kind === 'video').map((item) => [item.id, item]))
  const missingCamera = cameras.find((camera) => !videoMediaById.has(camera.id))
  if (missingCamera) {
    return { status: `多机位素材不存在：${missingCamera.id}`, statusTone: 'error', error: `多机位素材不存在：${missingCamera.id}` }
  }

  const switches = planMulticamSwitches(subtitleTrack.cues, cameras, options)
  if (switches.length === 0) {
    return { status: '未生成多机位切换', statusTone: 'normal' }
  }

  const nextProject = pushUndo(state, '生成多机位切换')
  applyMulticamSwitchesToVideoTrack(nextProject, switches)

  return {
    project: nextProject,
    keepSegments: getKeepSegmentsFromProject(nextProject),
    selectedClipId: undefined,
    recommendations: [],
    status: `已生成 ${switches.length} 段多机位切换`,
    statusTone: 'success',
    error: undefined
  }
})
```

Add a helper near `applyKeepSegmentsToVideoTrack()`:

```ts
function applyMulticamSwitchesToVideoTrack(project: ProjectFile, switches: MulticamSwitch[]): void {
  const trackId = project.tracks.find((track) => track.kind === 'video')?.id ?? crypto.randomUUID()
  let timelineCursorMs = 0
  const clips = switches.map<TimelineClip>((item) => {
    const durationMs = item.endMs - item.startMs
    const clip: TimelineClip = {
      id: crypto.randomUUID(),
      mediaId: item.cameraId,
      trackId,
      sourceStartMs: item.startMs,
      sourceEndMs: item.endMs,
      timelineStartMs: timelineCursorMs,
      timelineEndMs: timelineCursorMs + durationMs
    }
    timelineCursorMs += durationMs
    return clip
  })

  project.tracks = [
    { id: trackId, kind: 'video', name: '自动多机位', clips },
    ...project.tracks.filter((track) => track.kind !== 'video')
  ]
}
```

- [x] **Step 4: Run focused test to verify it passes**

Run:

```powershell
npm test -- tests/unit/editor-store.test.ts
```

Expected: PASS for `tests/unit/editor-store.test.ts`.

- [x] **Step 5: Run full verification**

Run:

```powershell
npm test
npm run build
```

Expected: both commands exit 0.

### Task 2: Subtitle Panel Multicam Entry Point

**Files:**
- Modify: `tests/unit/subtitle-editor.test.tsx`
- Modify: `tests/unit/app-layout.test.tsx`
- Modify: `src/renderer/src/components/SubtitleEditor.tsx`
- Modify: `src/renderer/src/App.tsx`

- [x] **Step 1: Write failing UI and mapping tests**

Add a `SubtitleEditor` test that renders one cue with `canApplyMulticam={true}`, clicks the `自动多机位` button, and expects `onApplyMulticam` to be called once.

Add an `App` helper test for `buildAutoMulticamCameras(project)`:

```ts
expect(buildAutoMulticamCameras(project)).toEqual([
  { id: 'cam-host', kind: 'speaker', speakerId: 'speaker-1' },
  { id: 'cam-guest', kind: 'speaker', speakerId: 'speaker-2' },
  { id: 'cam-wide', kind: 'wide' }
])
```

- [x] **Step 2: Run tests to verify they fail**

Run:

```powershell
npm test -- tests/unit/subtitle-editor.test.tsx tests/unit/app-layout.test.tsx
```

Expected: FAIL because `SubtitleEditor` has no multicam props and `buildAutoMulticamCameras` is not exported.

- [x] **Step 3: Implement minimal UI wiring**

In `SubtitleEditor`, add `onApplyMulticam` and `canApplyMulticam` props, then render an icon button with accessible name `自动多机位`.

In `App`, destructure `applyMulticamSwitches`, add `buildAutoMulticamCameras(project)`, and call `applyMulticamSwitches(cameras)` from a small `applyAutoMulticam()` handler. Map imported videos to speakers by list order, and use the first extra video as `wide`.

- [x] **Step 4: Run focused tests**

Run:

```powershell
npm test -- tests/unit/subtitle-editor.test.tsx tests/unit/app-layout.test.tsx
```

Expected: PASS.

- [x] **Step 5: Run full verification**

Run:

```powershell
npm test
npm run build
```

Expected: both commands exit 0.

### Task 3: Camera Mapping UX

**Files:**
- Modify: `src/shared/types.ts`
- Modify: `src/shared/project/create-project.ts`
- Modify: `src/shared/project/project-file.ts`
- Modify: `src/renderer/src/store/editor-store.ts`
- Modify: `src/renderer/src/App.tsx`
- Modify: `src/renderer/src/components/ProjectPanel.tsx`
- Test: `tests/unit/project-file.test.ts`
- Test: `tests/unit/editor-store.test.ts`
- Test: `tests/unit/app-layout.test.tsx`
- Test: `tests/unit/project-panel.test.tsx`

- [x] **Step 1: Write failing tests**

Add tests for four behaviors:

```ts
// tests/unit/project-file.test.ts
it('preserves multicam camera mappings in version 2 project files', () => {
  const project = createEmptyProject('Multicam')
  project.multicam.speakerCameraMediaIds = { 'speaker-1': 'cam-host' }
  project.multicam.wideCameraMediaId = 'cam-wide'

  expect(deserializeProject(serializeProject(project)).multicam).toEqual(project.multicam)
})
```

```ts
// tests/unit/editor-store.test.ts
it('stores multicam speaker and wide camera mappings', () => {
  resetStore()

  useEditorStore.getState().setMulticamSpeakerCamera('speaker-1', 'cam-host')
  useEditorStore.getState().setMulticamWideCamera('cam-wide')

  expect(useEditorStore.getState().project.multicam).toEqual({
    speakerCameraMediaIds: { 'speaker-1': 'cam-host' },
    wideCameraMediaId: 'cam-wide'
  })
})
```

```ts
// tests/unit/app-layout.test.tsx
it('prefers saved multicam mappings over imported video order', () => {
  const project = createEmptyProject('Mapped Multicam Test')
  project.speakers = [{ id: 'speaker-1', name: '主持人', cueCount: 1 }]
  project.media = [
    media('wrong-order', 'wrong.mp4', 'video', 10_000),
    media('cam-host', 'host.mp4', 'video', 10_000),
    media('cam-wide', 'wide.mp4', 'video', 10_000)
  ]
  project.multicam = {
    speakerCameraMediaIds: { 'speaker-1': 'cam-host' },
    wideCameraMediaId: 'cam-wide'
  }

  expect(buildAutoMulticamCameras(project)).toEqual([
    { id: 'cam-host', kind: 'speaker', speakerId: 'speaker-1' },
    { id: 'cam-wide', kind: 'wide' }
  ])
})
```

```tsx
// tests/unit/project-panel.test.tsx
it('routes multicam camera mapping changes from media controls', () => {
  const onSetSpeakerCamera = vi.fn()
  const onSetWideCamera = vi.fn()

  render(<ProjectPanel ... />)

  fireEvent.change(screen.getByLabelText('选择主持人机位'), { target: { value: 'cam-host' } })
  fireEvent.change(screen.getByLabelText('选择全景机位'), { target: { value: 'cam-wide' } })

  expect(onSetSpeakerCamera).toHaveBeenCalledWith('speaker-1', 'cam-host')
  expect(onSetWideCamera).toHaveBeenCalledWith('cam-wide')
})
```

- [x] **Step 2: Run focused tests to verify they fail**

Run:

```powershell
npm test -- tests/unit/project-file.test.ts tests/unit/editor-store.test.ts tests/unit/app-layout.test.tsx tests/unit/project-panel.test.tsx
```

Expected: FAIL because `ProjectFile.multicam`, store mapping actions, and `ProjectPanel` mapping props/controls do not exist yet.

- [x] **Step 3: Implement minimal data model and store actions**

Add `ProjectMulticamSettings` to `src/shared/types.ts`:

```ts
export interface ProjectMulticamSettings {
  speakerCameraMediaIds: Record<string, string>
  wideCameraMediaId?: string
}
```

Add `multicam: ProjectMulticamSettings` to `ProjectFile`, default it in `createEmptyProject()`, normalize it in `deserializeProject()`, and add store actions:

```ts
setMulticamSpeakerCamera: (speakerId: string, mediaId?: string) => void
setMulticamWideCamera: (mediaId?: string) => void
```

- [x] **Step 4: Implement ProjectPanel controls and App wiring**

Pass `project.speakers`, `project.multicam`, `setMulticamSpeakerCamera`, and `setMulticamWideCamera` into `ProjectPanel`. Render a compact `机位映射` section only when at least one speaker and video media exist. Use native `<select>` controls with accessible labels.

Update `buildAutoMulticamCameras(project)` so saved mappings win over import order while preserving the import-order fallback for unmapped speakers.

- [x] **Step 5: Run focused tests**

Run:

```powershell
npm test -- tests/unit/project-file.test.ts tests/unit/editor-store.test.ts tests/unit/app-layout.test.tsx tests/unit/project-panel.test.tsx
```

Expected: PASS.

- [x] **Step 6: Run full verification**

Run:

```powershell
npm test
npm run build
```

Expected: both commands exit 0.
