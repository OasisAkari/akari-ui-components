import {
  getCurrentInstance,
  nextTick,
  onMounted,
  onUnmounted,
  watch,
  type Ref,
} from 'vue'

export interface UseTabScrollOptions {
  /** Selector matching tab items inside `bar`. Defaults to `'.akari-page-tabs__tab'`. */
  tabSelector?: string
  /** Attribute toggled on `bar` when tab content overflows. Defaults to `'data-scrolls'`. */
  scrollAttribute?: string
}

const DEFAULT_TAB_SELECTOR = '.akari-page-tabs__tab'
const DEFAULT_SCROLL_ATTRIBUTE = 'data-scrolls'
const SCROLL_KEYS = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
const TOUCH_EVENTS = ['wheel', 'pointerdown', 'touchstart'] as const

function contentWidth(nav: HTMLElement, tabSelector: string): number {
  if (typeof document === 'undefined') return 0
  const tabs = nav.querySelectorAll<HTMLElement>(tabSelector)
  const range =
    typeof document.createRange === 'function' ? document.createRange() : null
  let width = 0
  for (const tab of tabs) {
    const style = getComputedStyle(tab)
    const pad =
      (Number.parseFloat(style.paddingLeft) || 0) +
      (Number.parseFloat(style.paddingRight) || 0)
    if (range) {
      range.selectNodeContents(tab)
      width += range.getBoundingClientRect().width + pad
    } else {
      width += tab.getBoundingClientRect().width
    }
  }
  return width
}

/**
 * Lets a horizontal tab bar scroll when its tabs overflow (toggling
 * `data-scrolls` by default), and reveals the active tab in screen coordinates
 * so both LTR and RTL writing directions behave consistently (SSR-safe).
 */
export function useTabScroll(
  bar: Ref<HTMLElement | null>,
  current: () => number,
  group: () => unknown,
  options?: UseTabScrollOptions,
): void {
  const tabSelector = options?.tabSelector ?? DEFAULT_TAB_SELECTOR
  const scrollAttribute = options?.scrollAttribute ?? DEFAULT_SCROLL_ATTRIBUTE

  let touched = false
  let observer: ResizeObserver | undefined
  let attached: HTMLElement | null = null

  function fit(): void {
    const nav = bar.value
    if (!nav || typeof document === 'undefined') return
    nav.toggleAttribute(
      scrollAttribute,
      contentWidth(nav, tabSelector) > nav.clientWidth + 0.5,
    )
  }

  function reveal(smooth: boolean): void {
    const nav = bar.value
    if (!nav || touched || !nav.hasAttribute(scrollAttribute)) return
    const tab = nav.querySelectorAll<HTMLElement>(tabSelector)[current()]
    if (!tab) return

    const box = nav.getBoundingClientRect()
    const rect = tab.getBoundingClientRect()
    const delta =
      rect.left < box.left
        ? rect.left - box.left
        : rect.right > box.right
          ? rect.right - box.right
          : 0
    if (Math.abs(delta) < 0.5) return
    if (typeof nav.scrollBy === 'function') {
      nav.scrollBy({ left: delta, behavior: smooth ? 'smooth' : 'instant' })
    } else {
      nav.scrollLeft += delta
    }
  }

  function onTouched(): void {
    touched = true
  }

  function onKey(event: KeyboardEvent): void {
    if (SCROLL_KEYS.includes(event.key)) touched = true
  }

  function onFontsLoaded(): void {
    fit()
    reveal(false)
  }

  if (!getCurrentInstance()) return

  watch(
    bar,
    (nav, previous) => {
      const target = previous ?? attached
      for (const name of TOUCH_EVENTS) {
        target?.removeEventListener(name, onTouched)
      }
      target?.removeEventListener('keydown', onKey)
      observer?.disconnect()
      attached = nav
      if (!nav) return
      for (const name of TOUCH_EVENTS) {
        nav.addEventListener(name, onTouched, { passive: true })
      }
      nav.addEventListener('keydown', onKey)
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => {
          fit()
          reveal(false)
        })
        observer.observe(nav)
      }
      void nextTick(() => {
        fit()
        reveal(false)
      })
    },
    { flush: 'post' },
  )

  watch(
    current,
    () => {
      touched = false
      reveal(true)
    },
    { flush: 'post' },
  )

  watch(
    group,
    () => {
      touched = false
      void nextTick(() => {
        fit()
        reveal(false)
      })
    },
    { flush: 'post' },
  )

  onMounted(() => {
    fit()
    reveal(false)
    if (typeof document !== 'undefined') {
      document.fonts?.addEventListener('loadingdone', onFontsLoaded)
    }
  })

  onUnmounted(() => {
    observer?.disconnect()
    observer = undefined
    if (typeof document !== 'undefined') {
      document.fonts?.removeEventListener('loadingdone', onFontsLoaded)
    }
    for (const name of TOUCH_EVENTS) {
      attached?.removeEventListener(name, onTouched)
    }
    attached?.removeEventListener('keydown', onKey)
    attached = null
  })
}
