import { access, readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { dialog } from 'electron'
import { buildMigrationPlan, type MigrationPlan } from '@shared/migration-assistant'
import type { ProjectFile } from '@shared/types'
import { CURRENT_PROJECT_VERSION, deserializeProject, readProjectFileVersion, serializeProject } from '@shared/project/project-file'
import { writeFileAtomic } from './atomic-file'

export class ProjectManager {
  async save(project: ProjectFile, path?: string): Promise<{ canceled: boolean; path?: string }> {
    const targetPath = path ?? await this.pickSavePath(project.name)
    if (!targetPath) {
      return { canceled: true }
    }

    const updatedProject: ProjectFile = {
      ...project,
      updatedAt: new Date().toISOString()
    }
    await writeFileAtomic(targetPath, serializeProject(updatedProject), 'utf8')
    return { canceled: false, path: targetPath }
  }

  async load(): Promise<{ canceled: boolean; path?: string; project?: ProjectFile; missingMedia: string[]; migrationPlan?: MigrationPlan }> {
    const result = await dialog.showOpenDialog({
      title: '打开项目',
      filters: [{ name: 'Video Editor Project', extensions: ['veproj'] }],
      properties: ['openFile']
    })

    if (result.canceled || !result.filePaths[0]) {
      return { canceled: true, missingMedia: [] }
    }

    const path = result.filePaths[0]
    const content = await readFile(path, 'utf8')
    const projectVersion = readProjectFileVersion(content) ?? CURRENT_PROJECT_VERSION
    const project = deserializeProject(content)
    const missingMedia = await findMissingMedia(project)
    const migrationPlan = buildMigrationPlan({
      projectVersion,
      currentVersion: CURRENT_PROJECT_VERSION,
      resourcePaths: project.media.map((item) => item.path),
      missingPaths: missingMedia
    })

    return { canceled: false, path, project, missingMedia, migrationPlan }
  }

  private async pickSavePath(projectName: string): Promise<string | undefined> {
    const result = await dialog.showSaveDialog({
      title: '保存项目',
      defaultPath: `${projectName || '未命名项目'}.veproj`,
      filters: [{ name: 'Video Editor Project', extensions: ['veproj'] }]
    })

    return result.canceled ? undefined : result.filePath
  }
}

async function findMissingMedia(project: ProjectFile): Promise<string[]> {
  const missing: string[] = []

  for (const item of project.media) {
    try {
      await access(item.path)
    } catch {
      missing.push(item.path)
    }
  }

  return missing
}

export function projectRelativeHint(projectPath: string): string {
  return dirname(projectPath)
}
