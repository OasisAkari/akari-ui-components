/**
 * Geometry for the image preview overlay. Kept apart from the component so the
 * limits that decide what a view is (and whether it still counts as "reset")
 * can be tested without a DOM.
 */

/** The scale a preview opens at. */
export const IMAGE_PREVIEW_FIT = 1
/** Zoom limits: past these the picture is either a thumbnail or mush. */
export const IMAGE_PREVIEW_MIN_SCALE = 0.5
export const IMAGE_PREVIEW_MAX_SCALE = 4
/** One click of the zoom buttons. */
export const IMAGE_PREVIEW_ZOOM_STEP = 0.25
/** One wheel notch scales by this factor. */
export const IMAGE_PREVIEW_WHEEL_FACTOR = 1.1
/** Rotation step of the rotate buttons, in degrees. */
export const IMAGE_PREVIEW_ROTATION_STEP = 90

export interface ImagePreviewView {
  scale: number
  /** Degrees, multiples of 90 as applied by the buttons. */
  rotation: number
  /** Pan offset in CSS pixels. */
  x: number
  y: number
}

export interface ImagePreviewSize {
  width: number
  height: number
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/**
 * Scales are rounded to whole percents: the overlay shows the zoom level, and
 * a scale of 1.0499 would read as 105% while painting 104.99%.
 */
export function clampImageScale(value: number): number {
  if (!Number.isFinite(value)) {
    return IMAGE_PREVIEW_FIT
  }
  return clamp(
    Math.round(value * 100) / 100,
    IMAGE_PREVIEW_MIN_SCALE,
    IMAGE_PREVIEW_MAX_SCALE,
  )
}

export function zoomImageScale(scale: number, delta: number): number {
  return clampImageScale(scale + delta)
}

export function wheelImageScale(scale: number, direction: number): number {
  const factor = direction < 0 ? IMAGE_PREVIEW_WHEEL_FACTOR : 1 / IMAGE_PREVIEW_WHEEL_FACTOR
  return clampImageScale(scale * factor)
}

export function rotateImage(rotation: number, delta: number): number {
  return rotation + delta
}

/**
 * Angle a turning picture should reach so it lands upright by the shortest turn.
 *
 * Rotations accumulate, so five left turns leave a picture at 450 degrees;
 * flying it back to 0 would spin it a full extra turn. Aiming at the nearest
 * multiple of 360 keeps the return short. A perfect half turn is equally far
 * either way, so it always unwinds backwards.
 */
export function unwindRotation(rotation: number): number {
  const turn = ((rotation % 360) + 360) % 360
  if (turn === 0) {
    return rotation
  }
  if (turn < 180) {
    return rotation - turn
  }
  if (turn > 180) {
    return rotation + (360 - turn)
  }
  return rotation - 180
}

/** Rotation a reset returns to: the nearest upright quarter turn. */
export function uprightRotation(rotation: number): number {
  const turns = Math.round(rotation / 360) * 360
  // A negative angle near zero rounds to -0, which is not 0 to a comparison.
  return turns === 0 ? 0 : turns
}

export function isImageTransformed(view: ImagePreviewView): boolean {
  return (
    view.scale !== IMAGE_PREVIEW_FIT ||
    Math.round(view.rotation) % 360 !== 0 ||
    view.x !== 0 ||
    view.y !== 0
  )
}

/** Height the overlay's own chrome takes out of the viewport. */
export function previewChrome(viewportWidth: number): number {
  return viewportWidth <= 640 ? 120 : 148
}

/**
 * A quarter turn swaps the picture's axes, so it may no longer fit in a wide
 * window. The rotor carries this factor; the user's own zoom is applied on top
 * of it so that resetting the view does not undo the fit.
 */
export function rotationFitScale(
  rotation: number,
  image: ImagePreviewSize,
  viewport: ImagePreviewSize,
  chrome: number,
): number {
  // Half turns keep the axes where they were; only quarter turns swap them.
  if (Math.abs(rotation % 180) < 1e-6) {
    return 1
  }
  if (!image.width || !image.height || !viewport.width || !viewport.height) {
    return 1
  }
  const maxWidth = Math.max(160, viewport.width - 48)
  const maxHeight = Math.max(120, viewport.height - chrome)
  return Math.min(1, maxWidth / image.height, maxHeight / image.width)
}

/** `104%`, as shown next to the zoom buttons. */
export function scaleLabel(scale: number): string {
  return `${Math.round(scale * 100)}%`
}

const HUE_BUCKET_COUNT = 24
const HUE_BUCKET_DEGREES = 360 / HUE_BUCKET_COUNT
const SAMPLE_CANVAS_SIZE = 32
const sampledMediaColorCache = new Map<string, string | null>()

function toHexChannel(value: number): string {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0')
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${toHexChannel(r)}${toHexChannel(g)}${toHexChannel(b)}`
}

/**
 * Extracts a representative dominant hex color from raw RGBA pixel data using
 * 24 HSL hue buckets (15 degrees each) with a weighted achromatic fallback.
 */
export function extractMediaDominantHex(rgba: Uint8ClampedArray): string | null {
  const weights = new Float64Array(HUE_BUCKET_COUNT)
  const rSums = new Float64Array(HUE_BUCKET_COUNT)
  const gSums = new Float64Array(HUE_BUCKET_COUNT)
  const bSums = new Float64Array(HUE_BUCKET_COUNT)

  let achromaticWeight = 0
  let achromaticR = 0
  let achromaticG = 0
  let achromaticB = 0

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = rgba[i + 3] ?? 0
    if (a < 128) {
      continue
    }

    const rByte = rgba[i] ?? 0
    const gByte = rgba[i + 1] ?? 0
    const bByte = rgba[i + 2] ?? 0
    const r = rByte / 255
    const g = gByte / 255
    const b = bByte / 255
    const alphaWeight = a / 255

    achromaticWeight += alphaWeight
    achromaticR += rByte * alphaWeight
    achromaticG += gByte * alphaWeight
    achromaticB += bByte * alphaWeight

    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const delta = max - min
    const l = (max + min) / 2

    if (delta < 0.08 || l < 0.08 || l > 0.94) {
      continue
    }

    const s = delta / (1 - Math.abs(2 * l - 1))
    let hue = 0
    if (max === r) {
      hue = ((g - b) / delta) % 6
    } else if (max === g) {
      hue = (b - r) / delta + 2
    } else {
      hue = (r - g) / delta + 4
    }
    hue *= 60
    if (hue < 0) {
      hue += 360
    }

    const bucket = Math.floor(hue / HUE_BUCKET_DEGREES) % HUE_BUCKET_COUNT
    const weight = (0.25 + s * s) * (1 - Math.abs(l - 0.52) * 0.9) * alphaWeight
    weights[bucket] = (weights[bucket] ?? 0) + weight
    rSums[bucket] = (rSums[bucket] ?? 0) + rByte * weight
    gSums[bucket] = (gSums[bucket] ?? 0) + gByte * weight
    bSums[bucket] = (bSums[bucket] ?? 0) + bByte * weight
  }

  let bestBucket = -1
  let bestWeight = 0.5
  for (let i = 0; i < HUE_BUCKET_COUNT; i += 1) {
    const w = weights[i] ?? 0
    if (w > bestWeight) {
      bestWeight = w
      bestBucket = i
    }
  }

  if (bestBucket >= 0) {
    return rgbToHex(
      (rSums[bestBucket] ?? 0) / bestWeight,
      (gSums[bestBucket] ?? 0) / bestWeight,
      (bSums[bestBucket] ?? 0) / bestWeight,
    )
  }

  if (achromaticWeight > 0) {
    return rgbToHex(
      achromaticR / achromaticWeight,
      achromaticG / achromaticWeight,
      achromaticB / achromaticWeight,
    )
  }

  return null
}

/**
 * Samples the dominant color of a loaded `<img>` element onto a 32x32 canvas.
 * SSR-safe and cached by image source URL. Returns `null` on missing, tainted,
 * or incomplete images.
 */
export function sampleMediaElementColor(
  img: HTMLImageElement | null | undefined,
): string | null {
  if (
    typeof document === 'undefined' ||
    !img ||
    !img.complete ||
    img.naturalWidth === 0 ||
    img.naturalHeight === 0
  ) {
    return null
  }

  const cacheKey = img.currentSrc || img.src
  if (!cacheKey) {
    return null
  }
  if (sampledMediaColorCache.has(cacheKey)) {
    return sampledMediaColorCache.get(cacheKey) ?? null
  }

  try {
    const canvas = document.createElement('canvas')
    canvas.width = SAMPLE_CANVAS_SIZE
    canvas.height = SAMPLE_CANVAS_SIZE
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      return null
    }
    ctx.drawImage(img, 0, 0, SAMPLE_CANVAS_SIZE, SAMPLE_CANVAS_SIZE)
    const imageData = ctx.getImageData(0, 0, SAMPLE_CANVAS_SIZE, SAMPLE_CANVAS_SIZE)
    const hex = extractMediaDominantHex(imageData.data)
    sampledMediaColorCache.set(cacheKey, hex)
    return hex
  } catch {
    return null
  }
}

const sampledMediaAuraCache = new Map<string, string | null>()

/**
 * Generates a small pre-blurred Ambilight bitmap data URL from a loaded `<img>`
 * so thumbnails avoid running full-resolution `filter: blur()` on every frame.
 * SSR-safe and cached by image source URL. Returns `null` when unavailable.
 */
export function sampleMediaAuraDataUrl(
  img: HTMLImageElement | null | undefined,
  size = 48,
): string | null {
  if (
    typeof document === 'undefined' ||
    !img ||
    !img.complete ||
    img.naturalWidth === 0 ||
    img.naturalHeight === 0
  ) {
    return null
  }

  const cacheKey = `${img.currentSrc || img.src}|${size}`
  if (!img.currentSrc && !img.src) {
    return null
  }
  if (sampledMediaAuraCache.has(cacheKey)) {
    return sampledMediaAuraCache.get(cacheKey) ?? null
  }

  try {
    const dim = Math.max(16, Math.round(size))
    const pad = Math.max(4, Math.round(dim * 0.125))
    const inner = Math.max(4, dim - pad * 2)
    const ratio = img.naturalWidth / img.naturalHeight
    const drawW = ratio >= 1 ? inner : Math.max(1, inner * ratio)
    const drawH = ratio >= 1 ? Math.max(1, inner / ratio) : inner
    const drawX = (dim - drawW) * 0.5
    const drawY = (dim - drawH) * 0.5

    const canvas = document.createElement('canvas')
    canvas.width = dim
    canvas.height = dim
    const ctx = canvas.getContext('2d')
    if (!ctx || typeof canvas.toDataURL !== 'function') {
      return null
    }

    ctx.imageSmoothingEnabled = true
    if ('imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality = 'high'
    }

    const filterCtx = ctx as CanvasRenderingContext2D & { filter?: string }
    if (typeof filterCtx.filter === 'string') {
      filterCtx.filter = 'blur(2.5px) saturate(1.16)'
      ctx.drawImage(img, drawX, drawY, drawW, drawH)
    } else {
      const tiny = document.createElement('canvas')
      const tinyDim = 14
      tiny.width = tinyDim
      tiny.height = tinyDim
      const tCtx = tiny.getContext('2d')
      if (tCtx) {
        tCtx.imageSmoothingEnabled = true
        tCtx.drawImage(img, 0, 0, tinyDim, tinyDim)
        ctx.drawImage(tiny, drawX, drawY, drawW, drawH)
      } else {
        ctx.drawImage(img, drawX, drawY, drawW, drawH)
      }
    }

    const url = canvas.toDataURL('image/png')
    const valid = url && url.startsWith('data:image/') ? url : null
    sampledMediaAuraCache.set(cacheKey, valid)
    return valid
  } catch {
    return null
  }
}
