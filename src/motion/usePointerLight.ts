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

/** Default selector matching surfaces whose pattern lights up under the pointer. */
export const DEFAULT_LIT_SELECTOR = '[data-akari-lit]'

/** Default distance in CSS pixels outside a surface that still excites its edge light. */
export const DEFAULT_LIGHT_PROXIMITY_PX = 160

export interface PointerLightOptions {
  /** CSS selector matching lit surfaces inside the container. Defaults to `'[data-akari-lit]'`. */
  selector?: string
  /** Root attribute toggled for mouse/pen hover input. Defaults to `'data-akari-hover'`. */
  hoverAttribute?: string
  /** Distance outside a lit surface that excites its bevel glow and outward aura. Defaults to `160`. */
  proximityPx?: number
}

function resetLightIntensity(element: HTMLElement): void {
  element.style.setProperty('--akari-light-alpha', '0%')
  element.style.setProperty('--akari-light-mid', '0%')
  element.style.setProperty('--akari-light-sheen', '0%')
}

/**
 * Tracks mouse/pen pointer position in a batched read-before-write rAF loop and
 * writes `--akari-light-x` / `--akari-light-y` plus proximity-eased excitation
 * intensities (`--akari-light-alpha`, `--akari-light-mid`, `--akari-light-sheen`)
 * onto matching surfaces under or near the pointer (SSR-safe).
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
  const litSet = new Set<HTMLElement>()

  function clearLit(): void {
    for (const element of litSet) {
      resetLightIntensity(element)
    }
    litSet.clear()
  }

  function apply(): void {
    frame = 0
    if (!pointer) return
    const { target, x, y } = pointer

    const ancestors = new Set<HTMLElement>()
    const candidates = new Set<HTMLElement>()
    for (
      let element = target.closest<HTMLElement>(selector);
      element;
      element = element.parentElement?.closest<HTMLElement>(selector) ?? null
    ) {
      ancestors.add(element)
      candidates.add(element)
    }
    if (attached) {
      for (const element of attached.querySelectorAll<HTMLElement>(selector)) {
        candidates.add(element)
      }
    }

    // Read all boxes before writing styles to avoid nested layout thrashing.
    const measured: Array<[HTMLElement, DOMRect, boolean]> = []
    for (const element of candidates) {
      measured.push([element, element.getBoundingClientRect(), ancestors.has(element)])
    }

    const nextLit = new Set<HTMLElement>()
    for (const [element, box, isAncestor] of measured) {
      const hasSize = box.width > 0 || box.height > 0
      const dx = x < box.left ? box.left - x : x > box.right ? x - box.right : 0
      const dy = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0
      const dist = Math.hypot(dx, dy)

      if (isAncestor || (hasSize && dist <= proximityPx)) {
        element.style.setProperty('--akari-light-x', `${x - box.left}px`)
        element.style.setProperty('--akari-light-y', `${y - box.top}px`)
        const t =
          dist <= 0
            ? 1
            : proximityPx > 0
              ? Math.max(0, 1 - dist / proximityPx)
              : 0
        const eased = t * t * (3 - 2 * t)
        element.style.setProperty('--akari-light-alpha', `${Math.round(eased * 92)}%`)
        element.style.setProperty('--akari-light-mid', `${Math.round(eased * 58)}%`)
        element.style.setProperty('--akari-light-sheen', `${(eased * 15).toFixed(1)}%`)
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
    document.documentElement.toggleAttribute(hoverAttribute, isHoverPointer)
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
        clearLit()
      }
      attached = element
      element?.addEventListener('pointermove', onMove, { passive: true })
      element?.addEventListener('pointerleave', onLeave, { passive: true })
    },
    { immediate: true },
  )

  onMounted(() => {
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', onPointer, { passive: true })
      window.addEventListener('pointerdown', onPointer, { passive: true })
    }
  })

  onUnmounted(() => {
    if (frame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(frame)
      frame = 0
    }
    attached?.removeEventListener('pointermove', onMove)
    attached?.removeEventListener('pointerleave', onLeave)
    attached = null
    clearLit()
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('pointerdown', onPointer)
    }
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute(hoverAttribute)
    }
  })
}
