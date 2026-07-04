import type { ReactNode } from 'react'
import { FolderOpen, PanelBottomClose, PanelBottomOpen, Settings2 } from 'lucide-react'

export type WorkspaceDrawer = 'assets' | 'project' | null

export interface ReviewCommandLayoutProps {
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
  const hasDrawer = Boolean(props.activeWorkspaceDrawer)
  const rowTemplate = props.outputTrayExpanded
    ? 'minmax(240px, 1fr) minmax(190px, 26vh) 176px'
    : 'minmax(300px, 1fr) clamp(220px, 30vh, 300px) 31px'
  const gridTemplateColumns = hasDrawer
    ? '52px clamp(280px, 24vw, 360px) minmax(0, 1fr) clamp(288px, 22vw, 320px)'
    : '52px minmax(0, 1fr) clamp(288px, 22vw, 320px)'
  const previewGridColumn = hasDrawer ? '3' : '2'
  const inspectorGridColumn = hasDrawer ? '4' : '3'
  const contentGridColumn = hasDrawer ? '3 / span 2' : '2 / span 2'
  const TrayIcon = props.outputTrayExpanded ? PanelBottomClose : PanelBottomOpen

  return (
    <main
      aria-label="审片指挥台工作区"
      className="relative grid h-full min-h-0 overflow-hidden text-[var(--ui-text-primary)]"
      style={{
        gridTemplateColumns,
        gridTemplateRows: rowTemplate,
        backgroundColor: 'var(--ui-canvas)'
      }}
    >
      <nav
        aria-label="工作区切换"
        className="flex min-h-0 flex-col items-center gap-2 border-r p-1.5"
        style={{ gridColumn: '1', gridRow: '1 / span 3', backgroundColor: 'var(--ui-rail)', borderColor: 'var(--ui-border-subtle)' }}
      >
        <RailButton
          active={props.activeWorkspaceDrawer === 'assets'}
          icon={<FolderOpen size={17} />}
          label="素材"
          onClick={() => props.onWorkspaceDrawerChange(props.activeWorkspaceDrawer === 'assets' ? null : 'assets')}
        />
        <RailButton
          active={props.activeWorkspaceDrawer === 'project'}
          icon={<Settings2 size={17} />}
          label="项目"
          onClick={() => props.onWorkspaceDrawerChange(props.activeWorkspaceDrawer === 'project' ? null : 'project')}
        />
      </nav>

      {props.activeWorkspaceDrawer ? (
        <aside
          aria-label="工作区抽屉"
          className="min-h-0 overflow-auto border-r"
          style={{
            gridColumn: '2',
            gridRow: '1 / span 3',
            backgroundColor: 'var(--ui-panel)',
            borderColor: 'var(--ui-border-strong)'
          }}
        >
          {props.drawer}
        </aside>
      ) : null}

      <section
        aria-label="预览区"
        className="min-h-0 overflow-hidden border-b border-r"
        style={{ gridColumn: previewGridColumn, gridRow: '1', borderColor: 'var(--ui-border-subtle)' }}
      >
        {props.preview}
      </section>

      <section
        aria-label="检查器区"
        className="min-h-0 overflow-hidden border-b"
        style={{ gridColumn: inspectorGridColumn, gridRow: '1', borderColor: 'var(--ui-border-subtle)', backgroundColor: 'var(--ui-panel)' }}
      >
        {props.inspector}
      </section>

      <section
        aria-label="时间线区"
        data-testid="review-command-timeline"
        className="min-h-0 overflow-hidden border-b"
        style={{ gridColumn: contentGridColumn, gridRow: '2', borderColor: 'var(--ui-border-subtle)', backgroundColor: 'var(--ui-panel)' }}
      >
        {props.timeline}
      </section>

      <section
        id="review-command-product-tray"
        aria-label="成品片段区"
        className="min-h-0 overflow-hidden"
        style={{ gridColumn: contentGridColumn, gridRow: '3', backgroundColor: 'var(--ui-panel)' }}
      >
        <div className="flex h-[31px] items-center border-b px-2" style={{ borderColor: 'var(--ui-border-subtle)' }}>
          <button
            type="button"
            aria-controls="review-command-product-tray-content"
            aria-expanded={props.outputTrayExpanded}
            aria-label={props.outputTrayExpanded ? '收起成品片段' : '展开成品片段'}
            className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]"
            onClick={() => props.onOutputTrayExpandedChange(!props.outputTrayExpanded)}
          >
            <TrayIcon size={16} aria-hidden="true" />
          </button>
        </div>
        <div id="review-command-product-tray-content" hidden={!props.outputTrayExpanded} className="h-[145px] min-h-0 overflow-auto">
          {props.productClips}
        </div>
      </section>
    </main>
  )
}

interface RailButtonProps {
  active: boolean
  icon: ReactNode
  label: string
  onClick: () => void
}

function RailButton(props: RailButtonProps): JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      aria-label={props.label}
      className="flex h-11 w-10 flex-col items-center justify-center gap-0.5 rounded text-[11px] font-medium text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)] aria-pressed:bg-[var(--ui-accent-soft)] aria-pressed:text-[var(--ui-accent)]"
      onClick={props.onClick}
    >
      {props.icon}
      <span>{props.label}</span>
    </button>
  )
}
