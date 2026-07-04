import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, FileDown, FileInput, FolderOpen, Keyboard, RotateCcw, RotateCw, Save, Scissors, Subtitles } from 'lucide-react'

interface ToolbarProps {
  busy: boolean
  hasMedia: boolean
  completedProductClipCount: number
  canUndo: boolean
  canRedo: boolean
  onImport: () => void
  onAnalyze: () => void
  onTranscribe: () => void
  onImportSrt: () => void
  onSave: () => void
  onLoad: () => void
  onExportTimeline: () => void
  onExportProductClips: () => void
  onUndo: () => void
  onRedo: () => void
  onShowShortcuts: () => void
  onShowReason: (reason: string) => void
}

export function Toolbar(props: ToolbarProps): JSX.Element {
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const exportButtonRef = useRef<HTMLButtonElement>(null)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const canExport = !props.busy && props.hasMedia
  const primaryImport = !props.busy && !props.hasMedia
  const primaryAnalyze = !props.busy && props.hasMedia && props.completedProductClipCount === 0
  const primaryExport = canExport && props.completedProductClipCount > 0

  useEffect(() => {
    if (!exportMenuOpen) {
      return
    }

    function closeOnOutsidePointer(event: PointerEvent): void {
      const target = event.target as Node | null
      if (!target || exportMenuRef.current?.contains(target) || exportButtonRef.current?.contains(target)) {
        return
      }
      setExportMenuOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer)
  }, [exportMenuOpen])

  function closeExportMenu(focusButton = false): void {
    setExportMenuOpen(false)
    if (focusButton) {
      exportButtonRef.current?.focus()
    }
  }

  function runTimelineExport(): void {
    closeExportMenu()
    props.onExportTimeline()
  }

  function runProductClipExport(): void {
    if (props.completedProductClipCount === 0) {
      props.onShowReason('没有已完成片段可导出')
      return
    }

    closeExportMenu()
    props.onExportProductClips()
  }

  return (
    <div role="toolbar" aria-label="应用工具栏" className="app-drag-region flex h-[42px] shrink-0 items-center gap-2 overflow-visible border-b border-[var(--ui-border-subtle)] bg-[var(--ui-rail)] px-3 pr-36 text-[var(--ui-text-secondary)]">
      <div role="group" aria-label="窗口标题" className="flex h-8 shrink-0 items-center gap-2 pr-1 text-[12px] font-semibold text-[var(--ui-text-primary)]">
        <span aria-hidden="true" className="flex size-5 items-center justify-center rounded bg-[var(--ui-control)] text-[11px] text-[var(--ui-accent)]">
          剪
        </span>
        <span className="truncate">自动剪辑工具</span>
      </div>

      <Divider />

      <ButtonGroup label="项目操作">
        <ToolButton label="导入" icon={<FileInput size={16} />} onClick={props.onImport} disabled={props.busy} primary={primaryImport} onShowReason={props.onShowReason} />
        <ToolButton label="打开" icon={<FolderOpen size={16} />} onClick={props.onLoad} disabled={props.busy} onShowReason={props.onShowReason} />
        <ToolButton label="保存" icon={<Save size={16} />} onClick={props.onSave} disabled={props.busy} onShowReason={props.onShowReason} />
      </ButtonGroup>

      <Divider />

      <ButtonGroup label="AI 处理">
        <ToolButton label="分析" icon={<Scissors size={16} />} onClick={props.onAnalyze} disabled={props.busy || !props.hasMedia} reason="请先导入视频" primary={primaryAnalyze} onShowReason={props.onShowReason} />
        <ToolButton label="字幕" icon={<Subtitles size={16} />} onClick={props.onTranscribe} disabled={props.busy || !props.hasMedia} reason="请先导入视频或 SRT" onShowReason={props.onShowReason} />
        <ToolButton label="导入 SRT" icon={<FileDown size={16} />} onClick={props.onImportSrt} disabled={props.busy} onShowReason={props.onShowReason} />
      </ButtonGroup>

      <Divider />

      <ButtonGroup label="编辑操作">
        <ToolButton label="撤销" icon={<RotateCcw size={16} />} onClick={props.onUndo} disabled={props.busy || !props.canUndo} reason="暂无可撤销操作" onShowReason={props.onShowReason} />
        <ToolButton label="重做" icon={<RotateCw size={16} />} onClick={props.onRedo} disabled={props.busy || !props.canRedo} reason="暂无可重做操作" onShowReason={props.onShowReason} />
        <ToolButton label="快捷键" icon={<Keyboard size={16} />} onClick={props.onShowShortcuts} disabled={props.busy} onShowReason={props.onShowReason} />
      </ButtonGroup>

      <Divider />

      <ButtonGroup label="输出操作">
        <div className="app-no-drag relative">
          <button
            ref={exportButtonRef}
            type="button"
            title={canExport ? '导出' : '请先导入视频'}
            aria-label="导出"
            aria-haspopup="menu"
            aria-expanded={exportMenuOpen}
            aria-controls="toolbar-export-menu"
            disabled={!canExport}
            onClick={() => setExportMenuOpen((value) => !value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' && canExport) {
                event.preventDefault()
                setExportMenuOpen(true)
              }
            }}
            onMouseEnter={() => {
              if (!canExport) {
                props.onShowReason('请先导入视频')
              }
            }}
            className={toolButtonClass({ primary: primaryExport, disabled: !canExport })}
          >
            <Download size={17} />
            <span className="min-w-0 truncate">导出</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {exportMenuOpen && canExport ? (
            <div
              id="toolbar-export-menu"
              ref={exportMenuRef}
              role="menu"
              aria-label="导出目标"
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault()
                  closeExportMenu(true)
                }
              }}
              className="app-no-drag absolute right-0 top-[34px] z-30 w-52 rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-panel)] p-1"
            >
              <ExportMenuItem label="导出当前时间线" onClick={runTimelineExport} />
              <ExportMenuItem
                label={`导出已完成片段（${props.completedProductClipCount}）`}
                onClick={runProductClipExport}
                disabled={props.completedProductClipCount === 0}
                reason="没有已完成片段可导出"
                descriptionId="toolbar-export-product-clips-reason"
                onDisabledAction={props.onShowReason}
              />
            </div>
          ) : null}
        </div>
      </ButtonGroup>
    </div>
  )
}

function ButtonGroup(props: { label: string; children: React.ReactNode }): JSX.Element {
  return (
    <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap" aria-label={props.label}>
      {props.children}
    </div>
  )
}

function Divider(): JSX.Element {
  return <div className="h-6 w-px shrink-0 bg-[var(--ui-border-subtle)]" />
}

function ToolButton(props: { label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean; reason?: string; primary?: boolean; onShowReason?: (reason: string) => void }): JSX.Element {
  const title = props.disabled && props.reason ? props.reason : props.label
  return (
    <button
      type="button"
      title={title}
      aria-label={props.label}
      onClick={props.onClick}
      disabled={props.disabled}
      onMouseEnter={() => {
        if (props.disabled && props.reason && props.onShowReason) {
          props.onShowReason(props.reason)
        }
      }}
      className={toolButtonClass({ primary: props.primary, disabled: props.disabled })}
    >
      {props.icon}
      <span className="min-w-0 truncate">{props.label}</span>
    </button>
  )
}

function ExportMenuItem(props: { label: string; onClick: () => void; disabled?: boolean; reason?: string; descriptionId?: string; onDisabledAction?: (reason: string) => void }): JSX.Element {
  return (
    <>
      <button
        type="button"
        role="menuitem"
        title={props.disabled ? props.reason : props.label}
        aria-disabled={props.disabled ? 'true' : undefined}
        aria-describedby={props.disabled && props.descriptionId ? props.descriptionId : undefined}
        onClick={() => {
          if (props.disabled) {
            if (props.reason) {
              props.onDisabledAction?.(props.reason)
            }
            return
          }
          props.onClick()
        }}
        className={[
          'flex h-8 w-full items-center rounded px-2 text-left text-[12px] font-medium transition',
          props.disabled
            ? 'cursor-not-allowed text-[var(--ui-text-disabled)]'
            : 'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]'
        ].join(' ')}
      >
        <span className="min-w-0 truncate">{props.label}</span>
      </button>
      {props.disabled && props.reason && props.descriptionId ? <span id={props.descriptionId} className="sr-only">{props.reason}</span> : null}
    </>
  )
}

function toolButtonClass(props: { primary?: boolean; disabled?: boolean }): string {
  return [
    'app-no-drag inline-flex h-8 max-w-[96px] items-center gap-1 rounded-md border px-2 text-[12px] font-medium transition',
    'whitespace-nowrap text-left',
    props.primary
      ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)] hover:bg-[var(--ui-hover)]'
      : 'border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]',
    props.disabled ? 'cursor-not-allowed border-[var(--ui-border-subtle)] text-[var(--ui-text-disabled)] opacity-60 hover:bg-[var(--ui-control)] hover:text-[var(--ui-text-disabled)]' : ''
  ].join(' ')
}
