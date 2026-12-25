import {
  computed,
  getCurrentInstance,
  inject,
  onMounted,
  onUnmounted,
  provide,
  readonly,
  ref,
  toValue,
  watch,
} from 'vue'
import { isExternalUrl, useComponentI18n, useUiContext } from '../core'
import type { AkariMotionScheme } from '../motion'
import { SEARCH_LOCALES } from './i18n'
import { AKARI_SEARCH_KEY } from './symbols'
import type {
  AkariSearchApi,
  AkariSearchResult,
  AkariSearchTriggerRole,
  SearchProviderOptions,
} from './types'

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

export function provideSearch(options: SearchProviderOptions): AkariSearchApi {
  const uiContext = useUiContext()
  const i18n = useComponentI18n('search', SEARCH_LOCALES)

  const enabled = computed<boolean>(() => toValue(options.enabled) ?? true)
  const placeholder = computed<string | undefined>(() =>
    toValue(options.placeholder),
  )
  const shortcut = computed<string | false>(() => {
    const raw = toValue(options.shortcut)
    if (raw === false) return false
    if (raw === undefined) return 'k'
    const trimmed = raw.trim().toLowerCase()
    return trimmed || false
  })
  const maxResults = computed<number>(() => {
    const raw = toValue(options.maxResults)
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
      ? Math.floor(raw)
      : 12
  })
  const debounceMs = computed<number>(() => {
    const raw = toValue(options.debounce)
    return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0
      ? raw
      : 120
  })
  const motion = computed<AkariMotionScheme>(
    () => toValue(options.motion) ?? 'expressive',
  )

  const isOpen = ref(false)
  const inlineActive = ref(false)
  const query = ref('')
  const results = ref<AkariSearchResult[]>([])
  const loading = ref(false)
  // Kept raw so the error message follows reactive locale/override changes.
  const failure = ref<unknown>(null)
  const error = computed<string | null>(() => {
    if (failure.value === null) return null
    return options.formatError
      ? options.formatError(failure.value)
      : i18n.t('failed')
  })
  const activeIndex = ref(-1)

  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let requestId = 0
  let previousFocus: HTMLElement | null = null
  const triggers: Record<AkariSearchTriggerRole, HTMLElement | null> = {
    home: null,
    dock: null,
  }
  let activeTrigger: AkariSearchTriggerRole = 'home'

  function clearTimer(): void {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  function abortRequest(): void {
    controller?.abort()
    controller = undefined
    requestId += 1
  }

  function resetResults(): void {
    results.value = []
    activeIndex.value = -1
    loading.value = false
    failure.value = null
  }

  async function executeSearch(value: string): Promise<void> {
    const trimmed = value.trim()
    if (!trimmed) {
      resetResults()
      return
    }

    abortRequest()
    const currentRequest = ++requestId
    const currentController = new AbortController()
    controller = currentController

    loading.value = true
    failure.value = null

    try {
      const nextResults = await options.search(trimmed, {
        limit: maxResults.value,
        signal: currentController.signal,
        lang: uiContext.value.lang,
      })

      if (
        currentRequest !== requestId ||
        currentController.signal.aborted
      ) {
        return
      }

      results.value = nextResults
      activeIndex.value = nextResults.length ? 0 : -1
    } catch (cause) {
      if (
        currentRequest !== requestId ||
        currentController.signal.aborted ||
        isAbortError(cause)
      ) {
        return
      }

      results.value = []
      activeIndex.value = -1
      failure.value = cause
    } finally {
      if (currentRequest === requestId) {
        loading.value = false
      }
    }
  }

  function openSearch(): void {
    if (!enabled.value || isOpen.value) return

    if (typeof document !== 'undefined') {
      const active = document.activeElement
      previousFocus =
        active instanceof HTMLElement &&
        active !== document.body &&
        !active.closest('.akari-search-dialog')
          ? active
          : null
    } else {
      previousFocus = null
    }
    inlineActive.value = false
    query.value = ''
    resetResults()
    isOpen.value = true
  }

  function openInline(): void {
    if (!enabled.value || isOpen.value) return
    inlineActive.value = true
  }

  function closeInline(): void {
    clearTimer()
    abortRequest()
    inlineActive.value = false
    resetResults()
  }

  function searchNow(): void {
    clearTimer()
    const value = query.value
    if (!value.trim()) {
      abortRequest()
      resetResults()
      return
    }
    void executeSearch(value)
  }

  function closeSearch(): void {
    clearTimer()
    abortRequest()
    loading.value = false
    isOpen.value = false
  }

  function finalizeClose(): void {
    clearTimer()
    abortRequest()
    isOpen.value = false
    query.value = ''
    resetResults()
    const focusTarget = previousFocus?.isConnected
      ? previousFocus
      : getTrigger()
    focusTarget?.focus({ preventScroll: true })
    previousFocus = null
  }

  function setTrigger(
    element: HTMLElement | null,
    role: AkariSearchTriggerRole = 'home',
  ): void {
    triggers[role] = element
  }

  function setActiveTrigger(role: AkariSearchTriggerRole): void {
    activeTrigger = role
  }

  function getTrigger(role?: AkariSearchTriggerRole): HTMLElement | null {
    if (role) {
      const element = triggers[role]
      return element?.isConnected ? element : null
    }

    const primary = triggers[activeTrigger]
    if (primary?.isConnected) return primary

    const fallback = triggers[activeTrigger === 'home' ? 'dock' : 'home']
    if (fallback?.isConnected) return fallback

    return typeof document !== 'undefined'
      ? document.querySelector<HTMLElement>('.akari-search-trigger')
      : null
  }

  function getTriggerRect(): DOMRect | null {
    return getTrigger()?.getBoundingClientRect() ?? null
  }

  function setQuery(value: string): void {
    query.value = value
  }

  function retry(): void {
    const value = query.value.trim()
    if (!value) return

    clearTimer()
    void executeSearch(value)
  }

  function moveActive(delta: number): void {
    if (!results.value.length) return

    const next = activeIndex.value + delta
    activeIndex.value = Math.min(
      results.value.length - 1,
      Math.max(0, next < 0 ? results.value.length - 1 : next),
    )
  }

  function resolveHref(href: string): string {
    if (isExternalUrl(href)) return href
    if (options.resolveHref) return options.resolveHref(href)
    return uiContext.value.resolveUrl(href)
  }

  function navigate(result: AkariSearchResult): void {
    const resolvedHref = resolveHref(result.href)
    if (options.navigate) {
      void options.navigate(resolvedHref, result)
      return
    }
    if (typeof window === 'undefined') return
    if (isExternalUrl(resolvedHref)) {
      window.open(resolvedHref, '_blank', 'noopener,noreferrer')
      return
    }
    window.location.assign(resolvedHref)
  }

  function selectResult(result: AkariSearchResult): void {
    if (inlineActive.value) closeInline()
    else closeSearch()
    navigate(result)
  }

  function handleInputKeydown(event: KeyboardEvent): void {
    if (event.isComposing || event.keyCode === 229) return

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        moveActive(1)
        break
      case 'ArrowUp':
        event.preventDefault()
        moveActive(-1)
        break
      case 'Home':
        if (results.value.length) {
          event.preventDefault()
          activeIndex.value = 0
        }
        break
      case 'End':
        if (results.value.length) {
          event.preventDefault()
          activeIndex.value = results.value.length - 1
        }
        break
      case 'Enter': {
        const result = results.value[activeIndex.value] ?? results.value[0]
        if (result) {
          event.preventDefault()
          selectResult(result)
        }
        break
      }
      case 'Escape':
        event.preventDefault()
        if (inlineActive.value) closeInline()
        else closeSearch()
        break
    }
  }

  function handleGlobalShortcut(event: KeyboardEvent): void {
    const key = shortcut.value
    if (
      !enabled.value ||
      !key ||
      event.defaultPrevented ||
      event.altKey ||
      event.shiftKey ||
      !(event.metaKey || event.ctrlKey) ||
      event.key.toLowerCase() !== key
    ) {
      return
    }

    event.preventDefault()
    if (!isOpen.value) openSearch()
  }

  watch(query, (value) => {
    clearTimer()

    if (!isOpen.value && !inlineActive.value) return

    if (!value.trim()) {
      abortRequest()
      resetResults()
      return
    }

    const delay = debounceMs.value
    if (delay <= 0) {
      void executeSearch(value)
      return
    }

    loading.value = true
    failure.value = null
    timer = setTimeout(() => {
      timer = undefined
      if (isOpen.value || inlineActive.value) void executeSearch(value)
    }, delay)
  })

  if (getCurrentInstance()) {
    onMounted(() => {
      if (typeof window !== 'undefined') {
        window.addEventListener('keydown', handleGlobalShortcut)
      }
    })
    onUnmounted(() => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', handleGlobalShortcut)
      }
      clearTimer()
      abortRequest()
    })
  }

  const api: AkariSearchApi = {
    enabled: readonly(enabled),
    placeholder: readonly(placeholder),
    shortcut: readonly(shortcut),
    motion: readonly(motion),
    isOpen,
    inlineActive: readonly(inlineActive),
    query,
    results,
    loading,
    error,
    activeIndex,
    openSearch,
    openInline,
    closeInline,
    searchNow,
    closeSearch,
    finalizeClose,
    setTrigger,
    setActiveTrigger,
    getTrigger,
    getTriggerRect,
    setQuery,
    retry,
    handleInputKeydown,
    selectResult,
    resolveHref,
  }

  if (getCurrentInstance()) {
    provide(AKARI_SEARCH_KEY, api)
  }
  return api
}

export function useOptionalSearch(): AkariSearchApi | null {
  return getCurrentInstance() ? inject(AKARI_SEARCH_KEY, null) : null
}

export function useSearch(): AkariSearchApi {
  const api = useOptionalSearch()
  if (!api) {
    throw new Error(
      '[akari-ui-components] useSearch() must be called inside a component with provideSearch().',
    )
  }
  return api
}
