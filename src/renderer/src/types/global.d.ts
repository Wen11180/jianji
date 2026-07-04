import type { VideoEditorApi } from '@shared/ipc/contracts'

declare global {
  interface Window {
    videoEditor: VideoEditorApi
  }
}

export {}
