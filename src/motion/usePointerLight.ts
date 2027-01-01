import {
  getCurrentInstance,
  onMounted,
  onUnmounted,
  watch,
  type Ref,
} from 'vue'
import {
  LIGHT_SETTLE_ATTRIBUTE,
  VT_CAPTURING_ATTRIBUTE,
  getLightSettleFadeMs,
  getLightSettlePhase,
  isLightSuppressed,
} from './lightSettle'
import { prefersReducedMotion } from './reveal'

/**
 * Set on `document.documentElement` while the user points with a mouse or pen
 * so hover-reactive surface lighting stays off for touch input.
 */
export const POINTER_HOVER_ATTRIBUTE = 'data-akari-hover'

/** Set on lit surfaces while under or near the pointer so idle elements skip active layers. */
export const LIT_ACTIVE_ATTRIBUTE = 'data-akari-lit-active'

/** Set on lit surfaces while the pointer hovers or approaches them (soft surface glow). */
export const LIT_HOVER_ATTRIBUTE = 'data-akari-lit-hover'

/** Auto-tracking selector for interactive `@m3e/web` controls inside an energy scope. */
export const M3E_ENERGY_LIT_SELECTOR =
  ":is([data-akari-energy-m3e], [data-akari-energy]):not([data-akari-energy-m3e='off']) :is(m3e-card:not([data-akari-energy-surface]), m3e-segmented-button, m3e-button:not([disabled]):not([disabled-interactive]), m3e-chip, m3e-filter-chip, m3e-assist-chip, m3e-input-chip, m3e-suggestion-chip)"

/** Default selector matching surfaces whose pattern lights up under the pointer. */
export const DEFAULT_LIT_SELECTOR = `[data-akari-lit], ${M3E_ENERGY_LIT_SELECTOR}`

/** Set on a `usePointerLight` container so nested scopes (e.g. dialogs) isolate pointer lighting. */
export const LIGHT_SCOPE_ATTRIBUTE = 'data-akari-light-scope'

/** Default distance in CSS pixels outside a surface that still excites its edge sweep. */
export const DEFAULT_LIGHT_PROXIMITY_PX = 88

/** Default outer radius of the continuous world-space soft glow field (`420×420`). */
export const DEFAULT_SOFT_RADIUS_PX = 210

/** Default velocity-gated fade-out duration (ms) for fast container edge rim sweeps. */
export const DEFAULT_RIM_FADE_MS = 240

/** Pointer speed (px/s) at or below which edge rim sweeps track with zero fade-out buffer. */
export const DEFAULT_RIM_SLOW_SPEED_PX_S = 500

/** Pointer speed (px/s) at or above which edge rim sweeps use the full fade-out buffer. */
export const DEFAULT_RIM_FAST_SPEED_PX_S = 1200

const RECT_CACHE_MAX_AGE_MS = 10000
const COLOR_CACHE_MAX_AGE_MS = 2000
const SOFT_WRITE_INTERVAL_MS = 15
const FAST_SWEEP_SPEED_PX_S = 450
const FAST_FRAME_MIN_INTERVAL_MS = 14
const MAX_CONCURRENT_DECAYING_TRAILS = 3
const LIGHT_RIG_ATTRIBUTE = 'data-akari-light-rig'
const GPU_TIER_ATTRIBUTE = 'data-akari-gpu-tier'

function isGpuTierBad(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.dataset.akariGpuTier === 'bad'
  )
}

interface LightRig {
  haloSpot: HTMLElement | null
  haloOpacityScale: number
  haloInset: number
  rimSpot: HTMLElement | null
  rimOpacityScale: number
  sheenLayer: HTMLElement | null
  sheenSpot: HTMLElement | null
  sheenScale: number
  sheenOpacityScale: number
  focus: HTMLElement | null
}

function parseScaleAttr(el: HTMLElement | null, attr: string, fallback: number): number {
  if (!el) return fallback
  const raw = el.getAttribute(attr)
  if (!raw) return fallback
  const n = Number.parseFloat(raw)
  return Number.isFinite(n) ? n : fallback
}

function queryOwnedRigNode(root: HTMLElement, attr: string): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>(`[${attr}]`)) {
    if (el.closest(`[${LIGHT_RIG_ATTRIBUTE}]`) === root) {
      return el
    }
  }
  return null
}

const SOFT_ONLY_M3E_TAGS = new Set([
  'M3E-BUTTON',
  'M3E-ICON-BUTTON',
  'M3E-SEGMENTED-BUTTON',
  'M3E-CHIP',
  'M3E-FILTER-CHIP',
  'M3E-ASSIST-CHIP',
  'M3E-INPUT-CHIP',
  'M3E-SUGGESTION-CHIP',
])

function isSoftOnlyElement(element: HTMLElement): boolean {
  if (element.getAttribute('data-akari-lit-mode') === 'soft') return true
  if (SOFT_ONLY_M3E_TAGS.has(element.tagName)) return true
  if (element.tagName === 'M3E-CARD' && !element.hasAttribute('data-akari-energy-surface')) {
    return true
  }
  return false
}

const CLASS_TOKEN_RE = /\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g

/**
 * Extracts class names that appear in ancestor positions of a compound selector
 * (before a descendant/child combinator or inside `:is(...)`/`:where(...)`) so
 * `MutationObserver` can ignore unrelated class toggles without missing
 * structural selector matches.
 */
function extractAncestorClasses(selector: string): Set<string> {
  const classes = new Set<string>()
  for (const rawPart of selector.split(',')) {
    const part = rawPart.trim()
    // Strip trailing simple selector segment only when a combinator precedes it outside parens.
    let depth = 0
    let lastCombinator = -1
    for (let i = 0; i < part.length; i += 1) {
      const ch = part[i]
      if (ch === '(') depth += 1
      else if (ch === ')') depth = Math.max(0, depth - 1)
      else if (depth === 0 && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) {
        lastCombinator = i
      }
    }
    if (lastCombinator === -1) continue
    const prefix = part.slice(0, lastCombinator)
    CLASS_TOKEN_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = CLASS_TOKEN_RE.exec(prefix)) !== null) {
      if (match[1]) classes.add(match[1])
    }
  }
  return classes
}

function classStringContainsAny(raw: string | null | undefined, targets: Set<string>): boolean {
  if (!raw || targets.size === 0) return false
  for (const token of raw.split(/\s+/)) {
    if (token && targets.has(token)) return true
  }
  return false
}

export interface OklabColor {
  L: number
  a: number
  b: number
}

function srgbToLinear(c: number): number {
  const sign = c < 0 ? -1 : 1
  const abs = Math.abs(c)
  return sign * (abs <= 0.04045 ? abs / 12.92 : Math.pow((abs + 0.055) / 1.055, 2.4))
}

function linearSrgbToOklab(r: number, g: number, b: number): OklabColor {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
  const l_ = Math.cbrt(l)
  const m_ = Math.cbrt(m)
  const s_ = Math.cbrt(s)
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  }
}

function parseChannel(token: string, percentScale = 1): number | null {
  const t = token.trim().toLowerCase()
  if (t === 'none') return 0
  if (t.endsWith('%')) {
    const n = Number.parseFloat(t.slice(0, -1))
    return Number.isFinite(n) ? (n / 100) * percentScale : null
  }
  const n = Number.parseFloat(t)
  return Number.isFinite(n) ? n : null
}

function parseAngleRad(token: string): number | null {
  const t = token.trim().toLowerCase()
  if (t === 'none') return 0
  if (t.endsWith('rad')) {
    const n = Number.parseFloat(t.slice(0, -3))
    return Number.isFinite(n) ? n : null
  }
  if (t.endsWith('turn')) {
    const n = Number.parseFloat(t.slice(0, -4))
    return Number.isFinite(n) ? n * Math.PI * 2 : null
  }
  if (t.endsWith('grad')) {
    const n = Number.parseFloat(t.slice(0, -4))
    return Number.isFinite(n) ? (n * Math.PI) / 200 : null
  }
  const deg = t.endsWith('deg') ? Number.parseFloat(t.slice(0, -3)) : Number.parseFloat(t)
  return Number.isFinite(deg) ? (deg * Math.PI) / 180 : null
}

/**
 * Parses common CSS color serializations (`#hex`, `rgb()/rgba()`, `color(srgb|srgb-linear|display-p3 ...)`,
 * `oklab()`, `oklch()`) into perceptual OKLab coordinates for neighbor edge blending.
 */
export function parseCssColorToOklab(raw: string): OklabColor | null {
  const value = raw.trim().toLowerCase()
  if (!value) return null

  if (value.startsWith('#')) {
    const hex = value.slice(1)
    let r: number
    let g: number
    let b: number
    if (hex.length === 3 || hex.length === 4) {
      r = Number.parseInt(hex[0]! + hex[0]!, 16)
      g = Number.parseInt(hex[1]! + hex[1]!, 16)
      b = Number.parseInt(hex[2]! + hex[2]!, 16)
    } else if (hex.length === 6 || hex.length === 8) {
      r = Number.parseInt(hex.slice(0, 2), 16)
      g = Number.parseInt(hex.slice(2, 4), 16)
      b = Number.parseInt(hex.slice(4, 6), 16)
    } else {
      return null
    }
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null
    return linearSrgbToOklab(srgbToLinear(r / 255), srgbToLinear(g / 255), srgbToLinear(b / 255))
  }

  const fnMatch = /^([a-z0-9-]+)\(([^)]+)\)$/.exec(value)
  if (!fnMatch) return null
  const fn = fnMatch[1]!
  const body = fnMatch[2]!.split('/')[0]!.trim()

  if (fn === 'rgb' || fn === 'rgba') {
    const parts = body.split(/[\s,]+/).filter(Boolean)
    if (parts.length < 3) return null
    const rRaw = parseChannel(parts[0]!, 255)
    const gRaw = parseChannel(parts[1]!, 255)
    const bRaw = parseChannel(parts[2]!, 255)
    if (rRaw === null || gRaw === null || bRaw === null) return null
    return linearSrgbToOklab(
      srgbToLinear(rRaw / 255),
      srgbToLinear(gRaw / 255),
      srgbToLinear(bRaw / 255),
    )
  }

  if (fn === 'color') {
    const parts = body.split(/\s+/).filter(Boolean)
    if (parts.length < 4) return null
    const space = parts[0]!
    const c1 = parseChannel(parts[1]!, 1)
    const c2 = parseChannel(parts[2]!, 1)
    const c3 = parseChannel(parts[3]!, 1)
    if (c1 === null || c2 === null || c3 === null) return null
    if (space === 'srgb') {
      return linearSrgbToOklab(srgbToLinear(c1), srgbToLinear(c2), srgbToLinear(c3))
    }
    if (space === 'srgb-linear') {
      return linearSrgbToOklab(c1, c2, c3)
    }
    if (space === 'display-p3') {
      const pr = srgbToLinear(c1)
      const pg = srgbToLinear(c2)
      const pb = srgbToLinear(c3)
      const r = 1.2249401 * pr - 0.2249401 * pg
      const g = -0.0420569 * pr + 1.0420569 * pg
      const b = -0.0196376 * pr - 0.0786361 * pg + 1.0982735 * pb
      return linearSrgbToOklab(r, g, b)
    }
    return null
  }

  if (fn === 'oklab') {
    const parts = body.split(/\s+/).filter(Boolean)
    if (parts.length < 3) return null
    const L = parseChannel(parts[0]!, 1)
    const a = parseChannel(parts[1]!, 0.4)
    const b = parseChannel(parts[2]!, 0.4)
    if (L === null || a === null || b === null) return null
    return { L, a, b }
  }

  if (fn === 'oklch') {
    const parts = body.split(/\s+/).filter(Boolean)
    if (parts.length < 3) return null
    const L = parseChannel(parts[0]!, 1)
    const c = parseChannel(parts[1]!, 0.4)
    const h = parseAngleRad(parts[2]!)
    if (L === null || c === null || h === null) return null
    return { L, a: c * Math.cos(h), b: c * Math.sin(h) }
  }

  return null
}

export interface PointerLightOptions {
  /** CSS selector matching lit surfaces inside the container. Defaults to `'[data-akari-lit]'`. */
  selector?: string
  /** Root attribute toggled for mouse/pen hover input. Defaults to `'data-akari-hover'`. */
  hoverAttribute?: string
  /** Distance outside a lit surface that excites its edge rim sweep. Defaults to `88`. */
  proximityPx?: number
  /** Outer radius in CSS pixels for the world-space soft surface glow field. Defaults to `210`. */
  softRadiusPx?: number
  /** Smooth fade-out duration in ms when the pointer leaves the container (`0` resets synchronously). Defaults to `160`. */
  leaveDecayMs?: number
  /** Fade-out buffer duration in ms for fast container edge rim sweeps (`0` disables). Defaults to `240`. */
  rimFadeMs?: number
  /** Pointer speed in px/s at or below which rim sweeps use zero fade-out buffer. Defaults to `500`. */
  rimSlowSpeedPxPerSec?: number
  /** Pointer speed in px/s at or above which rim sweeps use the full fade-out buffer. Defaults to `1200`. */
  rimFastSpeedPxPerSec?: number
}

interface WrittenLight {
  x?: number
  y?: number
  rimX?: number
  rimY?: number
  rx?: number
  ry?: number
  sx?: number
  sy?: number
  soft?: number
  ex?: number
  ey?: number
  alpha?: number
  mid?: number
  sheen?: number
  opacity?: number
  bleed?: string
  bleedMix?: number
  lastSoftWriteAt?: number
  rimTransform?: string
  rimOpacity?: string
  haloTransform?: string
  haloOpacity?: string
  sheenTransform?: string
  sheenOpacity?: string
  focusMaskPos?: string
}

interface RimState {
  value: number
  target: number
  rimX: number
  rimY: number
  targetRimX: number
  targetRimY: number
  rx: number
  ry: number
  ex: number
  ey: number
  trailFast: number
  lastStepAt: number
}

/**
 * Tracks mouse/pen pointer position in a batched read-before-write rAF loop and
 * writes `--akari-light-x` / `--akari-light-y`, perimeter-snapped rim-glow
 * coordinates (`--akari-light-edge-x`, `--akari-light-edge-y`), and
 * proximity-eased excitation intensities onto surfaces whose edges are brushed
 * by the pointer. Pauses automatically while `data-akari-vt-capturing` is active.
 */
export function usePointerLight(
  surface: Readonly<Ref<HTMLElement | null>>,
  options?: PointerLightOptions,
): void {
  const selector = options?.selector ?? DEFAULT_LIT_SELECTOR
  const ancestorClasses = extractAncestorClasses(selector)
  const hoverAttribute = options?.hoverAttribute ?? POINTER_HOVER_ATTRIBUTE
  const proximityPx = Math.max(0, options?.proximityPx ?? DEFAULT_LIGHT_PROXIMITY_PX)
  const softRadiusPx = Math.max(0, options?.softRadiusPx ?? DEFAULT_SOFT_RADIUS_PX)
  const leaveDecayMs = Math.max(0, options?.leaveDecayMs ?? 160)
  const rimFadeMs = Math.max(0, options?.rimFadeMs ?? DEFAULT_RIM_FADE_MS)
  const rimSlowSpeed = Math.max(0, options?.rimSlowSpeedPxPerSec ?? DEFAULT_RIM_SLOW_SPEED_PX_S)
  const rimFastSpeed = Math.max(
    rimSlowSpeed + 1,
    options?.rimFastSpeedPxPerSec ?? DEFAULT_RIM_FAST_SPEED_PX_S,
  )
  const maxReach = Math.max(proximityPx, softRadiusPx)
  const softFullPx = softRadiusPx * (150 / 210)

  interface DecaySnapshot {
    soft: number
    alpha: number
    mid: number
    sheen: number
    opacity: number
    bleedMix: number
  }

  let frame = 0
  let decayFrame = 0
  let decayStartAt = -1
  let rimTrailFrame = 0
  let settleRampFrame = 0
  let settleRampStartAt = -1
  let settleRampDurationMs = 0
  let settleGain = 1
  let wasLightSettling = false
  let pointer: { target: Element; x: number; y: number } | null = null
  let prevPointer: { x: number; y: number; at: number } | null = null
  let pointerSpeed = 0
  let lastClientPos: { x: number; y: number } | null = null
  let pointerInsideScope = false
  let attached: HTMLElement | null = null
  let lastHoverState: boolean | null = null
  const tracked = new Set<HTMLElement>()
  const nearViewport = new Set<HTMLElement>()
  const rectCache = new Map<HTMLElement, DOMRect>()
  const colorCache = new Map<HTMLElement, { color: OklabColor | null; readAt: number }>()
  const litSet = new Set<HTMLElement>()
  const hoveredSet = new Set<HTMLElement>()
  const rimStates = new Map<HTMLElement, RimState>()
  const decaySnapshots = new Map<HTMLElement, DecaySnapshot>()
  const lastWritten = new WeakMap<HTMLElement, WrittenLight>()
  const rigCache = new WeakMap<HTMLElement, LightRig>()
  let rectsDirty = true
  let lastRectReadAt = 0
  let lastApplyAt = 0
  let lastTrailStepAt = 0
  let rebuildScheduled = false
  let rebuildDeferred = false

  function resolveRig(element: HTMLElement): LightRig | null {
    if (!element.hasAttribute(LIGHT_RIG_ATTRIBUTE)) return null
    const cached = rigCache.get(element)
    if (
      cached &&
      (!cached.haloSpot || cached.haloSpot.isConnected) &&
      (!cached.rimSpot || cached.rimSpot.isConnected) &&
      (!cached.sheenLayer || cached.sheenLayer.isConnected) &&
      (!cached.sheenSpot || cached.sheenSpot.isConnected) &&
      (!cached.focus || cached.focus.isConnected)
    ) {
      return cached
    }
    const haloSpot = queryOwnedRigNode(element, 'data-akari-light-halo')
    const rimSpot = queryOwnedRigNode(element, 'data-akari-light-rim')
    const sheenLayer = queryOwnedRigNode(element, 'data-akari-light-sheen-layer')
    const sheenSpot = queryOwnedRigNode(element, 'data-akari-light-sheen')
    const focus = queryOwnedRigNode(element, 'data-akari-light-focus')
    const rig: LightRig = {
      haloSpot,
      haloOpacityScale: parseScaleAttr(haloSpot, 'data-akari-halo-opacity', 1),
      haloInset: parseScaleAttr(haloSpot, 'data-akari-halo-inset', 14),
      rimSpot,
      rimOpacityScale: parseScaleAttr(rimSpot, 'data-akari-rim-opacity', 1),
      sheenLayer,
      sheenSpot,
      sheenScale: parseScaleAttr(sheenSpot, 'data-akari-sheen-scale', 4),
      sheenOpacityScale: parseScaleAttr(sheenLayer, 'data-akari-sheen-opacity', 1),
      focus,
    }
    rigCache.set(element, rig)
    return rig
  }

  function writeRigBleed(
    rig: LightRig,
    bleed: string | undefined,
    bleedMix: number,
  ): void {
    const mixValue = bleedMix > 0 ? `${bleedMix}%` : '0%'
    for (const spot of [rig.rimSpot, rig.haloSpot, rig.sheenSpot]) {
      if (!spot) continue
      if (bleedMix > 0 && bleed) {
        spot.style.setProperty('--akari-light-bleed', bleed)
      }
      spot.style.setProperty('--akari-light-bleed-mix', mixValue)
    }
  }
  let lastRootDark = false
  let mutationObserver: MutationObserver | null = null
  let rootObserver: MutationObserver | null = null
  let resizeObserver: ResizeObserver | null = null
  let resizeDebounceTimer: ReturnType<typeof setTimeout> | undefined
  let intersectionObserver: IntersectionObserver | null = null

  function isInScope(element: HTMLElement): boolean {
    return (
      element === attached ||
      (element.parentElement?.closest(`[${LIGHT_SCOPE_ATTRIBUTE}]`) ?? null) === attached
    )
  }

  function ensureIntersectionObserver(): IntersectionObserver | null {
    if (intersectionObserver) return intersectionObserver
    if (typeof IntersectionObserver !== 'function') return null
    const margin = Math.max(240, maxReach + 32)
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const target = entry.target
          if (!(target instanceof HTMLElement)) continue
          if (!tracked.has(target)) {
            nearViewport.delete(target)
            intersectionObserver?.unobserve(target)
            continue
          }
          if (entry.isIntersecting) {
            if (!nearViewport.has(target)) {
              nearViewport.add(target)
              rectsDirty = true
            }
          } else {
            nearViewport.delete(target)
            rectCache.delete(target)
          }
        }
      },
      { rootMargin: `${margin}px` },
    )
    return intersectionObserver
  }

  function scheduleRebuild(): void {
    if (isLightSuppressed()) {
      rebuildDeferred = true
      return
    }
    if (rebuildScheduled) return
    rebuildScheduled = true
    const run = () => {
      if (!rebuildScheduled) return
      rebuildScheduled = false
      if (!attached) return
      if (isLightSuppressed()) {
        rebuildDeferred = true
        return
      }
      rebuildTracked()
    }
    if (typeof queueMicrotask === 'function') {
      queueMicrotask(run)
    } else {
      void Promise.resolve().then(run)
    }
  }

  function markRectsDirty(): void {
    rectsDirty = true
  }

  function resolveCandidateColor(element: HTMLElement, now: number): OklabColor | null {
    const cached = colorCache.get(element)
    if (cached && now - cached.readAt <= COLOR_CACHE_MAX_AGE_MS) {
      return cached.color
    }
    let color: OklabColor | null = null
    const inlineRaw =
      element.style.getPropertyValue('--akari-energy-probe') ||
      element.style.getPropertyValue('--akari-energy-shift') ||
      element.style.getPropertyValue('--akari-energy-source')
    if (inlineRaw) {
      color = parseCssColorToOklab(inlineRaw)
    }
    if (!color && typeof getComputedStyle === 'function') {
      const computed = getComputedStyle(element)
      for (const prop of [
        '--akari-energy-probe',
        '--akari-energy-shift',
        '--akari-energy-base',
        '--akari-energy-source',
      ]) {
        const raw = computed.getPropertyValue(prop)
        if (!raw) continue
        const parsed = parseCssColorToOklab(raw)
        if (parsed) {
          color = parsed
          break
        }
      }
    }
    colorCache.set(element, { color, readAt: now })
    return color
  }

  function resetRimIntensity(element: HTMLElement): void {
    rimStates.delete(element)
    element.removeAttribute(LIT_ACTIVE_ATTRIBUTE)
    const prev = lastWritten.get(element)
    const rig = resolveRig(element)
    if (rig) {
      if (rig.rimSpot && prev?.rimOpacity !== '0') {
        rig.rimSpot.style.opacity = '0'
      }
      if (rig.haloSpot && prev?.haloOpacity !== '0') {
        rig.haloSpot.style.opacity = '0'
      }
      if (prev) {
        lastWritten.set(element, {
          ...prev,
          alpha: 0,
          mid: 0,
          sheen: 0,
          opacity: 0,
          rimOpacity: '0',
          haloOpacity: '0',
        })
      }
      return
    }
    const wroteRim =
      prev !== undefined
        ? prev.alpha !== undefined || prev.opacity !== undefined || !isSoftOnlyElement(element)
        : !isSoftOnlyElement(element)
    if (wroteRim) {
      element.style.setProperty('--akari-light-alpha', '0%')
      element.style.setProperty('--akari-light-mid', '0%')
      element.style.setProperty('--akari-light-sheen', '0%')
      element.style.setProperty('--akari-light-opacity', '0')
    }
    if (prev) {
      lastWritten.set(element, {
        ...prev,
        ...(wroteRim
          ? {
              alpha: 0,
              mid: 0,
              sheen: 0,
              opacity: 0,
            }
          : {}),
      })
    }
  }

  function resetLightIntensity(element: HTMLElement): void {
    const prev = lastWritten.get(element)
    resetRimIntensity(element)
    element.removeAttribute(LIT_HOVER_ATTRIBUTE)
    const rig = resolveRig(element)
    if (rig) {
      if (rig.sheenLayer && prev?.sheenOpacity !== '0') {
        rig.sheenLayer.style.opacity = '0'
      }
      if ((prev?.bleedMix ?? 0) !== 0) {
        writeRigBleed(rig, undefined, 0)
      }
      lastWritten.delete(element)
      return
    }
    element.style.setProperty('--akari-light-soft', '0')
    element.style.setProperty('--akari-light-bleed-mix', '0%')
    lastWritten.delete(element)
  }

  function cancelRimTrails(): void {
    if (rimTrailFrame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rimTrailFrame)
    }
    rimTrailFrame = 0
  }

  function resetPointerVelocity(): void {
    prevPointer = null
    pointerSpeed = 0
    lastApplyAt = 0
    lastTrailStepAt = 0
  }

  function writeRim(element: HTMLElement, state: RimState): void {
    const prev = lastWritten.get(element) ?? {}
    const alpha = Math.round(state.value * 38)
    const mid = Math.round(state.value * 24)
    const sheen = Math.round(state.value * 100) / 10
    const opacity = Math.round(state.value * 100) / 100
    const rimX = Math.round(state.rimX)
    const rimY = Math.round(state.rimY)
    const sx = Math.round((state.rx / 136) * 1000) / 1000
    const sy = Math.round((state.ry / 136) * 1000) / 1000

    const rig = resolveRig(element)
    if (rig) {
      let rimTransform = prev.rimTransform
      let rimOpacity = prev.rimOpacity
      let haloTransform = prev.haloTransform
      let haloOpacity = prev.haloOpacity

      if (rig.rimSpot) {
        rimTransform = `translate3d(${rimX - 52}px,${rimY - 52}px,0) scale(${Math.round(sx * 3000) / 1000},${Math.round(sy * 3000) / 1000})`
        rimOpacity = String(Math.round(opacity * rig.rimOpacityScale * 1000) / 1000)
        if (prev.rimTransform !== rimTransform) rig.rimSpot.style.transform = rimTransform
        if (prev.rimOpacity !== rimOpacity) rig.rimSpot.style.opacity = rimOpacity
      }

      if (rig.haloSpot) {
        haloTransform = `translate3d(${rimX + rig.haloInset - 52}px,${rimY + rig.haloInset - 52}px,0) scale(${Math.round(sx * 2800) / 1000},${Math.round(sy * 2800) / 1000})`
        haloOpacity = String(Math.round(opacity * rig.haloOpacityScale * 1000) / 1000)
        if (prev.haloTransform !== haloTransform) rig.haloSpot.style.transform = haloTransform
        if (prev.haloOpacity !== haloOpacity) rig.haloSpot.style.opacity = haloOpacity
      }

      if (!element.hasAttribute(LIT_ACTIVE_ATTRIBUTE)) {
        element.setAttribute(LIT_ACTIVE_ATTRIBUTE, '')
      }
      lastWritten.set(element, {
        ...prev,
        rimX,
        rimY,
        rx: state.rx,
        ry: state.ry,
        sx,
        sy,
        ex: state.ex,
        ey: state.ey,
        alpha,
        mid,
        sheen,
        opacity,
        rimTransform,
        rimOpacity,
        haloTransform,
        haloOpacity,
      })
      return
    }

    const style = element.style
    if (prev.rimX !== rimX) style.setProperty('--akari-light-rim-x', `${rimX}px`)
    if (prev.rimY !== rimY) style.setProperty('--akari-light-rim-y', `${rimY}px`)
    if (prev.rx !== state.rx) style.setProperty('--akari-light-rx', `${state.rx}px`)
    if (prev.ry !== state.ry) style.setProperty('--akari-light-ry', `${state.ry}px`)
    if (prev.sx !== sx) style.setProperty('--akari-light-sx', `${sx}`)
    if (prev.sy !== sy) style.setProperty('--akari-light-sy', `${sy}`)
    if (prev.ex !== state.ex) style.setProperty('--akari-light-edge-x', `${state.ex}px`)
    if (prev.ey !== state.ey) style.setProperty('--akari-light-edge-y', `${state.ey}px`)
    if (prev.alpha !== alpha) style.setProperty('--akari-light-alpha', `${alpha}%`)
    if (prev.mid !== mid) style.setProperty('--akari-light-mid', `${mid}%`)
    if (prev.sheen !== sheen) style.setProperty('--akari-light-sheen', `${sheen.toFixed(1)}%`)
    if (prev.opacity !== opacity) style.setProperty('--akari-light-opacity', `${opacity}`)

    if (!element.hasAttribute(LIT_ACTIVE_ATTRIBUTE)) {
      element.setAttribute(LIT_ACTIVE_ATTRIBUTE, '')
    }
    lastWritten.set(element, {
      ...prev,
      rimX,
      rimY,
      rx: state.rx,
      ry: state.ry,
      sx,
      sy,
      ex: state.ex,
      ey: state.ey,
      alpha,
      mid,
      sheen,
      opacity,
    })
  }

  function advanceRimState(
    element: HTMLElement,
    state: RimState,
    lx: number,
    ly: number,
    now: number,
    fastFactor: number,
  ): { active: boolean; trailing: boolean } {
    const effectiveFast = Math.max(fastFactor, state.trailFast)
    if (effectiveFast === 0 || rimFadeMs <= 0 || prefersReducedMotion()) {
      state.value = state.target
      state.rimX = lx
      state.rimY = ly
      state.targetRimX = lx
      state.targetRimY = ly
      state.trailFast = 0
      state.lastStepAt = now
      if (state.target <= 0.004) {
        resetRimIntensity(element)
        return { active: false, trailing: false }
      }
      rimStates.set(element, state)
      writeRim(element, state)
      return { active: true, trailing: false }
    }

    const prevTrailFast = state.trailFast
    state.trailFast = effectiveFast
    const rawDt = Math.max(0, now - state.lastStepAt)
    const stepDt = prevTrailFast === 0 ? Math.min(rawDt, 16) : rawDt
    state.lastStepAt = now

    const prevValue = state.value
    if (state.target > state.value) {
      const tau = Math.max(1, rimFadeMs * 0.22 * effectiveFast)
      const k = stepDt > 0 ? 1 - Math.exp(-stepDt / tau) : 0
      state.value = state.value + (state.target - state.value) * k
    } else if (state.target < state.value) {
      const tau = Math.max(1, (rimFadeMs * effectiveFast) / 3.8)
      const k = stepDt > 0 ? 1 - Math.exp(-stepDt / tau) : 0
      state.value = state.value + (state.target - state.value) * k
    }

    if (state.target > 0.004) {
      state.targetRimX = lx
      state.targetRimY = ly
      if (prevValue <= 0.01) {
        state.rimX = lx
        state.rimY = ly
      } else {
        const posTau = Math.max(1, 28 * effectiveFast)
        const posK = stepDt > 0 ? 1 - Math.exp(-stepDt / posTau) : 0
        state.rimX = state.rimX + (state.targetRimX - state.rimX) * posK
        state.rimY = state.rimY + (state.targetRimY - state.rimY) * posK
      }
    }

    if (state.target <= 0.004 && state.value <= 0.008) {
      resetRimIntensity(element)
      return { active: false, trailing: false }
    }

    const valueSettled = Math.abs(state.value - state.target) <= 0.004
    const posSettled =
      state.target <= 0.004 ||
      (Math.abs(state.rimX - state.targetRimX) <= 0.5 &&
        Math.abs(state.rimY - state.targetRimY) <= 0.5)

    if (valueSettled && posSettled) {
      state.value = state.target
      if (state.target > 0.004) {
        state.rimX = state.targetRimX
        state.rimY = state.targetRimY
      }
      state.trailFast = 0
      rimStates.set(element, state)
      writeRim(element, state)
      return { active: true, trailing: false }
    }

    rimStates.set(element, state)
    writeRim(element, state)
    return { active: true, trailing: true }
  }

  function stepRimTrails(frameNow: number): void {
    rimTrailFrame = 0
    if (isGpuTierBad() || isLightSuppressed() || rimFadeMs <= 0 || prefersReducedMotion()) {
      clearLit()
      return
    }
    const now =
      typeof frameNow === 'number' && Number.isFinite(frameNow)
        ? frameNow
        : typeof performance !== 'undefined'
          ? performance.now()
          : Date.now()
    if (
      lastTrailStepAt > 0 &&
      now - lastTrailStepAt > 0 &&
      now - lastTrailStepAt < FAST_FRAME_MIN_INTERVAL_MS
    ) {
      if (typeof requestAnimationFrame === 'function') {
        rimTrailFrame = requestAnimationFrame(stepRimTrails)
      }
      return
    }
    lastTrailStepAt = now
    let hasActiveTrails = false
    for (const [element, state] of Array.from(rimStates.entries())) {
      if (!element.isConnected || !tracked.has(element)) {
        litSet.delete(element)
        resetRimIntensity(element)
        continue
      }
      if (state.trailFast <= 0) continue
      const result = advanceRimState(
        element,
        state,
        state.targetRimX,
        state.targetRimY,
        now,
        0,
      )
      if (!result.active) {
        litSet.delete(element)
      } else {
        litSet.add(element)
      }
      if (result.trailing) {
        hasActiveTrails = true
      }
    }
    if (hasActiveTrails && !frame && !decayFrame && typeof requestAnimationFrame === 'function') {
      rimTrailFrame = requestAnimationFrame(stepRimTrails)
    }
  }

  function cancelDecay(): void {
    if (decayFrame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(decayFrame)
    }
    decayFrame = 0
    decayStartAt = -1
    decaySnapshots.clear()
  }

  function cancelDecayFor(element: HTMLElement): void {
    decaySnapshots.delete(element)
    if (decaySnapshots.size === 0 && decayFrame) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(decayFrame)
      }
      decayFrame = 0
      decayStartAt = -1
    }
  }

  function cancelSettleRamp(): void {
    if (settleRampFrame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(settleRampFrame)
    }
    settleRampFrame = 0
    settleRampStartAt = -1
    settleRampDurationMs = 0
    settleGain = 1
  }

  function resolveActivePointer(): { target: Element; x: number; y: number } | null {
    if (!pointerInsideScope || !attached) return null
    if (lastHoverState === true && lastClientPos && typeof document !== 'undefined') {
      const hit =
        typeof document.elementFromPoint === 'function'
          ? document.elementFromPoint(lastClientPos.x, lastClientPos.y)
          : null
      if (hit instanceof Element) {
        if (hit.closest(`[${LIGHT_SCOPE_ATTRIBUTE}]`) !== attached) {
          return null
        }
        return { target: hit, x: lastClientPos.x, y: lastClientPos.y }
      }
      return { target: attached, x: lastClientPos.x, y: lastClientPos.y }
    }
    if (
      pointer &&
      pointer.target.isConnected &&
      pointer.target.closest(`[${LIGHT_SCOPE_ATTRIBUTE}]`) === attached
    ) {
      return pointer
    }
    return null
  }

  function stepSettleRamp(now: number): void {
    settleRampFrame = 0
    if (isGpuTierBad() || isLightSuppressed()) {
      settleGain = 0
      if (isGpuTierBad()) clearLit()
      return
    }
    if (settleRampStartAt < 0) settleRampStartAt = now
    const duration = settleRampDurationMs
    const t = duration > 0 ? Math.min(1, Math.max(0, (now - settleRampStartAt) / duration)) : 1
    settleGain = t >= 1 ? 1 : 1 - Math.pow(1 - t, 3)

    const active = resolveActivePointer()
    if (active) {
      pointer = active
      apply()
    }

    if (t < 1 && typeof requestAnimationFrame === 'function') {
      settleRampFrame = requestAnimationFrame(stepSettleRamp)
    } else {
      settleRampStartAt = -1
      settleRampDurationMs = 0
      settleGain = 1
      wasLightSettling = false
    }
  }

  function syncGpuTierState(): void {
    if (isGpuTierBad()) {
      if (frame && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(frame)
        frame = 0
      }
      cancelDecay()
      cancelSettleRamp()
      cancelRimTrails()
      resetPointerVelocity()
      pointer = null
      pointerInsideScope = false
      clearLit()
      if (typeof document !== 'undefined') {
        document.documentElement.removeAttribute(hoverAttribute)
      }
      lastHoverState = null
      rebuildDeferred = true
      return
    }
    if ((rebuildDeferred || tracked.size === 0) && attached) {
      rebuildDeferred = false
      rebuildTracked()
    }
  }

  function syncLightSettleState(): void {
    if (isGpuTierBad()) {
      syncGpuTierState()
      return
    }
    const vtCapturing =
      typeof document !== 'undefined' &&
      document.documentElement.hasAttribute(VT_CAPTURING_ATTRIBUTE)
    const phase = getLightSettlePhase()
    if (!vtCapturing && phase !== 'flight' && rebuildDeferred) {
      rebuildDeferred = false
      if (attached) rebuildTracked()
    }
    if (isLightSuppressed()) {
      if (phase === 'flight' || phase === 'hold') {
        wasLightSettling = true
      }
      if (frame && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(frame)
        frame = 0
      }
      cancelDecay()
      cancelRimTrails()
      resetPointerVelocity()
      if (settleRampFrame && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(settleRampFrame)
        settleRampFrame = 0
      }
      settleRampStartAt = -1
      settleRampDurationMs = 0
      settleGain = 0
      pointer = null
      clearLit()
      rectsDirty = true
      return
    }

    if (phase === 'fade') {
      wasLightSettling = true
      cancelDecay()
      if (settleRampFrame && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(settleRampFrame)
        settleRampFrame = 0
      }
      rebuildTracked()
      if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
        cancelSettleRamp()
        wasLightSettling = false
        const active = resolveActivePointer()
        if (active) {
          pointer = active
          apply()
        }
        return
      }
      settleRampDurationMs = getLightSettleFadeMs()
      settleRampStartAt = -1
      settleGain = 0
      const active = resolveActivePointer()
      if (active) {
        pointer = active
        apply()
      }
      settleRampFrame = requestAnimationFrame(stepSettleRamp)
      return
    }

    if (wasLightSettling) {
      wasLightSettling = false
      cancelSettleRamp()
      rectsDirty = true
      const active = resolveActivePointer()
      if (active) {
        pointer = active
        apply()
      }
    } else {
      settleGain = 1
    }
  }

  function clearLit(): void {
    cancelRimTrails()
    lastApplyAt = 0
    lastTrailStepAt = 0
    const active = new Set<HTMLElement>([...hoveredSet, ...litSet, ...rimStates.keys()])
    for (const element of active) {
      resetLightIntensity(element)
    }
    rimStates.clear()
    hoveredSet.clear()
    litSet.clear()
  }

  function stepDecay(now: number): void {
    decayFrame = 0
    if (isGpuTierBad()) {
      decaySnapshots.clear()
      decayStartAt = -1
      clearLit()
      return
    }
    if (decaySnapshots.size === 0) {
      decayStartAt = -1
      return
    }
    if (decayStartAt < 0) decayStartAt = now
    const t = leaveDecayMs > 0 ? Math.min(1, Math.max(0, (now - decayStartAt) / leaveDecayMs)) : 1
    if (t >= 1) {
      decaySnapshots.clear()
      decayStartAt = -1
      clearLit()
      return
    }
    const factor = 1 - t * t * (3 - 2 * t)
    for (const [element, snap] of decaySnapshots) {
      const soft = Math.round(snap.soft * factor * 100) / 100
      const alpha = Math.round(snap.alpha * factor)
      const mid = Math.round(snap.mid * factor)
      const sheen = Math.round(snap.sheen * factor * 10) / 10
      const opacity = Math.round(snap.opacity * factor * 100) / 100
      const bleedMix = Math.round(snap.bleedMix * factor)

      const rig = resolveRig(element)
      if (rig) {
        const rimOpacity = String(Math.round(opacity * rig.rimOpacityScale * 1000) / 1000)
        const haloOpacity = String(Math.round(opacity * rig.haloOpacityScale * 1000) / 1000)
        const sheenOpacity = String(Math.round(soft * rig.sheenOpacityScale * 1000) / 1000)
        if (rig.rimSpot) rig.rimSpot.style.opacity = rimOpacity
        if (rig.haloSpot) rig.haloSpot.style.opacity = haloOpacity
        if (rig.sheenLayer) rig.sheenLayer.style.opacity = sheenOpacity
        if (snap.bleedMix > 0) writeRigBleed(rig, undefined, bleedMix)
        const prev = lastWritten.get(element) ?? {}
        lastWritten.set(element, {
          ...prev,
          soft,
          alpha,
          mid,
          sheen,
          opacity,
          bleedMix,
          rimOpacity,
          haloOpacity,
          sheenOpacity,
        })
        continue
      }

      element.style.setProperty('--akari-light-soft', `${soft}`)
      element.style.setProperty('--akari-light-alpha', `${alpha}%`)
      element.style.setProperty('--akari-light-mid', `${mid}%`)
      element.style.setProperty('--akari-light-sheen', `${sheen.toFixed(1)}%`)
      element.style.setProperty('--akari-light-opacity', `${opacity}`)
      element.style.setProperty('--akari-light-bleed-mix', `${bleedMix}%`)

      const prev = lastWritten.get(element) ?? {}
      lastWritten.set(element, { ...prev, soft, alpha, mid, sheen, opacity, bleedMix })
    }
    if (typeof requestAnimationFrame === 'function') {
      decayFrame = requestAnimationFrame(stepDecay)
    }
  }

  function startDecay(): void {
    cancelDecay()
    cancelRimTrails()
    const active = new Set<HTMLElement>([...hoveredSet, ...litSet])
    if (
      leaveDecayMs <= 0 ||
      active.size === 0 ||
      prefersReducedMotion() ||
      typeof requestAnimationFrame !== 'function'
    ) {
      clearLit()
      return
    }
    for (const element of active) {
      const prev = lastWritten.get(element)
      decaySnapshots.set(element, {
        soft: prev?.soft ?? 0,
        alpha: prev?.alpha ?? 0,
        mid: prev?.mid ?? 0,
        sheen: prev?.sheen ?? 0,
        opacity: prev?.opacity ?? 0,
        bleedMix: prev?.bleedMix ?? 0,
      })
    }
    decayStartAt = -1
    decayFrame = requestAnimationFrame(stepDecay)
  }

  function rebuildTracked(): void {
    if (isGpuTierBad()) {
      const io = intersectionObserver
      for (const element of new Set<HTMLElement>([...tracked, ...litSet, ...hoveredSet])) {
        tracked.delete(element)
        io?.unobserve(element)
        nearViewport.delete(element)
        rectCache.delete(element)
        colorCache.delete(element)
        cancelDecayFor(element)
        litSet.delete(element)
        hoveredSet.delete(element)
        resetLightIntensity(element)
      }
      rebuildDeferred = true
      return
    }
    const nextTracked = new Set<HTMLElement>()

    if (attached) {
      if (attached.matches(selector)) {
        nextTracked.add(attached)
      }
      for (const element of attached.querySelectorAll<HTMLElement>(selector)) {
        if (isInScope(element)) {
          nextTracked.add(element)
        }
      }
    }

    const io = attached ? ensureIntersectionObserver() : null
    let changed = false

    const previous = new Set<HTMLElement>([...tracked, ...litSet, ...hoveredSet])
    for (const element of previous) {
      if (!nextTracked.has(element)) {
        if (tracked.delete(element)) {
          changed = true
          io?.unobserve(element)
        }
        nearViewport.delete(element)
        rectCache.delete(element)
        colorCache.delete(element)
        cancelDecayFor(element)
        litSet.delete(element)
        hoveredSet.delete(element)
        resetLightIntensity(element)
      }
    }

    for (const element of nextTracked) {
      if (!tracked.has(element)) {
        tracked.add(element)
        changed = true
        if (io) {
          nearViewport.add(element)
          io.observe(element)
        }
      }
    }

    if (changed) {
      rectsDirty = true
    }
  }

  function detachObservers(): void {
    rebuildScheduled = false
    rebuildDeferred = false
    mutationObserver?.disconnect()
    mutationObserver = null
    rootObserver?.disconnect()
    rootObserver = null
    resizeObserver?.disconnect()
    resizeObserver = null
    if (resizeDebounceTimer !== undefined) {
      clearTimeout(resizeDebounceTimer)
      resizeDebounceTimer = undefined
    }
    intersectionObserver?.disconnect()
    intersectionObserver = null
    nearViewport.clear()
  }

  function nodeAffectsTracked(node: Node): boolean {
    if (node.nodeType !== 1) return false
    const el = node as HTMLElement
    if (
      tracked.has(el) ||
      el.hasAttribute(LIGHT_SCOPE_ATTRIBUTE) ||
      el.matches(selector)
    ) {
      return true
    }
    if (
      el.querySelector(`[${LIGHT_SCOPE_ATTRIBUTE}]`) !== null ||
      el.querySelector(selector) !== null
    ) {
      return true
    }
    for (const existing of tracked) {
      if (el.contains(existing)) return true
    }
    return false
  }

  function attributeMutationAffectsTracked(record: MutationRecord): boolean {
    const attr = record.attributeName
    if (
      attr === 'data-akari-energy' ||
      attr === 'data-akari-energy-m3e' ||
      attr === LIGHT_SCOPE_ATTRIBUTE
    ) {
      return true
    }
    if (!(record.target instanceof HTMLElement)) return false
    const el = record.target
    const wasTracked = tracked.has(el)
    const nowTracked = el.matches(selector) && isInScope(el)
    if (wasTracked !== nowTracked) return true
    if (attr === 'class' && ancestorClasses.size > 0) {
      if (classStringContainsAny(record.oldValue, ancestorClasses)) return true
      for (const cls of ancestorClasses) {
        if (el.classList.contains(cls)) return true
      }
    }
    return false
  }

  function attachObservers(element: HTMLElement): void {
    detachObservers()
    const io = ensureIntersectionObserver()
    if (io) {
      for (const trackedEl of tracked) {
        nearViewport.add(trackedEl)
        io.observe(trackedEl)
      }
    }
    if (typeof MutationObserver !== 'undefined') {
      const simpleAttr = /^\[([a-zA-Z0-9_-]+)\]$/.exec(selector.trim())?.[1]
      const watchClass = selector.includes('.')
      const attributeFilter = simpleAttr
        ? [simpleAttr, LIGHT_SCOPE_ATTRIBUTE]
        : [
            ...(watchClass ? ['class'] : []),
            'data-akari-lit',
            'data-akari-lit-mode',
            'data-akari-energy',
            'data-akari-energy-m3e',
            'disabled',
            'disabled-interactive',
            LIGHT_SCOPE_ATTRIBUTE,
          ]
      mutationObserver = new MutationObserver((records) => {
        if (isLightSuppressed()) {
          rebuildDeferred = true
          return
        }
        for (const record of records) {
          if (record.type === 'attributes') {
            if (attributeMutationAffectsTracked(record)) {
              scheduleRebuild()
              return
            }
            continue
          }
          if (record.type === 'childList') {
            for (const added of record.addedNodes) {
              if (nodeAffectsTracked(added)) {
                scheduleRebuild()
                return
              }
            }
            for (const removed of record.removedNodes) {
              if (nodeAffectsTracked(removed)) {
                scheduleRebuild()
                return
              }
            }
          }
        }
      })
      mutationObserver.observe(element, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter,
        attributeOldValue: watchClass,
      })
      if (typeof document !== 'undefined') {
        lastRootDark = document.documentElement.classList.contains('dark')
        rootObserver = new MutationObserver((records) => {
          let colorDirty = false
          let settleDirty = false
          let gpuTierDirty = false
          for (const record of records) {
            const attr = record.attributeName
            if (attr === GPU_TIER_ATTRIBUTE) {
              gpuTierDirty = true
            } else if (attr === VT_CAPTURING_ATTRIBUTE || attr === LIGHT_SETTLE_ATTRIBUTE) {
              settleDirty = true
            } else if (attr === 'class') {
              const isDark = document.documentElement.classList.contains('dark')
              if (isDark !== lastRootDark) {
                lastRootDark = isDark
                colorDirty = true
              }
            } else {
              colorDirty = true
            }
          }
          if (colorDirty) colorCache.clear()
          if (gpuTierDirty) syncGpuTierState()
          if (settleDirty) syncLightSettleState()
        })
        rootObserver.observe(document.documentElement, {
          subtree: false,
          attributes: true,
          attributeFilter: [
            'class',
            'style',
            'scheme',
            'data-theme',
            GPU_TIER_ATTRIBUTE,
            VT_CAPTURING_ATTRIBUTE,
            LIGHT_SETTLE_ATTRIBUTE,
          ],
        })
      }
    }
    if (typeof ResizeObserver !== 'undefined') {
      let lastRootWidth = element.clientWidth
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0]
        const nextWidth =
          entry?.borderBoxSize?.[0]?.inlineSize ??
          entry?.contentRect?.width ??
          element.clientWidth
        if (Math.abs(nextWidth - lastRootWidth) > 0.5) {
          lastRootWidth = nextWidth
          if (resizeDebounceTimer !== undefined) {
            clearTimeout(resizeDebounceTimer)
            resizeDebounceTimer = undefined
          }
          markRectsDirty()
          return
        }
        if (resizeDebounceTimer !== undefined) {
          clearTimeout(resizeDebounceTimer)
        }
        resizeDebounceTimer = setTimeout(() => {
          resizeDebounceTimer = undefined
          markRectsDirty()
        }, 100)
      })
      resizeObserver.observe(element)
    }
  }

  function refreshRects(now: number): void {
    const activeSet = intersectionObserver ? nearViewport : tracked
    for (const element of activeSet) {
      if (!element.isConnected) {
        tracked.delete(element)
        nearViewport.delete(element)
        intersectionObserver?.unobserve(element)
        rectCache.delete(element)
        const wasLit = litSet.delete(element)
        const wasHovered = hoveredSet.delete(element)
        if (wasLit || wasHovered) {
          resetLightIntensity(element)
        }
        continue
      }
      rectCache.set(element, element.getBoundingClientRect())
    }
    rectsDirty = false
    lastRectReadAt = now
  }

  function apply(frameNow?: number): void {
    frame = 0
    if (isGpuTierBad()) {
      clearLit()
      return
    }
    if (!pointer || isLightSuppressed()) return
    const { target, x, y } = pointer
    const gain = settleGain

    const now =
      typeof frameNow === 'number' && Number.isFinite(frameNow)
        ? frameNow
        : typeof performance !== 'undefined'
          ? performance.now()
          : Date.now()

    if (
      pointerSpeed > FAST_SWEEP_SPEED_PX_S &&
      gain >= 1 &&
      lastApplyAt > 0 &&
      now - lastApplyAt > 0 &&
      now - lastApplyAt < FAST_FRAME_MIN_INTERVAL_MS
    ) {
      if (typeof requestAnimationFrame === 'function') {
        frame = requestAnimationFrame(apply)
      }
      return
    }
    lastApplyAt = now

    if (rebuildScheduled || rebuildDeferred) {
      rebuildScheduled = false
      rebuildDeferred = false
      if (attached) rebuildTracked()
    }

    const ancestors = new Map<HTMLElement, number>()
    let rank = 0
    let walkNode: HTMLElement | null =
      target instanceof HTMLElement ? target : target.parentElement
    while (walkNode) {
      if (
        tracked.has(walkNode) ||
        ((tracked.size === 0 || walkNode.hasAttribute('data-akari-lit')) &&
          walkNode.matches(selector))
      ) {
        if (!ancestors.has(walkNode)) {
          ancestors.set(walkNode, rank)
          rank += 1
        }
        if (!tracked.has(walkNode)) {
          tracked.add(walkNode)
          if (intersectionObserver) {
            nearViewport.add(walkNode)
            intersectionObserver.observe(walkNode)
          }
          rectsDirty = true
        }
      }
      if (walkNode === attached) break
      walkNode = walkNode.parentElement
    }

    if (rectsDirty || now - lastRectReadAt > RECT_CACHE_MAX_AGE_MS) {
      refreshRects(now)
    }

    if (prevPointer) {
      const dt = now - prevPointer.at
      if (dt > 0) {
        const instantSpeed =
          Math.hypot(x - prevPointer.x, y - prevPointer.y) * (1000 / Math.max(dt, 4))
        if (dt > 180) {
          pointerSpeed = instantSpeed
        } else if (instantSpeed >= pointerSpeed) {
          pointerSpeed = instantSpeed
        } else {
          const decay = Math.exp(-dt / 110)
          pointerSpeed = pointerSpeed * decay + instantSpeed * (1 - decay)
        }
      }
    }
    prevPointer = { x, y, at: now }

    let fastFactor = 0
    if (rimFadeMs > 0 && !prefersReducedMotion() && pointerSpeed > rimSlowSpeed) {
      const u = Math.min(
        1,
        Math.max(0, (pointerSpeed - rimSlowSpeed) / Math.max(1, rimFastSpeed - rimSlowSpeed)),
      )
      fastFactor = u * u * (3 - 2 * u)
    }

    const vw = typeof window !== 'undefined' ? window.innerWidth : 0
    const vh = typeof window !== 'undefined' ? window.innerHeight : 0
    const hasViewport = vw > 0 && vh > 0

    interface LightCandidate {
      element: HTMLElement
      lx: number
      ly: number
      rawLx: number
      rawLy: number
      W: number
      H: number
      rx: number
      ry: number
      rCorner: number
      vx: number
      vy: number
      vLen: number
      rawEdge: number
      soft: number
      emit: number
      softOnly: boolean
      color: OklabColor | null
    }

    const candidates: LightCandidate[] = []
    let totalEdge = 0

    // Pass 1: Evaluate world-space soft field and perimeter rim candidates.
    const evalSet = intersectionObserver
      ? new Set<HTMLElement>([...nearViewport, ...ancestors.keys()])
      : tracked
    for (const element of evalSet) {
      let box = rectCache.get(element)
      if (!box) {
        if (!element.isConnected) {
          tracked.delete(element)
          nearViewport.delete(element)
          continue
        }
        box = element.getBoundingClientRect()
        rectCache.set(element, box)
      }

      const ancestorRank = ancestors.get(element)
      const isAncestor = ancestorRank !== undefined
      if (
        !isAncestor &&
        hasViewport &&
        (box.bottom + maxReach < 0 ||
          box.top - maxReach > vh ||
          box.right + maxReach < 0 ||
          box.left - maxReach > vw)
      ) {
        continue
      }

      const hasSize = box.width > 0 || box.height > 0
      const dx = x < box.left ? box.left - x : x > box.right ? x - box.right : 0
      const dy = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0
      const outDist = Math.hypot(dx, dy)

      if (!isAncestor && !(hasSize && outDist <= maxReach)) {
        continue
      }

      const rawLx = x - box.left
      const rawLy = y - box.top
      const lx = Math.round(rawLx)
      const ly = Math.round(rawLy)

      // World-space continuous soft glow field (no ancestor attenuation or flux split).
      let soft: number
      if (outDist <= softFullPx) {
        soft = 1
      } else if (outDist < softRadiusPx) {
        const tailT = (softRadiusPx - outDist) / Math.max(1, softRadiusPx - softFullPx)
        soft = Math.round(tailT * tailT * (3 - 2 * tailT) * 100) / 100
      } else {
        soft = 0
      }

      // Scale rim ellipse axes and trigger distances proportionally to container size.
      const W = Math.max(1, box.width)
      const H = Math.max(1, box.height)
      const rx = Math.round(Math.min(136, Math.max(38, W * 0.9)))
      const ry = Math.round(Math.min(136, Math.max(38, H * 0.9)))
      const minAxis = Math.min(rx, ry)
      const outerReach =
        proximityPx > 0 ? Math.min(proximityPx, Math.max(32, Math.round(minAxis * 1.05))) : 0
      const innerReach = Math.max(proximityPx, minAxis)
      const rCorner = Math.min(20, W * 0.5, H * 0.5)
      const qx = Math.abs(rawLx - W * 0.5) - (W * 0.5 - rCorner)
      const qy = Math.abs(rawLy - H * 0.5) - (H * 0.5 - rCorner)
      const sdf =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
        Math.min(Math.max(qx, qy), 0) -
        rCorner
      const roundedOutDist = sdf > 0 ? sdf : 0
      const inDepth = sdf < 0 ? -sdf : 0

      // Keep projected edge-x/y populated for contour-snapped callers.
      const rNav = Math.min(68, W * 0.46, H * 0.46)
      const cxNav = Math.min(Math.max(rawLx, rNav), W - rNav)
      const cyNav = Math.min(Math.max(rawLy, rNav), H - rNav)
      const vx = rawLx - cxNav
      const vy = rawLy - cyNav
      const vLen = Math.hypot(vx, vy)

      let rawEdge = 0
      if (roundedOutDist <= outerReach) {
        const norm =
          roundedOutDist > 0
            ? outerReach > 0
              ? roundedOutDist / outerReach
              : 1
            : innerReach > 0
              ? inDepth / innerReach
              : 1
        if (norm < 1) {
          const crest = 1 - norm * norm
          rawEdge = crest * crest
        }
      }

      if (soft <= 0.004 && rawEdge <= 0.004) {
        if (isAncestor && softRadiusPx === 0 && proximityPx === 0) {
          const prev = lastWritten.get(element) ?? {}
          if (prev.x !== lx) element.style.setProperty('--akari-light-x', `${lx}px`)
          if (prev.y !== ly) element.style.setProperty('--akari-light-y', `${ly}px`)
          lastWritten.set(element, { ...prev, x: lx, y: ly })
        }
        continue
      }

      const softOnly = isSoftOnlyElement(element)
      const bleedReach = Math.min(112, Math.max(48, Math.round(minAxis * 1.25)))
      let emit = 0
      if (!softOnly) {
        if (outDist === 0) {
          emit = 1
        } else if (outDist < bleedReach) {
          const bu = outDist / bleedReach
          const bc = 1 - bu * bu
          emit = bc * bc
        }
      }

      candidates.push({
        element,
        lx,
        ly,
        rawLx,
        rawLy,
        W,
        H,
        rx,
        ry,
        rCorner,
        vx,
        vy,
        vLen,
        rawEdge,
        soft,
        emit,
        softOnly,
        color:
          softOnly && !element.style.getPropertyValue('--akari-energy-source')
            ? null
            : resolveCandidateColor(element, now),
      })
    }

    // Pass 1b: Exclude ancestor containers from stealing rim flux from active descendants.
    const ancestorActive = new Set<HTMLElement>()
    for (const outer of candidates) {
      if (outer.softOnly || outer.rawEdge <= 0.004) continue
      for (const inner of candidates) {
        if (inner === outer || inner.softOnly || inner.rawEdge <= 0.004) continue
        if (outer.element.contains(inner.element)) {
          ancestorActive.add(outer.element)
          break
        }
      }
    }
    for (const candidate of candidates) {
      if (
        !candidate.softOnly &&
        candidate.rawEdge > 0.004 &&
        !ancestorActive.has(candidate.element)
      ) {
        totalEdge += candidate.rawEdge
      }
    }

    // Pass 2: Conserve perimeter rim flux across adjacent cards and write diffs.
    const edgeScale = totalEdge > 1 ? 1 / totalEdge : 1
    const nextLit = new Set<HTMLElement>()
    const nextHovered = new Set<HTMLElement>()
    const handledRim = new Set<HTMLElement>()
    let hasActiveTrails = false

    const applyRimTransition = (
      element: HTMLElement,
      targetEdge: number,
      lx: number,
      ly: number,
      rx: number,
      ry: number,
      ex: number,
      ey: number,
    ): boolean => {
      handledRim.add(element)
      const prevState = rimStates.get(element)
      if (!prevState && targetEdge <= 0.004) {
        if (litSet.has(element)) {
          resetRimIntensity(element)
        }
        return false
      }

      const state: RimState = prevState ?? {
        value: 0,
        target: targetEdge,
        rimX: lx,
        rimY: ly,
        targetRimX: lx,
        targetRimY: ly,
        rx,
        ry,
        ex,
        ey,
        trailFast: 0,
        lastStepAt: now,
      }
      state.target = targetEdge
      state.rx = rx
      state.ry = ry
      state.ex = ex
      state.ey = ey

      const result = advanceRimState(element, state, lx, ly, now, fastFactor)
      if (result.trailing) {
        hasActiveTrails = true
      }
      return result.active
    }

    for (const candidate of candidates) {
      const { element, lx, ly, rawLx, rawLy, W, H, rx, ry, rCorner, vx, vy, vLen, rawEdge, softOnly } =
        candidate
      const soft = Math.round(candidate.soft * gain * 100) / 100
      const prev = lastWritten.get(element) ?? {}
      const style = element.style
      const edgeEased = rawEdge * (softOnly || ancestorActive.has(element) ? 1 : edgeScale) * gain

      if (softOnly) {
        handledRim.add(element)
        const wasHovered = hoveredSet.has(element)
        let nextX = prev.x
        let nextY = prev.y
        let nextSoft = prev.soft
        let nextSoftWriteAt = prev.lastSoftWriteAt

        if (soft > 0.004) {
          const skipSteady =
            wasHovered &&
            gain >= 1 &&
            prev.lastSoftWriteAt !== undefined &&
            (now - prev.lastSoftWriteAt < SOFT_WRITE_INTERVAL_MS ||
              (Math.abs(lx - (prev.x ?? -9999)) < 2 &&
                Math.abs(ly - (prev.y ?? -9999)) < 2 &&
                Math.abs(soft - (prev.soft ?? -1)) < 0.03))
          if (!skipSteady) {
            if (prev.x !== lx) style.setProperty('--akari-light-x', `${lx}px`)
            if (prev.y !== ly) style.setProperty('--akari-light-y', `${ly}px`)
            if (prev.soft !== soft) style.setProperty('--akari-light-soft', `${soft}`)
            nextX = lx
            nextY = ly
            nextSoft = soft
            nextSoftWriteAt = now
          }
          if (!wasHovered) {
            element.setAttribute(LIT_HOVER_ATTRIBUTE, '')
          }
          nextHovered.add(element)
        } else if (wasHovered) {
          element.removeAttribute(LIT_HOVER_ATTRIBUTE)
          style.setProperty('--akari-light-soft', '0')
          nextSoft = 0
          nextSoftWriteAt = undefined
        }

        const isActive = edgeEased > 0.004
        if (isActive) {
          if (!element.hasAttribute(LIT_ACTIVE_ATTRIBUTE)) {
            element.setAttribute(LIT_ACTIVE_ATTRIBUTE, '')
          }
          nextLit.add(element)
        } else if (litSet.has(element) || element.hasAttribute(LIT_ACTIVE_ATTRIBUTE)) {
          element.removeAttribute(LIT_ACTIVE_ATTRIBUTE)
        }

        lastWritten.set(element, {
          ...prev,
          x: nextX,
          y: nextY,
          soft: soft > 0.004 ? nextSoft : 0,
          lastSoftWriteAt: nextSoftWriteAt,
        })
        continue
      }

      const rig = resolveRig(element)
      let sheenTransform = prev.sheenTransform
      let sheenOpacity = prev.sheenOpacity
      let focusMaskPos = prev.focusMaskPos
      let bleedMix = prev.bleedMix ?? 0
      let bleed = prev.bleed

      // Skip OKLab bleed calculation and writes during fast sweeps so gradient textures stay cached.
      const allowBleedUpdate = pointerSpeed <= FAST_SWEEP_SPEED_PX_S
      if (allowBleedUpdate) {
        bleedMix = 0
        const selfColor = candidate.color
        if (selfColor && candidates.length > 1 && (soft > 0.004 || edgeEased > 0.004)) {
          let wOther = 0
          let lSum = 0
          let aSum = 0
          let bSum = 0
          for (const other of candidates) {
            if (other === candidate || other.emit <= 0.005 || !other.color) continue
            const diff = Math.hypot(
              other.color.L - selfColor.L,
              other.color.a - selfColor.a,
              other.color.b - selfColor.b,
            )
            if (diff < 0.015) continue
            wOther += other.emit
            lSum += other.emit * other.color.L
            aSum += other.emit * other.color.a
            bSum += other.emit * other.color.b
          }
          if (wOther > 0.005) {
            const ratio = wOther / (Math.max(0.15, candidate.emit) + wOther)
            const rawBleedMix = Math.min(54, ratio * 96) * gain
            bleedMix =
              rawBleedMix >= 2 ? Math.min(54, Math.max(4, Math.round(rawBleedMix / 4) * 4)) : 0
            if (bleedMix > 0) {
              const lAvg = Math.round((lSum / wOther) * 100) / 100
              const aAvg = Math.round((aSum / wOther) * 100) / 100
              const bAvg = Math.round((bSum / wOther) * 100) / 100
              bleed = `oklab(${lAvg} ${aAvg} ${bAvg})`
            }
          }
        }
      }

      if (rig) {
        if (allowBleedUpdate) {
          if (bleedMix > 0 && bleed) {
            if (prev.bleed !== bleed || prev.bleedMix !== bleedMix) {
              writeRigBleed(rig, bleed, bleedMix)
            }
          } else if ((prev.bleedMix ?? 0) !== 0) {
            writeRigBleed(rig, undefined, 0)
          }
        }

        if (soft > 0.004) {
          if (rig.sheenSpot) {
            sheenTransform = `translate3d(${lx - 80}px,${ly - 80}px,0) scale(${rig.sheenScale})`
            if (prev.sheenTransform !== sheenTransform) {
              rig.sheenSpot.style.transform = sheenTransform
            }
          }
          if (rig.sheenLayer) {
            sheenOpacity = String(Math.round(soft * rig.sheenOpacityScale * 1000) / 1000)
            if (prev.sheenOpacity !== sheenOpacity) {
              rig.sheenLayer.style.opacity = sheenOpacity
            }
          }
          if (rig.focus) {
            focusMaskPos = `${lx - 200}px ${ly - 200}px`
            if (prev.focusMaskPos !== focusMaskPos) {
              rig.focus.style.maskPosition = focusMaskPos
              rig.focus.style.webkitMaskPosition = focusMaskPos
            }
          }
          if (!hoveredSet.has(element)) {
            element.setAttribute(LIT_HOVER_ATTRIBUTE, '')
          }
          nextHovered.add(element)
        } else if (hoveredSet.has(element)) {
          element.removeAttribute(LIT_HOVER_ATTRIBUTE)
          sheenOpacity = '0'
          if (rig.sheenLayer && prev.sheenOpacity !== '0') {
            rig.sheenLayer.style.opacity = '0'
          }
        }
      } else {
        if (prev.x !== lx) style.setProperty('--akari-light-x', `${lx}px`)
        if (prev.y !== ly) style.setProperty('--akari-light-y', `${ly}px`)

        if (allowBleedUpdate) {
          if (bleedMix > 0 && bleed) {
            if (prev.bleed !== bleed) style.setProperty('--akari-light-bleed', bleed)
            if (prev.bleedMix !== bleedMix) {
              style.setProperty('--akari-light-bleed-mix', `${bleedMix}%`)
            }
          } else if ((prev.bleedMix ?? 0) !== 0) {
            style.setProperty('--akari-light-bleed-mix', '0%')
          }
        }

        if (soft > 0.004) {
          if (prev.soft !== soft) style.setProperty('--akari-light-soft', `${soft}`)
          if (!hoveredSet.has(element)) {
            element.setAttribute(LIT_HOVER_ATTRIBUTE, '')
          }
          nextHovered.add(element)
        } else if (hoveredSet.has(element)) {
          element.removeAttribute(LIT_HOVER_ATTRIBUTE)
          style.setProperty('--akari-light-soft', '0')
        }
      }

      lastWritten.set(element, {
        ...prev,
        x: lx,
        y: ly,
        soft: soft > 0.004 ? soft : 0,
        bleed,
        bleedMix,
        sheenTransform,
        sheenOpacity,
        focusMaskPos,
      })

      const nx = vLen > 1e-4 ? vx / vLen : 0
      const ny = vLen > 1e-4 ? vy / vLen : -1
      const cxCard = Math.min(Math.max(rawLx, rCorner), W - rCorner)
      const cyCard = Math.min(Math.max(rawLy, rCorner), H - rCorner)
      const ex = Math.round(cxCard + nx * rCorner)
      const ey = Math.round(cyCard + ny * rCorner)
      const active = applyRimTransition(
        element,
        edgeEased > 0.004 ? edgeEased : 0,
        lx,
        ly,
        rx,
        ry,
        ex,
        ey,
      )
      if (active) {
        nextLit.add(element)
      }
    }

    for (const element of litSet) {
      if (handledRim.has(element)) continue
      const state = rimStates.get(element)
      if (!state) {
        resetRimIntensity(element)
        continue
      }
      const box = rectCache.get(element)
      const rig = resolveRig(element)
      if (box && !rig) {
        const prev = lastWritten.get(element) ?? {}
        const lx = Math.round(x - box.left)
        const ly = Math.round(y - box.top)
        if (prev.x !== lx) element.style.setProperty('--akari-light-x', `${lx}px`)
        if (prev.y !== ly) element.style.setProperty('--akari-light-y', `${ly}px`)
        lastWritten.set(element, { ...prev, x: lx, y: ly })
      }
      const active = applyRimTransition(
        element,
        0,
        state.rimX,
        state.rimY,
        state.rx,
        state.ry,
        state.ex,
        state.ey,
      )
      if (active) {
        nextLit.add(element)
      }
    }

    let decaying: Array<{ element: HTMLElement; value: number }> | null = null
    for (const [el, st] of rimStates) {
      if (st.target <= 0.004 && st.trailFast > 0) {
        if (!decaying) decaying = []
        decaying.push({ element: el, value: st.value })
      }
    }
    if (decaying && decaying.length > MAX_CONCURRENT_DECAYING_TRAILS) {
      decaying.sort((a, b) => a.value - b.value)
      const excess = decaying.length - MAX_CONCURRENT_DECAYING_TRAILS
      for (let i = 0; i < excess; i += 1) {
        const victim = decaying[i]!.element
        resetRimIntensity(victim)
        nextLit.delete(victim)
      }
    }

    for (const element of hoveredSet) {
      if (!nextHovered.has(element)) {
        if (nextLit.has(element)) {
          element.removeAttribute(LIT_HOVER_ATTRIBUTE)
          const rig = resolveRig(element)
          const prev = lastWritten.get(element) ?? {}
          if (rig) {
            if (rig.sheenLayer && prev.sheenOpacity !== '0') {
              rig.sheenLayer.style.opacity = '0'
            }
            if ((prev.bleedMix ?? 0) !== 0 && pointerSpeed <= FAST_SWEEP_SPEED_PX_S) {
              writeRigBleed(rig, undefined, 0)
            }
            lastWritten.set(element, {
              ...prev,
              soft: 0,
              sheenOpacity: '0',
              bleedMix: pointerSpeed <= FAST_SWEEP_SPEED_PX_S ? 0 : prev.bleedMix,
            })
          } else {
            element.style.setProperty('--akari-light-soft', '0')
            element.style.setProperty('--akari-light-bleed-mix', '0%')
            lastWritten.set(element, { ...prev, soft: 0, bleedMix: 0 })
          }
        } else {
          resetLightIntensity(element)
        }
      }
    }
    litSet.clear()
    for (const element of nextLit) {
      litSet.add(element)
    }
    hoveredSet.clear()
    for (const element of nextHovered) {
      hoveredSet.add(element)
    }

    if (hasActiveTrails && !frame && !decayFrame && typeof requestAnimationFrame === 'function') {
      if (!rimTrailFrame) {
        rimTrailFrame = requestAnimationFrame(stepRimTrails)
      }
    }
  }

  function isSyntheticSuppressedLeave(event: Event): boolean {
    if (!isLightSuppressed() || !attached || typeof document === 'undefined') return false
    const pe = event as Partial<PointerEvent>
    if (
      pe.relatedTarget != null &&
      pe.relatedTarget !== document.documentElement &&
      pe.relatedTarget !== document.body
    ) {
      return false
    }
    if (typeof pe.clientX !== 'number' || typeof pe.clientY !== 'number') return false
    const useLastPos =
      document.documentElement.hasAttribute(VT_CAPTURING_ATTRIBUTE) &&
      pe.clientX === 0 &&
      pe.clientY === 0 &&
      lastClientPos !== null
    const cx = useLastPos ? lastClientPos!.x : pe.clientX
    const cy = useLastPos ? lastClientPos!.y : pe.clientY
    const vw = typeof window !== 'undefined' ? window.innerWidth : 0
    const vh = typeof window !== 'undefined' ? window.innerHeight : 0
    if (vw > 0 && vh > 0 && (cx <= 0 || cy <= 0 || cx >= vw || cy >= vh)) {
      return false
    }
    const box = attached.getBoundingClientRect()
    if (box.width <= 0 && box.height <= 0) return false
    return cx >= box.left && cx <= box.right && cy >= box.top && cy <= box.bottom
  }

  function onPointer(event: PointerEvent): void {
    if (typeof document === 'undefined') return
    if (isGpuTierBad()) {
      if (lastHoverState !== false) {
        document.documentElement.removeAttribute(hoverAttribute)
        lastHoverState = null
      }
      if (litSet.size > 0 || hoveredSet.size > 0) {
        clearLit()
      }
      return
    }
    const isHoverPointer = event.pointerType === 'mouse' || event.pointerType === 'pen'
    if (lastHoverState !== isHoverPointer) {
      lastHoverState = isHoverPointer
      document.documentElement.toggleAttribute(hoverAttribute, isHoverPointer)
    }
    if (isHoverPointer) {
      lastClientPos = { x: event.clientX, y: event.clientY }
      if (
        attached &&
        event.target instanceof Element &&
        (!isLightSuppressed() || event.type === 'pointerdown')
      ) {
        pointerInsideScope = event.target.closest(`[${LIGHT_SCOPE_ATTRIBUTE}]`) === attached
      }
    } else {
      lastClientPos = null
      pointerInsideScope = false
      resetPointerVelocity()
      cancelDecay()
      cancelSettleRamp()
      clearLit()
    }
  }

  function onMove(event: PointerEvent): void {
    if (isGpuTierBad()) return
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
    if (!(event.target instanceof Element)) return
    lastClientPos = { x: event.clientX, y: event.clientY }
    if (attached && event.target.closest(`[${LIGHT_SCOPE_ATTRIBUTE}]`) !== attached) {
      pointerInsideScope = false
      if (frame && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(frame)
        frame = 0
      }
      pointer = null
      if (!decayFrame && (litSet.size > 0 || hoveredSet.size > 0)) {
        startDecay()
      }
      return
    }
    pointerInsideScope = true
    if (lastHoverState !== true) {
      lastHoverState = true
      if (typeof document !== 'undefined') {
        document.documentElement.toggleAttribute(hoverAttribute, true)
      }
    }
    if (isLightSuppressed()) return
    cancelDecay()
    cancelRimTrails()
    pointer = { target: event.target, x: event.clientX, y: event.clientY }
    if (!frame && typeof requestAnimationFrame === 'function') {
      frame = requestAnimationFrame(apply)
    }
  }

  function onLeave(event: PointerEvent): void {
    if (isSyntheticSuppressedLeave(event)) {
      if (frame && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(frame)
        frame = 0
      }
      pointer = null
      return
    }
    pointerInsideScope = false
    resetPointerVelocity()
    if (frame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(frame)
      frame = 0
    }
    cancelSettleRamp()
    cancelRimTrails()
    pointer = null
    startDecay()
  }

  if (!getCurrentInstance()) return

  watch(
    surface,
    (element, previous) => {
      const prev = previous ?? attached
      prev?.removeEventListener('pointermove', onMove)
      prev?.removeEventListener('pointerleave', onLeave)
      if (prev && prev !== element) {
        prev.removeAttribute(LIGHT_SCOPE_ATTRIBUTE)
        cancelDecay()
        cancelSettleRamp()
        resetPointerVelocity()
        pointerInsideScope = false
        lastClientPos = null
        wasLightSettling = false
        detachObservers()
        clearLit()
      }
      attached = element
      if (element) {
        element.setAttribute(LIGHT_SCOPE_ATTRIBUTE, '')
      }
      rebuildTracked()
      if (element) {
        attachObservers(element)
        element.addEventListener('pointermove', onMove, { passive: true })
        element.addEventListener('pointerleave', onLeave, { passive: true })
      }
    },
    { immediate: true },
  )

  onMounted(() => {
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', onPointer, { passive: true })
      window.addEventListener('pointerdown', onPointer, { passive: true })
      window.addEventListener('scroll', markRectsDirty, { capture: true, passive: true })
      window.addEventListener('resize', markRectsDirty, { passive: true })
    }
  })

  onUnmounted(() => {
    if (frame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(frame)
      frame = 0
    }
    cancelDecay()
    cancelSettleRamp()
    resetPointerVelocity()
    pointerInsideScope = false
    lastClientPos = null
    wasLightSettling = false
    detachObservers()
    attached?.removeEventListener('pointermove', onMove)
    attached?.removeEventListener('pointerleave', onLeave)
    attached?.removeAttribute(LIGHT_SCOPE_ATTRIBUTE)
    attached = null
    tracked.clear()
    rectCache.clear()
    colorCache.clear()
    clearLit()
    lastHoverState = null
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('scroll', markRectsDirty, { capture: true })
      window.removeEventListener('resize', markRectsDirty)
    }
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute(hoverAttribute)
    }
  })
}
