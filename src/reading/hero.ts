export type AkariHeroFit = 'cover' | 'contain'

export type AkariHeroLayout =
  | 'split'
  | 'split-reverse'
  | 'banner'
  | 'full-bleed'
  | 'minimal'
  | 'image-only'

export type AkariHeroAlign = 'start' | 'center' | 'end'

export type AkariHeroScrim = 'auto' | 'dark' | 'light' | 'none'

export const HERO_LAYOUTS = [
  'split',
  'split-reverse',
  'banner',
  'full-bleed',
  'minimal',
  'image-only',
] as const satisfies readonly AkariHeroLayout[]

export const HERO_ALIGNS = [
  'start',
  'center',
  'end',
] as const satisfies readonly AkariHeroAlign[]

export const HERO_SCRIMS = [
  'auto',
  'dark',
  'light',
  'none',
] as const satisfies readonly AkariHeroScrim[]

export type AkariHeroPattern =
  | 'dots'
  | 'grid'
  | 'plus'
  | 'diagonal'
  | 'waves'
  | 'none'

export type AkariHeroPatternName = Exclude<AkariHeroPattern, 'none'>

export interface ResolvedHero {
  /** Image URL as written; the component applies URL resolution. */
  src: string
  /** Image for the dark scheme, when the page has one. */
  darkSrc?: string
  alt: string
  /** `datetime` is set when the date could be read as one. */
  date?: { text: string; datetime?: string }
  tagline?: string
  /** CSS color behind the image. */
  background?: string
  fit: AkariHeroFit
  /**
   * Theme seed while the page is shown: sampled from the image (`auto`), a
   * fixed `#rrggbb`, or `false` to keep the reader's color.
   */
  color: 'auto' | false | string
  /**
   * The title card's pattern: one named in the metadata, or `auto`
   * for one picked at random each time the page loads.
   */
  pattern: AkariHeroPattern | 'auto'
  /** Registered hero backdrop name, or `false` to disable. */
  backdrop?: string | false
  /** Extra props forwarded to the registered hero backdrop component. */
  backdropProps?: Record<string, unknown>
  /** Decoupled geometry layout (`split`, `split-reverse`, `banner`, `full-bleed`, `minimal`, `image-only`). */
  layout?: AkariHeroLayout
  /** Hide visible text overlay while keeping an accessible screen-reader heading. */
  hideText?: boolean
  /** Horizontal alignment of the hero text block. */
  align?: AkariHeroAlign
  /** Readability scrim mode for `full-bleed` heroes. */
  scrim?: AkariHeroScrim
  /** Custom minimum height CSS length for `banner`, `full-bleed`, or textless heroes. */
  height?: string
  /** Optional background video URL (light/default scheme); the component applies URL resolution. */
  videoSrc?: string
  /** Optional background video URL for dark scheme when different from `videoSrc`. */
  videoDarkSrc?: string
}

/** The patterns a page picks from when its metadata names none. */
export const HERO_PATTERNS = [
  'dots',
  'grid',
  'plus',
  'diagonal',
  'waves',
] as const satisfies readonly AkariHeroPatternName[]

/** One of the patterns, at random. */
export function randomHeroPattern(random = Math.random): AkariHeroPatternName {
  const index = Math.floor(random() * HERO_PATTERNS.length)
  return HERO_PATTERNS[Math.min(index, HERO_PATTERNS.length - 1)] ?? 'dots'
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

function isExternalSrc(src: string): boolean {
  const value = src.trim()
  if (
    !value ||
    value.startsWith('#') ||
    value.startsWith('?') ||
    value.startsWith('./') ||
    value.startsWith('../')
  ) {
    return false
  }
  if (value.startsWith('//')) {
    return true
  }
  if (value.startsWith('/')) {
    return false
  }
  return /^[a-z][a-z\d+.-]*:/i.test(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

/**
 * The date shown above the title. Dates (`2026-10-28`, an ISO timestamp, or
 * a Date) are written out for the page's language; any other text is shown
 * as written.
 */
export function formatHeroDate(
  value: unknown,
  lang: string,
): ResolvedHero['date'] {
  let date: Date | undefined

  if (value instanceof Date) {
    date = value
  } else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    date = new Date(value)
  } else {
    const written = text(value)
    return written ? { text: written } : undefined
  }

  if (Number.isNaN(date.getTime())) {
    return typeof value === 'string' ? { text: value.trim() } : undefined
  }

  // Calendar dates are midnight UTC; formatting in UTC prevents shifting.
  const datetime = date.toISOString().slice(0, 10)
  try {
    return {
      text: new Intl.DateTimeFormat(lang, {
        dateStyle: 'long',
        timeZone: 'UTC',
      }).format(date),
      datetime,
    }
  } catch {
    // Not a valid language tag.
    return { text: datetime, datetime }
  }
}

/**
 * Reads a page's `hero` metadata: either an image path, or an object with
 * `image` (a path, `{ src, alt }`, or `{ light, dark, alt }` for a separate
 * dark-scheme image), `alt`, `date`, `tagline`, `background`, `fit`,
 * `color`, `pattern`, and `backdrop`. A hero needs an image; without one the
 * page has none. The tagline defaults to `frontmatter.description`; the
 * pattern, unless named, is `auto`.
 */
export function resolveHero(
  frontmatter: Record<string, unknown>,
  lang: string,
): ResolvedHero | null {
  const raw = frontmatter.hero
  const config = typeof raw === 'string' ? { image: raw } : raw
  if (!isRecord(config)) return null

  const image = config.image
  const darkSrc = isRecord(image) ? text(image.dark) : undefined
  const src =
    (isRecord(image) ? (text(image.src) ?? text(image.light)) : text(image)) ??
    darkSrc
  const backdrop = config.backdrop === false ? false : text(config.backdrop)
  if (!src && typeof backdrop !== 'string') return null

  const color = config.color
  const pattern = config.pattern
  const backdropProps = isRecord(config.backdropProps)
    ? { ...config.backdropProps }
    : undefined

  const rawLayout = config.layout
  const rawType = config.type
  const layout: AkariHeroLayout | undefined =
    typeof rawLayout === 'string' &&
    (HERO_LAYOUTS as readonly string[]).includes(rawLayout)
      ? (rawLayout as AkariHeroLayout)
      : typeof rawType === 'string' &&
          (HERO_LAYOUTS as readonly string[]).includes(rawType)
        ? (rawType as AkariHeroLayout)
        : undefined

  let hideText: boolean | undefined
  if (config.text === false || config.hideText === true) {
    hideText = true
  } else if (config.text === true || config.hideText === false) {
    hideText = layout === 'image-only' ? true : false
  } else if (layout === 'image-only') {
    hideText = true
  }

  const align: AkariHeroAlign | undefined =
    typeof config.align === 'string' &&
    (HERO_ALIGNS as readonly string[]).includes(config.align)
      ? (config.align as AkariHeroAlign)
      : undefined

  const scrim: AkariHeroScrim | undefined =
    typeof config.scrim === 'string' &&
    (HERO_SCRIMS as readonly string[]).includes(config.scrim)
      ? (config.scrim as AkariHeroScrim)
      : undefined

  const height = text(config.height)

  const rawVideo = config.video
  let videoSrc: string | undefined
  let videoDarkSrc: string | undefined
  if (typeof rawVideo === 'string') {
    videoSrc = text(rawVideo)
  } else if (isRecord(rawVideo)) {
    const lightVideo = text(rawVideo.src) ?? text(rawVideo.light)
    const darkVideo = text(rawVideo.dark)
    videoSrc = lightVideo ?? darkVideo
    videoDarkSrc = darkVideo && darkVideo !== videoSrc ? darkVideo : undefined
  }

  return {
    src: src ?? '',
    darkSrc: darkSrc && darkSrc !== src ? darkSrc : undefined,
    alt: (isRecord(image) ? text(image.alt) : undefined) ?? text(config.alt) ?? '',
    date: formatHeroDate(config.date, lang),
    tagline: text(config.tagline) ?? text(frontmatter.description),
    background: text(config.background),
    fit: config.fit === 'contain' ? 'contain' : 'cover',
    color:
      color === false
        ? false
        : typeof color === 'string' && HEX_COLOR.test(color.trim())
          ? color.trim().toLowerCase()
          : 'auto',
    pattern:
      pattern === 'none' ||
      HERO_PATTERNS.includes(pattern as (typeof HERO_PATTERNS)[number])
        ? (pattern as AkariHeroPattern)
        : 'auto',
    ...(backdrop !== undefined ? { backdrop } : {}),
    ...(backdropProps ? { backdropProps } : {}),
    ...(layout ? { layout } : {}),
    ...(hideText !== undefined ? { hideText } : {}),
    ...(align ? { align } : {}),
    ...(scrim ? { scrim } : {}),
    ...(height ? { height } : {}),
    ...(videoSrc ? { videoSrc } : {}),
    ...(videoDarkSrc ? { videoDarkSrc } : {}),
  }
}

/** The hero image's address for an `<img>`, applying `resolveUrl` for local paths. */
export function heroImageHref(
  src: string,
  resolveUrl: (path: string) => string,
): string {
  return isExternalSrc(src) ? src : resolveUrl(src)
}

const DOMINANT_HUE_BUCKETS = 24
const dominantColorCache = new Map<string, string | null>()

function toHexByte(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value * 255)))
    .toString(16)
    .padStart(2, '0')
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`
}

/**
 * Extracts a lowercase `#rrggbb` dominant color from an RGBA pixel buffer
 * using 24 HSL hue buckets (15° each) with an achromatic weighted fallback.
 */
export function extractDominantHex(rgba: Uint8ClampedArray): string | null {
  const bucketWeight = new Float64Array(DOMINANT_HUE_BUCKETS)
  const bucketR = new Float64Array(DOMINANT_HUE_BUCKETS)
  const bucketG = new Float64Array(DOMINANT_HUE_BUCKETS)
  const bucketB = new Float64Array(DOMINANT_HUE_BUCKETS)

  let achromaticR = 0
  let achromaticG = 0
  let achromaticB = 0
  let totalAlpha = 0

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = rgba[i + 3]!
    if (a < 128) continue

    const alpha = a / 255
    const r = rgba[i]! / 255
    const g = rgba[i + 1]! / 255
    const b = rgba[i + 2]! / 255

    achromaticR += r * alpha
    achromaticG += g * alpha
    achromaticB += b * alpha
    totalAlpha += alpha

    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const delta = max - min
    const l = (max + min) / 2
    if (delta < 0.08 || l < 0.08 || l > 0.94) continue

    const s = delta / (1 - Math.abs(2 * l - 1))
    let h = 0
    if (max === r) {
      h = 60 * (((g - b) / delta) % 6)
    } else if (max === g) {
      h = 60 * ((b - r) / delta + 2)
    } else {
      h = 60 * ((r - g) / delta + 4)
    }
    if (h < 0) h += 360

    const idx = Math.min(DOMINANT_HUE_BUCKETS - 1, Math.floor(h / 15))
    const weight = (0.25 + s * s) * (1 - Math.abs(l - 0.52) * 0.9) * alpha
    bucketWeight[idx] = bucketWeight[idx]! + weight
    bucketR[idx] = bucketR[idx]! + r * weight
    bucketG[idx] = bucketG[idx]! + g * weight
    bucketB[idx] = bucketB[idx]! + b * weight
  }

  let bestIdx = -1
  let bestWeight = 0.5
  for (let i = 0; i < DOMINANT_HUE_BUCKETS; i += 1) {
    const w = bucketWeight[i]!
    if (w > bestWeight) {
      bestWeight = w
      bestIdx = i
    }
  }

  if (bestIdx >= 0) {
    return rgbToHex(
      bucketR[bestIdx]! / bestWeight,
      bucketG[bestIdx]! / bestWeight,
      bucketB[bestIdx]! / bestWeight,
    )
  }

  if (totalAlpha > 0) {
    return rgbToHex(
      achromaticR / totalAlpha,
      achromaticG / totalAlpha,
      achromaticB / totalAlpha,
    )
  }

  return null
}

/**
 * Samples the dominant color of a loaded `<img>` element onto a `32×32`
 * offscreen canvas (SSR-safe, cached by `currentSrc || src`, tolerant of
 * cross-origin taint errors).
 */
export function sampleImageDominantColor(
  img: HTMLImageElement | null | undefined,
): string | null {
  if (typeof document === 'undefined' || !img || !img.complete) return null
  if (img.naturalWidth === 0 || img.naturalHeight === 0) return null

  const key = img.currentSrc || img.src
  if (!key) return null
  if (dominantColorCache.has(key)) {
    return dominantColorCache.get(key) ?? null
  }

  try {
    const size = 32
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, size, size)
    const { data } = ctx.getImageData(0, 0, size, size)
    const hex = extractDominantHex(data)
    dominantColorCache.set(key, hex)
    return hex
  } catch {
    return null
  }
}
