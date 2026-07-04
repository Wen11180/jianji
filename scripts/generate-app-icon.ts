import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

type Color = {
  r: number
  g: number
  b: number
  a: number
}

type Point = {
  x: number
  y: number
}

const iconSizes = [16, 32, 48, 64, 128, 256]
const outputPath = join(process.cwd(), 'build', 'icon.ico')

async function main(): Promise<void> {
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, buildIco(iconSizes))
  console.log(`Generated ${outputPath}`)
}

export function buildIco(sizes: number[]): Buffer {
  const images = sizes.map((size) => ({
    size,
    data: buildDibImage(renderIcon(size), size)
  }))
  const headerSize = 6
  const entrySize = 16
  let offset = headerSize + images.length * entrySize
  const header = Buffer.alloc(offset)

  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)

  images.forEach((image, index) => {
    const entryOffset = headerSize + index * entrySize
    header.writeUInt8(image.size >= 256 ? 0 : image.size, entryOffset)
    header.writeUInt8(image.size >= 256 ? 0 : image.size, entryOffset + 1)
    header.writeUInt8(0, entryOffset + 2)
    header.writeUInt8(0, entryOffset + 3)
    header.writeUInt16LE(1, entryOffset + 4)
    header.writeUInt16LE(32, entryOffset + 6)
    header.writeUInt32LE(image.data.length, entryOffset + 8)
    header.writeUInt32LE(offset, entryOffset + 12)
    offset += image.data.length
  })

  return Buffer.concat([header, ...images.map((image) => image.data)])
}

function renderIcon(size: number): Uint8Array {
  const scale = 4
  const highSize = size * scale
  const pixels = new Uint8Array(highSize * highSize * 4)

  drawIcon(pixels, highSize)

  return downsample(pixels, highSize, scale)
}

function drawIcon(pixels: Uint8Array, size: number): void {
  const n = size
  drawRoundedRect(pixels, n, 0.05 * n, 0.05 * n, 0.9 * n, 0.9 * n, 0.17 * n, color('#19d3c5'))
  drawRoundedRect(pixels, n, 0.08 * n, 0.08 * n, 0.84 * n, 0.84 * n, 0.14 * n, color('#101827'))

  drawRect(pixels, n, 0.12 * n, 0.17 * n, 0.76 * n, 0.18 * n, color('#0b1120'))
  drawRect(pixels, n, 0.12 * n, 0.34 * n, 0.76 * n, 0.03 * n, color('#2dd4bf'))

  for (let x = -0.1 * n; x < n; x += 0.22 * n) {
    drawPolygon(pixels, n, [
      { x, y: 0.17 * n },
      { x: x + 0.09 * n, y: 0.17 * n },
      { x: x - 0.01 * n, y: 0.35 * n },
      { x: x - 0.1 * n, y: 0.35 * n }
    ], color('#e5e7eb', 230))
  }

  drawPolygon(pixels, n, [
    { x: 0.41 * n, y: 0.43 * n },
    { x: 0.41 * n, y: 0.68 * n },
    { x: 0.68 * n, y: 0.555 * n }
  ], color('#5eead4'))

  drawRect(pixels, n, 0.22 * n, 0.76 * n, 0.56 * n, 0.045 * n, color('#475569'))
  drawRect(pixels, n, 0.22 * n, 0.76 * n, 0.22 * n, 0.045 * n, color('#22d3ee'))
  drawCircle(pixels, n, 0.3 * n, 0.785 * n, 0.035 * n, color('#f8fafc'))
  drawCircle(pixels, n, 0.5 * n, 0.785 * n, 0.035 * n, color('#f8fafc'))
  drawCircle(pixels, n, 0.7 * n, 0.785 * n, 0.035 * n, color('#f8fafc'))
}

function buildDibImage(rgbaPixels: Uint8Array, size: number): Buffer {
  const bitmapHeaderSize = 40
  const xorSize = size * size * 4
  const maskRowSize = Math.ceil(size / 32) * 4
  const maskSize = maskRowSize * size
  const image = Buffer.alloc(bitmapHeaderSize + xorSize + maskSize)

  image.writeUInt32LE(bitmapHeaderSize, 0)
  image.writeInt32LE(size, 4)
  image.writeInt32LE(size * 2, 8)
  image.writeUInt16LE(1, 12)
  image.writeUInt16LE(32, 14)
  image.writeUInt32LE(0, 16)
  image.writeUInt32LE(xorSize, 20)
  image.writeInt32LE(0, 24)
  image.writeInt32LE(0, 28)
  image.writeUInt32LE(0, 32)
  image.writeUInt32LE(0, 36)

  let target = bitmapHeaderSize
  for (let y = size - 1; y >= 0; y -= 1) {
    for (let x = 0; x < size; x += 1) {
      const source = (y * size + x) * 4
      image[target++] = rgbaPixels[source + 2]
      image[target++] = rgbaPixels[source + 1]
      image[target++] = rgbaPixels[source]
      image[target++] = rgbaPixels[source + 3]
    }
  }

  return image
}

function downsample(source: Uint8Array, sourceSize: number, scale: number): Uint8Array {
  const targetSize = sourceSize / scale
  const target = new Uint8Array(targetSize * targetSize * 4)

  for (let y = 0; y < targetSize; y += 1) {
    for (let x = 0; x < targetSize; x += 1) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0

      for (let yy = 0; yy < scale; yy += 1) {
        for (let xx = 0; xx < scale; xx += 1) {
          const sourceOffset = ((y * scale + yy) * sourceSize + x * scale + xx) * 4
          r += source[sourceOffset]
          g += source[sourceOffset + 1]
          b += source[sourceOffset + 2]
          a += source[sourceOffset + 3]
        }
      }

      const area = scale * scale
      const targetOffset = (y * targetSize + x) * 4
      target[targetOffset] = Math.round(r / area)
      target[targetOffset + 1] = Math.round(g / area)
      target[targetOffset + 2] = Math.round(b / area)
      target[targetOffset + 3] = Math.round(a / area)
    }
  }

  return target
}

function drawRoundedRect(
  pixels: Uint8Array,
  size: number,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: Color
): void {
  const minX = Math.floor(x)
  const maxX = Math.ceil(x + width)
  const minY = Math.floor(y)
  const maxY = Math.ceil(y + height)

  for (let yy = minY; yy < maxY; yy += 1) {
    for (let xx = minX; xx < maxX; xx += 1) {
      if (isInsideRoundedRect(xx + 0.5, yy + 0.5, x, y, width, height, radius)) {
        blendPixel(pixels, size, xx, yy, fill)
      }
    }
  }
}

function isInsideRoundedRect(
  px: number,
  py: number,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): boolean {
  const cx = Math.max(x + radius, Math.min(px, x + width - radius))
  const cy = Math.max(y + radius, Math.min(py, y + height - radius))
  const dx = px - cx
  const dy = py - cy

  return dx * dx + dy * dy <= radius * radius
}

function drawRect(
  pixels: Uint8Array,
  size: number,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: Color
): void {
  for (let yy = Math.floor(y); yy < Math.ceil(y + height); yy += 1) {
    for (let xx = Math.floor(x); xx < Math.ceil(x + width); xx += 1) {
      blendPixel(pixels, size, xx, yy, fill)
    }
  }
}

function drawCircle(
  pixels: Uint8Array,
  size: number,
  cx: number,
  cy: number,
  radius: number,
  fill: Color
): void {
  const radiusSquared = radius * radius
  for (let y = Math.floor(cy - radius); y < Math.ceil(cy + radius); y += 1) {
    for (let x = Math.floor(cx - radius); x < Math.ceil(cx + radius); x += 1) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      if (dx * dx + dy * dy <= radiusSquared) {
        blendPixel(pixels, size, x, y, fill)
      }
    }
  }
}

function drawPolygon(pixels: Uint8Array, size: number, points: Point[], fill: Color): void {
  const minX = Math.floor(Math.min(...points.map((point) => point.x)))
  const maxX = Math.ceil(Math.max(...points.map((point) => point.x)))
  const minY = Math.floor(Math.min(...points.map((point) => point.y)))
  const maxY = Math.ceil(Math.max(...points.map((point) => point.y)))

  for (let y = minY; y < maxY; y += 1) {
    for (let x = minX; x < maxX; x += 1) {
      if (isInsidePolygon(x + 0.5, y + 0.5, points)) {
        blendPixel(pixels, size, x, y, fill)
      }
    }
  }
}

function isInsidePolygon(x: number, y: number, points: Point[]): boolean {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const first = points[i]
    const second = points[j]
    const intersects = first.y > y !== second.y > y &&
      x < ((second.x - first.x) * (y - first.y)) / (second.y - first.y) + first.x

    if (intersects) {
      inside = !inside
    }
  }
  return inside
}

function blendPixel(pixels: Uint8Array, size: number, x: number, y: number, fill: Color): void {
  if (x < 0 || y < 0 || x >= size || y >= size || fill.a <= 0) {
    return
  }

  const offset = (y * size + x) * 4
  const sourceAlpha = fill.a / 255
  const targetAlpha = pixels[offset + 3] / 255
  const outputAlpha = sourceAlpha + targetAlpha * (1 - sourceAlpha)

  if (outputAlpha <= 0) {
    return
  }

  pixels[offset] = Math.round((fill.r * sourceAlpha + pixels[offset] * targetAlpha * (1 - sourceAlpha)) / outputAlpha)
  pixels[offset + 1] = Math.round((fill.g * sourceAlpha + pixels[offset + 1] * targetAlpha * (1 - sourceAlpha)) / outputAlpha)
  pixels[offset + 2] = Math.round((fill.b * sourceAlpha + pixels[offset + 2] * targetAlpha * (1 - sourceAlpha)) / outputAlpha)
  pixels[offset + 3] = Math.round(outputAlpha * 255)
}

function color(hex: string, alpha = 255): Color {
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
    a: alpha
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
