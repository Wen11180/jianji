import { createWriteStream } from 'node:fs'
import { mkdir, readdir, stat } from 'node:fs/promises'
import { get } from 'node:https'
import { join } from 'node:path'
import { getModelsDir } from './path-utils'

const BASE_MODEL_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin'

export class ModelManager {
  async listModels(): Promise<string[]> {
    const dir = getModelsDir()
    await mkdir(dir, { recursive: true })
    const entries = await readdir(dir)
    const models: string[] = []

    for (const entry of entries) {
      if (!entry.endsWith('.bin')) {
        continue
      }

      const fullPath = join(dir, entry)
      const info = await stat(fullPath)
      if (info.isFile()) {
        models.push(fullPath)
      }
    }

    return models
  }

  async getDefaultModelPath(): Promise<string | undefined> {
    const models = await this.listModels()

    // 优先使用 small 模型（中文识别效果好，内存需求适中）
    const smallModel = models.find((model) => model.endsWith('ggml-small.bin'))
    if (smallModel) return smallModel

    // 其次使用 base 模型
    const baseModel = models.find((model) => model.endsWith('ggml-base.bin'))
    if (baseModel) return baseModel

    // medium 模型需要大量内存（4GB+），仅在内存充足时使用
    // const mediumModel = models.find((model) => model.endsWith('ggml-medium.bin'))
    // if (mediumModel) return mediumModel

    return models[0]
  }

  async downloadBaseModel(): Promise<string> {
    const dir = getModelsDir()
    await mkdir(dir, { recursive: true })
    const outputPath = join(dir, 'ggml-base.bin')

    await new Promise<void>((resolve, reject) => {
      const file = createWriteStream(outputPath)
      get(BASE_MODEL_URL, (response) => {
        if (response.statusCode && response.statusCode >= 400) {
          reject(new Error(`Model download failed with status ${response.statusCode}`))
          return
        }

        response.pipe(file)
        file.on('finish', () => {
          file.close()
          resolve()
        })
      }).on('error', reject)
    })

    return outputPath
  }
}
