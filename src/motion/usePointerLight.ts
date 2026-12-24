import {
  getCurrentInstance,
  onMounted,
  onUnmounted,
  watch,
  type Ref,
} from 'vue'

/**
 * Set on `document.documentElement` while the user points with a mouse or pen
 * so hover-reactive surface lighting stays off for touch input.
 */
export const POINTER_HOVER_ATTRIBUTE = 'data-akari-hover'

/** Set on lit surfaces while under or near the pointer so idle elements skip active layers. */
export const LIT_ACTIVE_ATTRIBUTE = 'data-akari-lit-active'

/** Default selector matching surfaces whose pattern lights up under the pointer. */
export const DEFAULT_LIT_SELECTOR = '[data-akari-lit]'

/** Default distance in CSS pixels outside a surface that still excites its edge sweep. */
export const DEFAULT_LIGHT_PROXIMITY_PX = 72

const RECT_CACHE_MAX_AGE_MS = 200
const VT_CAPTURING_ATTRIBUTE = 'data-akari-vt-capturing'

export interface PointerLightOptions {
  /** CSS selector matching lit surfaces inside the container. Defaults to `'[data-akari-lit]'`. */
  selector?: string
  /** Root attribute toggled for mouse/pen hover input. Defaults to `'data-akari-hover'`. */
  hoverAttribute?: string
  /** Distance outside a lit surface that excites its edge rim sweep. Defaults to `72`. */
  proximityPx?: number
}

interface WrittenLight {
  x?: number
  y?: number
  ex?: number
  ey?: number
  angle?: number
  span?: number
  alpha?: number
  mid?: number
  sheen?: number
  opacity?: number
}

function isVtCapturing(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.hasAttribute(VT_CAPTURING_ATTRIBUTE)
  )
}

/**
 * Tracks mouse/pen pointer position in a batched read-before-write rAF loop and
 * writes `--akari-light-x` / `--akari-light-y`, perimeter-snapped rim-sweep
 * coordinates & tangent orientation (`--akari-light-edge-x`,
 * `--akari-light-edge-y`, `--akari-light-angle`, `--akari-light-span`), and
 * proximity-eased excitation intensities onto surfaces whose edges are brushed
 * by the pointer. Pauses automatically while `data-akari-vt-capturing` is active.
 */
export function usePointerLight(
  surface: Ref<HTMLElement | null>,
  options?: PointerLightOptions,
): void {
  const selector = options?.selector ?? DEFAULT_LIT_SELECTOR
  const hoverAttribute = options?.hoverAttribute ?? POINTER_HOVER_ATTRIBUTE
  const proximityPx = Math.max(0, options?.proximityPx ?? DEFAULT_LIGHT_PROXIMITY_PX)

  let frame = 0
  let pointer: { target: Element; x: number; y: number } | null = null
  let attached: HTMLElement | null = null
  let lastHoverState: boolean | null = null
  const tracked = new Set<HTMLElement>()
  const rectCache = new Map<HTMLElement, DOMRect>()
  const litSet = new Set<HTMLElement>()
  const lastWritten = new WeakMap<HTMLElement, WrittenLight>()
  let rectsDirty = true
  let lastRectReadAt = 0
  let mutationObserver: MutationObserver | null = null
  let resizeObserver: ResizeObserver | null = null

  function markRectsDirty(): void {
    rectsDirty = true
  }

  function resetLightIntensity(element: HTMLElement): void {
    element.removeAttribute(LIT_ACTIVE_ATTRIBUTE)
    element.style.setProperty('--akari-light-alpha', '0%')
    element.style.setProperty('--akari-light-mid', '0%')
    element.style.setProperty('--akari-light-sheen', '0%')
    element.style.setProperty('--akari-light-opacity', '0')
    lastWritten.delete(element)
  }

  function clearLit(): void {
    for (const element of litSet) {
      resetLightIntensity(element)
    }
    litSet.clear()
  }

  function rebuildTracked(): void {
    tracked.clear()
    rectCache.clear()
    rectsDirty = true
    if (!attached) return
    if (attached.matches(selector)) {
      tracked.add(attached)
    }
    for (const element of attached.querySelectorAll<HTMLElement>(selector)) {
      tracked.add(element)
    }
  }

  function detachObservers(): void {
    mutationObserver?.disconnect()
    mutationObserver = null
    resizeObserver?.disconnect()
    resizeObserver = null
  }

  function attachObservers(element: HTMLElement): void {
    detachObservers()
    if (typeof MutationObserver !== 'undefined') {
      const simpleAttr = /^\[([a-zA-Z0-9_-]+)\]$/.exec(selector.trim())?.[1]
      mutationObserver = new MutationObserver(() => {
        rebuildTracked()
      })
      mutationObserver.observe(element, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: simpleAttr ? [simpleAttr] : ['class', 'data-akari-lit'],
      })
    }
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        markRectsDirty()
      })
      resizeObserver.observe(element)
    }
  }

  function refreshRects(now: number): void {
    for (const element of tracked) {
      if (!element.isConnected) {
        tracked.delete(element)
        rectCache.delete(element)
        if (litSet.delete(element)) {
          resetLightIntensity(element)
        }
        continue
      }
      rectCache.set(element, element.getBoundingClientRect())
    }
    rectsDirty = false
    lastRectReadAt = now
  }

  function apply(): void {
    frame = 0
    if (!pointer || isVtCapturing()) return
    const { target, x, y } = pointer

    const ancestors = new Set<HTMLElement>()
    for (
      let element = target.closest<HTMLElement>(selector);
      element;
      element = element.parentElement?.closest<HTMLElement>(selector) ?? null
    ) {
      ancestors.add(element)
      if (!tracked.has(element)) {
        tracked.add(element)
        rectsDirty = true
      }
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (rectsDirty || now - lastRectReadAt > RECT_CACHE_MAX_AGE_MS) {
      refreshRects(now)
    }

    const vw = typeof window !== 'undefined' ? window.innerWidth : 0
    const vh = typeof window !== 'undefined' ? window.innerHeight : 0
    const hasViewport = vw > 0 && vh > 0

    const nextLit = new Set<HTMLElement>()
    for (const element of tracked) {
      let box = rectCache.get(element)
      if (!box) {
        if (!element.isConnected) {
          tracked.delete(element)
          continue
        }
        box = element.getBoundingClientRect()
        rectCache.set(element, box)
      }

      const isAncestor = ancestors.has(element)
      if (
        !isAncestor &&
        hasViewport &&
        (box.bottom + proximityPx < 0 ||
          box.top - proximityPx > vh ||
          box.right + proximityPx < 0 ||
          box.left - proximityPx > vw)
      ) {
        continue
      }

      const hasSize = box.width > 0 || box.height > 0
      const dx = x < box.left ? box.left - x : x > box.right ? x - box.right : 0
      const dy = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0
      const outDist = Math.hypot(dx, dy)

      if (!isAncestor && !(hasSize && outDist <= proximityPx)) {
        continue
      }

      const rawLx = x - box.left
      const rawLy = y - box.top
      const lx = Math.round(rawLx * 2) / 2
      const ly = Math.round(rawLy * 2) / 2
      const prev = lastWritten.get(element) ?? {}
      const style = element.style

      if (prev.x !== lx) style.setProperty('--akari-light-x', `${lx}px`)
      if (prev.y !== ly) style.setProperty('--akari-light-y', `${ly}px`)

      // Project pointer onto a smooth rounded-rect contour and fade out in card interior.
      const W = Math.max(1, box.width)
      const H = Math.max(1, box.height)
      const rNav = Math.min(68, W * 0.46, H * 0.46)
      const innerBand = Math.max(8, rNav * 0.92)
      const cxNav = Math.min(Math.max(rawLx, rNav), W - rNav)
      const cyNav = Math.min(Math.max(rawLy, rNav), H - rNav)
      const vx = rawLx - cxNav
      const vy = rawLy - cyNav
      const vLen = Math.hypot(vx, vy)
      const inDepth = outDist > 0 ? 0 : Math.max(0, rNav - vLen)

      const t =
        outDist > 0
          ? proximityPx > 0
            ? Math.max(0, 1 - outDist / proximityPx)
            : 0
          : innerBand > 0
            ? Math.max(0, 1 - inDepth / innerBand)
            : 0
      const eased = t * t * (3 - 2 * t)

      if (eased <= 0.004) {
        if (litSet.has(element)) {
          resetLightIntensity(element)
        } else {
          lastWritten.set(element, { ...prev, x: lx, y: ly })
        }
        continue
      }

      const nx = vLen > 1e-4 ? vx / vLen : 0
      const ny = vLen > 1e-4 ? vy / vLen : -1
      const rCard = Math.min(20, W * 0.5, H * 0.5)
      const cxCard = Math.min(Math.max(rawLx, rCard), W - rCard)
      const cyCard = Math.min(Math.max(rawLy, rCard), H - rCard)
      const ex = Math.round((cxCard + nx * rCard) * 2) / 2
      const ey = Math.round((cyCard + ny * rCard) * 2) / 2
      const angle = Math.round(Math.atan2(nx, -ny) * (180 / Math.PI) * 10) / 10
      const edgeLen = Math.abs(ny) * W + Math.abs(nx) * H
      const baseSpan = Math.min(1, Math.max(0.32, (edgeLen - rCard * 0.8) / 220))
      const cornerAtten = 1 - 0.72 * (2 * Math.abs(nx) * Math.abs(ny))
      const span = Math.round(Math.max(0.24, baseSpan * cornerAtten) * 100) / 100
      const alpha = Math.round(eased * 78)
      const mid = Math.round(eased * 44)
      const sheen = Math.round(eased * 180) / 10
      const opacity = Math.round(eased * 100) / 100

      if (prev.ex !== ex) style.setProperty('--akari-light-edge-x', `${ex}px`)
      if (prev.ey !== ey) style.setProperty('--akari-light-edge-y', `${ey}px`)
      if (prev.angle !== angle) style.setProperty('--akari-light-angle', `${angle}deg`)
      if (prev.span !== span) style.setProperty('--akari-light-span', `${span}`)
      if (prev.alpha !== alpha) style.setProperty('--akari-light-alpha', `${alpha}%`)
      if (prev.mid !== mid) style.setProperty('--akari-light-mid', `${mid}%`)
      if (prev.sheen !== sheen) style.setProperty('--akari-light-sheen', `${sheen.toFixed(1)}%`)
      if (prev.opacity !== opacity) style.setProperty('--akari-light-opacity', `${opacity}`)

      if (!litSet.has(element)) {
        element.setAttribute(LIT_ACTIVE_ATTRIBUTE, '')
      }
      lastWritten.set(element, { x: lx, y: ly, ex, ey, angle, span, alpha, mid, sheen, opacity })
      nextLit.add(element)
    }

    for (const element of litSet) {
      if (!nextLit.has(element)) {
        resetLightIntensity(element)
      }
    }
    litSet.clear()
    for (const element of nextLit) {
      litSet.add(element)
    }
  }

  function onPointer(event: PointerEvent): void {
    if (typeof document === 'undefined') return
    const isHoverPointer = event.pointerType === 'mouse' || event.pointerType === 'pen'
    if (lastHoverState !== isHoverPointer) {
      lastHoverState = isHoverPointer
      document.documentElement.toggleAttribute(hoverAttribute, isHoverPointer)
    }
    if (!isHoverPointer) {
      clearLit()
    }
  }

  function onMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
    if (isVtCapturing()) return
    if (!(event.target instanceof Element)) return
    pointer = { target: event.target, x: event.clientX, y: event.clientY }
    if (!frame && typeof requestAnimationFrame === 'function') {
      frame = requestAnimationFrame(apply)
    }
  }

  function onLeave(): void {
    if (frame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(frame)
      frame = 0
    }
    pointer = null
    clearLit()
  }

  if (!getCurrentInstance()) return

  watch(
    surface,
    (element, previous) => {
      const prev = previous ?? attached
      prev?.removeEventListener('pointermove', onMove)
      prev?.removeEventListener('pointerleave', onLeave)
      if (prev && prev !== element) {
        detachObservers()
        clearLit()
      }
      attached = element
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
    detachObservers()
    attached?.removeEventListener('pointermove', onMove)
    attached?.removeEventListener('pointerleave', onLeave)
    attached = null
    tracked.clear()
    rectCache.clear()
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
