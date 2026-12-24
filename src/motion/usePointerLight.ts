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

/** Set on lit surfaces while the pointer hovers or approaches them (soft surface glow). */
export const LIT_HOVER_ATTRIBUTE = 'data-akari-lit-hover'

/** Default selector matching surfaces whose pattern lights up under the pointer. */
export const DEFAULT_LIT_SELECTOR = '[data-akari-lit]'

/** Default distance in CSS pixels outside a surface that still excites its edge sweep. */
export const DEFAULT_LIGHT_PROXIMITY_PX = 72

/** Default outer radius of the continuous world-space soft glow field (`420×420`). */
export const DEFAULT_SOFT_RADIUS_PX = 210

const RECT_CACHE_MAX_AGE_MS = 200
const VT_CAPTURING_ATTRIBUTE = 'data-akari-vt-capturing'

export interface PointerLightOptions {
  /** CSS selector matching lit surfaces inside the container. Defaults to `'[data-akari-lit]'`. */
  selector?: string
  /** Root attribute toggled for mouse/pen hover input. Defaults to `'data-akari-hover'`. */
  hoverAttribute?: string
  /** Distance outside a lit surface that excites its edge rim sweep. Defaults to `72`. */
  proximityPx?: number
  /** Outer radius in CSS pixels for the world-space soft surface glow field. Defaults to `210`. */
  softRadiusPx?: number
}

interface WrittenLight {
  x?: number
  y?: number
  rx?: number
  ry?: number
  soft?: number
  ex?: number
  ey?: number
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
 * writes `--akari-light-x` / `--akari-light-y`, perimeter-snapped rim-glow
 * coordinates (`--akari-light-edge-x`, `--akari-light-edge-y`), and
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
  const softRadiusPx = Math.max(0, options?.softRadiusPx ?? DEFAULT_SOFT_RADIUS_PX)
  const maxReach = Math.max(proximityPx, softRadiusPx)
  const softFullPx = softRadiusPx * (150 / 210)

  let frame = 0
  let pointer: { target: Element; x: number; y: number } | null = null
  let attached: HTMLElement | null = null
  let lastHoverState: boolean | null = null
  const tracked = new Set<HTMLElement>()
  const rectCache = new Map<HTMLElement, DOMRect>()
  const litSet = new Set<HTMLElement>()
  const hoveredSet = new Set<HTMLElement>()
  const lastWritten = new WeakMap<HTMLElement, WrittenLight>()
  let rectsDirty = true
  let lastRectReadAt = 0
  let mutationObserver: MutationObserver | null = null
  let resizeObserver: ResizeObserver | null = null

  function markRectsDirty(): void {
    rectsDirty = true
  }

  function resetRimIntensity(element: HTMLElement): void {
    element.removeAttribute(LIT_ACTIVE_ATTRIBUTE)
    element.style.setProperty('--akari-light-alpha', '0%')
    element.style.setProperty('--akari-light-mid', '0%')
    element.style.setProperty('--akari-light-sheen', '0%')
    element.style.setProperty('--akari-light-opacity', '0')
  }

  function resetLightIntensity(element: HTMLElement): void {
    resetRimIntensity(element)
    element.removeAttribute(LIT_HOVER_ATTRIBUTE)
    element.style.setProperty('--akari-light-soft', '0')
    lastWritten.delete(element)
  }

  function clearLit(): void {
    const active = new Set<HTMLElement>([...hoveredSet, ...litSet])
    for (const element of active) {
      resetLightIntensity(element)
    }
    hoveredSet.clear()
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

  function apply(): void {
    frame = 0
    if (!pointer || isVtCapturing()) return
    const { target, x, y } = pointer

    const ancestors = new Map<HTMLElement, number>()
    let rank = 0
    for (
      let element = target.closest<HTMLElement>(selector);
      element;
      element = element.parentElement?.closest<HTMLElement>(selector) ?? null
    ) {
      if (!ancestors.has(element)) {
        ancestors.set(element, rank)
        rank += 1
      }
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
    }

    const candidates: LightCandidate[] = []
    let totalEdge = 0

    // Pass 1: Evaluate world-space soft field and perimeter rim candidates.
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
      const lx = Math.round(rawLx * 2) / 2
      const ly = Math.round(rawLy * 2) / 2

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
      const rx = Math.round(Math.min(110, Math.max(28, W * 0.82)))
      const ry = Math.round(Math.min(110, Math.max(28, H * 0.82)))
      const minAxis = Math.min(rx, ry)
      const outerReach =
        proximityPx > 0 ? Math.min(proximityPx, Math.max(24, minAxis * 0.92)) : 0
      const innerReach = Math.max(proximityPx, minAxis)
      const rCorner = Math.min(20, W * 0.5, H * 0.5)
      const qx = Math.abs(rawLx - W * 0.5) - (W * 0.5 - rCorner)
      const qy = Math.abs(rawLy - H * 0.5) - (H * 0.5 - rCorner)
      const sdf =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
        Math.min(Math.max(qx, qy), 0) -
        rCorner
      const inDepth = outDist > 0 ? 0 : Math.max(0, -sdf)

      // Keep projected edge-x/y populated for contour-snapped callers.
      const rNav = Math.min(68, W * 0.46, H * 0.46)
      const cxNav = Math.min(Math.max(rawLx, rNav), W - rNav)
      const cyNav = Math.min(Math.max(rawLy, rNav), H - rNav)
      const vx = rawLx - cxNav
      const vy = rawLy - cyNav
      const vLen = Math.hypot(vx, vy)

      let rawEdge = 0
      if (outDist <= outerReach) {
        const edgeT =
          outDist > 0
            ? outerReach > 0
              ? Math.max(0, 1 - outDist / outerReach)
              : 0
            : innerReach > 0
              ? Math.max(0, 1 - inDepth / innerReach)
              : 0
        rawEdge = edgeT * edgeT * (3 - 2 * edgeT)
        if (ancestorRank !== undefined && ancestorRank > 0) {
          rawEdge *= 0.45
        }
      }

      if (soft <= 0.004 && rawEdge <= 0.004) {
        if (hoveredSet.has(element) || litSet.has(element)) {
          resetLightIntensity(element)
        } else {
          const prev = lastWritten.get(element) ?? {}
          if (prev.x !== lx) element.style.setProperty('--akari-light-x', `${lx}px`)
          if (prev.y !== ly) element.style.setProperty('--akari-light-y', `${ly}px`)
          lastWritten.set(element, { ...prev, x: lx, y: ly })
        }
        continue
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
      })
      if (rawEdge > 0.004) {
        totalEdge += rawEdge
      }
    }

    // Pass 2: Conserve perimeter rim flux across adjacent cards and write diffs.
    const edgeScale = totalEdge > 1 ? 1 / totalEdge : 1
    const nextLit = new Set<HTMLElement>()
    const nextHovered = new Set<HTMLElement>()

    for (const candidate of candidates) {
      const { element, lx, ly, rawLx, rawLy, W, H, rx, ry, rCorner, vx, vy, vLen, rawEdge, soft } =
        candidate
      const prev = lastWritten.get(element) ?? {}
      const style = element.style

      if (prev.x !== lx) style.setProperty('--akari-light-x', `${lx}px`)
      if (prev.y !== ly) style.setProperty('--akari-light-y', `${ly}px`)

      const edgeEased = rawEdge * edgeScale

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

      if (edgeEased <= 0.004) {
        if (litSet.has(element)) {
          resetRimIntensity(element)
        }
        lastWritten.set(element, {
          x: lx,
          y: ly,
          soft: soft > 0.004 ? soft : 0,
          alpha: 0,
          mid: 0,
          sheen: 0,
          opacity: 0,
        })
        continue
      }

      const nx = vLen > 1e-4 ? vx / vLen : 0
      const ny = vLen > 1e-4 ? vy / vLen : -1
      const cxCard = Math.min(Math.max(rawLx, rCorner), W - rCorner)
      const cyCard = Math.min(Math.max(rawLy, rCorner), H - rCorner)
      const ex = Math.round((cxCard + nx * rCorner) * 2) / 2
      const ey = Math.round((cyCard + ny * rCorner) * 2) / 2
      const alpha = Math.round(edgeEased * 34)
      const mid = Math.round(edgeEased * 19)
      const sheen = Math.round(edgeEased * 75) / 10
      const opacity = Math.round(edgeEased * 100) / 100

      if (prev.rx !== rx) style.setProperty('--akari-light-rx', `${rx}px`)
      if (prev.ry !== ry) style.setProperty('--akari-light-ry', `${ry}px`)
      if (prev.ex !== ex) style.setProperty('--akari-light-edge-x', `${ex}px`)
      if (prev.ey !== ey) style.setProperty('--akari-light-edge-y', `${ey}px`)
      if (prev.alpha !== alpha) style.setProperty('--akari-light-alpha', `${alpha}%`)
      if (prev.mid !== mid) style.setProperty('--akari-light-mid', `${mid}%`)
      if (prev.sheen !== sheen) style.setProperty('--akari-light-sheen', `${sheen.toFixed(1)}%`)
      if (prev.opacity !== opacity) style.setProperty('--akari-light-opacity', `${opacity}`)

      if (!litSet.has(element)) {
        element.setAttribute(LIT_ACTIVE_ATTRIBUTE, '')
      }
      lastWritten.set(element, {
        x: lx,
        y: ly,
        rx,
        ry,
        soft: soft > 0.004 ? soft : 0,
        ex,
        ey,
        alpha,
        mid,
        sheen,
        opacity,
      })
      nextLit.add(element)
    }

    for (const element of litSet) {
      if (!nextLit.has(element)) {
        if (nextHovered.has(element)) {
          resetRimIntensity(element)
        } else {
          resetLightIntensity(element)
        }
      }
    }
    for (const element of hoveredSet) {
      if (!nextHovered.has(element)) {
        resetLightIntensity(element)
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
