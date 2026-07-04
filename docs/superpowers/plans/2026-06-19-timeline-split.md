# Timeline Playhead Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an undoable command that splits the selected audio or video clip at the current playhead through a timeline button or `Ctrl+B`.

**Architecture:** Keep split validation and timeline mutation inside one Zustand store action so every entry point has identical behavior. `Timeline` emits a command callback, while `App` wires the callback and guards the keyboard shortcut with the existing editable-target helper.

**Tech Stack:** Electron, React, TypeScript, Zustand, Vitest, Testing Library, lucide-react

---

This workspace is not a Git repository, so commit steps are intentionally replaced with focused verification checkpoints.

### Task 1: Store-level clip splitting

**Files:**
- Modify: `tests/unit/editor-store.test.ts`
- Modify: `src/renderer/src/store/editor-store.ts`

- [ ] **Step 1: Write the failing success-path test**

Add this test beside the existing selected-clip deletion tests:

```ts
it('splits the selected timeline clip at the current playhead', () => {
  resetStore()
  useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 6000))

  const originalClip = useEditorStore.getState().project.tracks
    .find((track) => track.kind === 'video')!
    .clips[0]
  useEditorStore.getState().selectClip(originalClip.id)
  useEditorStore.getState().setCurrentTime(2500)

  useEditorStore.getState().splitSelectedClip()

  const state = useEditorStore.getState()
  const clips = state.project.tracks.find((track) => track.kind === 'video')!.clips
  expect(clips).toHaveLength(2)
  expect(clips[0]).toMatchObject({
    id: originalClip.id,
    mediaId: 'video-1',
    sourceStartMs: 0,
    sourceEndMs: 2500,
    timelineStartMs: 0,
    timelineEndMs: 2500
  })
  expect(clips[1]).toMatchObject({
    mediaId: 'video-1',
    sourceStartMs: 2500,
    sourceEndMs: 6000,
    timelineStartMs: 2500,
    timelineEndMs: 6000
  })
  expect(clips[1].id).not.toBe(originalClip.id)
  expect(state.selectedClipId).toBe(clips[1].id)
  expect(state.undoNames.at(-1)).toBe('分割片段')
  expect(state.status).toBe('已在播放头处分割片段')
})
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
npm test -- tests/unit/editor-store.test.ts -t "splits the selected timeline clip"
```

Expected: TypeScript/runtime failure because `splitSelectedClip` does not exist.

- [ ] **Step 3: Add the store action type and minimal implementation**

Add the action signature beside `deleteSelectedClip`:

```ts
splitSelectedClip: () => void
```

Add the action implementation immediately before `deleteSelectedClip`:

```ts
splitSelectedClip: () => set((state) => {
  if (!state.selectedClipId) {
    return { status: '请先选择要分割的片段', statusTone: 'normal' }
  }

  const selected = findTimelineClip(state.project, state.selectedClipId)
  if (!selected) {
    return { selectedClipId: undefined, status: '片段不存在', statusTone: 'normal' }
  }
  if (selected.track.locked) {
    return { status: '轨道已锁定，无法分割片段', statusTone: 'error' }
  }
  if (selected.clip.locked) {
    return { status: '片段已锁定，无法分割', statusTone: 'error' }
  }

  const splitTimeMs = Math.round(state.currentTimeMs)
  if (splitTimeMs <= selected.clip.timelineStartMs || splitTimeMs >= selected.clip.timelineEndMs) {
    return { status: '请将播放头移动到片段内部', statusTone: 'error' }
  }

  const sourceSplitMs = selected.clip.sourceStartMs + splitTimeMs - selected.clip.timelineStartMs
  const rightClipId = crypto.randomUUID()
  const nextProject = pushUndo(state, '分割片段')
  nextProject.tracks = nextProject.tracks.map((track) => ({
    ...track,
    clips: track.clips.flatMap((clip) => {
      if (clip.id !== state.selectedClipId) {
        return [clip]
      }

      return [
        { ...clip, sourceEndMs: sourceSplitMs, timelineEndMs: splitTimeMs },
        { ...clip, id: rightClipId, sourceStartMs: sourceSplitMs, timelineStartMs: splitTimeMs }
      ]
    })
  }))

  return {
    project: nextProject,
    keepSegments: getKeepSegmentsFromProject(nextProject),
    selectedClipId: rightClipId,
    status: '已在播放头处分割片段',
    statusTone: 'success',
    error: undefined
  }
}),
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run:

```powershell
npm test -- tests/unit/editor-store.test.ts -t "splits the selected timeline clip"
```

Expected: the new test passes.

- [ ] **Step 5: Add selection, boundary, and lock regression tests**

Add these tests beside the success-path test:

```ts
it('reports missing or stale selected clips without changing the project', () => {
  resetStore()
  useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 6000))

  useEditorStore.getState().splitSelectedClip()
  expect(useEditorStore.getState().status).toBe('请先选择要分割的片段')

  useEditorStore.getState().selectClip('missing-clip')
  useEditorStore.getState().splitSelectedClip()
  expect(useEditorStore.getState().selectedClipId).toBeUndefined()
  expect(useEditorStore.getState().status).toBe('片段不存在')
  expect(useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips).toHaveLength(1)
})

it('does not split when the playhead is outside the selected clip interior', () => {
  resetStore()
  useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 6000))
  const clip = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0]
  useEditorStore.getState().selectClip(clip.id)
  useEditorStore.getState().setCurrentTime(clip.timelineStartMs)

  useEditorStore.getState().splitSelectedClip()

  const state = useEditorStore.getState()
  expect(state.project.tracks.find((track) => track.kind === 'video')!.clips).toHaveLength(1)
  expect(state.status).toBe('请将播放头移动到片段内部')
})

it('does not split a locked clip or a clip on a locked track', () => {
  resetStore()
  useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 6000))
  const track = useEditorStore.getState().project.tracks.find((item) => item.kind === 'video')!
  const clipId = track.clips[0].id
  useEditorStore.getState().selectClip(clipId)
  useEditorStore.getState().setCurrentTime(2500)
  useEditorStore.getState().toggleClipLock(clipId)

  useEditorStore.getState().splitSelectedClip()
  expect(useEditorStore.getState().status).toBe('片段已锁定，无法分割')
  expect(useEditorStore.getState().project.tracks.find((item) => item.kind === 'video')!.clips).toHaveLength(1)

  useEditorStore.getState().toggleClipLock(clipId)
  useEditorStore.getState().toggleTrackLock(track.id)
  useEditorStore.getState().splitSelectedClip()
  expect(useEditorStore.getState().status).toBe('轨道已锁定，无法分割片段')
  expect(useEditorStore.getState().project.tracks.find((item) => item.kind === 'video')!.clips).toHaveLength(1)
})
```

- [ ] **Step 6: Run all store tests**

Run:

```powershell
npm test -- tests/unit/editor-store.test.ts
```

Expected: all editor-store tests pass.

### Task 2: Timeline split button

**Files:**
- Modify: `tests/unit/timeline.test.tsx`
- Modify: `src/renderer/src/components/Timeline.tsx`

- [ ] **Step 1: Write the failing button test**

In the existing timeline test, add a spy:

```ts
const onSplitSelectedClip = vi.fn()
```

Pass the spy as an additional `Timeline` prop:

```tsx
onSplitSelectedClip={onSplitSelectedClip}
```

Then add these assertions:

```ts
expect(screen.getByRole('button', { name: '在播放头处分割片段' })).toBeVisible()
fireEvent.click(screen.getByRole('button', { name: '在播放头处分割片段' }))
expect(onSplitSelectedClip).toHaveBeenCalledTimes(1)
```

- [ ] **Step 2: Run the timeline test and verify RED**

Run:

```powershell
npm test -- tests/unit/timeline.test.tsx
```

Expected: TypeScript/render failure because `onSplitSelectedClip` and the button do not exist.

- [ ] **Step 3: Add the button with the existing toolbar style**

Import `Scissors` from `lucide-react`, add the optional prop:

```ts
onSplitSelectedClip?: () => void
```

Render this button before the marker buttons:

```tsx
<button
  type="button"
  aria-label="在播放头处分割片段"
  title="在播放头处分割片段 (Ctrl+B)"
  onClick={() => props.onSplitSelectedClip?.()}
  className="flex h-7 w-7 items-center justify-center rounded border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F3F4F6]"
>
  <Scissors size={13} />
</button>
```

- [ ] **Step 4: Run the timeline test and verify GREEN**

Run:

```powershell
npm test -- tests/unit/timeline.test.tsx
```

Expected: the timeline test passes.

### Task 3: App wiring and Ctrl+B

**Files:**
- Modify: `tests/unit/app-layout.test.tsx`
- Modify: `src/renderer/src/App.tsx`

- [ ] **Step 1: Write the failing keyboard integration tests**

Add these tests near the existing editable-field Delete regression test:

```ts
it('splits the selected clip with Ctrl+B', () => {
  window.videoEditor = mockApi()

  act(() => {
    useEditorStore.getState().setProject(createEmptyProject('Split Shortcut Test'))
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
    useEditorStore.getState().selectClip(clipId)
    useEditorStore.getState().setCurrentTime(2000)
  })

  render(<App />)
  fireEvent.keyDown(window, { key: 'b', ctrlKey: true })

  expect(useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips).toHaveLength(2)
})

it('does not split with Ctrl+B inside subtitle editing fields', () => {
  window.videoEditor = mockApi()

  act(() => {
    useEditorStore.getState().setProject(createEmptyProject('Focused Split Test'))
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    useEditorStore.getState().setSubtitleCues([{ id: 'cue-1', startMs: 0, endMs: 1000, text: '字幕内容' }])
    const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
    useEditorStore.getState().selectClip(clipId)
    useEditorStore.getState().setCurrentTime(2000)
  })

  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '编辑' }))
  fireEvent.keyDown(screen.getByDisplayValue('字幕内容'), { key: 'b', ctrlKey: true })

  expect(useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips).toHaveLength(1)
})
```

- [ ] **Step 2: Run the focused app tests and verify RED**

Run:

```powershell
npm test -- tests/unit/app-layout.test.tsx -t "Ctrl\+B"
```

Expected: the global shortcut test fails because `Ctrl+B` is not wired.

- [ ] **Step 3: Wire the store action, keyboard shortcut, and timeline callback**

Destructure `splitSelectedClip` beside `deleteSelectedClip`.

Add this keyboard branch before the undo/redo branches:

```ts
if (event.ctrlKey && event.key.toLowerCase() === 'b' && !isEditableTarget(event.target)) {
  event.preventDefault()
  splitSelectedClip()
  return
}
```

Pass the action into `Timeline`:

```tsx
onSplitSelectedClip={splitSelectedClip}
```

Add `Ctrl+B 分割` to the visible shortcut panel, and include `Ctrl+B 分割` in the `help:shortcuts` status text so both shortcut discovery surfaces stay accurate.

- [ ] **Step 4: Run the focused app tests and verify GREEN**

Run:

```powershell
npm test -- tests/unit/app-layout.test.tsx -t "Ctrl\+B"
```

Expected: both Ctrl+B tests pass.

- [ ] **Step 5: Run all related tests**

Run:

```powershell
npm test -- tests/unit/editor-store.test.ts tests/unit/timeline.test.tsx tests/unit/app-layout.test.tsx
```

Expected: all related tests pass.

### Task 4: Full verification

**Files:**
- No code changes expected

- [ ] **Step 1: Run the full test suite**

Run:

```powershell
npm test
```

Expected: all test files and tests pass with zero failures.

- [ ] **Step 2: Run TypeScript checks**

Run:

```powershell
npm run typecheck
```

Expected: both Node and web TypeScript projects pass with zero errors.

- [ ] **Step 3: Run the production build**

Run:

```powershell
npm run build
```

Expected: Electron main, preload, and renderer bundles build successfully.

- [ ] **Step 4: Confirm scope**

Review the final diff and confirm that only these files changed:

```text
src/renderer/src/store/editor-store.ts
src/renderer/src/components/Timeline.tsx
src/renderer/src/App.tsx
tests/unit/editor-store.test.ts
tests/unit/timeline.test.tsx
tests/unit/app-layout.test.tsx
```

Do not add linked-track splitting, ripple movement, magnetic snapping, or new export protocol fields.
