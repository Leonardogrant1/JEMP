export type PixelCrop = { x: number; y: number; width: number; height: number }

export type DrawParams = { sx: number; sy: number; sWidth: number; sHeight: number; dSize: number }

// Quadratische Auswahl in nativen Frame-Pixeln: der Rahmen wird im Picker auf
// dem Standbild verschoben und an den Ecken skaliert.
export type SquareCrop = { x: number; y: number; size: number }
export type Corner = 'nw' | 'ne' | 'sw' | 'se'

// Kleinste Auswahl: darunter würde das 1024er-Thumbnail sichtbar hochskaliert.
export const MIN_SQUARE_SIZE = 256

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)

/** Startauswahl: das größte Quadrat, mittig. */
export function initialSquare(frameWidth: number, frameHeight: number): SquareCrop {
  const size = Math.min(frameWidth, frameHeight)
  return { x: (frameWidth - size) / 2, y: (frameHeight - size) / 2, size }
}

/** Verschiebt die Auswahl um (dx, dy) und hält sie im Bild. */
export function moveSquare(
  square: SquareCrop, dx: number, dy: number, frameWidth: number, frameHeight: number,
): SquareCrop {
  return {
    x: clamp(square.x + dx, 0, Math.max(0, frameWidth - square.size)),
    y: clamp(square.y + dy, 0, Math.max(0, frameHeight - square.size)),
    size: square.size,
  }
}

/** Zieht an einer Ecke; die gegenüberliegende Ecke bleibt stehen. Die Auswahl
 *  bleibt quadratisch und wächst höchstens bis zum Bildrand. */
export function resizeSquare(
  square: SquareCrop, corner: Corner, dx: number, dy: number, frameWidth: number, frameHeight: number,
): SquareCrop {
  const west = corner === 'nw' || corner === 'sw'
  const north = corner === 'nw' || corner === 'ne'
  const anchorX = west ? square.x + square.size : square.x
  const anchorY = north ? square.y + square.size : square.y
  const maxSize = Math.min(west ? anchorX : frameWidth - anchorX, north ? anchorY : frameHeight - anchorY)
  const growth = ((west ? -dx : dx) + (north ? -dy : dy)) / 2
  const size = clamp(square.size + growth, Math.min(MIN_SQUARE_SIZE, maxSize), maxSize)
  return { x: west ? anchorX - size : anchorX, y: north ? anchorY - size : anchorY, size }
}

// Rechnet die Pixel-Crop-Region in drawImage-Parameter um. Clampt auf die
// nativen Video-Maße — beim Ziehen an den Rändern entstehen gelegentlich
// minimal negative bzw. überstehende Werte (Subpixel).
export function frameCropDrawParams(
  crop: PixelCrop,
  videoWidth: number,
  videoHeight: number,
  outputSize = 1024,
): DrawParams {
  const sx = Math.min(Math.max(0, Math.round(crop.x)), Math.max(0, videoWidth - 1))
  const sy = Math.min(Math.max(0, Math.round(crop.y)), Math.max(0, videoHeight - 1))
  const sWidth = Math.max(1, Math.min(Math.round(crop.width), videoWidth - sx))
  const sHeight = Math.max(1, Math.min(Math.round(crop.height), videoHeight - sy))
  return { sx, sy, sWidth, sHeight, dSize: outputSize }
}
