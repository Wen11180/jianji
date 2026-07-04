# Review Command UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current light three-column editor with the approved dark “审片指挥台” workspace while preserving every existing editing, analysis, subtitle, task, product-clip, and export behavior.

**Architecture:** Add a controlled `ReviewCommandLayout` for geometry and an `InspectorDock` for tab visibility. Keep project/business state in the existing Zustand store and IPC layer; only workspace drawer, inspector tab, and product tray visibility live in `App`. Apply the dark system through CSS variables and scoped Tailwind classes, then verify behavior with focused Vitest tests and Electron Playwright checks.

**Tech Stack:** Electron 33, React 18, TypeScript 5.7, Zustand 4, Tailwind CSS 3, Lucide React, Vitest/Testing Library, Playwright Electron.

---

## Repository Note

`git rev-parse --show-toplevel` currently fails because the workspace is not a valid Git repository. Do not run `git init` and do not alter `.git`. Every commit step below is conditional: run it only if repository metadata is restored before that step; otherwise record the changed files and continue.

## File Map

### New files

- `src/renderer/src/components/ReviewCommandLayout.tsx` — workspace grid, project rail, drawer and product-tray shell.
- `src/renderer/src/components/InspectorDock.tsx` — controlled AI/subtitle/audio/output tabs and mounted panel visibility.
- `tests/unit/review-command-layout.test.tsx` — rail, drawer and tray shell contract.
- `tests/unit/inspector-dock.test.tsx` — tab semantics and mounted-state contract.

### Existing files with direct behavior changes

- `src/renderer/src/App.tsx` — local UI state, layout composition, inspector content grouping, explicit export target.
- `src/renderer/src/components/Toolbar.tsx` — compact dark toolbar and export-target menu.
- `src/renderer/src/components/ProjectPanel.tsx` — `assets | project | output` view filtering.
- `src/renderer/src/components/ProductClipList.tsx` — compact horizontal tray mode.
- `src/renderer/src/components/AiRecommendationsPanel.tsx` — accurate empty/error states and “加入成品片段” language.

### Existing files with visual/accessibility changes

- `src/renderer/src/styles.css`
- `src/renderer/src/components/PreviewWorkspace.tsx`
- `src/renderer/src/components/Timeline.tsx`
- `src/renderer/src/components/StatusBar.tsx`
- `src/renderer/src/components/TaskCenter.tsx`
- `src/renderer/src/components/AudioAnalysisPanel.tsx`
- `src/renderer/src/components/SmartEditPanel.tsx`
- `src/renderer/src/components/ClipAdvisorPanel.tsx`
- `src/renderer/src/components/SubtitleEditor.tsx`

### Test files to update

- `tests/unit/app-layout.test.tsx`
- `tests/unit/toolbar.test.tsx`
- `tests/unit/project-panel.test.tsx`
- `tests/unit/ai-recommendations-panel.test.tsx`
- `tests/unit/app-export.test.tsx`
- `tests/e2e/smoke.spec.ts`

## Task 1: Add Theme Tokens and the Workspace Layout Shell

**Files:**
- Create: `src/renderer/src/components/ReviewCommandLayout.tsx`
- Create: `tests/unit/review-command-layout.test.tsx`
- Modify: `src/renderer/src/styles.css`

- [ ] **Step 1: Write the failing workspace-shell test**

Create `tests/unit/review-command-layout.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReviewCommandLayout } from '@renderer/components/ReviewCommandLayout'

describe('ReviewCommandLayout', () => {
  it('routes project rail and product tray controls without changing content', () => {
    const onWorkspaceDrawerChange = vi.fn()
    const onOutputTrayExpandedChange = vi.fn()

    render(
      <ReviewCommandLayout
        activeWorkspaceDrawer={null}
        onWorkspaceDrawerChange={onWorkspaceDrawerChange}
        outputTrayExpanded={false}
        onOutputTrayExpandedChange={onOutputTrayExpandedChange}
        drawer={<div>抽屉内容</div>}
        preview={<div>预览内容</div>}
        inspector={<div>检查器内容</div>}
        timeline={<div>时间线内容</div>}
        productClips={<div>成品内容</div>}
      />
    )

    expect(screen.getByRole('main', { name: '审片指挥台工作区' })).toBeVisible()
    expect(screen.getByText('预览内容')).toBeVisible()
    expect(screen.getByText('时间线内容')).toBeVisible()
    expect(screen.queryByText('抽屉内容')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '素材' }))
    fireEvent.click(screen.getByRole('button', { name: '项目' }))
    fireEvent.click(screen.getByRole('button', { name: '展开成品片段' }))

    expect(onWorkspaceDrawerChange).toHaveBeenNthCalledWith(1, 'assets')
    expect(onWorkspaceDrawerChange).toHaveBeenNthCalledWith(2, 'project')
    expect(onOutputTrayExpandedChange).toHaveBeenCalledWith(true)
  })

  it('shows the controlled drawer and expanded tray', () => {
    render(
      <ReviewCommandLayout
        activeWorkspaceDrawer="assets"
        onWorkspaceDrawerChange={vi.fn()}
        outputTrayExpanded={true}
        onOutputTrayExpandedChange={vi.fn()}
        drawer={<div>抽屉内容</div>}
        preview={<div>预览内容</div>}
        inspector={<div>检查器内容</div>}
        timeline={<div>时间线内容</div>}
        productClips={<div>成品内容</div>}
      />
    )

    expect(screen.getByRole('complementary', { name: '工作区抽屉' })).toBeVisible()
    expect(screen.getByText('抽屉内容')).toBeVisible()
    expect(screen.getByText('成品内容')).toBeVisible()
    expect(screen.getByRole('button', { name: '收起成品片段' })).toHaveAttribute('aria-expanded', 'true')
  })
})
```

- [ ] **Step 2: Run the test and verify the missing component failure**

Run:

```powershell
npm test -- tests/unit/review-command-layout.test.tsx
```

Expected: FAIL because `@renderer/components/ReviewCommandLayout` does not exist.

- [ ] **Step 3: Implement the controlled layout shell**

Create `src/renderer/src/components/ReviewCommandLayout.tsx` with this public contract:

```tsx
import type { ReactNode } from 'react'
import { FolderOpen, PanelBottomClose, PanelBottomOpen, Settings2 } from 'lucide-react'

export type WorkspaceDrawer = 'assets' | 'project' | null

interface ReviewCommandLayoutProps {
  activeWorkspaceDrawer: WorkspaceDrawer
  onWorkspaceDrawerChange: (drawer: WorkspaceDrawer) => void
  outputTrayExpanded: boolean
  onOutputTrayExpandedChange: (expanded: boolean) => void
  drawer: ReactNode
  preview: ReactNode
  inspector: ReactNode
  timeline: ReactNode
  productClips: ReactNode
}

export function ReviewCommandLayout(props: ReviewCommandLayoutProps): JSX.Element {
  function toggleDrawer(drawer: Exclude<WorkspaceDrawer, null>): void {
    props.onWorkspaceDrawerChange(props.activeWorkspaceDrawer === drawer ? null : drawer)
  }

  return (
    <main
      aria-label="审片指挥台工作区"
      className="relative grid min-h-0 flex-1 grid-cols-[52px_minmax(0,1fr)_clamp(288px,22vw,320px)] overflow-hidden bg-[var(--ui-canvas)]"
      style={{
        gridTemplateRows: props.outputTrayExpanded
          ? 'minmax(240px, 1fr) minmax(190px, 26vh) 176px'
          : 'minmax(300px, 1fr) clamp(220px, 30vh, 300px) 31px'
      }}
    >
      <nav aria-label="项目工具" className="row-span-3 flex min-h-0 flex-col items-center gap-1 border-r border-[var(--ui-border-subtle)] bg-[var(--ui-rail)] px-1.5 py-2">
        <RailButton label="素材" active={props.activeWorkspaceDrawer === 'assets'} onClick={() => toggleDrawer('assets')} icon={<FolderOpen size={16} strokeWidth={1.5} />} />
        <RailButton label="项目" active={props.activeWorkspaceDrawer === 'project'} onClick={() => toggleDrawer('project')} icon={<Settings2 size={16} strokeWidth={1.5} />} />
      </nav>

      {props.activeWorkspaceDrawer ? (
        <aside aria-label="工作区抽屉" className="absolute bottom-0 left-[52px] top-0 z-20 w-[280px] overflow-auto border-r border-[var(--ui-border-control)] bg-[var(--ui-panel)] shadow-[0_8px_24px_rgb(0_0_0_/_32%)]">
          {props.drawer}
        </aside>
      ) : null}

      <section className="min-h-0 min-w-0 overflow-hidden">{props.preview}</section>
      <section className="min-h-0 min-w-0 overflow-hidden border-l border-[var(--ui-border-subtle)]">{props.inspector}</section>
      <section data-testid="review-command-timeline" className="col-span-2 min-h-0 min-w-0 overflow-hidden border-t border-[var(--ui-border-subtle)]">{props.timeline}</section>
      <section className="col-span-2 flex min-h-0 min-w-0 flex-col border-t border-[var(--ui-border-subtle)] bg-[var(--ui-panel)]">
        <button
          type="button"
          aria-expanded={props.outputTrayExpanded}
          aria-controls="product-clip-tray"
          aria-label={props.outputTrayExpanded ? '收起成品片段' : '展开成品片段'}
          onClick={() => props.onOutputTrayExpandedChange(!props.outputTrayExpanded)}
          className="flex h-[30px] w-full items-center gap-2 px-3 text-left text-[12px] text-[var(--ui-text-secondary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#67E8F9]"
        >
          {props.outputTrayExpanded ? <PanelBottomClose size={14} strokeWidth={1.5} /> : <PanelBottomOpen size={14} strokeWidth={1.5} />}
          成品片段
        </button>
        <div id="product-clip-tray" hidden={!props.outputTrayExpanded} className="min-h-0 flex-1 overflow-x-auto">
          {props.productClips}
        </div>
      </section>
    </main>
  )
}

function RailButton(props: { label: string; active: boolean; onClick: () => void; icon: ReactNode }): JSX.Element {
  return (
    <button
      type="button"
      aria-label={props.label}
      aria-pressed={props.active}
      onClick={props.onClick}
      className={[
        'flex h-10 w-10 items-center justify-center rounded-[4px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67E8F9]',
        props.active ? 'bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]' : 'text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]'
      ].join(' ')}
    >
      {props.icon}
    </button>
  )
}
```

- [ ] **Step 4: Add the approved CSS variables and dark scrollbar/focus defaults**

Add to `src/renderer/src/styles.css` after Tailwind directives:

```css
:root {
  --ui-canvas: #090b0f;
  --ui-rail: #0e1218;
  --ui-panel: #121720;
  --ui-control: #171c24;
  --ui-hover: #1d2430;
  --ui-border-subtle: #242933;
  --ui-border-control: #2d3440;
  --ui-border-strong: #3a4352;
  --ui-text-primary: #f3f4f6;
  --ui-text-secondary: #c7ced8;
  --ui-text-muted: #8993a3;
  --ui-text-disabled: #667085;
  --ui-accent: #22d3ee;
  --ui-accent-soft: #15303a;
  --ui-on-accent: #071015;
  --ui-success: #4ade80;
  --ui-warning: #fbbf24;
  --ui-danger: #f87171;
}

button:focus-visible,
input:focus-visible,
textarea:focus-visible,
select:focus-visible {
  outline: 2px solid #67e8f9;
  outline-offset: 2px;
}
```

Change global scrollbar track/thumb colors to `var(--ui-rail)`, `var(--ui-border-strong)`, and `var(--ui-text-muted)`.

- [ ] **Step 5: Run focused tests and typecheck**

Run:

```powershell
npm test -- tests/unit/review-command-layout.test.tsx
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit if Git is valid**

```powershell
git add src/renderer/src/styles.css src/renderer/src/components/ReviewCommandLayout.tsx tests/unit/review-command-layout.test.tsx
git commit -m "feat: add review command workspace shell"
```

## Task 2: Add the Mounted Inspector Dock

**Files:**
- Create: `src/renderer/src/components/InspectorDock.tsx`
- Create: `tests/unit/inspector-dock.test.tsx`

- [ ] **Step 1: Write the failing tab contract test**

Create `tests/unit/inspector-dock.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { InspectorDock } from '@renderer/components/InspectorDock'

describe('InspectorDock', () => {
  it('exposes four controlled tabs and hides inactive mounted panels', () => {
    const onTabChange = vi.fn()
    render(
      <InspectorDock
        activeTab="ai"
        onTabChange={onTabChange}
        ai={<input aria-label="AI 草稿" defaultValue="保留" />}
        subtitles={<input aria-label="字幕草稿" defaultValue="字幕" />}
        audio={<div>音频内容</div>}
        output={<div>输出内容</div>}
      />
    )

    expect(screen.getByRole('tab', { name: 'AI' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'AI' })).toBeVisible()
    expect(screen.getByLabelText('字幕草稿')).not.toBeVisible()

    fireEvent.click(screen.getByRole('tab', { name: '字幕' }))
    expect(onTabChange).toHaveBeenCalledWith('subtitles')
  })

  it('shows real-data badges without inventing scores', () => {
    render(
      <InspectorDock
        activeTab="output"
        onTabChange={vi.fn()}
        badges={{ ai: 3, subtitles: 12, output: 1 }}
        ai={<div />}
        subtitles={<div />}
        audio={<div />}
        output={<div>输出内容</div>}
      />
    )

    expect(screen.getByRole('tab', { name: 'AI 3' })).toBeVisible()
    expect(screen.getByRole('tab', { name: '字幕 12' })).toBeVisible()
    expect(screen.getByRole('tab', { name: '输出 1' })).toHaveAttribute('aria-selected', 'true')
  })
})
```

- [ ] **Step 2: Run the test and verify the missing component failure**

```powershell
npm test -- tests/unit/inspector-dock.test.tsx
```

Expected: FAIL because `InspectorDock` does not exist.

- [ ] **Step 3: Implement `InspectorDock`**

Use this contract and keep every panel in the React tree:

```tsx
import type { ReactNode } from 'react'

export type InspectorTab = 'ai' | 'subtitles' | 'audio' | 'output'

interface InspectorDockProps {
  activeTab: InspectorTab
  onTabChange: (tab: InspectorTab) => void
  badges?: Partial<Record<InspectorTab, number>>
  ai: ReactNode
  subtitles: ReactNode
  audio: ReactNode
  output: ReactNode
}

const tabs: Array<{ id: InspectorTab; label: string }> = [
  { id: 'ai', label: 'AI' },
  { id: 'subtitles', label: '字幕' },
  { id: 'audio', label: '音频' },
  { id: 'output', label: '输出' }
]

export function InspectorDock(props: InspectorDockProps): JSX.Element {
  const panels: Record<InspectorTab, ReactNode> = {
    ai: props.ai,
    subtitles: props.subtitles,
    audio: props.audio,
    output: props.output
  }

  return (
    <aside className="flex h-full min-h-0 flex-col bg-[var(--ui-panel)]">
      <div role="tablist" aria-label="检查器" className="grid h-10 shrink-0 grid-cols-4 border-b border-[var(--ui-border-subtle)]">
        {tabs.map((tab) => {
          const active = props.activeTab === tab.id
          const badge = props.badges?.[tab.id]
          return (
            <button
              key={tab.id}
              id={`inspector-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`inspector-panel-${tab.id}`}
              onClick={() => props.onTabChange(tab.id)}
              className={[
                'border-b-2 text-[12px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#67E8F9]',
                active ? 'border-[var(--ui-accent)] text-[var(--ui-text-primary)]' : 'border-transparent text-[var(--ui-text-muted)] hover:bg-[var(--ui-hover)]'
              ].join(' ')}
            >
              {tab.label}{badge ? ` ${badge}` : ''}
            </button>
          )
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {tabs.map((tab) => {
          const active = props.activeTab === tab.id
          return (
            <section
              key={tab.id}
              id={`inspector-panel-${tab.id}`}
              role="tabpanel"
              aria-label={tab.label}
              aria-labelledby={`inspector-tab-${tab.id}`}
              aria-hidden={!active}
              hidden={!active}
              inert={!active}
              className="h-full min-h-0 overflow-auto"
            >
              {panels[tab.id]}
            </section>
          )
        })}
      </div>
    </aside>
  )
}
```

- [ ] **Step 4: Run focused tests and typecheck**

```powershell
npm test -- tests/unit/inspector-dock.test.tsx
npm run typecheck
```

Expected: PASS. If React typings reject `inert`, use `inert={active ? undefined : ''}` only after confirming the emitted DOM has the `inert` attribute.

- [ ] **Step 5: Commit if Git is valid**

```powershell
git add src/renderer/src/components/InspectorDock.tsx tests/unit/inspector-dock.test.tsx
git commit -m "feat: add mounted inspector tabs"
```

## Task 3: Split `ProjectPanel` into Explicit Views

**Files:**
- Modify: `src/renderer/src/components/ProjectPanel.tsx`
- Modify: `tests/unit/project-panel.test.tsx`

- [ ] **Step 1: Add failing view-visibility tests**

Add these imports and define this complete fixture above the tests:

```tsx
import type { ComponentProps } from 'react'
import { createEmptyProject } from '@shared/project/create-project'

const panelProject = createEmptyProject('Layout Test')
const baseProps: Omit<ComponentProps<typeof ProjectPanel>, 'view'> = {
  projectName: panelProject.name,
  media: [],
  selectedTemplateId: panelProject.selectedTemplateId,
  activeMediaId: undefined,
  outputSettings: panelProject.outputSettings,
  exportHistory: [],
  speakers: [],
  multicam: panelProject.multicam,
  onImportMedia: vi.fn(),
  onSelectMedia: vi.fn(),
  onSelectTemplate: vi.fn(),
  onSetAspectRatio: vi.fn(),
  onToggleAspectRatio: vi.fn(),
  onSetTransitionKind: vi.fn(),
  onSetSubtitlesEnabled: vi.fn(),
  onSetPlatformPreset: vi.fn(),
  onSetPerformanceMode: vi.fn(),
  onSetSafeFrameEnabled: vi.fn(),
  onGenerateThumbnail: vi.fn(),
  onSetSpeakerCamera: vi.fn(),
  onSetWideCamera: vi.fn()
}

it('shows only media workflow sections in assets view', () => {
  render(<ProjectPanel view="assets" {...baseProps} />)
  expect(screen.getByRole('heading', { name: '素材' })).toBeVisible()
  expect(screen.queryByRole('heading', { name: '输出设置' })).not.toBeInTheDocument()
})

it('shows project and multicam sections in project view', () => {
  render(
    <ProjectPanel
      view="project"
      {...baseProps}
      media={[{ id: 'camera-1', path: 'camera.mp4', kind: 'video', durationMs: 5000 }]}
      speakers={[{ id: 'speaker-1', name: '主持人', cueCount: 1 }]}
    />
  )
  expect(screen.getByText('Layout Test')).toBeVisible()
  expect(screen.getByRole('heading', { name: '机位映射' })).toBeVisible()
  expect(screen.queryByRole('heading', { name: '素材' })).not.toBeInTheDocument()
})

it('shows only template, output settings, and export history in output view', () => {
  render(
    <ProjectPanel
      view="output"
      {...baseProps}
      exportHistory={[{
        id: 'history-1',
        outputPath: 'C:/exports/final.mp4',
        aspectRatio: '9:16',
        platformPresetId: 'douyin',
        durationMs: 5000,
        createdAt: '2026-06-20T00:00:00.000Z'
      }]}
    />
  )
  expect(screen.getByRole('heading', { name: '剪辑模板' })).toBeVisible()
  expect(screen.getByRole('heading', { name: '输出设置' })).toBeVisible()
  expect(screen.getByRole('heading', { name: '导出历史' })).toBeVisible()
  expect(screen.queryByRole('heading', { name: '素材' })).not.toBeInTheDocument()
})
```

In the real test file, reuse the exact props already present in each neighboring test rather than introducing a second mock data model.

- [ ] **Step 2: Run the tests and verify the missing prop/type failure**

```powershell
npm test -- tests/unit/project-panel.test.tsx
```

Expected: FAIL because `view` is not part of `ProjectPanelProps` and sections are not filtered.

- [ ] **Step 3: Add the view type and section predicates**

Add:

```tsx
export type ProjectPanelView = 'assets' | 'project' | 'output'
```

Add `view: ProjectPanelView` as the first field of the existing `ProjectPanelProps` interface; leave every existing field unchanged.

At the top of `ProjectPanel` derive:

```tsx
const showAssets = props.view === 'assets'
const showProject = props.view === 'project'
const showOutput = props.view === 'output'
```

Wrap the existing project-title and multicam sections with `showProject`; wrap media list, typed import buttons, new-user guide, active-media details, and Vlog groups with `showAssets`; wrap template preview/list, output settings, and export history with `showOutput`. Move no callback or data derivation while adding these guards.

Change the root aside to:

```tsx
<aside className="custom-scrollbar flex h-full min-h-0 flex-col gap-2 overflow-auto bg-[var(--ui-panel)] p-2 text-[var(--ui-text-secondary)]">
```

- [ ] **Step 4: Update every existing `ProjectPanel` test render with the correct view**

Use:

- `view="assets"` for import, media selection, active media, ingest, thumbnail and vlog tests.
- `view="project"` for multicam tests.
- `view="output"` for aspect ratio, transition, subtitle toggle, templates, platform, performance, safe-frame and export-history tests.

- [ ] **Step 5: Run project panel tests and typecheck**

```powershell
npm test -- tests/unit/project-panel.test.tsx
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit if Git is valid**

```powershell
git add src/renderer/src/components/ProjectPanel.tsx tests/unit/project-panel.test.tsx
git commit -m "refactor: expose focused project panel views"
```

## Task 4: Integrate the Review Command Workspace in `App`

**Files:**
- Modify: `src/renderer/src/App.tsx`
- Modify: `tests/unit/app-layout.test.tsx`

- [ ] **Step 1: Replace the old simultaneous-panel test with failing workspace interaction tests**

Add or replace tests in `tests/unit/app-layout.test.tsx`:

```tsx
it('opens on the AI inspector and switches controlled inspector tabs', () => {
  window.videoEditor = mockApi()
  render(<App />)

  expect(screen.getByRole('tab', { name: 'AI' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('heading', { name: '剪辑建议' })).toBeVisible()
  expect(screen.getByRole('heading', { name: 'AI 剪辑建议' })).toBeVisible()

  fireEvent.click(screen.getByRole('tab', { name: '字幕' }))
  expect(screen.getByRole('tab', { name: '字幕' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('heading', { name: '字幕编辑' })).toBeVisible()
  expect(screen.getByRole('heading', { name: 'AI 剪辑建议' })).not.toBeVisible()
})

it('opens project drawers without changing the active media', () => {
  window.videoEditor = mockApi()
  act(() => {
    useEditorStore.getState().setProject(createEmptyProject('Drawer Test'))
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
  })
  const activeMediaId = useEditorStore.getState().activeMediaId

  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '素材' }))
  expect(screen.getByRole('complementary', { name: '工作区抽屉' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: '项目' }))

  expect(useEditorStore.getState().activeMediaId).toBe(activeMediaId)
})

it('expands and collapses the product clip tray', () => {
  window.videoEditor = mockApi()
  render(<App />)

  expect(screen.queryByRole('heading', { name: '成品片段' })).not.toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: '展开成品片段' }))
  expect(screen.getByRole('heading', { name: '成品片段' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: '收起成品片段' }))
  expect(screen.queryByRole('heading', { name: '成品片段' })).not.toBeVisible()
})
```

- [ ] **Step 2: Run the focused tests and verify they fail against the old layout**

```powershell
npm test -- tests/unit/app-layout.test.tsx
```

Expected: FAIL because the rail, inspector tabs and controlled tray are absent.

- [ ] **Step 3: Add the three approved local UI states and imports**

In `App.tsx` import `InspectorDock`, `InspectorTab`, `ReviewCommandLayout`, and `WorkspaceDrawer`, then add:

```tsx
const [activeInspectorTab, setActiveInspectorTab] = useState<InspectorTab>('ai')
const [activeWorkspaceDrawer, setActiveWorkspaceDrawer] = useState<WorkspaceDrawer>(null)
const [outputTrayExpanded, setOutputTrayExpanded] = useState(false)
```

Do not add these values to Zustand or `ProjectFile`.

- [ ] **Step 4: Compose the new layout with existing business panels**

Before `return`, add this local renderer so the two `ProjectPanel` uses share the exact existing callbacks without a broad untyped props object:

```tsx
function renderProjectPanel(view: ProjectPanelView): JSX.Element {
  return (
    <ProjectPanel
      view={view}
      projectName={project.name}
      media={project.media}
      selectedTemplateId={project.selectedTemplateId}
      activeMediaId={activeMediaId}
      outputSettings={project.outputSettings}
      exportHistory={project.exportHistory}
      speakers={project.speakers}
      multicam={project.multicam}
      onImportMedia={(kind) => void importMedia(kind)}
      onSelectMedia={setActiveMedia}
      onSelectTemplate={(templateId) => setTemplate(templateId, activeMedia?.durationMs)}
      onSetAspectRatio={setOutputAspectRatio}
      onToggleAspectRatio={toggleOutputAspectRatio}
      onSetPlatformPreset={setPlatformPreset}
      onSetPerformanceMode={setPerformanceMode}
      onSetSafeFrameEnabled={setSafeFrameEnabled}
      onSetTransitionKind={setTransitionKind}
      onSetSubtitlesEnabled={setSubtitlesEnabled}
      onGenerateThumbnail={(mediaId) => void generateThumbnail(mediaId)}
      onSetSpeakerCamera={setMulticamSpeakerCamera}
      onSetWideCamera={setMulticamWideCamera}
    />
  )
}
```

Replace the exact current `<main className="grid min-h-0 flex-1 grid-cols-[300px_1fr_360px] gap-2 p-2">` block with:

```tsx
<ReviewCommandLayout
  activeWorkspaceDrawer={activeWorkspaceDrawer}
  onWorkspaceDrawerChange={setActiveWorkspaceDrawer}
  outputTrayExpanded={outputTrayExpanded}
  onOutputTrayExpandedChange={setOutputTrayExpanded}
  drawer={activeWorkspaceDrawer ? renderProjectPanel(activeWorkspaceDrawer) : null}
  preview={(
    <PreviewWorkspace
      media={activeMedia}
      currentTimeMs={currentTimeMs}
      analysisState={analysisState}
      recommendationCount={recommendations.length}
      previewClip={previewClip}
      onImport={() => void importMedia()}
      onTimeUpdate={setCurrentTime}
      onStatusChange={(nextStatus, tone) => setStatus(nextStatus, tone)}
      onPreviewEnd={handlePreviewEnd}
    />
  )}
  inspector={(
    <InspectorDock
      activeTab={activeInspectorTab}
      onTabChange={setActiveInspectorTab}
      badges={{
        ai: suggestions.length + recommendations.length,
        subtitles: subtitleTrack?.cues.length ?? 0,
        output: tasks.filter((task) => task.status === 'running' || task.status === 'failed').length
      }}
      ai={(
        <div className="flex min-h-0 flex-col">
          <h2 className="px-3 pt-3 text-[11px] font-semibold text-[var(--ui-text-muted)]">应用到时间线</h2>
          <SmartEditPanel currentMode={project.smartEdit.mode} result={smartEditPanelResult} onSelectMode={setSmartEditMode} onApplyPlan={applySmartEditPanelPlan} />
          <ClipAdvisorPanel suggestions={suggestions} exceedsMaxCutRatio={exceedsMaxCutRatio} onApply={applySuggestions} />
          <h2 className="border-t border-[var(--ui-border-subtle)] px-3 pt-3 text-[11px] font-semibold text-[var(--ui-text-muted)]">加入成品片段</h2>
          <AiRecommendationsPanel
            recommendations={recommendations}
            hasMedia={hasMedia}
            appliedRecommendationIds={appliedRecommendationIds}
            rejectedRecommendationIds={rejectedRecommendationIds}
            onApply={applyRecommendation}
            onReject={rejectRecommendation}
            onApplyAll={applyRecommendationsBatch}
            onRejectAll={rejectRecommendationsBatch}
            onShowMessage={(message) => setStatus(message, 'normal')}
          />
        </div>
      )}
      subtitles={(
        <SubtitleEditor
          cues={subtitleTrack?.cues ?? []}
          speakers={project.speakers}
          onChangeCue={updateSubtitleCue}
          onDeleteCue={deleteSubtitleCue}
          onDeleteWord={deleteSubtitleWord}
          onCleanFillers={cleanSubtitleFillers}
          onCompressPauses={compressLongPauses}
          onDetectSpeechIssues={detectSpeechIssues}
          onDetectSpeakers={detectSpeakers}
          onRenameSpeaker={renameSpeaker}
          canApplyMulticam={canApplyMulticam}
          onApplyMulticam={applyAutoMulticam}
          onExportSrt={() => void exportSrt()}
        />
      )}
      audio={<AudioAnalysisPanel analysis={project.audioAnalysis} />}
      output={(
        <div className="flex min-h-0 flex-col">
          {showShortcuts ? <ShortcutReference /> : null}
          <TaskCenter tasks={tasks} onCancelTask={(taskId) => void cancelTask(taskId)} />
          {renderProjectPanel('output')}
        </div>
      )}
    />
  )}
  timeline={(
    <Timeline
      tracks={project.tracks}
      markers={project.markers}
      subtitleTracks={project.subtitles}
      effects={timelineEffects}
      durationMs={timelineDurationMs}
      currentTimeMs={currentTimeMs}
      frameRate={project.settings.frameRate}
      beatMarkersMs={project.audioAnalysis.beatMarkersMs}
      selectedClipId={selectedClipId}
      onSelectClip={selectClip}
      onSeek={setCurrentTime}
      onToggleClipLock={toggleClipLock}
      onToggleTrackLock={toggleTrackLock}
      onAddMarker={addTimelineMarker}
      onSplitSelectedClip={splitSelectedClip}
    />
  )}
  productClips={(
    <ProductClipList
      clips={project.productClips}
      previewClipId={previewClip?.id}
      onPreview={previewProductClip}
      onDelete={removeProductClip}
      onRender={renderProductClip}
      onDownload={downloadProductClip}
    />
  )}
/>
```

Export `ProjectPanelView` from `ProjectPanel.tsx` and import it in `App.tsx`. Add this local single-use function below `App`:

```tsx
function ShortcutReference(): JSX.Element {
  return (
    <section aria-label="快捷键体系" className="border-b border-[var(--ui-border-subtle)] bg-[var(--ui-control)] px-3 py-2 text-[11px] text-[var(--ui-text-secondary)]">
      <div className="mb-1 text-[12px] font-semibold text-[var(--ui-text-primary)]">快捷键体系</div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
        <span>Ctrl+O 打开</span>
        <span>Ctrl+S 保存</span>
        <span>Ctrl+E 导出时间线</span>
        <span>Ctrl+B 分割</span>
        <span>Delete 删除</span>
        <span>Ctrl+Z 撤销</span>
        <span>Ctrl+Y 重做</span>
      </div>
    </section>
  )
}
```

- [ ] **Step 5: Keep behavior tests reachable through their new surfaces**

Update existing tests before interacting with hidden content:

- Click `素材` before media-row actions.
- Click the `字幕` tab before subtitle edit fields.
- Click the `输出` tab before `TaskCenter` actions.
- Expand `成品片段` before render/download/delete actions.

Do not use `{ hidden: true }` queries to bypass the user-visible navigation contract.

- [ ] **Step 6: Run App tests and typecheck**

```powershell
npm test -- tests/unit/app-layout.test.tsx tests/unit/project-panel.test.tsx tests/unit/review-command-layout.test.tsx tests/unit/inspector-dock.test.tsx
npm run typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit if Git is valid**

```powershell
git add src/renderer/src/App.tsx tests/unit/app-layout.test.tsx
git commit -m "feat: integrate review command workspace"
```

## Task 5: Make Export Target Explicit

**Files:**
- Modify: `src/renderer/src/components/Toolbar.tsx`
- Modify: `src/renderer/src/App.tsx`
- Modify: `tests/unit/toolbar.test.tsx`
- Modify: `tests/unit/app-export.test.tsx`

- [ ] **Step 1: Write failing toolbar export-menu tests**

Replace the direct-export expectation with:

```tsx
it('opens explicit timeline and completed-clip export choices', () => {
  const onExportTimeline = vi.fn()
  const onExportProductClips = vi.fn()
  renderToolbar({
    hasMedia: true,
    completedProductClipCount: 2,
    onExportTimeline,
    onExportProductClips
  })

  fireEvent.click(screen.getByRole('button', { name: '导出' }))
  expect(screen.getByRole('menuitem', { name: '导出当前时间线' })).toBeVisible()
  expect(screen.getByRole('menuitem', { name: '导出已完成片段（2）' })).toBeVisible()

  fireEvent.click(screen.getByRole('menuitem', { name: '导出当前时间线' }))
  expect(onExportTimeline).toHaveBeenCalledTimes(1)

  fireEvent.click(screen.getByRole('button', { name: '导出' }))
  fireEvent.click(screen.getByRole('menuitem', { name: '导出已完成片段（2）' }))
  expect(onExportProductClips).toHaveBeenCalledTimes(1)
})

it('disables completed-clip export when no completed clips exist', () => {
  renderToolbar({ hasMedia: true, completedProductClipCount: 0 })
  fireEvent.click(screen.getByRole('button', { name: '导出' }))
  expect(screen.getByRole('menuitem', { name: '导出已完成片段（0）' })).toBeDisabled()
})
```

Update the existing test helper to use the new complete prop contract:

```tsx
function renderToolbar(patch: Partial<ComponentProps<typeof Toolbar>> = {}): void {
  render(
    <Toolbar
      projectName="Toolbar Test"
      busy={false}
      hasMedia={false}
      completedProductClipCount={0}
      canUndo={false}
      canRedo={false}
      onImport={vi.fn()}
      onAnalyze={vi.fn()}
      onTranscribe={vi.fn()}
      onImportSrt={vi.fn()}
      onSave={vi.fn()}
      onLoad={vi.fn()}
      onExportTimeline={vi.fn()}
      onExportProductClips={vi.fn()}
      onUndo={vi.fn()}
      onRedo={vi.fn()}
      onShowShortcuts={vi.fn()}
      onShowReason={vi.fn()}
      {...patch}
    />
  )
}
```

- [ ] **Step 2: Add failing App export-target tests**

In `tests/unit/app-export.test.tsx`, update existing exports to click `导出` then `导出当前时间线`, and add:

```tsx
it('exports only completed product clips when that explicit target is selected', async () => {
  const api = mockApi()
  window.videoEditor = api
  act(() => {
    useEditorStore.getState().setProject(createEmptyProject('Product Export'))
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    useEditorStore.getState().addProductClip({
      id: 'rec-1',
      templateId: 'talking-head',
      startMs: 1000,
      endMs: 3000,
      title: '成品片段',
      reason: '信息完整'
    })
    const clipId = useEditorStore.getState().project.productClips[0].id
    useEditorStore.getState().setProductClipStatus(clipId, 'done', 'clip.mp4')
  })

  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '导出' }))
  fireEvent.click(screen.getByRole('menuitem', { name: '导出已完成片段（1）' }))

  await waitFor(() => expect(api.exportVideo).toHaveBeenCalled())
  expect(api.exportVideo).toHaveBeenCalledWith(expect.objectContaining({
    keepSegments: [{ startMs: 1000, endMs: 3000 }],
    timelineSegments: undefined,
    timelineAudioSegments: undefined
  }))
})
```

- [ ] **Step 3: Run tests and verify failures**

```powershell
npm test -- tests/unit/toolbar.test.tsx tests/unit/app-export.test.tsx
```

Expected: FAIL because export is still a single implicit action.

- [ ] **Step 4: Implement the Toolbar export menu**

Export this shared UI type from `Toolbar.tsx`:

```tsx
export type ExportTarget = 'timeline' | 'product-clips'
```

Replace `hasProductClips`/`onExport` props with:

```tsx
projectName: string
completedProductClipCount: number
onExportTimeline: () => void
onExportProductClips: () => void
```

Import `useState`, add `const [exportMenuOpen, setExportMenuOpen] = useState(false)`, show `props.projectName` in a `min-w-0 truncate` label, and replace the old output `ToolButton` with this exact menu control:

Change the existing toolbar root to this exact class and insert the two identity nodes before the first `ButtonGroup`:

```tsx
className="flex h-[42px] shrink-0 items-center gap-2 border-b border-[var(--ui-border-subtle)] bg-[var(--ui-rail)] px-3 text-[var(--ui-text-secondary)]"
```

```tsx
<strong className="shrink-0 text-[12px] font-semibold text-[var(--ui-text-primary)]">AUTO CUT</strong>
<span className="min-w-0 max-w-48 truncate text-[11px] text-[var(--ui-text-muted)]">{props.projectName}</span>
```

Retain the existing four `ButtonGroup` calls and their exact callbacks. Change `Divider` to `h-6 bg-[var(--ui-border-subtle)]`. Replace the `ToolButton` class array with:

```tsx
className={[
  'inline-flex h-8 items-center gap-1 rounded-[4px] border px-2 text-[12px] font-medium transition-colors',
  props.primary
    ? 'border-[var(--ui-accent)] bg-[var(--ui-accent)] text-[var(--ui-on-accent)]'
    : 'border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]',
  props.disabled ? 'cursor-not-allowed text-[var(--ui-text-disabled)] opacity-50' : ''
].join(' ')}
```

```tsx
<div
  className="relative"
  onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setExportMenuOpen(false)
  }}
  onKeyDown={(event) => {
    if (event.key === 'Escape') {
      setExportMenuOpen(false)
      event.currentTarget.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')?.focus()
    }
  }}
>
  <button
    type="button"
    aria-label="导出"
    aria-haspopup="menu"
    aria-expanded={exportMenuOpen}
    disabled={props.busy || !props.hasMedia}
    onClick={() => setExportMenuOpen((value) => !value)}
    className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-[var(--ui-border-control)] bg-[var(--ui-accent)] px-3 text-[12px] font-medium text-[var(--ui-on-accent)] disabled:cursor-not-allowed disabled:opacity-50"
  >
    <Download size={16} strokeWidth={1.5} />
    导出
  </button>
  {exportMenuOpen ? (
    <div role="menu" className="absolute right-0 top-9 z-30 min-w-52 rounded-[6px] border border-[var(--ui-border-control)] bg-[var(--ui-control)] p-1 shadow-[0_8px_24px_rgb(0_0_0_/_32%)]">
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setExportMenuOpen(false)
          props.onExportTimeline()
        }}
        className="h-8 w-full rounded-[4px] px-2 text-left text-[12px] text-[var(--ui-text-primary)] hover:bg-[var(--ui-hover)]"
      >
        导出当前时间线
      </button>
      <button
        type="button"
        role="menuitem"
        disabled={props.completedProductClipCount === 0}
        onClick={() => {
          setExportMenuOpen(false)
          props.onExportProductClips()
        }}
        className="h-8 w-full rounded-[4px] px-2 text-left text-[12px] text-[var(--ui-text-primary)] hover:bg-[var(--ui-hover)] disabled:text-[var(--ui-text-disabled)]"
      >
        {`导出已完成片段（${props.completedProductClipCount}）`}
      </button>
    </div>
  ) : null}
</div>
```

Keep the toolbar at `h-[42px]`, project name truncated, and preserve Import/Open/Save/Analyze/Subtitles/Import SRT/Undo/Redo/Shortcuts.

- [ ] **Step 5: Make `App.exportVideo` target-aware without changing store or IPC**

Change the signature:

```tsx
async function exportVideo(target: ExportTarget): Promise<void>
```

Replace implicit target derivation with:

```tsx
const completedProductClips = project.productClips.filter((clip) => clip.status === 'done')
const exportSegments = target === 'product-clips'
  ? completedProductClips.map((clip) => ({ startMs: clip.startMs, endMs: clip.endMs }))
  : getKeepSegmentsFromProject(project)
const timelineSegments = target === 'timeline' ? getTimelineExportSegmentsFromProject(project) : undefined
const timelineAudioSegments = target === 'timeline' ? getTimelineAudioSegmentsFromProject(project) : undefined
```

Import `getKeepSegmentsFromProject`; stop using `getExportSegmentsFromProject` in `App.tsx`.

Wire Toolbar callbacks:

```tsx
completedProductClipCount={completedProductClips.length}
onExportTimeline={() => void exportVideo('timeline')}
onExportProductClips={() => void exportVideo('product-clips')}
```

Make `Ctrl+E` and Electron `video:export` explicitly call `exportVideo('timeline')`. Change shortcut copy to `Ctrl+E 导出时间线`.

- [ ] **Step 6: Run export tests, App tests, and typecheck**

```powershell
npm test -- tests/unit/toolbar.test.tsx tests/unit/app-export.test.tsx tests/unit/app-layout.test.tsx
npm run typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit if Git is valid**

```powershell
git add src/renderer/src/App.tsx src/renderer/src/components/Toolbar.tsx tests/unit/toolbar.test.tsx tests/unit/app-export.test.tsx
git commit -m "feat: make export targets explicit"
```

## Task 6: Adapt Preview, Timeline, Product Clips, and Status Bar

**Files:**
- Modify: `src/renderer/src/components/PreviewWorkspace.tsx`
- Modify: `src/renderer/src/components/Timeline.tsx`
- Modify: `src/renderer/src/components/ProductClipList.tsx`
- Modify: `src/renderer/src/components/StatusBar.tsx`
- Create: `tests/unit/product-clip-list.test.tsx`
- Create: `tests/unit/status-bar.test.tsx`
- Modify: direct component tests if their structural expectations change

- [ ] **Step 1: Add failing compact product-clip and status semantics tests**

Create `tests/unit/product-clip-list.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ProductClip } from '@shared/types'
import { ProductClipList } from '@renderer/components/ProductClipList'

describe('ProductClipList compact mode', () => {
it('renders compact real statuses without numeric progress', () => {
  const clipsByStatus: ProductClip[] = [
    { id: 'pending', name: '片段 A', title: '片段 A', reason: '测试', status: 'pending', sourceRecommendationId: 'rec-pending', startMs: 0, endMs: 1000 },
    { id: 'rendering', name: '片段 B', title: '片段 B', reason: '测试', status: 'rendering', sourceRecommendationId: 'rec-rendering', startMs: 1000, endMs: 2000 },
    { id: 'done', name: '片段 C', title: '片段 C', reason: '测试', status: 'done', sourceRecommendationId: 'rec-done', outputPath: 'done.mp4', startMs: 2000, endMs: 3000 },
    { id: 'failed', name: '片段 D', title: '片段 D', reason: '测试', status: 'failed', sourceRecommendationId: 'rec-failed', startMs: 3000, endMs: 4000 }
  ]
  render(<ProductClipList compact clips={clipsByStatus} previewClipId={null} onPreview={vi.fn()} onDelete={vi.fn()} onRender={vi.fn()} onDownload={vi.fn()} />)
  expect(screen.getByText('待渲染')).toBeVisible()
  expect(screen.getByText('渲染中')).toBeVisible()
  expect(screen.getByText('已完成')).toBeVisible()
  expect(screen.getByText('失败')).toBeVisible()
  expect(screen.queryByText(/%/)).not.toBeInTheDocument()
})
})
```

Create `tests/unit/status-bar.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatusBar } from '@renderer/components/StatusBar'

describe('StatusBar semantics', () => {
it('announces normal status politely and errors assertively', () => {
  const { rerender } = render(<StatusBar status="已保存" tone="success" />)
  expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')
  rerender(<StatusBar status="导出失败" tone="error" />)
  expect(screen.getByRole('alert')).toHaveTextContent('导出失败')
})
})
```

- [ ] **Step 2: Run tests and verify failures**

```powershell
npm test -- tests/unit/product-clip-list.test.tsx tests/unit/status-bar.test.tsx
```

Expected: FAIL until the compact prop and status roles exist.

- [ ] **Step 3: Remove fixed viewport heights and apply approved dark surfaces**

Use these final root classes:

```tsx
// PreviewWorkspace
<section className="flex h-full min-h-0 flex-col bg-[var(--ui-canvas)] text-[var(--ui-text-secondary)]">

// Timeline
<section className="flex h-full min-h-0 flex-col bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]">

// ProductClipList compact mode
<section className={props.compact
  ? 'flex h-full min-w-max flex-col bg-[var(--ui-panel)]'
  : 'flex h-48 flex-col rounded-[6px] border border-[var(--ui-border-subtle)] bg-[var(--ui-panel)]'}>
```

For `Timeline`, replace the `h-[252px]` scroll body with `min-h-0 flex-1`. Preserve every existing timeline callback and local `zoomLevel`/`snapMode` state.

For `PreviewWorkspace`, keep errors and analysis status inside the allocated grid cell; do not reintroduce `vh` sizing.

- [ ] **Step 4: Implement compact product-clip rows without removing actions**

Add `compact?: boolean` to `ProductClipListProps`. In compact mode, use a horizontal `flex` list with a stable minimum item width. Each item must continue to expose:

- `预览`
- `渲染` or `重试`
- `下载` when done
- `删除`

Status copy remains `待渲染 / 渲染中 / 已完成 / 失败`; do not render percentages.

- [ ] **Step 5: Add StatusBar roles and dark styling**

Use:

```tsx
<footer
  role={props.tone === 'error' ? 'alert' : 'status'}
  aria-live={props.tone === 'error' ? 'assertive' : 'polite'}
  className="flex h-6 shrink-0 items-center border-t border-[var(--ui-border-subtle)] bg-[var(--ui-rail)] px-3 text-[11px]"
>
```

- [ ] **Step 6: Run focused tests and typecheck**

```powershell
npm test -- tests/unit/timeline.test.tsx tests/unit/product-clip-list.test.tsx tests/unit/status-bar.test.tsx
npm run typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit if Git is valid**

```powershell
git add src/renderer/src/components/PreviewWorkspace.tsx src/renderer/src/components/Timeline.tsx src/renderer/src/components/ProductClipList.tsx src/renderer/src/components/StatusBar.tsx tests/unit
git commit -m "feat: adapt core editor surfaces to review layout"
```

## Task 7: Restyle Inspector Panels and Correct Empty States

**Files:**
- Modify: `src/renderer/src/components/ProjectPanel.tsx`
- Modify: `src/renderer/src/components/TaskCenter.tsx`
- Modify: `src/renderer/src/components/AudioAnalysisPanel.tsx`
- Modify: `src/renderer/src/components/SmartEditPanel.tsx`
- Modify: `src/renderer/src/components/ClipAdvisorPanel.tsx`
- Modify: `src/renderer/src/components/AiRecommendationsPanel.tsx`
- Modify: `src/renderer/src/components/SubtitleEditor.tsx`
- Modify: `tests/unit/ai-recommendations-panel.test.tsx`
- Modify: direct component tests affected by visible copy/classes

- [ ] **Step 1: Write failing AI empty-state tests**

Extend `tests/unit/ai-recommendations-panel.test.tsx`:

```tsx
it.each([
  [{ hasMedia: false, hasSubtitles: false, analysisState: 'idle' as const }, '请先导入素材'],
  [{ hasMedia: true, hasSubtitles: false, analysisState: 'idle' as const }, '请先生成或导入字幕'],
  [{ hasMedia: true, hasSubtitles: true, analysisState: 'idle' as const }, '尚未分析'],
  [{ hasMedia: true, hasSubtitles: true, analysisState: 'analyzing' as const }, '正在分析'],
  [{ hasMedia: true, hasSubtitles: true, analysisState: 'done' as const }, '分析完成，但没有生成推荐']
])('shows the correct recommendation empty state', (state, expected) => {
  render(<AiRecommendationsPanel recommendations={[]} appliedRecommendationIds={[]} rejectedRecommendationIds={[]} onApply={vi.fn()} onShowMessage={vi.fn()} {...state} />)
  expect(screen.getByText(expected)).toBeVisible()
})

it('shows an error before the analyzing state', () => {
  render(<AiRecommendationsPanel recommendations={[]} hasMedia hasSubtitles analysisState="analyzing" errorMessage="音频分析失败" appliedRecommendationIds={[]} onApply={vi.fn()} onShowMessage={vi.fn()} />)
  expect(screen.getByRole('alert')).toHaveTextContent('音频分析失败')
  expect(screen.queryByText('正在分析')).not.toBeInTheDocument()
})
```

- [ ] **Step 2: Run the test and verify prop/copy failures**

```powershell
npm test -- tests/unit/ai-recommendations-panel.test.tsx
```

Expected: FAIL because the panel currently attributes every empty state to subtitle quality.

- [ ] **Step 3: Add accurate state props and state priority**

Add to `AiRecommendationsPanelProps`:

```tsx
hasSubtitles: boolean
analysisState: 'idle' | 'analyzing' | 'done'
errorMessage?: string
```

Resolve empty copy in this order:

```tsx
function emptyState(props: AiRecommendationsPanelProps): { title: string; detail: string; alert?: boolean } {
  if (props.errorMessage) return { title: props.errorMessage, detail: '请查看任务详情后重试。', alert: true }
  if (!props.hasMedia) return { title: '请先导入素材', detail: '导入视频或音频后可开始分析。' }
  if (!props.hasSubtitles) return { title: '请先生成或导入字幕', detail: '字幕可帮助 AI 定位可传播片段。' }
  if (props.analysisState === 'analyzing') return { title: '正在分析', detail: '推荐将在分析完成后显示。' }
  if (props.analysisState === 'idle') return { title: '尚未分析', detail: '点击顶部“分析”开始生成建议。' }
  return { title: '分析完成，但没有生成推荐', detail: '可调整字幕后重新分析。' }
}
```

Rename panel and action copy from generic “AI 剪辑建议 / 应用” to “成品片段推荐 / 加入成品片段” where the operation creates `ProductClip` objects. Preserve the existing callback contract.

- [ ] **Step 4: Pass accurate state from `App`**

Pass:

```tsx
hasSubtitles={Boolean(subtitleTrack?.cues.length)}
analysisState={analysisState}
errorMessage={analysisState === 'analyzing' && statusTone === 'error' ? toFriendlyStatus(status) : undefined}
```

- [ ] **Step 5: Apply the dark panel system consistently**

In every inspector panel file listed above:

- Root surfaces use `bg-[var(--ui-panel)]` and `text-[var(--ui-text-secondary)]`.
- Section separators use `border-[var(--ui-border-subtle)]`.
- Controls use `bg-[var(--ui-control)]`, `border-[var(--ui-border-control)]`, and `rounded-[4px]`.
- Active controls use `bg-[var(--ui-accent-soft)]`, `text-[var(--ui-accent)]`.
- Primary commands use `bg-[var(--ui-accent)]`, `text-[var(--ui-on-accent)]`.
- Success/warning/error use only the approved variables.
- Remove nested `rounded-lg` white-card styling; retain grouping through spacing and dividers.
- Keep body text at `12px` or above and metadata at `11px` or above.

Do not change props, callbacks, analysis computations, task transitions, subtitle edits, or multicam behavior while restyling.

- [ ] **Step 6: Run all affected panel tests and typecheck**

```powershell
npm test -- tests/unit/project-panel.test.tsx tests/unit/ai-recommendations-panel.test.tsx tests/unit/subtitle-editor.test.tsx tests/unit/audio-analysis-panel.test.tsx tests/unit/app-layout.test.tsx
npm run typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit if Git is valid**

```powershell
git add src/renderer/src/App.tsx src/renderer/src/components tests/unit
git commit -m "feat: complete dark inspector workflow"
```

## Task 8: Harden App-Level Regression Coverage

**Files:**
- Modify: `tests/unit/app-layout.test.tsx`
- Modify: `tests/unit/app-export.test.tsx`
- Modify: directly affected unit test files

- [ ] **Step 1: Add state-preservation tests**

Add tests that assert store and controlled UI state remain stable:

```tsx
it('does not change playhead or selected clip when switching inspector tabs', () => {
  window.videoEditor = mockApi()
  act(() => {
    useEditorStore.getState().setProject(createEmptyProject('Inspector State Test'))
    useEditorStore.getState().addMedia(media('video-1', 'video.mp4', 'video', 5000))
    const clipId = useEditorStore.getState().project.tracks.find((track) => track.kind === 'video')!.clips[0].id
    useEditorStore.getState().selectClip(clipId)
    useEditorStore.getState().setCurrentTime(1800)
  })
  const selectedClipId = useEditorStore.getState().selectedClipId

  render(<App />)
  fireEvent.click(screen.getByRole('tab', { name: '字幕' }))
  fireEvent.click(screen.getByRole('tab', { name: '音频' }))
  fireEvent.click(screen.getByRole('tab', { name: 'AI' }))

  expect(useEditorStore.getState().selectedClipId).toBe(selectedClipId)
  expect(useEditorStore.getState().currentTimeMs).toBe(1800)
})
```

Preserve the existing Delete and Ctrl+B editable-target tests, but open the Subtitle tab before editing.

- [ ] **Step 2: Add visibility-contract tests for hidden panels**

Assert that inactive panel controls are not visible and cannot be reached through default role queries. Do not assert private class names.

- [ ] **Step 3: Run the focused regression suite**

```powershell
npm test -- tests/unit/app-layout.test.tsx tests/unit/toolbar.test.tsx tests/unit/timeline.test.tsx tests/unit/project-panel.test.tsx tests/unit/ai-recommendations-panel.test.tsx tests/unit/subtitle-editor.test.tsx tests/unit/audio-analysis-panel.test.tsx tests/unit/app-export.test.tsx tests/unit/app-thumbnail.test.tsx tests/unit/app-autosave.test.tsx tests/unit/review-command-layout.test.tsx tests/unit/inspector-dock.test.tsx
```

Expected: PASS.

- [ ] **Step 4: Run the full unit/integration suite**

```powershell
npm test
```

Expected: all tests PASS with zero unhandled rejections.

- [ ] **Step 5: Commit if Git is valid**

```powershell
git add tests
git commit -m "test: cover review workspace regressions"
```

## Task 9: Expand Electron Smoke and Perform Visual Verification

**Files:**
- Modify: `tests/e2e/smoke.spec.ts`
- Create: `artifacts/ui-review/` screenshots during verification only; do not commit unless requested.

- [ ] **Step 1: Extend the Electron smoke test before implementation verification**

Replace old always-visible panel assumptions with:

```tsx
test('opens and operates the review command workspace', async () => {
  const app = await electron.launch({
    args: ['.'],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: 'true' }
  })
  const page = await app.firstWindow()

  await expect(page.getByRole('main', { name: '审片指挥台工作区' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'AI' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('heading', { name: '时间轴' })).toBeVisible()

  await page.getByRole('tab', { name: '字幕' }).click()
  await expect(page.getByRole('heading', { name: '字幕编辑' })).toBeVisible()

  await page.getByRole('button', { name: '素材' }).click()
  await expect(page.getByRole('complementary', { name: '工作区抽屉' })).toBeVisible()

  await page.getByRole('button', { name: '展开成品片段' }).click()
  await expect(page.getByRole('heading', { name: '成品片段' })).toBeVisible()

  const timelineBox = await page.getByTestId('review-command-timeline').boundingBox()
  const inspectorBox = await page.getByRole('tablist', { name: '检查器' }).boundingBox()
  expect(timelineBox?.width ?? 0).toBeGreaterThan(inspectorBox?.width ?? 0)

  await app.close()
})
```

Use `try/finally` in the final test so the Electron app closes even when an assertion fails.

- [ ] **Step 2: Build and run the smoke test**

```powershell
npm run build
npx playwright test tests/e2e/smoke.spec.ts
```

Expected: PASS.

- [ ] **Step 3: Start the development server for visual inspection**

Run `npm run dev` in a persistent background session. Record the actual Electron window or renderer URL exposed by the dev process; do not assume a port.

- [ ] **Step 4: Capture and inspect four viewport/window sizes**

Use Playwright Electron or the approved in-app browser workflow to inspect:

- `1100x720`
- `1360x860`
- `1440x1024`
- `1920x1080`

For each size, capture a screenshot after the layout is stable and verify:

- Toolbar does not wrap or clip.
- Preview and inspector remain side by side.
- Timeline spans the center and inspector columns.
- Track labels, ruler, playhead and clips do not overlap.
- Inspector and drawer scroll independently.
- Product tray expansion does not reduce timeline width.
- Text and icon contrast remains readable.
- No light-theme panel remains visible inside the dark workspace.

If any check fails, return to the owning task, add a reproducing assertion when practical, and fix the smallest responsible CSS/layout rule.

- [ ] **Step 5: Commit the E2E test if Git is valid**

```powershell
git add tests/e2e/smoke.spec.ts
git commit -m "test: verify review command workspace"
```

## Task 10: Full Verification and Completion Audit

**Files:**
- Review: `docs/superpowers/specs/2026-06-20-review-command-ui-design.md`
- Review: all files changed by Tasks 1-9

- [ ] **Step 1: Run formatting-neutral diff review**

Because Git may be unavailable, list recently modified files and inspect each one. Confirm every changed line maps to the approved UI redesign or its tests. Remove imports and variables made unused by this work only.

- [ ] **Step 2: Run the required verification commands from a clean shell**

```powershell
npm test
npm run typecheck
npm run build
npm run test:e2e
npm run test:e2e:export
```

Expected: every command exits `0`.

- [ ] **Step 3: Audit all twelve specification acceptance criteria**

For each criterion in `docs/superpowers/specs/2026-06-20-review-command-ui-design.md`, record direct evidence from one of:

- a passing focused test,
- a passing E2E assertion,
- a rendered screenshot at the required size,
- inspected source with an exact path and line.

Treat missing or indirect evidence as incomplete and continue implementation.

- [ ] **Step 4: Confirm out-of-scope invariants**

Verify no changes were made to:

- `src/renderer/src/store/editor-store.ts`
- `src/shared/types.ts`
- shared analysis/project/export modules
- Electron main/preload IPC contracts

If Git remains unavailable, compare modification timestamps and manually inspect these files against their pre-task content or hashes captured before implementation.

- [ ] **Step 5: Stop background development processes**

Stop only the dev server/Electron process started in Task 9. Do not terminate unrelated Node or Electron processes.

- [ ] **Step 6: Commit final cleanup if Git is valid**

```powershell
git add src tests docs/superpowers
git commit -m "feat: deliver review command editor UI"
```

## Plan Self-Review Checklist

- Spec architecture, navigation, mounted panels, explicit AI semantics, explicit export target, dark tokens, layout dimensions, empty states, accessibility, tests, E2E and visual viewports each map to a task above.
- All new public types use consistent names: `WorkspaceDrawer`, `InspectorTab`, `ExportTarget`.
- The plan does not modify Zustand state, shared types, shared analysis logic, project serialization, or IPC contracts.
- Every behavior change starts with a failing test and has an exact focused command.
- CSS-only changes are covered by type/build checks plus four-viewport visual inspection.
- No placeholder implementation steps remain.
