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

export interface PointerLightOptions {
  /** CSS selector matching lit surfaces inside the container. Defaults to `'[data-akari-lit]'`. */
  selector?: string
  /** Root attribute toggled for mouse/pen hover input. Defaults to `'data-akari-hover'`. */
  hoverAttribute?: string
}

/**
 * Tracks mouse/pen pointer position in a batched read-before-write rAF loop and
 * writes `--akari-light-x` / `--akari-light-y` onto each matching surface under
 * the pointer (SSR-safe).
 */
export function usePointerLight(
  surface: Ref<HTMLElement | null>,
  options?: PointerLightOptions,
): void {
  const selector = options?.selector ?? DEFAULT_LIT_SELECTOR
  const hoverAttribute = options?.hoverAttribute ?? POINTER_HOVER_ATTRIBUTE

  let frame = 0
  let pointer: { target: Element; x: number; y: number } | null = null
  let attached: HTMLElement | null = null

  function apply(): void {
    frame = 0
    if (!pointer) return
    const { target, x, y } = pointer
    // Read all boxes before writing styles to avoid nested layout thrashing.
    const lit: [HTMLElement, DOMRect][] = []
    for (
      let element = target.closest<HTMLElement>(selector);
      element;
      element = element.parentElement?.closest<HTMLElement>(selector) ?? null
    ) {
      lit.push([element, element.getBoundingClientRect()])
    }
    for (const [element, box] of lit) {
      element.style.setProperty('--akari-light-x', `${x - box.left}px`)
      element.style.setProperty('--akari-light-y', `${y - box.top}px`)
    }
  }

  function onPointer(event: PointerEvent): void {
    if (typeof document === 'undefined') return
    document.documentElement.toggleAttribute(
      hoverAttribute,
      event.pointerType === 'mouse' || event.pointerType === 'pen',
    )
  }

  function onMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
    if (!(event.target instanceof Element)) return
    pointer = { target: event.target, x: event.clientX, y: event.clientY }
    if (!frame && typeof requestAnimationFrame === 'function') {
      frame = requestAnimationFrame(apply)
    }
  }

  if (!getCurrentInstance()) return

  watch(
    surface,
    (element, previous) => {
      ;(previous ?? attached)?.removeEventListener('pointermove', onMove)
      attached = element
      element?.addEventListener('pointermove', onMove, { passive: true })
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
    attached = null
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('pointerdown', onPointer)
    }
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute(hoverAttribute)
    }
  })
}
