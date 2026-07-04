import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { FileAudio, FileImage, FileVideo, ImagePlus } from 'lucide-react'
import { filterTemplatePacks } from '@shared/template-pack'
import { CLIP_TEMPLATES } from '@shared/workbench'
import type { ClipTemplateId, ExportHistoryItem, MediaAsset, MediaKind, OutputSettings, PerformanceMode, PlatformPresetId, ProjectMulticamSettings, SpeakerProfile } from '@shared/types'
import { groupMediaByDayAndLocation } from '@shared/vlog-grouping'

type ProjectPanelView = 'assets' | 'project' | 'output'

interface ProjectPanelProps {
  // Undefined preserves the existing all-sections panel until the parent is wired to pass a view.
  view?: ProjectPanelView
  projectName: string
  media: MediaAsset[]
  selectedTemplateId: ClipTemplateId
  activeMediaId?: string
  outputSettings: OutputSettings
  exportHistory?: ExportHistoryItem[]
  speakers?: SpeakerProfile[]
  multicam?: ProjectMulticamSettings
  onImportMedia: (kind?: MediaKind) => void
  onSelectMedia: (mediaId: string) => void
  onSelectTemplate: (templateId: ClipTemplateId) => void
  onSetAspectRatio: (aspectRatio: OutputSettings['aspectRatio']) => void
  onToggleAspectRatio?: (aspectRatio: OutputSettings['aspectRatio']) => void
  onSetTransitionKind: (transitionKind: OutputSettings['transitionKind']) => void
  onSetSubtitlesEnabled: (enabled: boolean) => void
  onSetPlatformPreset?: (presetId: PlatformPresetId) => void
  onSetPerformanceMode?: (mode: PerformanceMode) => void
  onSetSafeFrameEnabled?: (enabled: boolean) => void
  onGenerateThumbnail: (mediaId: string) => void
  onSetSpeakerCamera?: (speakerId: string, mediaId: string) => void
  onSetWideCamera?: (mediaId: string) => void
}

const SECTION_CLASS = 'border-b border-[var(--ui-border-subtle)] px-3 py-3'
const CONTROL_BASE_CLASS = 'rounded-[4px] border text-[12px] font-medium'
const ACTIVE_CONTROL_CLASS = 'border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]'
const INACTIVE_CONTROL_CLASS = 'border-[var(--ui-border-control)] bg-[var(--ui-control)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-hover)] hover:text-[var(--ui-text-primary)]'

export function ProjectPanel(props: ProjectPanelProps): JSX.Element {
  const vlogGroups = groupMediaByDayAndLocation(props.media)
  const activeMedia = props.media.find((item) => item.id === props.activeMediaId)
  const videoMedia = props.media.filter((item) => item.kind === 'video')
  const speakers = props.speakers ?? []
  const isLegacyView = props.view === undefined
  const showAssetsView = isLegacyView || props.view === 'assets'
  const showProjectView = isLegacyView || props.view === 'project'
  const showOutputView = isLegacyView || props.view === 'output'
  const platformPresetId = props.outputSettings.platformPresetId ?? 'douyin'
  const templatePackCandidates = useMemo(() => filterTemplatePacks({ platform: platformPresetId }), [platformPresetId])
  const [selectedTemplatePackId, setSelectedTemplatePackId] = useState<string | undefined>()

  useEffect(() => {
    if (templatePackCandidates.length === 0) {
      setSelectedTemplatePackId(undefined)
      return
    }

    setSelectedTemplatePackId((current) => {
      return current && templatePackCandidates.some((template) => template.id === current)
        ? current
        : templatePackCandidates[0].id
    })
  }, [templatePackCandidates])

  return (
    <aside className="custom-scrollbar flex min-h-0 flex-col overflow-auto border-r border-[var(--ui-border-subtle)] bg-[var(--ui-panel)] text-[var(--ui-text-secondary)]">
      {showProjectView ? (
        <section className={SECTION_CLASS}>
        <div className="text-[12px] font-medium text-[var(--ui-text-muted)]">项目</div>
        <h1 className="mt-1 truncate text-[16px] font-semibold text-[var(--ui-text-primary)]">{props.projectName}</h1>
        </section>
      ) : null}

      {showAssetsView ? (
        <section className={SECTION_CLASS}>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">素材</h2>
          <span className="text-[12px] text-[var(--ui-text-muted)]">{props.media.length} 个</span>
        </div>
        {props.media.length === 0 ? (
          <div className="border border-dashed border-[var(--ui-border-control)] bg-[var(--ui-control)] p-3 text-center">
            <p className="text-[12px] font-medium text-[var(--ui-text-primary)]">还没有素材</p>
            <p className="mt-1 text-[11px] text-[var(--ui-text-muted)]">导入视频后可开始自动剪辑</p>
            <button type="button" onClick={() => props.onImportMedia()} className="mt-2 h-7 rounded-[4px] bg-[var(--ui-accent)] px-3 text-[12px] font-medium text-[var(--ui-on-accent)]">
              导入素材
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            {props.media.map((item) => (
              <div
                key={item.id}
                className={[
                  'rounded-[4px] border px-2 py-2',
                  props.activeMediaId === item.id ? ACTIVE_CONTROL_CLASS : INACTIVE_CONTROL_CLASS
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="truncate text-[12px] font-medium text-[var(--ui-text-primary)]">{fileNameFromPath(item.path)}</div>
                      {props.activeMediaId === item.id ? (
                        <span className="shrink-0 rounded-[4px] bg-[var(--ui-accent)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ui-on-accent)]">当前</span>
                      ) : null}
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--ui-text-muted)]">{item.width ?? '-'}x{item.height ?? '-'} · {Math.round((item.durationMs ?? 0) / 1000)} 秒</div>
                    {ingestStatusLabel(item.ingestStatus) ? (
                      <div className={['mt-1 text-[11px] font-medium', item.ingestStatus === 'failed' ? 'text-[var(--ui-danger)]' : 'text-[var(--ui-success)]'].join(' ')}>
                        {ingestStatusLabel(item.ingestStatus)}
                      </div>
                    ) : null}
                    {item.workingFiles?.normalizedPath ? (
                      <div className="mt-1 truncate text-[11px] text-[var(--ui-success)]">预处理文件：{fileNameFromPath(item.workingFiles.normalizedPath)}</div>
                    ) : null}
                    {item.workingFiles?.thumbnailPath ? (
                      <div className="mt-1 truncate text-[11px] text-[var(--ui-success)]">封面：{fileNameFromPath(item.workingFiles.thumbnailPath)}</div>
                    ) : null}
                  </div>
                  {item.kind === 'video' || item.kind === 'audio' ? (
                    <div className="flex shrink-0 flex-col gap-1">
                      {props.activeMediaId === item.id ? null : (
                        <button
                          type="button"
                          aria-label={`选择素材 ${fileNameFromPath(item.path)}`}
                          onClick={() => props.onSelectMedia(item.id)}
                          className={`h-7 px-2 ${CONTROL_BASE_CLASS} ${INACTIVE_CONTROL_CLASS}`}
                        >
                          选择
                        </button>
                      )}
                      {item.kind === 'video' ? (
                        <button
                          type="button"
                          title="生成封面"
                          aria-label="生成封面"
                          onClick={() => props.onGenerateThumbnail(item.id)}
                          className={`flex h-7 items-center gap-1 px-2 ${CONTROL_BASE_CLASS} ${INACTIVE_CONTROL_CLASS}`}
                        >
                          <ImagePlus size={13} />
                          <span>封面</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-2 grid grid-cols-3 gap-1">
          <ImportButton icon={<FileVideo size={14} />} label="导入视频" onClick={() => props.onImportMedia('video')} />
          <ImportButton icon={<FileImage size={14} />} label="导入图片" onClick={() => props.onImportMedia('image')} />
          <ImportButton icon={<FileAudio size={14} />} label="导入音频" onClick={() => props.onImportMedia('audio')} />
        </div>
        </section>
      ) : null}

      {showProjectView && speakers.length > 0 && videoMedia.length > 0 ? (
        <section className={SECTION_CLASS}>
          <h2 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">机位映射</h2>
          <div className="space-y-2">
            {speakers.map((speaker, index) => (
              <label key={speaker.id} className="block text-[11px] font-medium text-[var(--ui-text-muted)]">
                选择{speaker.name}机位
                <select
                  aria-label={`选择${speaker.name}机位`}
                  value={props.multicam?.speakerCameraMediaIds[speaker.id] ?? ''}
                  onChange={(event) => props.onSetSpeakerCamera?.(speaker.id, event.target.value)}
                  className={`mt-1 h-7 w-full px-2 ${CONTROL_BASE_CLASS} ${INACTIVE_CONTROL_CLASS}`}
                >
                  <option value="">自动匹配</option>
                  {videoMedia.map((item) => (
                    <option key={item.id} value={item.id}>{fileNameFromPath(item.path)}</option>
                  ))}
                </select>
              </label>
            ))}
            <label className="block text-[11px] font-medium text-[var(--ui-text-muted)]">
              选择全景机位
              <select
                aria-label="选择全景机位"
                value={props.multicam?.wideCameraMediaId ?? videoMedia[speakers.length]?.id ?? ''}
                onChange={(event) => props.onSetWideCamera?.(event.target.value)}
                className={`mt-1 h-7 w-full px-2 ${CONTROL_BASE_CLASS} ${INACTIVE_CONTROL_CLASS}`}
              >
                <option value="">自动匹配</option>
                {videoMedia.map((item) => (
                  <option key={item.id} value={item.id}>{fileNameFromPath(item.path)}</option>
                ))}
              </select>
            </label>
          </div>
        </section>
      ) : null}

      {isLegacyView && props.media.length === 0 ? (
        <section className={SECTION_CLASS}>
          <h2 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">新手导入向导</h2>
          <div className="space-y-1 text-[11px] leading-4 text-[var(--ui-text-muted)]">
            <div>1. 导入视频、图片或音频素材</div>
            <div>2. 选择模板和平台预设</div>
            <div>3. 分析后导出成片</div>
          </div>
        </section>
      ) : null}

      {showAssetsView && activeMedia ? (
        <section className={SECTION_CLASS}>
          <h2 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">当前素材</h2>
          <div className="truncate text-[12px] font-medium text-[var(--ui-text-primary)]">{fileNameFromPath(activeMedia.path)}</div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <DetailRow label="类型" value={mediaKindLabel(activeMedia.kind)} />
            <DetailRow label="时长" value={formatDuration(activeMedia.durationMs)} />
            <DetailRow label="尺寸" value={formatSize(activeMedia)} />
            <DetailRow label="帧率" value={formatFps(activeMedia.fps)} />
            <DetailRow label="预处理" value={ingestStatusLabel(activeMedia.ingestStatus) ?? '原始素材'} />
          </div>
        </section>
      ) : null}

      {showAssetsView && templatePackCandidates.length > 0 ? (
        <section className={SECTION_CLASS}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-[var(--ui-text-primary)]">内置模板</h2>
            <span className="text-[11px] text-[var(--ui-text-muted)]">当前平台：{platformLabel(platformPresetId)}</span>
          </div>
          <div className="space-y-1">
            {templatePackCandidates.map((template) => {
              const selected = selectedTemplatePackId === template.id

              return (
                <button
                  key={template.id}
                  type="button"
                  aria-label={`${selected ? '已选' : '选择'} ${template.name}`}
                  onClick={() => setSelectedTemplatePackId(template.id)}
                  className={[
                    `w-full p-2 text-left ${CONTROL_BASE_CLASS}`,
                    selected ? ACTIVE_CONTROL_CLASS : INACTIVE_CONTROL_CLASS
                  ].join(' ')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-semibold text-[var(--ui-text-primary)]">{template.name}</div>
                      <div className="mt-1 text-[11px] text-[var(--ui-text-muted)]">
                        {templatePurposeLabel(template.purpose)} · {template.aspectRatios.join(' / ')} · {formatTemplateDuration(template.minDurationMs, template.maxDurationMs)}
                      </div>
                    </div>
                    <span className={selected ? 'text-[var(--ui-accent)]' : 'text-[var(--ui-text-muted)]'}>{selected ? '已选' : '选择'}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

      {showAssetsView && vlogGroups.length > 0 ? (
        <section className={SECTION_CLASS}>
          <h2 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">Vlog 分组</h2>
          <div>
            {vlogGroups.map((group) => (
              <div key={group.id} className="border-t border-[var(--ui-border-subtle)] py-2 first:border-t-0 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-[var(--ui-text-primary)]">{group.date === 'unknown-date' ? '未知日期' : group.date}</span>
                  <span className="text-[11px] text-[var(--ui-text-muted)]">{group.mediaIds.length} 个素材</span>
                </div>
                <div className="mt-1 text-[11px] text-[var(--ui-text-muted)]">{formatLocation(group.location)}</div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {showOutputView ? (
        <section className={SECTION_CLASS}>
        <h2 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">剪辑模板</h2>
        <div className="mb-2 border-b border-[var(--ui-border-subtle)] pb-2">
          <div className="text-[11px] font-medium text-[var(--ui-text-muted)]">模板预览</div>
          <div className="mt-0.5 text-[12px] font-semibold text-[var(--ui-text-primary)]">{templateName(props.selectedTemplateId)}</div>
        </div>
        <div className="space-y-1">
          {CLIP_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => props.onSelectTemplate(template.id)}
              className={[
                `w-full p-2 text-left ${CONTROL_BASE_CLASS}`,
                props.selectedTemplateId === template.id ? ACTIVE_CONTROL_CLASS : INACTIVE_CONTROL_CLASS
              ].join(' ')}
            >
              <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--ui-text-primary)]">
                <span className={props.selectedTemplateId === template.id ? 'text-[var(--ui-accent)]' : 'text-[var(--ui-text-muted)]'}>{props.selectedTemplateId === template.id ? '●' : '○'}</span>
                {template.name}
              </div>
              <p className="mt-1 text-[11px] leading-4 text-[var(--ui-text-muted)]">{template.summary}</p>
            </button>
          ))}
        </div>
        </section>
      ) : null}

      {showOutputView ? (
        <section className={SECTION_CLASS}>
        <h2 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">输出设置</h2>
        <div className="space-y-2 text-[12px] text-[var(--ui-text-secondary)]">
          <div>
            <div className="mb-1 text-[var(--ui-text-muted)]">平台</div>
            <div className="grid grid-cols-2 gap-1">
              {PLATFORM_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => props.onSetPlatformPreset?.(option.id)}
                  className={[
                    `h-7 ${CONTROL_BASE_CLASS}`,
                    props.outputSettings.platformPresetId === option.id
                      ? ACTIVE_CONTROL_CLASS
                      : INACTIVE_CONTROL_CLASS
                  ].join(' ')}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-[var(--ui-text-muted)]">比例</div>
            <div className="grid grid-cols-3 gap-1">
              {(['9:16', '16:9', '1:1'] as const).map((aspectRatio) => (
                <button
                  key={aspectRatio}
                  type="button"
                  onClick={() => props.onSetAspectRatio(aspectRatio)}
                  className={[
                    `h-7 ${CONTROL_BASE_CLASS}`,
                    props.outputSettings.aspectRatio === aspectRatio
                      ? ACTIVE_CONTROL_CLASS
                      : INACTIVE_CONTROL_CLASS
                  ].join(' ')}
                >
                  {aspectRatio}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-[var(--ui-text-muted)]">多比例输出</div>
            <div className="grid grid-cols-3 gap-1">
              {(['9:16', '16:9', '1:1'] as const).map((aspectRatio) => {
                const selected = props.outputSettings.aspectRatios?.includes(aspectRatio) ?? props.outputSettings.aspectRatio === aspectRatio
                return (
                  <button
                    key={aspectRatio}
                    type="button"
                    aria-label={`${aspectRatio} 输出`}
                    onClick={() => props.onToggleAspectRatio?.(aspectRatio)}
                    className={[
                      `h-7 ${CONTROL_BASE_CLASS}`,
                      selected
                        ? ACTIVE_CONTROL_CLASS
                        : INACTIVE_CONTROL_CLASS
                    ].join(' ')}
                  >
                    {aspectRatio}
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <div className="mb-1 text-[var(--ui-text-muted)]">转场</div>
            <div className="grid grid-cols-4 gap-1">
              {TRANSITION_OPTIONS.map((option) => (
                <button
                  key={option.kind}
                  type="button"
                  onClick={() => props.onSetTransitionKind(option.kind)}
                  className={[
                    `h-7 ${CONTROL_BASE_CLASS}`,
                    props.outputSettings.transitionKind === option.kind
                      ? ACTIVE_CONTROL_CLASS
                      : INACTIVE_CONTROL_CLASS
                  ].join(' ')}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-[var(--ui-text-muted)]">性能模式</div>
            <div className="grid grid-cols-3 gap-1">
              {PERFORMANCE_OPTIONS.map((option) => (
                <button
                  key={option.mode}
                  type="button"
                  onClick={() => props.onSetPerformanceMode?.(option.mode)}
                  className={[
                    `h-7 ${CONTROL_BASE_CLASS}`,
                    props.outputSettings.performanceMode === option.mode
                      ? ACTIVE_CONTROL_CLASS
                      : INACTIVE_CONTROL_CLASS
                  ].join(' ')}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <SettingRow label="时长" value={props.outputSettings.durationLabel} />
          <div className="flex items-center justify-between">
            <span className="text-[var(--ui-text-muted)]">安全框</span>
            <button
              type="button"
              aria-label={props.outputSettings.safeFrameEnabled ? '关闭安全框' : '开启安全框'}
              onClick={() => props.onSetSafeFrameEnabled?.(!props.outputSettings.safeFrameEnabled)}
              className={[
                `h-7 px-2 ${CONTROL_BASE_CLASS}`,
                props.outputSettings.safeFrameEnabled
                  ? ACTIVE_CONTROL_CLASS
                  : INACTIVE_CONTROL_CLASS
              ].join(' ')}
            >
              {props.outputSettings.safeFrameEnabled ? '开启' : '关闭'}
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--ui-text-muted)]">字幕</span>
            <button
              type="button"
              aria-label={props.outputSettings.subtitlesEnabled ? '关闭字幕' : '开启字幕'}
              onClick={() => props.onSetSubtitlesEnabled(!props.outputSettings.subtitlesEnabled)}
              className={[
                `h-7 px-2 ${CONTROL_BASE_CLASS}`,
                props.outputSettings.subtitlesEnabled
                  ? ACTIVE_CONTROL_CLASS
                  : INACTIVE_CONTROL_CLASS
              ].join(' ')}
            >
              {props.outputSettings.subtitlesEnabled ? '开启' : '关闭'}
            </button>
          </div>
          <SettingRow label="水印" value={props.outputSettings.watermarkEnabled ? '开启' : '关闭'} />
          <div className="border-t border-[var(--ui-border-subtle)] pt-2">
            <div className="text-[11px] font-medium text-[var(--ui-text-muted)]">参数说明</div>
            <div className="mt-1 text-[11px] leading-4 text-[var(--ui-text-muted)]">
              当前预设：{platformLabel(props.outputSettings.platformPresetId)} · {props.outputSettings.durationLabel}
            </div>
          </div>
        </div>
        </section>
      ) : null}

      {showOutputView ? (
        <section className={SECTION_CLASS}>
          <h2 className="mb-2 text-[13px] font-semibold text-[var(--ui-text-primary)]">导出历史</h2>
          {props.exportHistory?.length ? (
            <div>
              {props.exportHistory.slice(0, 3).map((item) => (
                <div key={item.id} className="border-t border-[var(--ui-border-subtle)] py-2 first:border-t-0 first:pt-0 last:pb-0">
                  <div className="truncate text-[12px] font-medium text-[var(--ui-text-primary)]">{fileNameFromPath(item.outputPath)}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--ui-text-muted)]">{item.aspectRatio} · {platformLabel(item.platformPresetId)}</div>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </aside>
  )
}

const PLATFORM_OPTIONS: Array<{ id: PlatformPresetId; label: string }> = [
  { id: 'douyin', label: '抖音' },
  { id: 'xiaohongshu', label: '小红书' },
  { id: 'bilibili', label: 'B 站' },
  { id: 'youtube', label: 'YouTube' }
]

const PERFORMANCE_OPTIONS: Array<{ mode: PerformanceMode; label: string }> = [
  { mode: 'speed', label: '极速' },
  { mode: 'balanced', label: '均衡' },
  { mode: 'quality', label: '高画质' }
]

const TRANSITION_OPTIONS: Array<{ kind: OutputSettings['transitionKind']; label: string }> = [
  { kind: 'cut', label: '硬切' },
  { kind: 'fade', label: '淡入' },
  { kind: 'slide', label: '滑动' },
  { kind: 'zoom', label: '缩放' }
]

function formatLocation(location: ReturnType<typeof groupMediaByDayAndLocation>[number]['location']): string {
  return location ? `${location.latitude}, ${location.longitude}` : '未知地点'
}

function fileNameFromPath(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path
}

function templateName(templateId: ClipTemplateId): string {
  return CLIP_TEMPLATES.find((template) => template.id === templateId)?.name ?? '口播切片'
}

function platformLabel(presetId?: PlatformPresetId): string {
  return PLATFORM_OPTIONS.find((option) => option.id === presetId)?.label ?? '抖音'
}

function mediaKindLabel(kind: MediaKind): string {
  if (kind === 'video') {
    return '视频'
  }
  if (kind === 'audio') {
    return '音频'
  }
  return '图片'
}

function formatDuration(durationMs?: number): string {
  if (durationMs === undefined) {
    return '-'
  }
  const seconds = durationMs / 1000
  return `${Number.isInteger(seconds) ? seconds : Number(seconds.toFixed(1))} 秒`
}

function formatSize(media: MediaAsset): string {
  return media.width !== undefined && media.height !== undefined ? `${media.width}x${media.height}` : '-'
}

function formatFps(fps?: number): string {
  if (fps === undefined) {
    return '-'
  }
  return `${Number.isInteger(fps) ? fps : Number(fps.toFixed(2))} fps`
}

function ingestStatusLabel(status: MediaAsset['ingestStatus']): string | undefined {
  if (status === 'normalized') {
    return '已预处理'
  }
  if (status === 'failed') {
    return '预处理失败'
  }
  return undefined
}

function ImportButton(props: { icon: ReactNode; label: string; onClick: () => void }): JSX.Element {
  return (
    <button type="button" title={props.label} onClick={props.onClick} className={`flex h-9 items-center justify-center gap-1 ${CONTROL_BASE_CLASS} ${INACTIVE_CONTROL_CLASS}`}>
      {props.icon}
      <span>{props.label}</span>
    </button>
  )
}

function DetailRow(props: { label: string; value: string }): JSX.Element {
  return (
    <div className="border-t border-[var(--ui-border-subtle)] py-1.5">
      <div className="text-[11px] text-[var(--ui-text-muted)]">{props.label}</div>
      <div className="mt-0.5 truncate text-[12px] font-medium text-[var(--ui-text-primary)]">{props.value}</div>
    </div>
  )
}

function SettingRow(props: { label: string; value: string }): JSX.Element {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[var(--ui-text-muted)]">{props.label}</span>
      <span className="font-medium text-[var(--ui-text-primary)]">{props.value}</span>
    </div>
  )
}

function templatePurposeLabel(purpose: ReturnType<typeof filterTemplatePacks>[number]['purpose']): string {
  if (purpose === 'product-demo') {
    return '商品展示'
  }
  if (purpose === 'knowledge-explainer') {
    return '知识讲解'
  }
  if (purpose === 'vlog') {
    return 'Vlog'
  }
  return '口播'
}

function formatTemplateDuration(minDurationMs: number, maxDurationMs: number): string {
  return `${Math.round(minDurationMs / 1000)}-${Math.round(maxDurationMs / 1000)} 秒`
}
