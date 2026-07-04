import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import type {
  DetectSceneParams,
  DetectSilenceParams,
  AnalyzeAudioParams,
  ExtractThumbnailParams,
  DownloadClipParams,
  ExportSrtParams,
  ExportVideoParams,
  NormalizeMediaParams,
  OpenMediaParams,
  RenderClipParams,
  SaveProjectParams,
  TranscribeParams,
  VideoEditorApi
} from '@shared/ipc/contracts'

const api: VideoEditorApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_INFO),
  openMedia: (params?: OpenMediaParams) => ipcRenderer.invoke(IPC_CHANNELS.FILE_OPEN_MEDIA, params),
  probeMedia: (path: string) => ipcRenderer.invoke(IPC_CHANNELS.MEDIA_PROBE, path),
  normalizeMedia: (params: NormalizeMediaParams) => ipcRenderer.invoke(IPC_CHANNELS.MEDIA_NORMALIZE, params),
  detectSilence: (params: DetectSilenceParams) => ipcRenderer.invoke(IPC_CHANNELS.MEDIA_DETECT_SILENCE, params),
  analyzeAudio: (params: AnalyzeAudioParams) => ipcRenderer.invoke(IPC_CHANNELS.MEDIA_ANALYZE_AUDIO, params),
  detectSceneBoundaries: (params: DetectSceneParams) => ipcRenderer.invoke(IPC_CHANNELS.MEDIA_DETECT_SCENES, params),
  extractThumbnail: (params: ExtractThumbnailParams) => ipcRenderer.invoke(IPC_CHANNELS.MEDIA_EXTRACT_THUMBNAIL, params),
  saveProject: (params: SaveProjectParams) => ipcRenderer.invoke(IPC_CHANNELS.FILE_SAVE_PROJECT, params),
  loadProject: () => ipcRenderer.invoke(IPC_CHANNELS.FILE_OPEN_PROJECT),
  chooseExportPath: (defaultName?: string) => ipcRenderer.invoke(IPC_CHANNELS.FILE_CHOOSE_EXPORT, defaultName),
  exportVideo: (params: ExportVideoParams) => ipcRenderer.invoke(IPC_CHANNELS.MEDIA_EXPORT, params),
  renderClip: (params: RenderClipParams) => ipcRenderer.invoke(IPC_CHANNELS.MEDIA_RENDER_CLIP, params),
  verifyClip: (outputPath: string, expectedDurationMs: number) => ipcRenderer.invoke(IPC_CHANNELS.MEDIA_VERIFY_CLIP, outputPath, expectedDurationMs),
  downloadClip: (params: DownloadClipParams) => ipcRenderer.invoke(IPC_CHANNELS.FILE_DOWNLOAD_CLIP, params),
  cancelTask: (taskId: string) => ipcRenderer.invoke(IPC_CHANNELS.TASK_CANCEL, taskId),
  getWhisperStatus: () => ipcRenderer.invoke(IPC_CHANNELS.WHISPER_STATUS),
  transcribe: (params: TranscribeParams) => ipcRenderer.invoke(IPC_CHANNELS.SUBTITLE_TRANSCRIBE, params),
  importSrt: () => ipcRenderer.invoke(IPC_CHANNELS.FILE_IMPORT_SRT),
  exportSrt: (params: ExportSrtParams) => ipcRenderer.invoke(IPC_CHANNELS.FILE_EXPORT_SRT, params),
  onMenuAction: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: string): void => callback(action)
    ipcRenderer.on(IPC_CHANNELS.MENU_ACTION, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.MENU_ACTION, listener)
  }
}

contextBridge.exposeInMainWorld('videoEditor', api)
