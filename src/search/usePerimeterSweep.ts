import { onUnmounted, watch, type Ref } from 'vue'
import { prefersReducedMotion } from '../motion'

export type StadiumSide = 'top' | 'bottom' | 'left' | 'right'

export interface StadiumPerimeterSample {
  s: number
  x: number
  y: number
  angleDeg: number
  side: StadiumSide
  perimeter: number
}

export interface StadiumPerimeterProjection {
  s: number
  side: StadiumSide
  perimeter: number
}

const RECT_CACHE_MAX_AGE_MS = 120
const HYSTERESIS_PX = 2
const SETTLE_EPSILON_PX = 0.35
const DECEL_TIME_S = 0.11
const ACCEL_TAU_S = 0.055
const MIN_MAX_SPEED_PX_S = 480
const HARD_MAX_SPEED_PX_S = 640
const SETTLE_VELOCITY_PX_S = 8

function stadiumMetrics(width: number, height: number) {
  const W = Math.max(1, width)
  const H = Math.max(1, height)
  const R = Math.min(W, H) * 0.5
  const L = Math.max(0, W - 2 * R)
  const arc = Math.PI * R
  const perimeter = Math.max(1, 2 * L + 2 * arc)
  return { W, H, R, L, arc, perimeter }
}

/**
 * Projects a box-local coordinate `(lx, ly)` onto the nearest point of a
 * pill/stadium perimeter, returning its clockwise arc-length `s ∈ [0, P)`.
 * Keeps `prevSide` within `±2px` of the vertical centerline to avoid jitter.
 */
export function projectToStadiumPerimeter(
  lx: number,
  ly: number,
  width: number,
  height: number,
  prevSide?: StadiumSide,
): StadiumPerimeterProjection {
  const { W, H, R, L, arc, perimeter } = stadiumMetrics(width, height)

  if (lx < R) {
    const phi = Math.atan2(ly - R, lx - R)
    let u: number
    if (phi >= Math.PI * 0.5) {
      u = phi - Math.PI * 0.5
    } else if (phi <= -Math.PI * 0.5) {
      u = phi + Math.PI * 1.5
    } else {
      u = phi >= 0 ? 0 : Math.PI
    }
    const clampedU = Math.min(Math.PI, Math.max(0, u))
    const rawS = 2 * L + arc + clampedU * R
    return {
      s: ((rawS % perimeter) + perimeter) % perimeter,
      side: 'left',
      perimeter,
    }
  }

  if (lx > W - R) {
    const phi = Math.atan2(ly - R, lx - (W - R))
    const u = Math.min(Math.PI, Math.max(0, phi + Math.PI * 0.5))
    const rawS = L + u * R
    return {
      s: ((rawS % perimeter) + perimeter) % perimeter,
      side: 'right',
      perimeter,
    }
  }

  const dy = ly - H * 0.5
  let side: StadiumSide
  if (
    Math.abs(dy) < HYSTERESIS_PX &&
    (prevSide === 'top' || prevSide === 'bottom')
  ) {
    side = prevSide
  } else {
    side = dy < 0 ? 'top' : 'bottom'
  }

  const s =
    side === 'top'
      ? Math.min(L, Math.max(0, lx - R))
      : L + arc + Math.min(L, Math.max(0, W - R - lx))

  return { s, side, perimeter }
}

/**
 * Samples `(x, y)` position and clockwise tangent angle (deg) on a pill/stadium
 * perimeter for arc-length `s`.
 */
export function sampleStadiumPerimeter(
  s: number,
  width: number,
  height: number,
): StadiumPerimeterSample {
  const { W, H, R, L, arc, perimeter } = stadiumMetrics(width, height)
  const wrapped = ((s % perimeter) + perimeter) % perimeter

  if (wrapped <= L) {
    return {
      s: wrapped,
      x: R + wrapped,
      y: 0,
      angleDeg: 0,
      side: 'top',
      perimeter,
    }
  }

  if (wrapped <= L + arc) {
    const u = R > 0 ? (wrapped - L) / R : 0
    const phi = -Math.PI * 0.5 + u
    return {
      s: wrapped,
      x: W - R + R * Math.cos(phi),
      y: R + R * Math.sin(phi),
      angleDeg: (u * 180) / Math.PI,
      side: 'right',
      perimeter,
    }
  }

  if (wrapped <= 2 * L + arc) {
    const d = wrapped - L - arc
    return {
      s: wrapped,
      x: W - R - d,
      y: H,
      angleDeg: 180,
      side: 'bottom',
      perimeter,
    }
  }

  const u = R > 0 ? (wrapped - 2 * L - arc) / R : 0
  const phi = Math.PI * 0.5 + u
  return {
    s: wrapped,
    x: R + R * Math.cos(phi),
    y: R + R * Math.sin(phi),
    angleDeg: 180 + (u * 180) / Math.PI,
    side: 'left',
    perimeter,
  }
}

/**
 * Returns the shortest signed delta along a closed perimeter of length `P`,
 * always in `[-P/2, P/2]`.
 */
export function shortestPerimeterDelta(
  fromS: number,
  toS: number,
  perimeter: number,
): number {
  const P = Math.max(1, perimeter)
  let delta = (((toS - fromS) % P) + P) % P
  if (delta > P * 0.5) delta -= P
  return delta
}

interface SweepState {
  hovering: boolean
  currentS: number
  targetS: number
  velocity: number
  side: StadiumSide | undefined
  width: number
  height: number
  perimeter: number
  rect: DOMRect | null
  rectAt: number
  lastStepAt: number
  lastX: number
  lastY: number
  lastAngle: number
  raf: number
}

function roundQuarter(n: number): number {
  return Math.round(n * 4) / 4
}

function roundHalf(n: number): number {
  return Math.round(n * 2) / 2
}

/**
 * Orbits a compact tangent-aligned sweep light around a pill/stadium search box
 * along the shortest perimeter path whenever the pointer moves between sides.
 */
export function usePerimeterSweep(
  target: Readonly<Ref<HTMLElement | null>>,
  enabled: Readonly<Ref<boolean>>,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return

  let attached: HTMLElement | null = null
  const state: SweepState = {
    hovering: false,
    currentS: 0,
    targetS: 0,
    velocity: 0,
    side: undefined,
    width: 1,
    height: 1,
    perimeter: 1,
    rect: null,
    rectAt: 0,
    lastStepAt: 0,
    lastX: Number.NaN,
    lastY: Number.NaN,
    lastAngle: Number.NaN,
    raf: 0,
  }

  function stopRaf(): void {
    if (state.raf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(state.raf)
    }
    state.raf = 0
    state.lastStepAt = 0
  }

  function writeSample(el: HTMLElement, s: number): void {
    const sample = sampleStadiumPerimeter(s, state.width, state.height)
    const x = roundQuarter(sample.x)
    const y = roundQuarter(sample.y)
    const angle = roundHalf(sample.angleDeg)
    if (x !== state.lastX) {
      el.style.setProperty('--akari-sweep-x', `${x}px`)
      state.lastX = x
    }
    if (y !== state.lastY) {
      el.style.setProperty('--akari-sweep-y', `${y}px`)
      state.lastY = y
    }
    if (angle !== state.lastAngle) {
      el.style.setProperty('--akari-sweep-angle', `${angle}deg`)
      state.lastAngle = angle
    }
  }

  function step(now: number): void {
    state.raf = 0
    const el = attached
    if (!el || !state.hovering) return

    const prevAt = state.lastStepAt || now
    const dt = Math.min(0.05, Math.max(0.001, (now - prevAt) / 1000))
    state.lastStepAt = now

    const delta = shortestPerimeterDelta(
      state.currentS,
      state.targetS,
      state.perimeter,
    )
    if (Math.abs(delta) <= SETTLE_EPSILON_PX) {
      state.currentS = state.targetS
      state.velocity = 0
      writeSample(el, state.currentS)
      state.lastStepAt = 0
      return
    }

    const maxSpeed = Math.min(
      HARD_MAX_SPEED_PX_S,
      Math.max(MIN_MAX_SPEED_PX_S, state.perimeter * 0.72),
    )
    const desiredVel = Math.max(-maxSpeed, Math.min(maxSpeed, delta / DECEL_TIME_S))
    state.velocity += (desiredVel - state.velocity) * (1 - Math.exp(-dt / ACCEL_TAU_S))
    const stepDist = state.velocity * dt

    if (
      Math.sign(stepDist) === Math.sign(delta) &&
      Math.abs(stepDist) >= Math.abs(delta)
    ) {
      state.currentS = state.targetS
      state.velocity = 0
      writeSample(el, state.currentS)
      state.lastStepAt = 0
      return
    }

    state.currentS =
      (((state.currentS + stepDist) % state.perimeter) + state.perimeter) %
      state.perimeter
    writeSample(el, state.currentS)

    const remaining = shortestPerimeterDelta(
      state.currentS,
      state.targetS,
      state.perimeter,
    )
    if (
      Math.abs(remaining) <= SETTLE_EPSILON_PX &&
      Math.abs(state.velocity) <= SETTLE_VELOCITY_PX_S
    ) {
      state.currentS = state.targetS
      state.velocity = 0
      writeSample(el, state.currentS)
      state.lastStepAt = 0
      return
    }

    if (typeof requestAnimationFrame === 'function') {
      state.raf = requestAnimationFrame(step)
    }
  }

  function updateRect(el: HTMLElement, now: number, force = false): DOMRect {
    if (force || !state.rect || now - state.rectAt > RECT_CACHE_MAX_AGE_MS) {
      state.rect = el.getBoundingClientRect()
      state.rectAt = now
    }
    state.width = Math.max(1, state.rect.width)
    state.height = Math.max(1, state.rect.height)
    return state.rect
  }

  function handlePointer(event: PointerEvent, forceRect: boolean): void {
    const el = attached
    if (!el || event.pointerType === 'touch') return
    const now =
      typeof performance !== 'undefined' ? performance.now() : Date.now()
    const rect = updateRect(el, now, forceRect)
    if (rect.width <= 0 || rect.height <= 0) return

    const lx = event.clientX - rect.left
    const ly = event.clientY - rect.top
    const proj = projectToStadiumPerimeter(
      lx,
      ly,
      rect.width,
      rect.height,
      state.hovering ? state.side : undefined,
    )
    const isFresh = !state.hovering
    state.hovering = true
    state.side = proj.side
    state.perimeter = proj.perimeter
    state.targetS = proj.s

    if (isFresh || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      stopRaf()
      state.currentS = proj.s
      state.velocity = 0
      writeSample(el, state.currentS)
      return
    }

    const delta = shortestPerimeterDelta(
      state.currentS,
      state.targetS,
      state.perimeter,
    )
    if (Math.abs(delta) <= SETTLE_EPSILON_PX) {
      stopRaf()
      state.currentS = proj.s
      state.velocity = 0
      writeSample(el, state.currentS)
      return
    }

    if (!state.raf) {
      state.lastStepAt = now
      state.raf = requestAnimationFrame(step)
    }
  }

  function onPointerEnter(event: PointerEvent): void {
    handlePointer(event, true)
  }

  function onPointerMove(event: PointerEvent): void {
    handlePointer(event, !state.hovering)
  }

  function onPointerLeave(): void {
    state.hovering = false
    state.velocity = 0
    state.side = undefined
    state.rect = null
    stopRaf()
  }

  function detach(): void {
    stopRaf()
    if (attached) {
      attached.removeEventListener('pointerenter', onPointerEnter)
      attached.removeEventListener('pointermove', onPointerMove)
      attached.removeEventListener('pointerleave', onPointerLeave)
      attached.removeAttribute('data-akari-perimeter-owned')
      attached = null
    }
    state.hovering = false
    state.velocity = 0
    state.side = undefined
    state.rect = null
    state.lastX = Number.NaN
    state.lastY = Number.NaN
    state.lastAngle = Number.NaN
  }

  function attach(el: HTMLElement): void {
    if (attached === el) return
    detach()
    attached = el
    el.setAttribute('data-akari-perimeter-owned', '')
    el.addEventListener('pointerenter', onPointerEnter, { passive: true })
    el.addEventListener('pointermove', onPointerMove, { passive: true })
    el.addEventListener('pointerleave', onPointerLeave, { passive: true })
  }

  const stopWatch = watch(
    [target, enabled],
    ([el, active]) => {
      if (el && active) attach(el)
      else detach()
    },
    { immediate: true, flush: 'post' },
  )

  onUnmounted(() => {
    stopWatch()
    detach()
  })
}
