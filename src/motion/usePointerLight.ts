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

/** Default distance in CSS pixels outside a surface that still excites its edge light. */
export const DEFAULT_LIGHT_PROXIMITY_PX = 108

const RECT_CACHE_MAX_AGE_MS = 200

export interface PointerLightOptions {
  /** CSS selector matching lit surfaces inside the container. Defaults to `'[data-akari-lit]'`. */
  selector?: string
  /** Root attribute toggled for mouse/pen hover input. Defaults to `'data-akari-hover'`. */
  hoverAttribute?: string
  /** Distance outside a lit surface that excites its bevel glow and outward aura. Defaults to `108`. */
  proximityPx?: number
}

interface WrittenLight {
  x: number
  y: number
  ex: number
  ey: number
  alpha: number
  mid: number
  sheen: number
  opacity: number
}

/**
 * Tracks mouse/pen pointer position in a batched read-before-write rAF loop and
 * writes `--akari-light-x` / `--akari-light-y`, edge-clamped orb coordinates
 * (`--akari-light-edge-x` / `--akari-light-edge-y`), and proximity-eased
 * excitation intensities (`--akari-light-alpha`, `--akari-light-mid`,
 * `--akari-light-sheen`, `--akari-light-opacity`) onto matching surfaces under
 * or near the pointer (SSR-safe).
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
    if (!pointer) return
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
      const dist = Math.hypot(dx, dy)

      if (isAncestor || (hasSize && dist <= proximityPx)) {
        const lx = Math.round((x - box.left) * 2) / 2
        const ly = Math.round((y - box.top) * 2) / 2
        const ex = Math.round(Math.min(Math.max(0, x - box.left), Math.max(0, box.width)) * 2) / 2
        const ey = Math.round(Math.min(Math.max(0, y - box.top), Math.max(0, box.height)) * 2) / 2
        const t =
          dist <= 0
            ? 1
            : proximityPx > 0
              ? Math.max(0, 1 - dist / proximityPx)
              : 0
        const eased = t * t * (3 - 2 * t)
        const alpha = Math.round(eased * 92)
        const mid = Math.round(eased * 58)
        const sheen = Math.round(eased * 150) / 10
        const opacity = Math.round(eased * 100) / 100

        const prev = lastWritten.get(element)
        const style = element.style
        if (!prev || prev.x !== lx) style.setProperty('--akari-light-x', `${lx}px`)
        if (!prev || prev.y !== ly) style.setProperty('--akari-light-y', `${ly}px`)
        if (!prev || prev.ex !== ex) style.setProperty('--akari-light-edge-x', `${ex}px`)
        if (!prev || prev.ey !== ey) style.setProperty('--akari-light-edge-y', `${ey}px`)
        if (!prev || prev.alpha !== alpha) style.setProperty('--akari-light-alpha', `${alpha}%`)
        if (!prev || prev.mid !== mid) style.setProperty('--akari-light-mid', `${mid}%`)
        if (!prev || prev.sheen !== sheen) {
          style.setProperty('--akari-light-sheen', `${sheen.toFixed(1)}%`)
        }
        if (!prev || prev.opacity !== opacity) {
          style.setProperty('--akari-light-opacity', `${opacity}`)
        }

        if (!litSet.has(element)) {
          element.setAttribute(LIT_ACTIVE_ATTRIBUTE, '')
        }
        lastWritten.set(element, { x: lx, y: ly, ex, ey, alpha, mid, sheen, opacity })
        nextLit.add(element)
      }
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
