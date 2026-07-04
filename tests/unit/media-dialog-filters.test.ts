import { describe, expect, it } from 'vitest'
import { buildMediaOpenDialogFilters } from '@main/services/media-dialog-filters'

describe('media dialog filters', () => {
  it('builds type-specific filters for image and audio import entrypoints', () => {
    expect(buildMediaOpenDialogFilters('image')).toEqual([
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg'] },
      { name: 'All Files', extensions: ['*'] }
    ])

    expect(buildMediaOpenDialogFilters('audio')).toEqual([
      { name: 'Audio', extensions: ['mp3', 'wav', 'aac'] },
      { name: 'All Files', extensions: ['*'] }
    ])
  })

  it('keeps the broad media filter for the default import entrypoint', () => {
    expect(buildMediaOpenDialogFilters()).toEqual([
      { name: 'Media', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'mp3', 'wav', 'aac', 'png', 'jpg', 'jpeg'] },
      { name: 'All Files', extensions: ['*'] }
    ])
  })
})
