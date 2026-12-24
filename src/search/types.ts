import type { MaybeRefOrGetter, Ref } from 'vue'
import type { AkariNavigateGuard } from '../core'
import type { AkariMotionScheme } from '../motion'

export interface AkariSearchResult {
  id: string
  title: string
  href: string
  pageTitle?: string
  heading?: string
  excerpt?: string
  /** Matched words highlighted alongside query terms. */
  terms?: string[]
}

export type AkariSearchTriggerRole = 'home' | 'dock'

export type SearchDialogType = 'auto' | 'modal' | 'fullscreen' | 'top-sheet'

export type SearchDialogMobileLayout = 'fullscreen' | 'top-sheet' | 'modal'

export type AkariSearchDockVariant = 'bar' | 'pill' | 'icon' | 'hero' | 'luminous'

/** Where a docked trigger's contents sit along its inline axis. */
export type AkariSearchDockAlign = 'start' | 'center' | 'end'

export type AkariSearchDockHomeAlign = 'start' | 'end'

export interface AkariSearchDockAnchorOptions {
  placeholder?: string
  variant?: AkariSearchDockVariant
  align?: AkariSearchDockAlign
  /** Search inline in the dock instead of opening the dialog. */
  immersive?: boolean
  /** Whether to show the keyboard shortcut hint. Defaults to true. */
  showShortcut?: boolean
  /** CSS color for the field's surface; defaults to the variant's tone. */
  background?: string
  /** CSS color for the field's border; defaults to the variant's rule. */
  borderColor?: string
  /** Whether the floating field keeps its elevation shadow. */
  shadow?: boolean
  /** MD3 elevation level, 0 to 5; 0 removes the shadow. */
  elevation?: number
  /** Higher wins when one page contains more than one dock tag. */
  priority?: number
}

export interface ResolvedAkariSearchDockAnchorOptions {
  placeholder?: string
  variant: AkariSearchDockVariant
  align: AkariSearchDockAlign
  immersive: boolean
  showShortcut: boolean
  background?: string
  borderColor?: string
  shadow: boolean
  elevation?: number
  priority: number
}

export interface SearchExecuteContext {
  limit: number
  signal: AbortSignal
  lang: string
}

export type SearchExecuteFn = (
  query: string,
  context: SearchExecuteContext,
) => Promise<AkariSearchResult[]>

export interface SearchProviderOptions {
  search: SearchExecuteFn
  enabled?: MaybeRefOrGetter<boolean>
  placeholder?: MaybeRefOrGetter<string | undefined>
  shortcut?: MaybeRefOrGetter<string | false | undefined>
  maxResults?: MaybeRefOrGetter<number>
  debounce?: MaybeRefOrGetter<number>
  motion?: MaybeRefOrGetter<AkariMotionScheme>
  resolveHref?: (href: string) => string
  navigate?: (href: string, result: AkariSearchResult) => void | Promise<void>
  formatError?: (cause: unknown) => string
}

export interface AkariSearchApi {
  enabled: Readonly<Ref<boolean>>
  placeholder: Readonly<Ref<string | undefined>>
  shortcut: Readonly<Ref<string | false>>
  motion: Readonly<Ref<AkariMotionScheme>>
  isOpen: Ref<boolean>
  /** True while a docked field searches inline instead of opening the dialog. */
  inlineActive: Readonly<Ref<boolean>>
  query: Ref<string>
  results: Ref<AkariSearchResult[]>
  loading: Ref<boolean>
  error: Readonly<Ref<string | null>>
  activeIndex: Ref<number>
  openSearch(): void
  /** Starts inline search for a docked field; no dialog is opened. */
  openInline(): void
  /** Ends inline search and discards the current result list. */
  closeInline(): void
  /** Runs the current inline query immediately. */
  searchNow(): void
  closeSearch(): void
  finalizeClose(): void
  setTrigger(element: HTMLElement | null, role?: AkariSearchTriggerRole): void
  /** Chooses the trigger the dialog morphs from and returns to. */
  setActiveTrigger(role: AkariSearchTriggerRole): void
  /** Returns the trigger for `role`, the active trigger, or a connected fallback. */
  getTrigger(role?: AkariSearchTriggerRole): HTMLElement | null
  getTriggerRect(): DOMRect | null
  setQuery(value: string): void
  retry(): void
  handleInputKeydown(event: KeyboardEvent): void
  selectResult(result: AkariSearchResult): void
  resolveHref(href: string): string
}

export interface SearchDockProviderOptions {
  routePath?: () => string
  onBeforeNavigate?: (guard: AkariNavigateGuard) => () => void
  onContentUpdated?: (callback: () => void) => void | (() => void)
  pageSelector?: string
  obstacleSelectors?: readonly string[]
  homeContainerSelector?: string
  homeSlotAlign?: AkariSearchDockHomeAlign
  motionHostSelector?: string
}

export interface AkariSearchDockApi {
  /** Whether the trigger currently lives outside the home container. */
  active: Readonly<Ref<boolean>>
  /** The look the current `<SearchDock>` tag asked for. */
  variant: Readonly<Ref<AkariSearchDockVariant>>
  /** How the current tag aligns the field's contents. */
  align: Readonly<Ref<AkariSearchDockAlign>>
  /** The current tag's placeholder, or null to use the search default. */
  placeholder: Readonly<Ref<string | null>>
  /** Search inside the dock instead of opening the dialog. */
  immersive: Readonly<Ref<boolean>>
  /** Whether the docked field shows the keyboard shortcut hint. */
  showShortcut: Readonly<Ref<boolean>>
  /** Explicit field surface color, or null for the variant default. */
  background: Readonly<Ref<string | null>>
  /** Explicit field border color, or null for the variant default. */
  borderColor: Readonly<Ref<string | null>>
  /** Whether the floating field keeps its elevation shadow. */
  shadow: Readonly<Ref<boolean>>
  /** Explicit MD3 elevation level, or null for the variant default. */
  elevation: Readonly<Ref<number | null>>
  /** True while the trigger flies home and fades. */
  leaving: Readonly<Ref<boolean>>
  setDockElement(element: HTMLElement | null): void
  registerAnchor(
    element: HTMLElement,
    options?: AkariSearchDockAnchorOptions,
  ): () => void
  updateAnchor(
    element: HTMLElement,
    options?: AkariSearchDockAnchorOptions,
  ): void
}
