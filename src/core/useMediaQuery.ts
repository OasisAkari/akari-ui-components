import { getCurrentInstance, onMounted, onUnmounted, ref, type Ref } from 'vue'

/**
 * Tracks a CSS media query reactively (SSR-safe).
 * Starts at `initial` (default `false`) so the first client render matches SSR,
 * then updates on mount and whenever the media query changes.
 */
export function useMediaQuery(query: string, initial = false): Ref<boolean> {
  const matches = ref(initial)
  let list: MediaQueryList | undefined

  const update = (): void => {
    matches.value = list?.matches ?? initial
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return
      }
      list = window.matchMedia(query)
      update()
      list.addEventListener('change', update)
    })

    onUnmounted(() => {
      list?.removeEventListener('change', update)
      list = undefined
    })
  } else if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    matches.value = window.matchMedia(query).matches
  }

  return matches
}
