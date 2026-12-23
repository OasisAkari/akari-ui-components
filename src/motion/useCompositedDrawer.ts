import { onBeforeUnmount, watch, type Ref } from 'vue'

/**
 * `@m3e/web` slides a drawer by animating `margin`, which is a layout property:
 * every frame of the animation restyles and re-lays out the drawer's whole
 * subtree. Swapping the rule for a composited `transform` takes the slide off
 * the main thread so the drawer keeps moving while the page paints behind it.
 */
const STYLES = `
.start {
  transition:
    transform var(--md-sys-motion-duration-medium4, 400ms) var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)),
    visibility var(--md-sys-motion-duration-medium4, 400ms) var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)) allow-discrete,
    background-color var(--md-sys-motion-duration-medium4, 400ms) var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)),
    box-shadow var(--md-sys-motion-duration-medium4, 400ms) var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)) !important;
}

:host([start]) .start {
  margin-right: 0 !important;
  margin-left: 0 !important;
  transform: translateX(0);
}

:host(:not([start])) .start {
  margin-right: 0 !important;
  margin-left: 0 !important;
  transform: translateX(-100%);
}

:host(:not([start]):state(--rtl)) .start {
  transform: translateX(100%);
}
`

/**
 * Patches an `m3e-drawer-container` so its slide runs on the compositor
 * instead of animating `margin` (SSR-safe).
 */
export function useCompositedDrawer(drawer: Ref<HTMLElement | null>): void {
  let detach: (() => void) | null = null

  watch(
    drawer,
    (element) => {
      detach?.()
      detach = null
      if (!element || typeof customElements === 'undefined') return

      let cancelled = false

      const patch = (attempt: number): void => {
        if (cancelled) return
        const root = element.shadowRoot
        if (!root) {
          if (attempt < 10 && typeof window !== 'undefined') {
            window.setTimeout(() => patch(attempt + 1), 16)
          }
          return
        }

        if (Reflect.has(root, 'adoptedStyleSheets')) {
          const sheet = new CSSStyleSheet()
          sheet.replaceSync(STYLES)
          root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
          if (
            (import.meta as { env?: { DEV?: boolean } }).env?.DEV &&
            !root.querySelector('.start')
          ) {
            console.warn(
              '[akari] the drawer container has no .start element; the composited slide is a no-op. Re-check @m3e/web markup.',
            )
          }
          detach = () => {
            cancelled = true
            root.adoptedStyleSheets = root.adoptedStyleSheets.filter(
              (item) => item !== sheet,
            )
          }
          return
        }

        const style = document.createElement('style')
        style.id = 'akari-drawer-slide'
        style.textContent = STYLES
        root.append(style)
        detach = () => {
          cancelled = true
          style.remove()
        }
      }

      void customElements
        .whenDefined('m3e-drawer-container')
        .then(() => patch(0))
        .catch(() => undefined)
    },
    { immediate: true, flush: 'post' },
  )

  onBeforeUnmount(() => {
    detach?.()
    detach = null
  })
}
