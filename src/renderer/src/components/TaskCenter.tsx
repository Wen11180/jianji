import { XCircle } from 'lucide-react'
import type { EditorTask, EditorTaskStatus, EditorTaskStepStatus } from '@renderer/store/editor-store'

interface TaskCenterProps {
  tasks: EditorTask[]
  onCancelTask?: (taskId: string) => void
}

export function TaskCenter(props: TaskCenterProps): JSX.Element | null {
  if (props.tasks.length === 0) {
    return null
  }

  return (
    <section className="border-b border-[var(--ui-border-subtle)] bg-[var(--ui-panel)] p-3 text-[var(--ui-text-secondary)]">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">任务中心</h2>
        <span className="text-[11px] text-[var(--ui-text-muted)]">{props.tasks.length} 个任务</span>
      </div>
      <div className="divide-y divide-[var(--ui-border-subtle)]">
        {props.tasks.slice(0, 4).map((task) => (
          <article key={task.id} className="py-2 first:pt-0 last:pb-0">
            <div className="flex items-center justify-between gap-2">
              <div className="truncate text-[12px] font-semibold text-[var(--ui-text-primary)]">{task.label}</div>
              <span className={['shrink-0 rounded-[4px] bg-[var(--ui-control)] px-1.5 py-0.5 text-[11px] font-medium', taskStatusClass(task.status)].join(' ')}>
                {taskStatusLabel(task.status)}
              </span>
              {isCancelable(task.status) && props.onCancelTask ? (
                <button
                  type="button"
                  aria-label={`取消 ${task.label}`}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border border-[var(--ui-danger)] bg-[var(--ui-control)] text-[var(--ui-danger)] hover:bg-[var(--ui-hover)]"
                  onClick={() => props.onCancelTask?.(task.id)}
                  title="取消"
                >
                  <XCircle size={13} />
                </button>
              ) : null}
            </div>
            <div className="mt-2 space-y-1">
              {task.steps.map((step) => (
                <div key={step.id} className="flex items-center gap-2 text-[11px]">
                  <span className={['h-1.5 w-1.5 shrink-0 rounded-full', stepStatusDotClass(step.status)].join(' ')} />
                  <span className={step.status === 'pending' ? 'truncate text-[var(--ui-text-muted)]' : 'truncate text-[var(--ui-text-secondary)]'}>
                    {step.label}
                  </span>
                  <span className="ml-auto shrink-0 text-[var(--ui-text-muted)]">{stepStatusLabel(step.status)}</span>
                </div>
              ))}
            </div>
            {task.logs?.length ? (
              <div className="mt-2 space-y-1 border-t border-[var(--ui-border-subtle)] pt-2">
                {task.logs.slice(-3).map((log) => (
                  <div key={log.id} className={['truncate text-[11px]', log.level === 'error' ? 'text-[var(--ui-danger)]' : log.level === 'warn' ? 'text-[var(--ui-warning)]' : 'text-[var(--ui-text-muted)]'].join(' ')}>
                    {log.message}
                  </div>
                ))}
              </div>
            ) : null}
            {task.error ? <div className="mt-2 truncate text-[11px] text-[var(--ui-danger)]">{task.error}</div> : null}
          </article>
        ))}
      </div>
    </section>
  )
}

function taskStatusLabel(status: EditorTaskStatus): string {
  if (status === 'canceling') {
    return '取消中'
  }
  if (status === 'canceled') {
    return '已取消'
  }
  if (status === 'queued') {
    return '排队'
  }
  if (status === 'done') {
    return '完成'
  }
  if (status === 'failed') {
    return '失败'
  }
  return '进行中'
}

function stepStatusLabel(status: EditorTaskStepStatus): string {
  if (status === 'canceled') {
    return '已取消'
  }
  if (status === 'done') {
    return '完成'
  }
  if (status === 'failed') {
    return '失败'
  }
  if (status === 'running') {
    return '进行中'
  }
  return '等待'
}

function taskStatusClass(status: EditorTaskStatus): string {
  if (status === 'canceling') {
    return 'text-[var(--ui-warning)]'
  }
  if (status === 'canceled') {
    return 'text-[var(--ui-text-muted)]'
  }
  if (status === 'queued') {
    return 'text-[var(--ui-text-muted)]'
  }
  if (status === 'done') {
    return 'text-[var(--ui-success)]'
  }
  if (status === 'failed') {
    return 'text-[var(--ui-danger)]'
  }
  return 'text-[var(--ui-accent)]'
}

function stepStatusDotClass(status: EditorTaskStepStatus): string {
  if (status === 'canceled') {
    return 'bg-[var(--ui-text-muted)]'
  }
  if (status === 'done') {
    return 'bg-[var(--ui-success)]'
  }
  if (status === 'failed') {
    return 'bg-[var(--ui-danger)]'
  }
  if (status === 'running') {
    return 'bg-[var(--ui-accent)]'
  }
  return 'bg-[var(--ui-text-disabled)]'
}

function isCancelable(status: EditorTaskStatus): boolean {
  return status === 'queued' || status === 'running'
}
