import {
  computed,
  getCurrentInstance,
  inject,
  onMounted,
  provide,
  ref,
  watch,
  type App,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from 'vue'
import { useComponentI18n, useUiContext } from '../core'
import { parseQuickPhrases, REVIEW_LOCALES } from './i18n'

export interface ReviewAnnotation {
  id: string
  page: string
  title: string
  quote: string
  comment: string
  createdAt: string
}

export interface ReviewOptions {
  contentSelector?: string
  storageKey?: string
  enabledKey?: string
  quickPhrases?: string[]
}

export interface ReviewApi {
  enabled: Ref<boolean>
  annotations: Ref<Record<string, ReviewAnnotation[]>>
  current: ComputedRef<ReviewAnnotation[]>
  total: ComputedRef<number>
  pageKey: ComputedRef<string>
  pageTitle: ComputedRef<string>
  contentSelector: ComputedRef<string>
  quickPhrases: ComputedRef<string[]>
  status: Ref<string>
  addAnnotation: (quote: string, comment: string) => void
  removeAnnotation: (id: string) => void
  clearPage: () => void
  clearAll: () => void
  toggleEnabled: () => void
  copyExport: () => Promise<void>
  downloadExport: () => void
  exportText: ComputedRef<string>
}

export const AKARI_REVIEW_KEY: InjectionKey<ReviewApi> = Symbol.for('akari:review')
export const AKARI_REVIEW_OPTIONS_KEY: InjectionKey<ReviewOptions> =
  Symbol.for('akari:review-options')

const DEFAULT_STORAGE_KEY = 'akari-doc-review'
const DEFAULT_ENABLED_KEY = 'akari-doc-review-enabled'

const appFallbackCache = new WeakMap<App, ReviewApi>()

function getStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function formatReviewExport(
  annotations: Readonly<Record<string, ReviewAnnotation[]>>,
  heading: string,
  pageLabel: string,
): string {
  const groups = Object.entries(annotations).filter(([, items]) => items.length > 0)
  if (!groups.length) return ''

  const lines = [`# ${heading}`, '']
  for (const [path, items] of groups) {
    const first = items[0]
    if (!first) continue
    lines.push(`## ${first.title}`, '', `${pageLabel}${path}`, '')
    for (const item of items) {
      lines.push(`> ${item.quote.replace(/\n/g, '\n> ')}`, '')
      if (item.comment) lines.push(item.comment, '')
    }
  }
  return lines.join('\n').trimEnd()
}

function createReviewApi(options: ReviewOptions = {}): ReviewApi {
  const uiContext = useUiContext()
  const { messages, t } = useComponentI18n('review', REVIEW_LOCALES)

  const storageKey = options.storageKey?.trim() || DEFAULT_STORAGE_KEY
  const enabledKey = options.enabledKey?.trim() || DEFAULT_ENABLED_KEY

  const enabled = ref(false)
  const annotations = ref<Record<string, ReviewAnnotation[]>>({})
  const status = ref('')

  const pageKey = computed(() => uiContext.value.pagePath || '/')
  const pageTitle = computed(() => uiContext.value.pageTitle || pageKey.value)
  const contentSelector = computed(
    () => options.contentSelector?.trim() || uiContext.value.contentSelector || 'main',
  )
  const quickPhrases = computed<string[]>(() =>
    options.quickPhrases !== undefined
      ? [...options.quickPhrases]
      : parseQuickPhrases(messages.value.quickPhrases),
  )

  const current = computed(() => annotations.value[pageKey.value] ?? [])
  const total = computed(() =>
    Object.values(annotations.value).reduce((sum, items) => sum + items.length, 0),
  )

  let hydrated = false

  function save(): void {
    if (!hydrated) return
    const storage = getStorage()
    if (!storage) return
    try {
      storage.setItem(storageKey, JSON.stringify(annotations.value))
      storage.setItem(enabledKey, enabled.value ? '1' : '0')
    } catch {
      // Keep the current page usable when storage is blocked or full.
    }
  }

  function load(): void {
    const storage = getStorage()
    if (storage) {
      try {
        enabled.value = storage.getItem(enabledKey) === '1'
        const raw = storage.getItem(storageKey)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (parsed && typeof parsed === 'object') {
            annotations.value = parsed as Record<string, ReviewAnnotation[]>
          }
        }
      } catch {
        annotations.value = {}
      }
    }
    hydrated = true
  }

  function addAnnotation(quote: string, comment: string): void {
    const text = quote.trim()
    if (!text) return
    const item: ReviewAnnotation = {
      id: newId(),
      page: pageKey.value,
      title: pageTitle.value,
      quote: text,
      comment: comment.trim(),
      createdAt: new Date().toISOString(),
    }
    annotations.value = {
      ...annotations.value,
      [pageKey.value]: [...current.value, item],
    }
    status.value = t('statusSaved')
  }

  function removeAnnotation(id: string): void {
    const items = current.value.filter((item) => item.id !== id)
    const next = { ...annotations.value }
    if (items.length) next[pageKey.value] = items
    else delete next[pageKey.value]
    annotations.value = next
  }

  function clearPage(): void {
    if (!current.value.length) return
    const next = { ...annotations.value }
    delete next[pageKey.value]
    annotations.value = next
  }

  function clearAll(): void {
    if (!total.value) return
    annotations.value = {}
    status.value = t('statusClearedAll')
  }

  function toggleEnabled(): void {
    enabled.value = !enabled.value
  }

  const exportText = computed(() =>
    formatReviewExport(annotations.value, t('exportHeading'), t('exportPageLabel')),
  )

  async function copyExport(): Promise<void> {
    const text = exportText.value
    if (!text) return
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text)
        status.value = t('statusCopied')
        return
      } catch {
        // Fall back to the selection command when the clipboard is blocked.
      }
    }

    if (typeof document === 'undefined') {
      status.value = t('statusCopyFailed')
      return
    }

    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    const copied = typeof document.execCommand === 'function' && document.execCommand('copy')
    area.remove()
    status.value = copied ? t('statusCopied') : t('statusCopyFailed')
  }

  function downloadExport(): void {
    const text = exportText.value
    if (!text || typeof document === 'undefined' || typeof URL === 'undefined') return
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = t('exportFilename')
    anchor.click()
    URL.revokeObjectURL(url)
    status.value = t('statusDownloaded')
  }

  watch(enabled, save)
  watch(annotations, save, { deep: true })
  if (getCurrentInstance()) {
    onMounted(load)
  }

  return {
    enabled,
    annotations,
    current,
    total,
    pageKey,
    pageTitle,
    contentSelector,
    quickPhrases,
    status,
    addAnnotation,
    removeAnnotation,
    clearPage,
    clearAll,
    toggleEnabled,
    copyExport,
    downloadExport,
    exportText,
  }
}

export function provideReview(options?: ReviewOptions): ReviewApi {
  const api = createReviewApi(options)
  provide(AKARI_REVIEW_KEY, api)
  return api
}

export function useReview(): ReviewApi {
  const instance = getCurrentInstance()
  if (!instance) {
    return createReviewApi()
  }
  const injected = inject(AKARI_REVIEW_KEY, null)
  if (injected) return injected

  const app = instance.appContext.app
  const cached = appFallbackCache.get(app)
  if (cached) return cached

  const options = inject(AKARI_REVIEW_OPTIONS_KEY, undefined)
  const fallback = createReviewApi(options)
  appFallbackCache.set(app, fallback)
  return fallback
}
