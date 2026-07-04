import { randomUUID } from 'node:crypto'
import { rename, rm, writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'

export async function writeFileAtomic(
  targetPath: string,
  data: string | Uint8Array,
  encoding?: BufferEncoding
): Promise<void> {
  await withAtomicOutput(targetPath, async (temporaryPath) => {
    if (encoding) {
      await writeFile(temporaryPath, data, { encoding })
      return
    }

    await writeFile(temporaryPath, data)
  })
}

export async function withAtomicOutput(
  targetPath: string,
  produce: (temporaryPath: string) => Promise<void>
): Promise<void> {
  const temporaryPath = createTemporaryPath(targetPath)

  try {
    await produce(temporaryPath)
    await rename(temporaryPath, targetPath)
  } finally {
    await rm(temporaryPath, { force: true })
  }
}

function createTemporaryPath(targetPath: string): string {
  const parsed = parse(targetPath)
  return join(parsed.dir, `.${parsed.name}.${randomUUID()}.tmp${parsed.ext}`)
}
