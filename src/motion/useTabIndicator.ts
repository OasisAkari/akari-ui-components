import { nextTick, watch, type Ref } from 'vue'

export interface UseTabIndicatorOptions {
  /** Selector matching the sliding indicator element inside `bar`. Defaults to `'.akari-page-tabs__indicator'`. */
  indicatorSelector?: string
  /** Selector matching tab items inside `bar`. Defaults to `'.akari-page-tabs__tab'`. */
  tabSelector?: string
}

const DEFAULT_INDICATOR_SELECTOR = '.akari-page-tabs__indicator'
const DEFAULT_TAB_SELECTOR = '.akari-page-tabs__tab'

// Easing without overshoot for sliding into either end of the bar.
const SETTLE =
  'var(--md-sys-motion-easing-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1))'

/**
 * Slides a tab bar's active indicator from its previous box to the new current
 * tab via FLIP transform. Into the first or last tab it eases without spring
 * overshoot so rounded bar ends stay crisp.
 */
export function useTabIndicator(
  bar: Ref<HTMLElement | null>,
  current: () => number,
  options?: UseTabIndicatorOptions,
): void {
  const indicatorSelector = options?.indicatorSelector ?? DEFAULT_INDICATOR_SELECTOR
  const tabSelector = options?.tabSelector ?? DEFAULT_TAB_SELECTOR

  watch(
    current,
    () => {
      const indicator = bar.value?.querySelector<HTMLElement>(indicatorSelector)
      if (!indicator) return
      const from = indicator.getBoundingClientRect()

      void nextTick(() => {
        const to = indicator.getBoundingClientRect()
        if (!from.width || !to.width || !indicator.isConnected) return
        const dx = from.left - to.left
        const scale = from.width / to.width
        if (Math.abs(dx) < 0.5 && Math.abs(scale - 1) < 0.01) return

        const count = bar.value?.querySelectorAll(tabSelector).length ?? 0
        const edge = current() === 0 || current() === count - 1
        indicator.style.transition = 'none'
        indicator.style.transform = `translateX(${dx}px) scaleX(${scale})`
        void indicator.getBoundingClientRect()
        indicator.style.transition = ''
        indicator.style.transitionTimingFunction = edge ? SETTLE : ''
        indicator.style.transform = ''
      })
    },
    { flush: 'pre' },
  )
}
