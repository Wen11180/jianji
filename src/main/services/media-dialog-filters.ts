import type { MediaKind } from '@shared/types'

export interface MediaDialogFilter {
  name: string
  extensions: string[]
}

const VIDEO_EXTENSIONS = ['mp4', 'mov', 'mkv', 'avi', 'webm']
const AUDIO_EXTENSIONS = ['mp3', 'wav', 'aac']
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg']

export function buildMediaOpenDialogFilters(kind?: MediaKind): MediaDialogFilter[] {
  if (kind === 'video') {
    return withAllFiles({ name: 'Videos', extensions: VIDEO_EXTENSIONS })
  }

  if (kind === 'audio') {
    return withAllFiles({ name: 'Audio', extensions: AUDIO_EXTENSIONS })
  }

  if (kind === 'image') {
    return withAllFiles({ name: 'Images', extensions: IMAGE_EXTENSIONS })
  }

  return withAllFiles({
    name: 'Media',
    extensions: [...VIDEO_EXTENSIONS, ...AUDIO_EXTENSIONS, ...IMAGE_EXTENSIONS]
  })
}

function withAllFiles(filter: MediaDialogFilter): MediaDialogFilter[] {
  return [filter, { name: 'All Files', extensions: ['*'] }]
}
