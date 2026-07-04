import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyProject } from '../../src/shared/project/create-project'

const mocks = vi.hoisted(() => ({
  access: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn(),
  writeFileAtomic: vi.fn().mockResolvedValue(undefined)
}))

vi.mock('electron', () => ({
  dialog: {
    showOpenDialog: vi.fn(),
    showSaveDialog: vi.fn()
  }
}))

vi.mock('../../src/main/services/atomic-file', () => ({
  writeFileAtomic: mocks.writeFileAtomic
}))

vi.mock('node:fs/promises', () => ({
  access: mocks.access,
  readFile: mocks.readFile,
  default: {
    access: mocks.access,
    readFile: mocks.readFile
  }
}))

import { ProjectManager } from '../../src/main/services/project-manager'
import { dialog } from 'electron'

describe('ProjectManager', () => {
  beforeEach(() => {
    mocks.access.mockReset()
    mocks.access.mockResolvedValue(undefined)
    mocks.readFile.mockReset()
    mocks.writeFileAtomic.mockClear()
    vi.mocked(dialog.showOpenDialog).mockReset()
    vi.mocked(dialog.showSaveDialog).mockReset()
  })

  it('saves project content through atomic file replacement', async () => {
    const manager = new ProjectManager()
    const project = createEmptyProject('Atomic Project')

    const result = await manager.save(project, 'C:/projects/atomic.veproj')

    expect(result).toEqual({ canceled: false, path: 'C:/projects/atomic.veproj' })
    expect(mocks.writeFileAtomic).toHaveBeenCalledWith(
      'C:/projects/atomic.veproj',
      expect.stringContaining('Atomic Project'),
      'utf8'
    )
  })

  it('returns a migration plan when loading an older project with missing media', async () => {
    const manager = new ProjectManager()
    vi.mocked(dialog.showOpenDialog).mockResolvedValue({
      canceled: false,
      filePaths: ['C:/projects/legacy.veproj']
    })
    mocks.readFile.mockResolvedValue(JSON.stringify({
      version: 1,
      name: 'Legacy Project',
      createdAt: '2026-06-08T00:00:00.000Z',
      updatedAt: '2026-06-08T00:00:00.000Z',
      media: [
        { id: 'media-1', path: 'C:/missing/source.mp4', kind: 'video' }
      ]
    }))
    mocks.access.mockRejectedValue(new Error('missing'))

    const result = await manager.load()

    expect(result.canceled).toBe(false)
    expect(result.project?.version).toBe(2)
    expect(result.missingMedia).toEqual(['C:/missing/source.mp4'])
    expect(result.migrationPlan).toMatchObject({
      projectVersion: 1,
      currentVersion: 2,
      riskLevel: 'high',
      canAutoImport: false
    })
  })
})
