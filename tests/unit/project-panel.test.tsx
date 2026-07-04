import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProjectPanel } from '@renderer/components/ProjectPanel'

describe('ProjectPanel media import buttons', () => {
  it('shows only media workflow sections in the assets view', () => {
    const { container } = render(
      <ProjectPanel
        view="assets"
        projectName="Assets View Test"
        media={[{
          id: 'video-1',
          path: 'C:/clips/a.mp4',
          kind: 'video',
          durationMs: 2500,
          width: 1920,
          height: 1080
        }]}
        speakers={[{ id: 'speaker-1', name: '主持人', cueCount: 2 }]}
        multicam={{ speakerCameraMediaIds: {}, wideCameraMediaId: undefined }}
        selectedTemplateId="talking-head"
        activeMediaId="video-1"
        outputSettings={{
          aspectRatio: '9:16',
          aspectRatios: ['9:16'],
          platformPresetId: 'douyin',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false,
          performanceMode: 'balanced',
          safeFrameEnabled: true
        }}
        exportHistory={[history('history-1', 'C:/exports/final.mp4', '9:16', 'douyin')]}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onToggleAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSetPlatformPreset={vi.fn()}
        onSetPerformanceMode={vi.fn()}
        onSetSafeFrameEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
        onSetSpeakerCamera={vi.fn()}
        onSetWideCamera={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: '素材' })).toBeVisible()
    expect(screen.getByRole('button', { name: '导入视频' })).toBeVisible()
    const currentMaterialSection = screen.getByRole('heading', { name: '当前素材' }).closest('section')
    expect(currentMaterialSection).not.toBeNull()
    expect(within(currentMaterialSection as HTMLElement).getByText('a.mp4')).toBeVisible()

    expect(screen.queryByText('Assets View Test')).toBeNull()
    expect(screen.queryByRole('heading', { name: '机位映射' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '剪辑模板' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '输出设置' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '导出历史' })).toBeNull()
    expectApprovedPanelChrome(container)
  })

  it('shows project information and multicam settings in the project view', () => {
    const { container } = render(
      <ProjectPanel
        view="project"
        projectName="Project View Test"
        media={[
          { id: 'cam-host', path: 'host.mp4', kind: 'video', durationMs: 1000 },
          { id: 'cam-wide', path: 'wide.mp4', kind: 'video', durationMs: 1000 }
        ]}
        speakers={[{ id: 'speaker-1', name: '主持人', cueCount: 2 }]}
        multicam={{ speakerCameraMediaIds: {}, wideCameraMediaId: undefined }}
        selectedTemplateId="talking-head"
        activeMediaId="cam-host"
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        exportHistory={[history('history-1', 'C:/exports/final.mp4', '9:16', 'douyin')]}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
        onSetSpeakerCamera={vi.fn()}
        onSetWideCamera={vi.fn()}
      />
    )

    expect(screen.getByText('Project View Test')).toBeVisible()
    expect(screen.getByRole('heading', { name: '机位映射' })).toBeVisible()
    expect(screen.getByLabelText('选择主持人机位')).toBeVisible()
    expect(screen.getByLabelText('选择全景机位')).toBeVisible()

    expect(screen.queryByRole('heading', { name: '素材' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '当前素材' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '剪辑模板' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '输出设置' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '导出历史' })).toBeNull()
    expectApprovedPanelChrome(container)
  })

  it('shows template, output settings, and export history in the output view', () => {
    const { container } = render(
      <ProjectPanel
        view="output"
        projectName="Output View Test"
        media={[
          { id: 'cam-host', path: 'host.mp4', kind: 'video', durationMs: 1000 },
          { id: 'cam-wide', path: 'wide.mp4', kind: 'video', durationMs: 1000 }
        ]}
        speakers={[{ id: 'speaker-1', name: '主持人', cueCount: 2 }]}
        multicam={{ speakerCameraMediaIds: {}, wideCameraMediaId: undefined }}
        selectedTemplateId="talking-head"
        activeMediaId="cam-host"
        outputSettings={{
          aspectRatio: '9:16',
          aspectRatios: ['9:16'],
          platformPresetId: 'douyin',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false,
          performanceMode: 'balanced',
          safeFrameEnabled: true
        }}
        exportHistory={[history('history-1', 'C:/exports/final.mp4', '9:16', 'douyin')]}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onToggleAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSetPlatformPreset={vi.fn()}
        onSetPerformanceMode={vi.fn()}
        onSetSafeFrameEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
        onSetSpeakerCamera={vi.fn()}
        onSetWideCamera={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: '剪辑模板' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '输出设置' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '导出历史' })).toBeVisible()
    expect(screen.getByText('final.mp4')).toBeVisible()

    expect(screen.queryByText('Output View Test')).toBeNull()
    expect(screen.queryByRole('heading', { name: '素材' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '机位映射' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '当前素材' })).toBeNull()
    expectApprovedPanelChrome(container)

    expect(screen.getByRole('button', { name: '抖音' })).toHaveClass(
      'border-[var(--ui-accent)]',
      'bg-[var(--ui-accent-soft)]',
      'text-[var(--ui-accent)]'
    )
    expect(screen.getByRole('button', { name: '小红书' })).toHaveClass(
      'rounded-[4px]',
      'border-[var(--ui-border-control)]',
      'bg-[var(--ui-control)]'
    )
  })

  it('shows output view headings when export history is empty', () => {
    const { container } = render(
      <ProjectPanel
        view="output"
        projectName="Empty History Output Test"
        media={[]}
        selectedTemplateId="talking-head"
        activeMediaId={undefined}
        outputSettings={{
          aspectRatio: '9:16',
          aspectRatios: ['9:16'],
          platformPresetId: 'douyin',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false,
          performanceMode: 'balanced',
          safeFrameEnabled: true
        }}
        exportHistory={[]}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onToggleAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSetPlatformPreset={vi.fn()}
        onSetPerformanceMode={vi.fn()}
        onSetSafeFrameEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: '剪辑模板' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '输出设置' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '导出历史' })).toBeVisible()
    expectApprovedPanelChrome(container)
  })

  it('routes video, image, and audio buttons to typed media import callbacks', async () => {
    const onImportMedia = vi.fn()

    const { container } = render(
      <ProjectPanel
        projectName="Import Test"
        media={[]}
        selectedTemplateId="talking-head"
        activeMediaId={undefined}
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={onImportMedia}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '导入视频' }))
    fireEvent.click(screen.getByRole('button', { name: '导入图片' }))
    fireEvent.click(screen.getByRole('button', { name: '导入音频' }))

    expect(onImportMedia).toHaveBeenNthCalledWith(1, 'video')
    expect(onImportMedia).toHaveBeenNthCalledWith(2, 'image')
    expect(onImportMedia).toHaveBeenNthCalledWith(3, 'audio')

    expect(screen.getByRole('button', { name: '导入素材' })).toHaveClass(
      'rounded-[4px]',
      'bg-[var(--ui-accent)]',
      'text-[var(--ui-on-accent)]'
    )
    expectApprovedPanelChrome(container)
  })

  it('shows vlog day and location groups for imported media', () => {
    render(
      <ProjectPanel
        view="assets"
        projectName="Vlog Test"
        media={[
          media('clip-a', 'a.mp4', '2026-06-01T10:00:00.000Z', 31.2304, 121.4737),
          media('clip-b', 'b.mp4', '2026-06-01T10:05:00.000Z', 31.231, 121.474),
          media('clip-c', 'c.mp4', '2026-06-02T09:00:00.000Z', 39.9042, 116.4074)
        ]}
        selectedTemplateId="talking-head"
        activeMediaId="clip-a"
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: 'Vlog 分组' })).toBeVisible()
    expect(screen.getByText('2026-06-01')).toBeVisible()
    expect(screen.getByText('31.23, 121.47')).toBeVisible()
    expect(screen.getByText('2 个素材')).toBeVisible()
    expect(screen.getByText('2026-06-02')).toBeVisible()
  })

  it('shows selectable built-in template pack candidates for the current platform in the assets view', () => {
    const onSelectTemplate = vi.fn()

    render(
      <ProjectPanel
        view="assets"
        projectName="Template Pack Test"
        media={[{
          id: 'video-1',
          path: 'C:/clips/product.mp4',
          kind: 'video',
          durationMs: 30_000,
          width: 1080,
          height: 1920
        }]}
        selectedTemplateId="talking-head"
        activeMediaId="video-1"
        outputSettings={{
          aspectRatio: '9:16',
          aspectRatios: ['9:16'],
          platformPresetId: 'xiaohongshu',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false,
          performanceMode: 'balanced',
          safeFrameEnabled: true
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={onSelectTemplate}
        onSetAspectRatio={vi.fn()}
        onToggleAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSetPlatformPreset={vi.fn()}
        onSetPerformanceMode={vi.fn()}
        onSetSafeFrameEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    const templatePackSection = screen.getByRole('heading', { name: '内置模板' }).closest('section')

    expect(templatePackSection).not.toBeNull()
    expect(within(templatePackSection as HTMLElement).getByText('当前平台：小红书')).toBeVisible()
    expect(within(templatePackSection as HTMLElement).getByText('Douyin Talking Head Starter')).toBeVisible()
    expect(within(templatePackSection as HTMLElement).getByText('Xiaohongshu Product Demo')).toBeVisible()
    expect(within(templatePackSection as HTMLElement).queryByText('Bilibili Knowledge Explainer')).toBeNull()

    const productTemplateButton = within(templatePackSection as HTMLElement).getByRole('button', {
      name: /选择 Xiaohongshu Product Demo/
    })
    fireEvent.click(productTemplateButton)

    expect(within(productTemplateButton).getByText('已选')).toBeVisible()
    expect(onSelectTemplate).not.toHaveBeenCalled()
  })

  it('routes aspect ratio changes from output settings controls', () => {
    const onSetAspectRatio = vi.fn()

    render(
      <ProjectPanel
        projectName="Output Test"
        media={[]}
        selectedTemplateId="talking-head"
        activeMediaId={undefined}
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={onSetAspectRatio}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '16:9' }))

    expect(onSetAspectRatio).toHaveBeenCalledWith('16:9')
  })

  it('routes transition kind changes from output settings controls', () => {
    const onSetTransitionKind = vi.fn()

    render(
      <ProjectPanel
        projectName="Transition Test"
        media={[]}
        selectedTemplateId="talking-head"
        activeMediaId={undefined}
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={onSetTransitionKind}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '淡入' }))

    expect(onSetTransitionKind).toHaveBeenCalledWith('fade')
  })

  it('routes subtitle output toggle changes from output settings controls', () => {
    const onSetSubtitlesEnabled = vi.fn()

    render(
      <ProjectPanel
        projectName="Subtitle Toggle Test"
        media={[]}
        selectedTemplateId="talking-head"
        activeMediaId={undefined}
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={onSetSubtitlesEnabled}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '关闭字幕' }))

    expect(onSetSubtitlesEnabled).toHaveBeenCalledWith(false)
  })

  it('shows onboarding, template preview, platform presets, performance mode, and safe frame controls', () => {
    const onSetPlatformPreset = vi.fn()
    const onSetPerformanceMode = vi.fn()
    const onSetSafeFrameEnabled = vi.fn()
    const onToggleAspectRatio = vi.fn()

    render(
      <ProjectPanel
        projectName="P2 UX Test"
        media={[]}
        selectedTemplateId="talking-head"
        activeMediaId={undefined}
        outputSettings={{
          aspectRatio: '9:16',
          aspectRatios: ['9:16'],
          platformPresetId: 'douyin',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false,
          performanceMode: 'balanced',
          safeFrameEnabled: true
        }}
        exportHistory={[{
          id: 'history-1',
          outputPath: 'C:/exports/final.mp4',
          aspectRatio: '9:16',
          platformPresetId: 'douyin',
          durationMs: 10_000,
          createdAt: '2026-06-15T00:00:00.000Z'
        }]}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onToggleAspectRatio={onToggleAspectRatio}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSetPlatformPreset={onSetPlatformPreset}
        onSetPerformanceMode={onSetPerformanceMode}
        onSetSafeFrameEnabled={onSetSafeFrameEnabled}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    expect(screen.getByRole('heading', { name: '新手导入向导' })).toBeVisible()
    expect(screen.getByText('模板预览')).toBeVisible()
    expect(screen.getByRole('button', { name: '小红书' })).toBeVisible()
    expect(screen.getByText('参数说明')).toBeVisible()
    expect(screen.getByText('导出历史')).toBeVisible()
    expect(screen.getByText('final.mp4')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: '小红书' }))
    fireEvent.click(screen.getByRole('button', { name: '16:9 输出' }))
    fireEvent.click(screen.getByRole('button', { name: '极速' }))
    fireEvent.click(screen.getByRole('button', { name: '关闭安全框' }))

    expect(onSetPlatformPreset).toHaveBeenCalledWith('xiaohongshu')
    expect(onToggleAspectRatio).toHaveBeenCalledWith('16:9')
    expect(onSetPerformanceMode).toHaveBeenCalledWith('speed')
    expect(onSetSafeFrameEnabled).toHaveBeenCalledWith(false)
  })

  it('shows only the latest three export history items', () => {
    render(
      <ProjectPanel
        projectName="History Test"
        media={[]}
        selectedTemplateId="talking-head"
        activeMediaId={undefined}
        outputSettings={{
          aspectRatio: '9:16',
          aspectRatios: ['9:16'],
          platformPresetId: 'douyin',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false,
          performanceMode: 'balanced',
          safeFrameEnabled: true
        }}
        exportHistory={[
          history('history-4', 'C:/exports/final-4.mp4', '16:9', 'bilibili'),
          history('history-3', 'C:/exports/final-3.mp4', '1:1', 'xiaohongshu'),
          history('history-2', 'C:/exports/final-2.mp4', '9:16', 'douyin'),
          history('history-1', 'C:/exports/final-1.mp4', '9:16', 'douyin')
        ]}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onToggleAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSetPlatformPreset={vi.fn()}
        onSetPerformanceMode={vi.fn()}
        onSetSafeFrameEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    expect(screen.getByText('final-4.mp4')).toBeVisible()
    expect(screen.getByText('16:9 · B 站')).toBeVisible()
    expect(screen.getByText('final-3.mp4')).toBeVisible()
    expect(screen.getByText('1:1 · 小红书')).toBeVisible()
    expect(screen.getByText('final-2.mp4')).toBeVisible()
    expect(screen.queryByText('final-1.mp4')).toBeNull()
  })

  it('routes active video selection from media rows', () => {
    const onSelectMedia = vi.fn()

    render(
      <ProjectPanel
        projectName="Active Media Test"
        media={[
          { id: 'video-1', path: 'a.mp4', kind: 'video', durationMs: 1000 },
          { id: 'video-2', path: 'b.mp4', kind: 'video', durationMs: 2000 }
        ]}
        selectedTemplateId="talking-head"
        activeMediaId="video-1"
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={onSelectMedia}
        onGenerateThumbnail={vi.fn()}
      />
    )

    expect(screen.getByText('当前')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: '选择素材 b.mp4' }))

    expect(onSelectMedia).toHaveBeenCalledWith('video-2')
  })

  it('routes multicam camera mapping changes from media controls', () => {
    const onSetSpeakerCamera = vi.fn()
    const onSetWideCamera = vi.fn()

    render(
      <ProjectPanel
        projectName="Camera Mapping Test"
        media={[
          { id: 'cam-host', path: 'host.mp4', kind: 'video', durationMs: 1000 },
          { id: 'cam-wide', path: 'wide.mp4', kind: 'video', durationMs: 1000 }
        ]}
        speakers={[{ id: 'speaker-1', name: '主持人', cueCount: 2 }]}
        multicam={{ speakerCameraMediaIds: {}, wideCameraMediaId: undefined }}
        selectedTemplateId="talking-head"
        activeMediaId="cam-host"
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
        onSetSpeakerCamera={onSetSpeakerCamera}
        onSetWideCamera={onSetWideCamera}
      />
    )

    fireEvent.change(screen.getByLabelText('选择主持人机位'), { target: { value: 'cam-host' } })
    fireEvent.change(screen.getByLabelText('选择全景机位'), { target: { value: 'cam-wide' } })

    expect(onSetSpeakerCamera).toHaveBeenCalledWith('speaker-1', 'cam-host')
    expect(onSetWideCamera).toHaveBeenCalledWith('cam-wide')
  })

  it('allows multicam mappings to be reset to automatic matching', () => {
    const onSetSpeakerCamera = vi.fn()
    const onSetWideCamera = vi.fn()

    render(
      <ProjectPanel
        projectName="Camera Reset Test"
        media={[
          { id: 'cam-host', path: 'host.mp4', kind: 'video', durationMs: 1000 },
          { id: 'cam-wide', path: 'wide.mp4', kind: 'video', durationMs: 1000 }
        ]}
        speakers={[{ id: 'speaker-1', name: '主持人', cueCount: 2 }]}
        multicam={{ speakerCameraMediaIds: { 'speaker-1': 'cam-host' }, wideCameraMediaId: 'cam-wide' }}
        selectedTemplateId="talking-head"
        activeMediaId="cam-host"
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
        onSetSpeakerCamera={onSetSpeakerCamera}
        onSetWideCamera={onSetWideCamera}
      />
    )

    fireEvent.change(screen.getByLabelText('选择主持人机位'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('选择全景机位'), { target: { value: '' } })

    expect(screen.getAllByRole('option', { name: '自动匹配' }).length).toBeGreaterThan(0)
    expect(onSetSpeakerCamera).toHaveBeenCalledWith('speaker-1', '')
    expect(onSetWideCamera).toHaveBeenCalledWith('')
  })

  it('shows details for the active media asset', () => {
    render(
      <ProjectPanel
        projectName="Active Details Test"
        media={[{
          id: 'video-1',
          path: 'C:/clips/a.mp4',
          kind: 'video',
          durationMs: 2500,
          width: 1920,
          height: 1080,
          fps: 29.97
        }]}
        selectedTemplateId="talking-head"
        activeMediaId="video-1"
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    const detailsPanel = screen.getByRole('heading', { name: '当前素材' }).closest('section')

    expect(detailsPanel).not.toBeNull()
    expect(within(detailsPanel as HTMLElement).getByText('a.mp4')).toBeVisible()
    expect(within(detailsPanel as HTMLElement).getByText('视频')).toBeVisible()
    expect(within(detailsPanel as HTMLElement).getByText('1920x1080')).toBeVisible()
    expect(within(detailsPanel as HTMLElement).getByText('2.5 秒')).toBeVisible()
    expect(within(detailsPanel as HTMLElement).getByText('29.97 fps')).toBeVisible()
  })

  it('shows ingest status and normalized working file for media assets', () => {
    render(
      <ProjectPanel
        projectName="Ingest Status Test"
        media={[
          {
            id: 'video-1',
            path: 'C:/clips/a.mp4',
            kind: 'video',
            durationMs: 2500,
            ingestStatus: 'normalized',
            workingFiles: { normalizedPath: 'C:/clips/outputs/normalized/a-normalized.mp4' }
          },
          {
            id: 'video-2',
            path: 'C:/clips/b.mp4',
            kind: 'video',
            durationMs: 2500,
            ingestStatus: 'failed'
          }
        ]}
        selectedTemplateId="talking-head"
        activeMediaId="video-1"
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={vi.fn()}
      />
    )

    expect(screen.getAllByText('已预处理')[0]).toBeVisible()
    expect(screen.getAllByText('预处理失败')[0]).toBeVisible()
    expect(screen.getByText('预处理文件：a-normalized.mp4')).toBeVisible()
  })

  it('routes video thumbnail generation actions from media rows', () => {
    const onGenerateThumbnail = vi.fn()

    render(
      <ProjectPanel
        projectName="Thumbnail Test"
        media={[{
          id: 'video-1',
          path: 'video.mp4',
          kind: 'video',
          durationMs: 1000
        }]}
        selectedTemplateId="talking-head"
        activeMediaId="video-1"
        outputSettings={{
          aspectRatio: '9:16',
          durationLabel: '30-60 秒',
          transitionKind: 'cut',
          subtitlesEnabled: true,
          watermarkEnabled: false
        }}
        onImportMedia={vi.fn()}
        onSelectTemplate={vi.fn()}
        onSetAspectRatio={vi.fn()}
        onSetTransitionKind={vi.fn()}
        onSetSubtitlesEnabled={vi.fn()}
        onSelectMedia={vi.fn()}
        onGenerateThumbnail={onGenerateThumbnail}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '生成封面' }))

    expect(onGenerateThumbnail).toHaveBeenCalledWith('video-1')
  })
})

function media(id: string, path: string, createdAt: string, latitude: number, longitude: number) {
  return {
    id,
    path,
    kind: 'video' as const,
    durationMs: 1000,
    metadata: {
      createdAt,
      gps: { latitude, longitude }
    }
  }
}

function history(
  id: string,
  outputPath: string,
  aspectRatio: '9:16' | '16:9' | '1:1',
  platformPresetId: 'douyin' | 'xiaohongshu' | 'bilibili' | 'youtube'
) {
  return {
    id,
    outputPath,
    aspectRatio,
    platformPresetId,
    durationMs: 10_000,
    createdAt: '2026-06-15T00:00:00.000Z'
  }
}

function expectApprovedPanelChrome(container: HTMLElement): void {
  const panel = container.firstElementChild

  expect(panel).not.toBeNull()
  expect(panel).toHaveClass('bg-[var(--ui-panel)]', 'text-[var(--ui-text-secondary)]')
  expect(panel).toHaveClass('border-[var(--ui-border-subtle)]')

  for (const section of container.querySelectorAll('section')) {
    expect(section).toHaveClass('border-b', 'border-[var(--ui-border-subtle)]')
  }

  expect(container.innerHTML).not.toMatch(/bg-white|rounded-lg|#[0-9a-f]{6}|\btransition\b/i)
}
