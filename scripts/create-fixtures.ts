import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const ffmpegPath = require('ffmpeg-static') as string | null

if (!ffmpegPath) {
  throw new Error('ffmpeg-static did not provide an executable path')
}

const fixturesDir = join(process.cwd(), 'fixtures')
await mkdir(fixturesDir, { recursive: true })

await run(ffmpegPath, [
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc=duration=10:size=1280x720:rate=30',
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=440:duration=10',
  '-c:v',
  'libx264',
  '-c:a',
  'aac',
  '-pix_fmt',
  'yuv420p',
  join(fixturesDir, 'sample-10s.mp4')
])

await run(ffmpegPath, [
  '-y',
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=440:duration=10',
  '-ac',
  '1',
  '-ar',
  '16000',
  join(fixturesDir, 'sample-10s.wav')
])

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true })
    let stderr = ''

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })

    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolve()
        return
      }

      reject(new Error(`${command} exited with code ${code}\n${stderr}`))
    })
  })
}
