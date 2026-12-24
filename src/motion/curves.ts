import { prefersReducedMotion } from './reveal'
import { cubicBezier, parseEasing, springAt, springSettle, type Spring } from './tween'

export type MotionSpeed = 'fast' | 'default' | 'slow'
export type MotionChannel = 'spatial' | 'effects'
export type MotionPresetName =
  | 'theme'
  | 'm3-expressive'
  | 'm3-standard'
  | 'm3-effects'
  | 'm3-calm'
  | 'none'

export interface M3SchemeSpringEntry {
  readonly dampingRatio: number
  readonly stiffness: number
  readonly durationMs: number
  readonly fallbackBezier: readonly [number, number, number, number]
}

type SpringTokenKey = `${MotionSpeed}-${MotionChannel}`

/** Exact Material 3 spring presets aligned with `@m3e/web`. */
export const M3_SCHEME_SPRINGS: Readonly<
  Record<'standard' | 'expressive', Readonly<Record<SpringTokenKey, M3SchemeSpringEntry>>>
> = {
  standard: {
    'fast-spatial': {
      dampingRatio: 0.9,
      stiffness: 1400,
      durationMs: 350,
      fallbackBezier: [0.2, 0, 0, 1],
    },
    'default-spatial': {
      dampingRatio: 0.9,
      stiffness: 700,
      durationMs: 500,
      fallbackBezier: [0.2, 0, 0, 1],
    },
    'slow-spatial': {
      dampingRatio: 0.9,
      stiffness: 300,
      durationMs: 750,
      fallbackBezier: [0.2, 0, 0, 1],
    },
    'fast-effects': {
      dampingRatio: 1,
      stiffness: 3800,
      durationMs: 150,
      fallbackBezier: [0.31, 0.94, 0.34, 1],
    },
    'default-effects': {
      dampingRatio: 1,
      stiffness: 1600,
      durationMs: 200,
      fallbackBezier: [0.34, 0.8, 0.34, 1],
    },
    'slow-effects': {
      dampingRatio: 1,
      stiffness: 800,
      durationMs: 300,
      fallbackBezier: [0.34, 0.88, 0.34, 1],
    },
  },
  expressive: {
    'fast-spatial': {
      dampingRatio: 0.6,
      stiffness: 800,
      durationMs: 350,
      fallbackBezier: [0.42, 1.67, 0.21, 0.9],
    },
    'default-spatial': {
      dampingRatio: 0.8,
      stiffness: 380,
      durationMs: 500,
      fallbackBezier: [0.38, 1.21, 0.22, 1],
    },
    'slow-spatial': {
      dampingRatio: 0.8,
      stiffness: 200,
      durationMs: 650,
      fallbackBezier: [0.39, 1.29, 0.35, 0.98],
    },
    'fast-effects': {
      dampingRatio: 1,
      stiffness: 3800,
      durationMs: 150,
      fallbackBezier: [0.31, 0.94, 0.34, 1],
    },
    'default-effects': {
      dampingRatio: 1,
      stiffness: 1600,
      durationMs: 200,
      fallbackBezier: [0.34, 0.8, 0.34, 1],
    },
    'slow-effects': {
      dampingRatio: 1,
      stiffness: 800,
      durationMs: 300,
      fallbackBezier: [0.34, 0.88, 0.34, 1],
    },
  },
}

export type MotionCurve =
  | MotionPresetName
  | {
      preset: 'theme' | 'm3-expressive' | 'm3-standard'
      speed?: MotionSpeed
      channel?: MotionChannel
    }
  | {
      type: 'spring'
      dampingRatio: number
      stiffness: number
      mass?: number
      durationMs?: number
      tolerance?: number
    }
  | {
      type: 'bezier'
      points: readonly [number, number, number, number]
      durationMs: number
    }
  | {
      type: 'css'
      easing: string
      durationMs: number
    }
  | {
      type: 'fn'
      ease: (t: number) => number
      durationMs: number
      samples?: number
    }

export interface ResolvedMotionCurve {
  durationMs: number
  cssEasing: string
  linearEasing: string
  fallbackEasing: string
  evaluate: (t: number) => number
  overshoots: boolean
}

export interface ResolveMotionCurveOptions {
  host?: Element | null
  hostSelector?: string
  defaultSpeed?: MotionSpeed
  defaultChannel?: MotionChannel
  preferLinear?: boolean
  respectReducedMotion?: boolean
}

export interface CompileSpringCurveOptions {
  dampingRatio: number
  stiffness: number
  mass?: number
  durationMs?: number
  tolerance?: number
  fallbackBezier?: readonly [number, number, number, number]
  preferLinear?: boolean
}

interface Point2D {
  x: number
  y: number
}

function clampFinite(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  const rounded = Math.round(value * factor) / factor
  return Object.is(rounded, -0) ? 0 : rounded
}

function formatNumber(value: number, decimals: number): string {
  const rounded = roundTo(value, decimals)
  return Number.isFinite(rounded) ? String(rounded) : '0'
}

function bezierToCss(points: readonly [number, number, number, number]): string {
  const x1 = clampFinite(points[0], 0.2, 0, 1)
  const y1 = clampFinite(points[1], 0, -5, 5)
  const x2 = clampFinite(points[2], 0, 0, 1)
  const y2 = clampFinite(points[3], 1, -5, 5)
  return `cubic-bezier(${formatNumber(x1, 4)}, ${formatNumber(y1, 4)}, ${formatNumber(x2, 4)}, ${formatNumber(y2, 4)})`
}

function detectOvershoot(evaluate: (t: number) => number, samples = 64): boolean {
  for (let i = 0; i <= samples; i++) {
    const value = evaluate(i / samples)
    if (value > 1.001 || value < -0.001) return true
  }
  return false
}

function perpendicularDistance(point: Point2D, start: Point2D, end: Point2D): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSq = dx * dx + dy * dy
  if (lengthSq <= 1e-12) return Math.hypot(point.x - start.x, point.y - start.y)
  return Math.abs(dy * point.x - dx * point.y + end.x * start.y - end.y * start.x) / Math.sqrt(lengthSq)
}

function simplifyRdp(points: Point2D[], epsilon: number): Point2D[] {
  if (points.length <= 2) return points
  const start = points[0]!
  const end = points[points.length - 1]!
  let maxDist = 0
  let maxIndex = 0

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDistance(points[i]!, start, end)
    if (dist > maxDist) {
      maxDist = dist
      maxIndex = i
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyRdp(points.slice(0, maxIndex + 1), epsilon)
    const right = simplifyRdp(points.slice(maxIndex), epsilon)
    return [...left.slice(0, -1), ...right]
  }

  return [start, end]
}

function instantCurve(): ResolvedMotionCurve {
  return {
    durationMs: 0,
    cssEasing: 'linear',
    linearEasing: 'linear(0, 1)',
    fallbackEasing: 'linear',
    evaluate: (t) => (t <= 0 ? 0 : 1),
    overshoots: false,
  }
}

/** SSR-safe feature check for CSS `linear()` easing support. */
export function supportsCssLinearEasing(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false
  try {
    return CSS.supports('animation-timing-function', 'linear(0, 1)')
  } catch {
    return false
  }
}

/**
 * Compiles an arbitrary normalized easing function `[0, 1] -> number` into a
 * compact CSS `linear(...)` string using peak/trough preservation and
 * Ramer-Douglas-Peucker simplification.
 */
export function compileCurveToCssLinear(
  evaluate: (t: number) => number,
  options?: { samples?: number; epsilon?: number },
): string {
  const samples = Math.round(clampFinite(options?.samples, 64, 8, 512))
  const epsilon = clampFinite(options?.epsilon, 0.0015, 0.0001, 0.2)

  const points: Point2D[] = []
  for (let i = 0; i <= samples; i++) {
    const x = i / samples
    let y = 0
    if (i === 0) {
      y = 0
    } else if (i === samples) {
      y = 1
    } else {
      const raw = evaluate(x)
      y = Number.isFinite(raw) ? raw : x
    }
    points.push({ x, y })
  }

  // Always preserve local extrema (peaks and troughs) across spring overshoot.
  const anchors: number[] = [0]
  for (let i = 1; i < points.length - 1; i++) {
    const prevDelta = points[i]!.y - points[i - 1]!.y
    const nextDelta = points[i + 1]!.y - points[i]!.y
    if (prevDelta * nextDelta < 0) {
      anchors.push(i)
    }
  }
  anchors.push(points.length - 1)

  const simplified: Point2D[] = []
  for (let a = 0; a < anchors.length - 1; a++) {
    const segment = simplifyRdp(points.slice(anchors[a]!, anchors[a + 1]! + 1), epsilon)
    if (a > 0) segment.shift()
    simplified.push(...segment)
  }

  const stops = simplified.map((point, index) => {
    const value = formatNumber(point.y, 4)
    if (index === 0) return '0'
    if (index === simplified.length - 1) return '1'
    return `${value} ${formatNumber(point.x * 100, 2)}%`
  })

  return `linear(${stops.join(', ')})`
}

/**
 * Compiles physical spring parameters into a reusable `ResolvedMotionCurve`
 * backed by CSS `linear()` with a safe cubic-bezier fallback.
 */
export function compileSpringCurve(options: CompileSpringCurveOptions): ResolvedMotionCurve {
  const dampingRatio = clampFinite(options.dampingRatio, 0.8, 0.05, 10)
  const stiffness = clampFinite(options.stiffness, 380, 1, 100_000)
  const mass = clampFinite(options.mass, 1, 0.01, 1000)
  const tolerance = clampFinite(options.tolerance, 0.001, 0.00001, 0.1)

  const spring: Spring = {
    dampingRatio,
    stiffness: stiffness / mass,
  }

  const durationMs =
    options.durationMs !== undefined && Number.isFinite(options.durationMs)
      ? Math.max(0, Math.min(60_000, Math.round(options.durationMs)))
      : Math.max(0, Math.round(springSettle(spring, tolerance) * 1000))

  if (durationMs <= 0) {
    return instantCurve()
  }

  const durationSec = durationMs / 1000
  const evaluate = (t: number): number => {
    if (!Number.isFinite(t) || t <= 0) return 0
    if (t >= 1) return 1
    const value = springAt(spring, t * durationSec)
    return Number.isFinite(value) ? value : 1
  }

  const overshoots = detectOvershoot(evaluate)
  const linearEasing = compileCurveToCssLinear(evaluate)
  const fallbackEasing = options.fallbackBezier
    ? bezierToCss(options.fallbackBezier)
    : overshoots
      ? 'cubic-bezier(0.38, 1.21, 0.22, 1)'
      : 'cubic-bezier(0.2, 0, 0, 1)'
  const preferLinear = options.preferLinear ?? supportsCssLinearEasing()

  return {
    durationMs,
    cssEasing: preferLinear ? linearEasing : fallbackEasing,
    linearEasing,
    fallbackEasing,
    evaluate,
    overshoots,
  }
}

function resolveSchemeSpring(
  scheme: 'standard' | 'expressive',
  speed: MotionSpeed,
  channel: MotionChannel,
  preferLinear?: boolean,
): ResolvedMotionCurve {
  const token = M3_SCHEME_SPRINGS[scheme][`${speed}-${channel}`]
  return compileSpringCurve({
    dampingRatio: token.dampingRatio,
    stiffness: token.stiffness,
    durationMs: token.durationMs,
    fallbackBezier: token.fallbackBezier,
    preferLinear,
  })
}

function resolveThemeCurve(
  speed: MotionSpeed,
  channel: MotionChannel,
  options: ResolveMotionCurveOptions,
): ResolvedMotionCurve {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
    return resolveSchemeSpring('expressive', speed, channel, options.preferLinear)
  }

  const host =
    options.host ??
    document.querySelector(options.hostSelector ?? 'm3e-theme') ??
    document.documentElement
  const raw = getComputedStyle(host)
    .getPropertyValue(`--md-sys-motion-spring-${speed}-${channel}`)
    .trim()

  const match = /^([\d.]+)(ms|s)\s+(.+)$/.exec(raw)
  if (match) {
    const parsedDuration = Number.parseFloat(match[1]!)
    const durationMs = Math.max(
      0,
      Math.round(match[2] === 's' ? parsedDuration * 1000 : parsedDuration),
    )
    const rawEasing = match[3]!.trim()
    const evaluate = parseEasing(rawEasing)
    const overshoots = detectOvershoot(evaluate)
    const isLinear = rawEasing.startsWith('linear(')
    const linearEasing = isLinear ? rawEasing : compileCurveToCssLinear(evaluate)
    const fallbackEasing = isLinear
      ? overshoots
        ? 'cubic-bezier(0.38, 1.21, 0.22, 1)'
        : 'cubic-bezier(0.2, 0, 0, 1)'
      : rawEasing
    const preferLinear = options.preferLinear ?? supportsCssLinearEasing()
    return {
      durationMs,
      cssEasing: isLinear ? (preferLinear ? rawEasing : fallbackEasing) : rawEasing,
      linearEasing,
      fallbackEasing,
      evaluate,
      overshoots,
    }
  }

  const schemeAttr = host.getAttribute('motion')
  const scheme: 'standard' | 'expressive' = schemeAttr === 'standard' ? 'standard' : 'expressive'
  return resolveSchemeSpring(scheme, speed, channel, options.preferLinear)
}

/**
 * Resolves any `MotionCurve` preset or custom specification into compiled CSS
 * timing metadata and an evaluator function (SSR-safe).
 */
export function resolveMotionCurve(
  curve: MotionCurve = 'theme',
  options: ResolveMotionCurveOptions = {},
): ResolvedMotionCurve {
  if (options.respectReducedMotion && prefersReducedMotion()) {
    return instantCurve()
  }

  const defaultSpeed: MotionSpeed = options.defaultSpeed ?? 'default'
  const defaultChannel: MotionChannel = options.defaultChannel ?? 'spatial'

  if (typeof curve === 'string') {
    if (curve === 'none') return instantCurve()
    if (curve === 'm3-effects') {
      return resolveSchemeSpring('expressive', 'default', 'effects', options.preferLinear)
    }
    if (curve === 'm3-calm') {
      const points: readonly [number, number, number, number] = [0.05, 0.7, 0.1, 1]
      const evaluate = cubicBezier(points[0], points[1], points[2], points[3])
      const cssEasing = bezierToCss(points)
      return {
        durationMs: 300,
        cssEasing,
        linearEasing: compileCurveToCssLinear(evaluate),
        fallbackEasing: cssEasing,
        evaluate,
        overshoots: false,
      }
    }
    if (curve === 'm3-expressive') {
      return resolveSchemeSpring('expressive', defaultSpeed, defaultChannel, options.preferLinear)
    }
    if (curve === 'm3-standard') {
      return resolveSchemeSpring('standard', defaultSpeed, defaultChannel, options.preferLinear)
    }
    return resolveThemeCurve(defaultSpeed, defaultChannel, options)
  }

  if ('preset' in curve) {
    const speed = curve.speed ?? defaultSpeed
    const channel = curve.channel ?? defaultChannel
    if (curve.preset === 'm3-expressive') {
      return resolveSchemeSpring('expressive', speed, channel, options.preferLinear)
    }
    if (curve.preset === 'm3-standard') {
      return resolveSchemeSpring('standard', speed, channel, options.preferLinear)
    }
    return resolveThemeCurve(speed, channel, options)
  }

  if (curve.type === 'spring') {
    return compileSpringCurve({
      dampingRatio: curve.dampingRatio,
      stiffness: curve.stiffness,
      mass: curve.mass,
      durationMs: curve.durationMs,
      tolerance: curve.tolerance,
      preferLinear: options.preferLinear,
    })
  }

  if (curve.type === 'bezier') {
    const durationMs = Math.max(0, Math.round(clampFinite(curve.durationMs, 0, 0, 60_000)))
    if (durationMs <= 0) return instantCurve()
    const [x1, y1, x2, y2] = curve.points
    const evaluate = cubicBezier(
      clampFinite(x1, 0.2, 0, 1),
      clampFinite(y1, 0, -5, 5),
      clampFinite(x2, 0, 0, 1),
      clampFinite(y2, 1, -5, 5),
    )
    const cssEasing = bezierToCss(curve.points)
    return {
      durationMs,
      cssEasing,
      linearEasing: compileCurveToCssLinear(evaluate),
      fallbackEasing: cssEasing,
      evaluate,
      overshoots: detectOvershoot(evaluate),
    }
  }

  if (curve.type === 'css') {
    const durationMs = Math.max(0, Math.round(clampFinite(curve.durationMs, 0, 0, 60_000)))
    if (durationMs <= 0) return instantCurve()
    const easing = curve.easing.trim() || 'linear'
    const evaluate = parseEasing(easing)
    const isLinear = easing.startsWith('linear(')
    const linearEasing = isLinear ? easing : compileCurveToCssLinear(evaluate)
    const fallbackEasing = isLinear ? 'cubic-bezier(0.2, 0, 0, 1)' : easing
    return {
      durationMs,
      cssEasing: easing,
      linearEasing,
      fallbackEasing,
      evaluate,
      overshoots: detectOvershoot(evaluate),
    }
  }

  // curve.type === 'fn'
  const durationMs = Math.max(0, Math.round(clampFinite(curve.durationMs, 0, 0, 60_000)))
  if (durationMs <= 0) return instantCurve()
  const rawEase = curve.ease
  const evaluate = (t: number): number => {
    if (!Number.isFinite(t) || t <= 0) return 0
    if (t >= 1) return 1
    const value = rawEase(t)
    return Number.isFinite(value) ? value : t
  }
  const linearEasing = compileCurveToCssLinear(evaluate, { samples: curve.samples })
  const preferLinear = options.preferLinear ?? supportsCssLinearEasing()
  return {
    durationMs,
    cssEasing: preferLinear ? linearEasing : 'linear',
    linearEasing,
    fallbackEasing: 'linear',
    evaluate,
    overshoots: detectOvershoot(evaluate),
  }
}
