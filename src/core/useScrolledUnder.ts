import {
  getCurrentInstance,
  onMounted,
  onUnmounted,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'

/**
 * Tracks whether the window has scrolled past `threshold` pixels (SSR-safe).
 */
export function useScrolledUnder(
  threshold: MaybeRefOrGetter<number> = 0,
): Ref<boolean> {
  const scrolled = ref(false)

  const update = (): void => {
    if (typeof window === 'undefined') {
      scrolled.value = false
      return
    }
    const raw = toValue(threshold)
    const limit = Number.isFinite(raw) ? raw : 0
    scrolled.value = window.scrollY > limit
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      update()
      if (typeof window !== 'undefined') {
        window.addEventListener('scroll', update, { passive: true })
      }
    })

    watch(() => toValue(threshold), update)

    onUnmounted(() => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('scroll', update)
      }
    })
  } else if (typeof window !== 'undefined') {
    update()
  }

  return scrolled
}
