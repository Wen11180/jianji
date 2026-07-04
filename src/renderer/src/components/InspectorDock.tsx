import type { KeyboardEvent, ReactNode } from 'react'

export type InspectorTab = 'ai' | 'subtitles' | 'audio' | 'output'

export interface InspectorDockProps {
  activeTab: InspectorTab
  onTabChange: (tab: InspectorTab) => void
  badges?: Partial<Record<InspectorTab, number>>
  ai: ReactNode
  subtitles: ReactNode
  audio: ReactNode
  output: ReactNode
}

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: 'ai', label: 'AI' },
  { id: 'subtitles', label: '字幕' },
  { id: 'audio', label: '音频' },
  { id: 'output', label: '输出' }
]

export function InspectorDock(props: InspectorDockProps): JSX.Element {
  function selectTab(nextTab: InspectorTab): void {
    props.onTabChange(nextTab)
    document.getElementById(tabId(nextTab))?.focus()
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    const lastIndex = TABS.length - 1
    const nextIndex = (() => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') return index === lastIndex ? 0 : index + 1
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') return index === 0 ? lastIndex : index - 1
      if (event.key === 'Home') return 0
      if (event.key === 'End') return lastIndex
      return undefined
    })()

    if (nextIndex === undefined) {
      return
    }

    event.preventDefault()
    selectTab(TABS[nextIndex].id)
  }

  return (
    <aside className="flex min-h-0 flex-col border-l border-[var(--ui-border-subtle)] bg-[var(--ui-panel)] text-[var(--ui-text-primary)]">
      <div role="tablist" aria-label="检查器" className="grid grid-cols-4 gap-1 border-b border-[var(--ui-border-subtle)] p-2">
        {TABS.map((tab, index) => {
          const selected = props.activeTab === tab.id
          const badge = props.badges?.[tab.id]
          const accessibleName = badge ? `${tab.label} ${badge}` : tab.label

          return (
            <button
              key={tab.id}
              type="button"
              id={tabId(tab.id)}
              role="tab"
              aria-label={accessibleName}
              aria-selected={selected}
              aria-controls={panelId(tab.id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => props.onTabChange(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={[
                'flex h-8 items-center justify-center gap-1 rounded-md border px-2 text-[12px] font-medium transition',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-accent)]',
                selected
                  ? 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]'
                  : 'border-transparent text-[var(--ui-text-muted)] hover:border-[var(--ui-border-subtle)] hover:bg-[var(--ui-hover)]'
              ].join(' ')}
            >
              <span>{tab.label}</span>
              {badge ? (
                <span aria-hidden="true" className="rounded-full bg-[var(--ui-accent)] px-1.5 text-[10px] font-semibold text-[var(--ui-panel)]">
                  {badge}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {TABS.map((tab) => {
          const selected = props.activeTab === tab.id

          return (
            <section
              key={tab.id}
              id={panelId(tab.id)}
              role="tabpanel"
              aria-label={tab.label}
              aria-labelledby={tabId(tab.id)}
              aria-hidden={!selected}
              hidden={!selected}
              className={[
                'h-full min-h-0 overflow-auto p-3',
                selected ? 'block' : 'hidden'
              ].join(' ')}
              {...inertAttributes(selected)}
            >
              {props[tab.id]}
            </section>
          )
        })}
      </div>
    </aside>
  )
}

function tabId(tab: InspectorTab): string {
  return `inspector-tab-${tab}`
}

function panelId(tab: InspectorTab): string {
  return `inspector-panel-${tab}`
}

function inertAttributes(selected: boolean): Record<string, string> {
  return selected ? {} : { inert: '' }
}
