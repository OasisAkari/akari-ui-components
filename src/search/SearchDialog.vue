<script lang="ts">
import type {
  SearchDialogMobileLayout,
  SearchDialogType,
} from './types'

export interface SearchDialogProps {
  /** Dialog presentation mode: `'auto'` picks `mobileLayout` on compact viewports and `'modal'` on desktop. */
  type?: SearchDialogType
  /** Layout used on compact viewports (`max-width: 767px`) when `type` is `'auto'`. */
  mobileLayout?: SearchDialogMobileLayout
  /** Surface appearance: `'auto'` inherits luminous style when opened from a luminous trigger/preset. */
  surface?: 'auto' | 'default' | 'luminous'
}

const SEARCH_DIALOG_TYPES = ['auto', 'modal', 'fullscreen', 'top-sheet'] as const
const SEARCH_DIALOG_MOBILE_LAYOUTS = ['fullscreen', 'top-sheet', 'modal'] as const
const SEARCH_DIALOG_SURFACES = ['auto', 'default', 'luminous'] as const
</script>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import '@m3e/web/search'
import '@m3e/web/list'
import '@m3e/web/icon'
import '@m3e/web/icon-button'
import '@m3e/web/loading-indicator'
import '@m3e/web/button'
import '@m3e/icons/outlined/arrow_back'
import '@m3e/icons/outlined/search'
import '@m3e/icons/outlined/close'
import '@m3e/icons/outlined/error'
import '@m3e/icons/outlined/search_off'
import '@m3e/icons/outlined/article'

import {
  acquireScrollLock,
  useComponentI18n,
  useMediaQuery,
  useUiVariant,
} from '../core'
import {
  resolveMotionCurve,
  safeAnimate,
  useContainerTransform,
  usePointerLight,
} from '../motion'
import { SEARCH_DOCK_VARIANTS } from './dock'
import { splitHighlight } from './highlight'
import {
  pluralCategory,
  SEARCH_LOCALES,
  splitMessageTemplate,
} from './i18n'
import type { AkariSearchDockVariant, AkariSearchResult } from './types'
import { useOptionalSearch } from './useSearch'
import { useOptionalSearchDock } from './useSearchDock'

const props = defineProps<SearchDialogProps>()

const variant = useUiVariant(
  'SearchDialog',
  {
    get type() {
      return props.type
    },
    get mobileLayout() {
      return props.mobileLayout
    },
    get surface() {
      return props.surface
    },
  },
  { type: 'auto', mobileLayout: 'fullscreen', surface: 'auto' },
  {
    type: SEARCH_DIALOG_TYPES,
    mobileLayout: SEARCH_DIALOG_MOBILE_LAYOUTS,
    surface: SEARCH_DIALOG_SURFACES,
  },
)

const dockPreset = useUiVariant(
  'SearchDock',
  {} as { variant?: AkariSearchDockVariant },
  { variant: 'bar' as AkariSearchDockVariant },
  { variant: SEARCH_DOCK_VARIANTS },
)

const isCompact = useMediaQuery('(max-width: 767px)')
const effectiveLayout = computed<'modal' | 'fullscreen' | 'top-sheet'>(() =>
  variant.value.type === 'auto'
    ? isCompact.value
      ? variant.value.mobileLayout
      : 'modal'
    : variant.value.type,
)
const isFullscreen = computed(() => effectiveLayout.value === 'fullscreen')

const { t, localeTag } = useComponentI18n('search', SEARCH_LOCALES)
const search = useOptionalSearch()
const dock = useOptionalSearchDock()

const liveLuminous = computed<boolean>(() => {
  if (variant.value.surface === 'luminous') return true
  if (variant.value.surface === 'default') return false
  const trigger = search?.getTrigger()
  if (trigger?.getAttribute('data-preset-variant') === 'luminous') return true
  if (trigger?.closest('.akari-search-dock')?.getAttribute('data-variant') === 'luminous') {
    return true
  }
  if (dock?.active.value && dock.variant.value === 'luminous') return true
  return dockPreset.value.variant === 'luminous'
})
const latchedLuminous = ref(false)
const isLuminous = computed(() => latchedLuminous.value)

const dialog = ref<HTMLDialogElement | null>(null)
const activeLightScope = computed<HTMLElement | null>(() =>
  isLuminous.value && (search?.isOpen.value ?? false) ? dialog.value : null,
)
usePointerLight(activeLightScope)
const panel = ref<HTMLElement | null>(null)
const scrim = ref<HTMLElement | null>(null)
const ghostHost = ref<HTMLElement | null>(null)
const content = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const backButton = ref<HTMLElement | null>(null)
const clearButton = ref<HTMLElement | null>(null)
const closeButton = ref<HTMLElement | null>(null)
const body = ref<HTMLElement | null>(null)
const headerEl = ref<HTMLElement | null>(null)
const summaryEl = ref<HTMLElement | null>(null)
const resultsListEl = ref<HTMLElement | null>(null)
const footerEl = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const resultElements = ref<Array<HTMLElement | null>>([])

const query = computed(() => search?.query.value ?? '')
const results = computed(() => search?.results.value ?? [])
const loading = computed(() => search?.loading.value ?? false)
const error = computed(() => search?.error.value ?? null)
const activeIndex = computed({
  get: () => search?.activeIndex.value ?? -1,
  set: (value: number) => {
    if (search) search.activeIndex.value = value
  },
})
const placeholder = computed(
  () => search?.placeholder.value?.trim() || t('placeholder'),
)
const shortcut = computed(() => search?.shortcut.value ?? false)
const hasQuery = computed(() => !!query.value.trim())

type SearchViewKey = 'intro' | 'error' | 'results' | 'loading' | 'empty'
const activeViewKey = computed<SearchViewKey>(() => {
  if (!hasQuery.value) return 'intro'
  if (error.value) return 'error'
  if (results.value.length > 0) return 'results'
  if (loading.value) return 'loading'
  return 'empty'
})
const bodyLayoutSignature = computed(() =>
  `${activeViewKey.value}:${activeViewKey.value === 'results' ? results.value.map((r) => r.id).join('\u0000') : ''}`,
)

const resultCount = computed(() => {
  const count = results.value.length
  const key =
    pluralCategory(localeTag.value.exact, count) === 'one'
      ? 'resultCountOne'
      : 'resultCount'
  return t(key, { count })
})

// The shortcut keys are markup in the middle of a translated sentence.
const introShortcut = computed(() =>
  splitMessageTemplate(t('introShortcut'), 'keys'),
)

const SEARCH_FLOW_MIN_HOLD_MS = 1850
const SEARCH_FLOW_FADE_MS = 1200
const searchingStage = ref(false)
const flowAnimating = ref(false)
let minHoldTimer: ReturnType<typeof setTimeout> | null = null
let fadeTailTimer: ReturnType<typeof setTimeout> | null = null
let searchingStartedAt = 0

function clearFlowTimers(): void {
  if (minHoldTimer !== null) {
    clearTimeout(minHoldTimer)
    minHoldTimer = null
  }
  if (fadeTailTimer !== null) {
    clearTimeout(fadeTailTimer)
    fadeTailTimer = null
  }
}

function resetSearchFlow(): void {
  clearFlowTimers()
  searchingStage.value = false
  flowAnimating.value = false
  searchingStartedAt = 0
}

function scheduleFadeTail(): void {
  if (fadeTailTimer !== null) {
    clearTimeout(fadeTailTimer)
    fadeTailTimer = null
  }
  searchingStage.value = false
  flowAnimating.value = true
  fadeTailTimer = setTimeout(() => {
    fadeTailTimer = null
    flowAnimating.value = false
  }, SEARCH_FLOW_FADE_MS)
}

function tryEndSearchingStage(): void {
  if (!searchingStage.value || loading.value) return
  const elapsed = Date.now() - searchingStartedAt
  const remaining = SEARCH_FLOW_MIN_HOLD_MS - elapsed
  if (remaining > 0) {
    if (minHoldTimer !== null) clearTimeout(minHoldTimer)
    minHoldTimer = setTimeout(() => {
      minHoldTimer = null
      tryEndSearchingStage()
    }, remaining)
    return
  }
  scheduleFadeTail()
}

function startSearchingFlow(): void {
  if (!isLuminous.value || !(search?.isOpen.value ?? false)) return
  if (fadeTailTimer !== null) {
    clearTimeout(fadeTailTimer)
    fadeTailTimer = null
  }
  searchingStartedAt = Date.now()
  searchingStage.value = true
  flowAnimating.value = true
  if (minHoldTimer !== null) clearTimeout(minHoldTimer)
  minHoldTimer = setTimeout(() => {
    minHoldTimer = null
    tryEndSearchingStage()
  }, SEARCH_FLOW_MIN_HOLD_MS)
}

const dialogSettled = ref(false)
const panelMorphing = ref(false)
let panelHeightAnim: Animation | null = null
let rowAnims: Animation[] = []
let prevView: SearchViewKey = activeViewKey.value
let bodyMorphToken = 0
let retargetRaf1 = 0
let retargetRaf2 = 0
let currentTargetH = 0
let morphStartedAt = 0

function cancelRetargetRafs(): void {
  if (typeof cancelAnimationFrame !== 'function') {
    retargetRaf1 = 0
    retargetRaf2 = 0
    return
  }
  if (retargetRaf1) {
    cancelAnimationFrame(retargetRaf1)
    retargetRaf1 = 0
  }
  if (retargetRaf2) {
    cancelAnimationFrame(retargetRaf2)
    retargetRaf2 = 0
  }
}

function cancelBodyMotion(): void {
  bodyMorphToken += 1
  cancelRetargetRafs()
  if (panelHeightAnim) {
    const active = panelHeightAnim
    panelHeightAnim = null
    active.cancel()
  }
  if (rowAnims.length) {
    for (const anim of rowAnims) anim.cancel()
    rowAnims = []
  }
  if (panel.value) {
    panel.value.style.height = ''
  }
  currentTargetH = 0
  morphStartedAt = 0
  panelMorphing.value = false
}

async function settleCustomElements(root: HTMLElement): Promise<void> {
  const pending: Promise<unknown>[] = []
  const elements = root.querySelectorAll('*')
  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i] as { tagName: string; updateComplete?: unknown }
    if (!el.tagName.includes('-')) continue
    const uc = el.updateComplete
    if (uc && typeof (uc as PromiseLike<unknown>).then === 'function') {
      pending.push(Promise.resolve(uc))
    }
  }
  if (pending.length === 0) return

  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    await Promise.race([
      Promise.allSettled(pending),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, 32)
      }),
    ])
  } finally {
    if (timer !== null) clearTimeout(timer)
  }
}

function parsePx(value: string): number {
  const n = Number.parseFloat(value)
  return Number.isFinite(n) ? n : Number.NaN
}

function computePanelBounds(panelEl: HTMLElement): { minH: number; maxH: number } {
  const style = getComputedStyle(panelEl)
  const minRaw = parsePx(style.minHeight)
  const maxRaw = parsePx(style.maxHeight)
  return {
    minH: Number.isFinite(minRaw) ? minRaw : 0,
    maxH: Number.isFinite(maxRaw) ? maxRaw : Number.POSITIVE_INFINITY,
  }
}

function computeNaturalPanelHeight(panelEl: HTMLElement): number {
  const { minH, maxH } = computePanelBounds(panelEl)
  let h = panelEl.style.height === '' ? panelEl.getBoundingClientRect().height : 0
  if (
    activeViewKey.value === 'results' &&
    headerEl.value &&
    body.value &&
    summaryEl.value &&
    resultsListEl.value &&
    footerEl.value
  ) {
    const bodyStyle = getComputedStyle(body.value)
    const padTop = Number.isFinite(parsePx(bodyStyle.paddingTop)) ? parsePx(bodyStyle.paddingTop) : 0
    const padBottom = Number.isFinite(parsePx(bodyStyle.paddingBottom)) ? parsePx(bodyStyle.paddingBottom) : 0
    const wrapEl = resultsListEl.value.parentElement
    const gapRaw = wrapEl ? parsePx(getComputedStyle(wrapEl).rowGap || getComputedStyle(wrapEl).gap) : 12
    const wrapGap = Number.isFinite(gapRaw) ? gapRaw : 12
    const stackH =
      headerEl.value.offsetHeight +
      padTop +
      padBottom +
      summaryEl.value.offsetHeight +
      resultsListEl.value.scrollHeight +
      footerEl.value.offsetHeight +
      wrapGap * 2
    if (stackH > h) h = stackH
  }
  return Math.min(maxH, Math.max(minH, h))
}

function focusInput(): void {
  input.value?.focus({ preventScroll: true })
}

const { open: openDialog, close: closeDialog } = useContainerTransform({
  dialog,
  panel,
  content,
  scrim,
  ghostHost,
  // The search bar stays as the morphing anchor; body and action buttons fade.
  anchor: bar,
  fadingParts: () =>
    [body.value, backButton.value, clearButton.value, closeButton.value].filter(
      (element): element is HTMLElement => !!element,
    ),
  trigger: () => search?.getTrigger() ?? null,
  motion: () => search?.motion.value ?? 'expressive',
  focus: focusInput,
  onClosed: () => {
    dialogSettled.value = false
    cancelBodyMotion()
    resetSearchFlow()
    search?.finalizeClose()
    latchedLuminous.value = liveLuminous.value
  },
})

const viewportTop = ref<number | null>(null)
const viewportHeight = ref<number | null>(null)
const keyboardInset = ref(0)
const keyboardOpen = computed(() => keyboardInset.value > 80)

const dialogStyle = computed<Record<string, string> | undefined>(() => {
  if (viewportHeight.value === null) return undefined
  return {
    '--akari-search-vp-top': `${viewportTop.value ?? 0}px`,
    '--akari-search-vp-height': `${viewportHeight.value}px`,
    '--akari-search-kb-inset': `${keyboardInset.value}px`,
  }
})

let viewportAttached = false

function syncViewport(): void {
  if (typeof window === 'undefined') return
  const vv = window.visualViewport
  if (!vv) {
    viewportTop.value = null
    viewportHeight.value = null
    keyboardInset.value = 0
    return
  }
  const top = Math.max(0, Math.round(vv.offsetTop))
  const height = Math.max(160, Math.round(vv.height))
  const layoutHeight = window.innerHeight || height
  const inset = Math.max(0, Math.round(layoutHeight - (vv.height + vv.offsetTop)))
  viewportTop.value = top
  viewportHeight.value = height
  keyboardInset.value = inset
}

function attachViewport(): void {
  if (typeof window === 'undefined' || viewportAttached) return
  viewportAttached = true
  syncViewport()
  window.visualViewport?.addEventListener('resize', syncViewport)
  window.visualViewport?.addEventListener('scroll', syncViewport)
  window.addEventListener('resize', syncViewport)
}

function detachViewport(): void {
  if (typeof window === 'undefined' || !viewportAttached) return
  viewportAttached = false
  window.visualViewport?.removeEventListener('resize', syncViewport)
  window.visualViewport?.removeEventListener('scroll', syncViewport)
  window.removeEventListener('resize', syncViewport)
  viewportTop.value = null
  viewportHeight.value = null
  keyboardInset.value = 0
}

let releaseScrollLock: (() => void) | null = null

function syncScrollLock(shouldLock: boolean): void {
  if (shouldLock && !releaseScrollLock) {
    releaseScrollLock = acquireScrollLock()
  } else if (!shouldLock && releaseScrollLock) {
    releaseScrollLock()
    releaseScrollLock = null
  }
}

watch(
  () => search?.isOpen.value ?? false,
  (open) => {
    if (open) latchedLuminous.value = liveLuminous.value
    syncScrollLock(open)
    if (open) attachViewport()
    else detachViewport()
  },
  { immediate: true },
)

watch(
  [loading, query],
  ([nextLoading, nextQuery], [prevLoading, prevQuery]) => {
    if (!isLuminous.value || !(search?.isOpen.value ?? false)) return
    if (nextLoading) {
      startSearchingFlow()
    } else if (nextQuery !== prevQuery && nextQuery.trim().length > 0) {
      startSearchingFlow()
    } else if (prevLoading && !nextLoading) {
      tryEndSearchingStage()
    }
  },
)

watch(isLuminous, (luminous) => {
  if (!luminous) resetSearchFlow()
})

onUnmounted(() => {
  dialogSettled.value = false
  cancelBodyMotion()
  resetSearchFlow()
  detachViewport()
  releaseScrollLock?.()
  releaseScrollLock = null
})

watch(
  () => search?.isOpen.value ?? false,
  async (open) => {
    if (!search) return
    if (open) {
      latchedLuminous.value = liveLuminous.value
      dialogSettled.value = false
      cancelBodyMotion()
      await openDialog()
      if (search.isOpen.value) {
        prevView = activeViewKey.value
        dialogSettled.value = true
      }
    } else {
      dialogSettled.value = false
      cancelBodyMotion()
      void closeDialog()
    }
  },
  { flush: 'post' },
)

watch(
  bodyLayoutSignature,
  async () => {
    const previousView = prevView
    const panelEl = panel.value
    if (
      !dialogSettled.value ||
      !(search?.isOpen.value ?? false) ||
      !panelEl ||
      isFullscreen.value
    ) {
      prevView = activeViewKey.value
      return
    }

    const fromH = panelEl.getBoundingClientRect().height
    const prevRowTops = new Map<string, number>()
    if (previousView === 'results') {
      for (const el of resultElements.value) {
        const id = el?.getAttribute('data-result-id')
        if (el && id) prevRowTops.set(id, el.getBoundingClientRect().top)
      }
    }

    cancelBodyMotion()
    const token = ++bodyMorphToken
    // Pin the starting height across Vue nextTick + async Lit updateComplete so nothing snaps.
    panelEl.style.height = `${fromH}px`
    panelMorphing.value = true

    await nextTick()
    if (body.value) {
      await settleCustomElements(body.value)
    }

    const currentPanel = panel.value
    if (
      token !== bodyMorphToken ||
      !dialogSettled.value ||
      !(search?.isOpen.value ?? false) ||
      !currentPanel ||
      isFullscreen.value
    ) {
      prevView = activeViewKey.value
      return
    }

    const nextView = activeViewKey.value
    prevView = nextView
    currentPanel.style.height = ''
    const { maxH } = computePanelBounds(currentPanel)
    const domH = currentPanel.getBoundingClientRect().height
    const rawToH =
      nextView === 'results'
        ? Math.max(domH, computeNaturalPanelHeight(currentPanel))
        : domH
    const toH = Number.isFinite(maxH) ? Math.min(maxH, rawToH) : rawToH
    const spatial = resolveMotionCurve(
      {
        type: 'spring',
        dampingRatio: search?.motion.value === 'standard' ? 0.96 : 0.86,
        stiffness: 520,
      },
      { respectReducedMotion: true },
    )

    const launchHeightMorph = (startH: number, targetH: number, duration: number) => {
      const anim = safeAnimate(
        currentPanel,
        [{ height: `${startH}px` }, { height: `${targetH}px` }],
        { duration, easing: spatial.cssEasing },
        spatial.fallbackEasing,
      )
      if (!anim) {
        panelHeightAnim = null
        panelMorphing.value = false
        currentPanel.style.height = ''
        return
      }
      panelHeightAnim = anim
      currentTargetH = targetH
      const cleanup = () => {
        if (panelHeightAnim === anim) {
          cancelRetargetRafs()
          panelHeightAnim = null
          panelMorphing.value = false
          if (panel.value) panel.value.style.height = ''
        }
      }
      anim.finished?.then(cleanup, cleanup)
    }

    if (spatial.durationMs > 0 && Math.abs(toH - fromH) > 1) {
      panelMorphing.value = true
      morphStartedAt =
        typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now()
      launchHeightMorph(fromH, toH, spatial.durationMs)

      if (typeof requestAnimationFrame === 'function') {
        const checkRetarget = () => {
          if (
            token !== bodyMorphToken ||
            panelHeightAnim === null ||
            activeViewKey.value !== 'results' ||
            !panel.value
          ) {
            return
          }
          const liveToH = computeNaturalPanelHeight(panel.value)
          if (Number.isFinite(liveToH) && Math.abs(liveToH - currentTargetH) > 2) {
            const liveFromH = panel.value.getBoundingClientRect().height
            const oldAnim = panelHeightAnim
            panelHeightAnim = null
            oldAnim.cancel()
            const now =
              typeof performance !== 'undefined' && typeof performance.now === 'function'
                ? performance.now()
                : Date.now()
            const remaining = Math.max(150, spatial.durationMs - (now - morphStartedAt))
            launchHeightMorph(liveFromH, liveToH, remaining)
          }
        }
        retargetRaf1 = requestAnimationFrame(() => {
          retargetRaf1 = 0
          checkRetarget()
          retargetRaf2 = requestAnimationFrame(() => {
            retargetRaf2 = 0
            checkRetarget()
          })
        })
      }
    } else {
      panelMorphing.value = false
      currentPanel.style.height = ''
    }

    if (
      spatial.durationMs > 0 &&
      previousView === 'results' &&
      nextView === 'results' &&
      prevRowTops.size > 0
    ) {
      const nextAnims: Animation[] = []
      for (const el of resultElements.value) {
        const id = el?.getAttribute('data-result-id')
        if (!el || !id) continue
        const prevTop = prevRowTops.get(id)
        if (prevTop !== undefined) {
          const dy = prevTop - el.getBoundingClientRect().top
          if (Math.abs(dy) > 0.5) {
            const anim = safeAnimate(
              el,
              [
                { transform: `translate3d(0, ${dy}px, 0)` },
                { transform: 'translate3d(0, 0, 0)' },
              ],
              { duration: spatial.durationMs, easing: spatial.cssEasing },
              spatial.fallbackEasing,
            )
            if (anim) nextAnims.push(anim)
          }
        } else {
          const anim = safeAnimate(
            el,
            [
              { opacity: 0, transform: 'translate3d(0, 8px, 0)' },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' },
            ],
            { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
          )
          if (anim) nextAnims.push(anim)
        }
      }
      rowAnims = nextAnims
    }
  },
  { flush: 'pre' },
)

watch(activeIndex, async (index) => {
  await nextTick()
  resultElements.value[index]?.scrollIntoView({ block: 'nearest' })
})

function onClose(): void {
  search?.closeSearch()
}

function clearQuery(): void {
  search?.setQuery('')
  focusInput()
}

function onRetry(): void {
  search?.retry()
}

function onInput(event: Event): void {
  search?.setQuery((event.target as HTMLInputElement).value)
}

function onKeydown(event: KeyboardEvent): void {
  search?.handleInputKeydown(event)
}

/**
 * Result rows are `m3e-list-action` (`LinkButton`): a real click lands inside its
 * shadow tree, where the element's own handler calls `stopImmediatePropagation()`
 * on the host and then navigates through an `<a>` it appends to `document.body`.
 * A bubbling `@click` therefore never runs, so the template binds `.capture`
 * (the capture phase runs before the host's bubble listener); without it the
 * dialog stays open after the route changes.
 */
function onResultClick(event: MouseEvent, result: AkariSearchResult): void {
  event.preventDefault()
  search?.selectResult(result)
}

function setResultRef(element: unknown, index: number): void {
  resultElements.value[index] =
    element instanceof HTMLElement ? element : null
}

function hrefFor(result: AkariSearchResult): string {
  return search ? search.resolveHref(result.href) : result.href
}

function parts(text: string | undefined, result: AkariSearchResult) {
  return splitHighlight(text ?? '', query.value, result.terms)
}
</script>

<template>
  <dialog
    v-if="search"
    ref="dialog"
    class="akari-morph-dialog akari-search-dialog"
    :data-type="variant.type"
    :data-layout="effectiveLayout"
    :data-surface="isLuminous ? 'luminous' : 'default'"
    :data-akari-energy="isLuminous ? '' : undefined"
    :data-akari-energy-m3e="isLuminous ? '' : undefined"
    :data-searching="isLuminous && searchingStage ? '' : undefined"
    :data-flow-running="isLuminous && flowAnimating ? '' : undefined"
    :data-size-morphing="panelMorphing ? '' : undefined"
    :data-keyboard-open="keyboardOpen ? '' : undefined"
    :style="dialogStyle"
    tabindex="-1"
    :aria-label="t('label')"
    @cancel.prevent="onClose"
  >
    <div
      ref="scrim"
      class="akari-morph-dialog__scrim"
      @click="onClose"
    ></div>

    <section
      ref="panel"
      class="akari-morph-dialog__panel akari-search-dialog__panel"
      :data-akari-lit="isLuminous ? 'custom' : undefined"
      tabindex="-1"
      @click.stop
    >
      <div class="akari-search-dialog__aura" aria-hidden="true">
        <div class="akari-search-dialog__aura-stage">
          <span class="akari-search-dialog__aura-glow akari-search-dialog__aura-glow--near"></span>
          <span class="akari-search-dialog__aura-glow akari-search-dialog__aura-glow--far"></span>
        </div>
        <div class="akari-search-dialog__aura-dot-mask akari-search-dialog__aura-dot-mask--fine">
          <div class="akari-search-dialog__aura-dot-stage">
            <span class="akari-search-dialog__aura-laser akari-search-dialog__aura-laser--a"></span>
            <span class="akari-search-dialog__aura-laser akari-search-dialog__aura-laser--b"></span>
          </div>
        </div>
        <div class="akari-search-dialog__aura-dot-mask akari-search-dialog__aura-dot-mask--bold">
          <div class="akari-search-dialog__aura-dot-stage">
            <span class="akari-search-dialog__aura-laser akari-search-dialog__aura-laser-peak--a"></span>
            <span class="akari-search-dialog__aura-laser akari-search-dialog__aura-laser-peak--b"></span>
          </div>
        </div>
      </div>
      <div ref="content" class="akari-search-dialog__content">
        <header ref="headerEl" class="akari-search-dialog__header">
          <m3e-icon-button
            v-if="isFullscreen"
            ref="backButton"
            class="akari-search-dialog__back"
            :aria-label="t('close')"
            @click="onClose"
          >
            <m3e-icon name="arrow_back"></m3e-icon>
          </m3e-icon-button>

          <m3e-search-bar
            ref="bar"
            class="akari-search-dialog__bar"
            :data-akari-lit="isLuminous ? 'custom' : undefined"
          >
            <m3e-icon
              v-if="!isFullscreen"
              slot="leading"
              name="search"
            ></m3e-icon>
            <input
              id="akari-search-input"
              ref="input"
              slot="input"
              class="akari-search-dialog__input"
              type="search"
              inputmode="search"
              enterkeyhint="search"
              name="q"
              role="searchbox"
              :value="query"
              :placeholder="placeholder"
              :aria-label="t('label')"
              autocomplete="off"
              spellcheck="false"
              @input="onInput"
              @keydown="onKeydown"
            />
            <m3e-icon-button
              v-if="!isFullscreen && hasQuery"
              ref="clearButton"
              slot="trailing"
              class="akari-search-dialog__clear"
              :aria-label="t('clear')"
              @click="clearQuery"
            >
              <m3e-icon name="close"></m3e-icon>
            </m3e-icon-button>
          </m3e-search-bar>

          <m3e-icon-button
            v-if="isFullscreen && hasQuery"
            ref="clearButton"
            class="akari-search-dialog__clear"
            :aria-label="t('clear')"
            @click="clearQuery"
          >
            <m3e-icon name="close"></m3e-icon>
          </m3e-icon-button>

          <m3e-icon-button
            v-else-if="!isFullscreen"
            ref="closeButton"
            class="akari-search-dialog__close"
            :aria-label="t('close')"
            @click="onClose"
          >
            <m3e-icon name="close"></m3e-icon>
          </m3e-icon-button>
        </header>

        <div ref="body" class="akari-search-dialog__body">
          <Transition :css="dialogSettled" name="akari-search-stage">
            <div v-if="activeViewKey === 'intro'" key="intro" class="akari-search-state">
              <m3e-icon class="akari-search-state__icon" name="search"></m3e-icon>
              <h2>{{ t('introTitle') }}</h2>
              <p>{{ t('introText') }}</p>
              <p v-if="shortcut" class="akari-search-state__hint">
                {{ introShortcut[0] }}<kbd>⌘</kbd>/<kbd>Ctrl</kbd> +
                <kbd>{{ shortcut.toUpperCase() }}</kbd
                >{{ introShortcut[1] }}
              </p>
            </div>

            <div
              v-else-if="activeViewKey === 'loading'"
              key="loading"
              class="akari-search-state"
              aria-live="polite"
            >
              <m3e-loading-indicator></m3e-loading-indicator>
              <p>{{ t('loading') }}</p>
            </div>

            <div
              v-else-if="activeViewKey === 'error'"
              key="error"
              class="akari-search-state akari-search-state--error"
              role="alert"
            >
              <m3e-icon class="akari-search-state__icon" name="error"></m3e-icon>
              <h2>{{ t('errorTitle') }}</h2>
              <p>{{ error }}</p>
              <m3e-button variant="tonal" @click="onRetry">
                {{ t('retry') }}
              </m3e-button>
            </div>

            <div v-else-if="activeViewKey === 'empty'" key="empty" class="akari-search-state">
              <m3e-icon
                class="akari-search-state__icon"
                name="search_off"
              ></m3e-icon>
              <h2>{{ t('emptyTitle') }}</h2>
              <p>{{ t('emptyText') }}</p>
            </div>

            <div
              v-else
              key="results"
              class="akari-search-dialog__results-wrap"
              :data-updating="loading ? '' : undefined"
            >
              <div ref="summaryEl" class="akari-search-dialog__summary" aria-live="polite">
                <span>{{ resultCount }}</span>
                <m3e-loading-indicator
                  v-if="loading"
                  class="akari-search-dialog__updating-spinner"
                  aria-hidden="true"
                ></m3e-loading-indicator>
              </div>

              <m3e-list
                id="akari-search-results"
                ref="resultsListEl"
                class="akari-search-dialog__results"
                :aria-label="t('resultsLabel')"
              >
                <m3e-list-action
                  v-for="(result, index) in results"
                  :key="result.id"
                  :ref="(element: unknown) => setResultRef(element, index)"
                  :data-result-id="result.id"
                  :data-has-excerpt="result.excerpt ? '' : undefined"
                  :href="hrefFor(result)"
                  class="akari-search-result"
                  :class="{ 'is-active': index === activeIndex }"
                  @click.capture="onResultClick($event, result)"
                  @mouseenter="activeIndex = index"
                >
                  <m3e-icon slot="leading" name="article"></m3e-icon>
                  <span slot="overline" class="akari-search-result__overline">
                    {{ result.heading ? result.pageTitle : t('resultPage') }}
                  </span>
                  <span class="akari-search-result__title">
                    <template
                      v-for="(part, partIndex) in parts(result.title, result)"
                      :key="partIndex"
                    >
                      <mark v-if="part.match">{{ part.text }}</mark>
                      <template v-else>{{ part.text }}</template>
                    </template>
                  </span>
                  <span
                    v-if="result.excerpt"
                    slot="supporting-text"
                    class="akari-search-result__excerpt"
                  >
                    <template
                      v-for="(part, partIndex) in parts(result.excerpt, result)"
                      :key="partIndex"
                    >
                      <mark v-if="part.match">{{ part.text }}</mark>
                      <template v-else>{{ part.text }}</template>
                    </template>
                  </span>
                </m3e-list-action>
              </m3e-list>

              <div ref="footerEl" class="akari-search-dialog__footer">
                <span>{{ resultCount }}</span>
                <span class="akari-search-dialog__hints">
                  <kbd>↑</kbd>
                  <kbd>↓</kbd>
                  <span>{{ t('hintSelect') }}</span>
                  <kbd>Enter</kbd>
                  <span>{{ t('hintOpen') }}</span>
                  <kbd>Esc</kbd>
                  <span>{{ t('hintClose') }}</span>
                </span>
              </div>
            </div>
          </Transition>
        </div>
      </div>
    </section>

    <div
      ref="ghostHost"
      class="akari-morph-dialog__ghost"
      aria-hidden="true"
    ></div>
  </dialog>
</template>

<style scoped>
.akari-search-dialog {
  inset-block-start: var(--akari-search-vp-top, 0px);
  inset-block-end: auto;
  height: var(--akari-search-vp-height, 100dvh);
}

.akari-search-dialog[open][data-layout='modal'] {
  --_modal-top: clamp(40px, 11vh, 104px);
  align-items: flex-start;
  padding-block-start: var(--_modal-top);
  box-sizing: border-box;
}

.akari-search-dialog__panel {
  width: min(720px, calc(100vw - 32px));
  max-height: min(680px, calc(var(--akari-search-vp-height, 100dvh) - 32px));
  min-height: 280px;
}

.akari-search-dialog[data-layout='modal'] .akari-search-dialog__panel {
  max-height: min(640px, calc(var(--akari-search-vp-height, 100dvh) - var(--_modal-top, 64px) - 24px));
  min-height: 296px;
}

.akari-search-dialog__content {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  flex-direction: column;
}

.akari-search-dialog__header {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  padding: 24px 24px 16px;
}

.akari-search-dialog__bar {
  flex: 1 1 auto;
  width: auto;
  min-width: 0;
  /*
   * Same look as the app bar's search button: tonal fill with a hairline
   * outline that strengthens on hover. m3e-search-bar has no border token,
   * so the host draws fill and outline and its container stays clear.
   */
  box-sizing: border-box;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background-color: var(--md-sys-color-surface-container-high);
  transition:
    background-color var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    border-color var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1));
  --m3e-search-bar-container-color: transparent;
  --m3e-search-bar-container-height: 56px;
  --m3e-search-bar-container-shape: var(--md-sys-shape-corner-full, 9999px);
  --m3e-search-bar-input-text-font-size: 1rem;
  --m3e-search-bar-input-color: var(--md-sys-color-on-surface);
  --m3e-search-bar-leading-icon-color: var(--md-sys-color-on-surface-variant);
  --m3e-search-bar-trailing-icon-color: var(--md-sys-color-on-surface-variant);
}

.akari-search-dialog__bar:hover {
  border-color: var(--md-sys-color-outline);
  background-color: var(--md-sys-color-surface-container-highest);
}

@media (prefers-reduced-motion: reduce) {
  .akari-search-dialog__bar {
    transition: none;
  }
}

.akari-search-dialog__back,
.akari-search-dialog__clear,
.akari-search-dialog__close {
  flex: none;
}

.akari-search-dialog__clear {
  animation: akari-search-clear-in 160ms cubic-bezier(0.2, 0, 0, 1);
}

@keyframes akari-search-clear-in {
  from {
    opacity: 0;
    transform: scale(0.76);
  }
}

.akari-search-dialog__input {
  width: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 1rem;
}

.akari-search-dialog__input::placeholder {
  color: var(--md-sys-color-on-surface-variant);
}

.akari-search-dialog__input::-webkit-search-cancel-button,
.akari-search-dialog__input::-webkit-search-decoration {
  display: none;
}

.akari-search-dialog__body {
  position: relative;
  --_body-pad-inline: 24px;
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  flex-direction: column;
  gap: 12px;
  padding: 0 var(--_body-pad-inline) 24px;
}

.akari-search-dialog__results-wrap {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  flex-direction: column;
  gap: 12px;
}

.akari-search-stage-leave-active {
  position: absolute;
  inset-block-start: 0;
  inset-inline: var(--_body-pad-inline, 24px);
  max-block-size: calc(100% - 24px);
  overflow: hidden;
  z-index: 0;
  pointer-events: none;
  transition:
    opacity 140ms cubic-bezier(0.4, 0, 1, 1),
    transform 140ms cubic-bezier(0.4, 0, 1, 1);
}

.akari-search-stage-leave-to {
  opacity: 0;
  transform: translate3d(0, -4px, 0) scale(0.99);
}

.akari-search-stage-enter-active {
  position: relative;
  z-index: 1;
  transition:
    opacity 210ms cubic-bezier(0.2, 0, 0, 1),
    transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.akari-search-stage-enter-from {
  opacity: 0;
  transform: translate3d(0, 8px, 0);
}

.akari-search-dialog__summary {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-block-size: 17px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  line-height: 1.4;
}

.akari-search-dialog__updating-spinner {
  flex: none;
  inline-size: 14px;
  block-size: 14px;
  --m3e-loading-indicator-container-size: 14px;
  --m3e-loading-indicator-active-indicator-size: 14px;
  color: var(--md-sys-color-primary);
}

.akari-search-dialog__results {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  contain: layout style;
  scrollbar-width: thin;
  scrollbar-color: var(
      --m3e-scrollbar-thumb-color,
      var(--md-sys-color-outline)
    )
    transparent;
  padding-inline: 4px;
  margin-inline: -4px;
  transition: opacity 160ms cubic-bezier(0.2, 0, 0, 1);
}

.akari-search-dialog__results-wrap[data-updating] .akari-search-dialog__results {
  opacity: 0.64;
}

.akari-search-dialog[data-size-morphing] .akari-search-dialog__results {
  overflow-y: hidden;
}

/*
 * The results read as one block: only the list's outer corners are
 * rounded, in every state. m3e reads these for the top and bottom corners
 * of its items, as it does for its segmented lists.
 */
.akari-search-result {
  --_list-item-top-container-shape: 0px;
  --_list-item-bottom-container-shape: 0px;
  min-height: var(--m3e-list-item-two-line-height, 72px);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-search-result[data-has-excerpt] {
  min-height: var(--m3e-list-item-three-line-height, 88px);
}

.akari-search-result:first-child {
  --_list-item-top-container-shape: 16px;
}

.akari-search-result:last-child {
  --_list-item-bottom-container-shape: 16px;
}

.akari-search-result.is-active {
  --m3e-list-item-container-color: var(
    --md-sys-color-secondary-container
  );
  --m3e-list-item-label-text-color: var(
    --md-sys-color-on-secondary-container
  );
  --m3e-list-item-overline-color: var(--md-sys-color-on-secondary-container);
  --m3e-list-item-supporting-text-color: var(
    --md-sys-color-on-secondary-container
  );
  --m3e-list-item-leading-color: var(--md-sys-color-on-secondary-container);
}

.akari-search-result__overline {
  letter-spacing: 0.02em;
}

.akari-search-result__title {
  display: block;
  font-weight: 500;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.akari-search-result__excerpt {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.akari-search-result mark {
  border-radius: 3px;
  padding: 0 1px;
  background-color: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}

.akari-search-dialog__footer {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-block-start: 8px;
  border-block-start: 1px solid var(--md-sys-color-outline-variant);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
}

.akari-search-dialog__hints {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.akari-search-dialog__hints span {
  margin-inline-end: 6px;
}

.akari-search-dialog__hints span:last-child {
  margin-inline-end: 0;
}

.akari-search-dialog__hints kbd,
.akari-search-state__hint kbd {
  display: inline-flex;
  min-inline-size: var(--md-sys-measurement-space250, 20px);
  block-size: var(--md-sys-measurement-space250, 20px);
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding-inline: var(--md-sys-measurement-space50, 4px);
  border: 1px solid var(--md-sys-color-outline);
  border-radius: var(--md-sys-shape-corner-extra-small);
  background-color: transparent;
  color: var(--md-sys-color-on-surface-variant);
  font-family: inherit;
  font-size: var(--md-sys-typescale-label-small-font-size);
  font-weight: var(--md-sys-typescale-label-small-font-weight);
  line-height: var(--md-sys-typescale-label-small-line-height);
  letter-spacing: 0.5px;
  direction: ltr;
  unicode-bidi: isolate;
}

.akari-search-state {
  display: flex;
  flex: 1 1 auto;
  min-height: 192px;
  box-sizing: border-box;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  text-align: center;
  color: var(--md-sys-color-on-surface-variant);
}

.akari-search-state h2 {
  margin: 0;
  color: var(--md-sys-color-on-surface);
  font-size: 1.25rem;
  font-weight: 500;
  line-height: 1.3;
}

.akari-search-state p {
  max-width: 40ch;
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.5;
}

.akari-search-state__icon {
  --m3e-icon-size: 40px;
  color: var(--md-sys-color-primary);
}

.akari-search-state__hint {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem !important;
}

.akari-search-state m3e-loading-indicator {
  --m3e-loading-indicator-container-size: 40px;
  color: var(--md-sys-color-primary);
}

.akari-search-state m3e-button {
  margin-block-start: 8px;
}

.akari-search-state--error .akari-search-state__icon {
  color: var(--md-sys-color-error);
}

/* Fullscreen layout (M3 full-screen search view) */
.akari-search-dialog[open][data-layout='fullscreen'] {
  align-items: stretch;
  justify-content: stretch;
}

.akari-search-dialog[data-layout='fullscreen'] .akari-search-dialog__panel {
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  min-height: 0;
  border-radius: 0;
  box-shadow: none;
}

.akari-search-dialog[data-layout='fullscreen'] .akari-search-dialog__header {
  min-block-size: 64px;
  padding-block: max(8px, env(safe-area-inset-top, 0px)) 8px;
  padding-inline: max(8px, env(safe-area-inset-left, 0px))
    max(8px, env(safe-area-inset-right, 0px));
  gap: 4px;
  border-block-end: 1px solid var(--md-sys-color-outline-variant);
}

.akari-search-dialog[data-layout='fullscreen'] .akari-search-dialog__bar {
  border: 0;
  border-radius: 0;
  background-color: transparent;
  --m3e-search-bar-container-height: 48px;
}

.akari-search-dialog[data-layout='fullscreen'] .akari-search-dialog__bar:hover {
  border-color: transparent;
  background-color: transparent;
}

.akari-search-dialog[data-layout='fullscreen'] .akari-search-dialog__back,
.akari-search-dialog[data-layout='fullscreen'] .akari-search-dialog__clear {
  min-inline-size: 44px;
  min-block-size: 44px;
}

:dir(rtl) .akari-search-dialog__back m3e-icon {
  transform: scaleX(-1);
}

.akari-search-dialog[data-layout='fullscreen'] .akari-search-dialog__body {
  --_body-pad-inline: max(16px, env(safe-area-inset-left, 0px));
  padding-block: 12px max(16px, env(safe-area-inset-bottom, 0px));
  padding-inline: max(16px, env(safe-area-inset-left, 0px))
    max(16px, env(safe-area-inset-right, 0px));
}

.akari-search-dialog[data-layout='fullscreen'][data-keyboard-open]
  .akari-search-dialog__body {
  padding-block-end: 8px;
}

.akari-search-dialog[data-layout='fullscreen'][data-keyboard-open]
  .akari-search-state {
  min-height: 0;
  padding: 16px;
}

.akari-search-dialog[data-layout='fullscreen'][data-keyboard-open]
  .akari-search-state__hint {
  display: none;
}

.akari-search-dialog[data-layout='fullscreen'] .akari-search-dialog__hints {
  display: none;
}

.akari-search-dialog[data-layout='fullscreen'] .akari-search-dialog__footer {
  justify-content: flex-end;
}

/* Top-sheet layout */
.akari-search-dialog[open][data-layout='top-sheet'] {
  align-items: flex-start;
  justify-content: center;
}

.akari-search-dialog[data-layout='top-sheet'] .akari-search-dialog__panel {
  width: min(680px, 100vw);
  max-height: calc(var(--akari-search-vp-height, 100dvh) - 12px);
  min-height: 0;
  border-radius: 0 0 28px 28px;
  padding-block-start: env(safe-area-inset-top, 0px);
}

.akari-search-dialog[data-layout='top-sheet'] .akari-search-dialog__header {
  padding-block: 16px 12px;
  padding-inline: max(16px, env(safe-area-inset-left, 0px))
    max(16px, env(safe-area-inset-right, 0px));
  gap: 6px;
}

.akari-search-dialog[data-layout='top-sheet'] .akari-search-dialog__body {
  --_body-pad-inline: 16px;
  padding-block: 0 max(16px, env(safe-area-inset-bottom, 0px));
  padding-inline: max(16px, env(safe-area-inset-left, 0px))
    max(16px, env(safe-area-inset-right, 0px));
}

.akari-search-dialog[data-layout='top-sheet'][data-keyboard-open]
  .akari-search-state {
  min-height: 0;
  padding: 14px;
}

.akari-search-dialog[data-layout='top-sheet'][data-keyboard-open]
  .akari-search-state__hint {
  display: none;
}

.akari-search-dialog[data-layout='top-sheet'] .akari-search-dialog__hints {
  display: none;
}

.akari-search-dialog[data-layout='top-sheet'] .akari-search-dialog__footer {
  justify-content: flex-end;
}

@media (pointer: coarse) {
  .akari-search-dialog__close,
  .akari-search-dialog__back,
  .akari-search-dialog__clear {
    min-inline-size: 44px;
    min-block-size: 44px;
  }
}

@media (max-width: 600px) {
  .akari-search-dialog[open][data-layout='modal'] {
    --_modal-top: 12px;
  }

  .akari-search-dialog[data-layout='modal'] .akari-search-dialog__panel {
    width: calc(100vw - 16px);
    max-height: calc(var(--akari-search-vp-height, 100dvh) - 24px);
    border-radius: 24px;
  }

  .akari-search-dialog[data-layout='modal'] .akari-search-dialog__header {
    gap: 6px;
    padding: 16px 16px 12px;
  }

  .akari-search-dialog[data-layout='modal'] .akari-search-dialog__body {
    --_body-pad-inline: 16px;
    padding: 0 16px 16px;
  }

  .akari-search-dialog[data-layout='modal'] .akari-search-dialog__hints {
    display: none;
  }

  .akari-search-dialog[data-layout='modal'] .akari-search-dialog__footer {
    justify-content: flex-end;
  }

  .akari-search-dialog[data-layout='modal'] .akari-search-state {
    padding: 16px;
  }
}

/* Luminous prismatic surface & GPU-composited outward aura + stationary dot laser field */
.akari-search-dialog[data-surface='luminous'] {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --_prism-cyan: var(--akari-prism-cyan, #00d2ff);
  --_prism-violet: var(--akari-prism-violet, #7c4dff);
  --_prism-magenta: var(--akari-prism-magenta, #ff3d9a);
  --_prism-gold: var(--akari-prism-gold, #ffb300);
  --_prism-mint: var(--akari-prism-mint, #12df99);
}

.akari-search-dialog__aura,
.akari-search-dialog__aura-glow,
.akari-search-dialog__aura-dot-mask {
  display: none;
}

.akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
  .akari-search-dialog__panel {
  --_panel-radius: 28px;
  position: relative;
  isolation: isolate;
  overflow: visible;
  border: 0;
  background-color: transparent;
  background-image: none;
  box-shadow: none;
}

@media (max-width: 600px) {
  .akari-search-dialog[data-surface='luminous'][data-layout='modal']
    .akari-search-dialog__panel {
    --_panel-radius: 24px;
  }
}

.akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
  .akari-search-dialog__content {
  overflow: hidden;
  border-radius: inherit;
}

/* Backlit opaque glass modal surface (z-index -1, static so aura start/stop causes 0 repaints) */
.akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
  .akari-search-dialog__panel::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  border: 1.5px solid transparent;
  pointer-events: none;
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-soft: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
  background-color: transparent;
  background-image:
    linear-gradient(
      145deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 3.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 2.5%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 3%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 62%, var(--_prism-cyan) 12%) 0%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, var(--_prism-violet) 10%) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 82%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent),
    0 14px 32px -10px color-mix(in oklab, var(--md-sys-color-shadow, #000) 14%, var(--_prism-violet) 12%),
    0 4px 20px -8px color-mix(in oklab, var(--_prism-cyan) 12%, transparent);
}

.akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
  .akari-search-dialog__panel[data-akari-lit-hover]::after {
  --_lit-shift: color-mix(
    in oklab,
    var(--_prism-cyan),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--_prism-magenta),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 14%), transparent) 0%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 8.5%), transparent) 38%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 3.5%), transparent) 70%,
      transparent 100%
    ),
    linear-gradient(
      145deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 3.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 2.5%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 3%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 62%, var(--_prism-cyan) 12%) 0%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, var(--_prism-violet) 10%) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 220px) calc(var(--akari-light-y, -999px) - 220px),
    0 0,
    0 0;
  background-size:
    440px 440px,
    100% 100%,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, border-box;
  background-clip: padding-box, padding-box, border-box;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
  .akari-search-dialog__panel::after {
  background-image:
    linear-gradient(
      145deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 6.5%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 5%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 6%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 30%, var(--_prism-cyan) 14%) 0%,
      color-mix(in oklab, #000000 32%, var(--_prism-violet) 12%) 100%
    );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 48%, transparent),
    0 16px 34px -10px color-mix(in oklab, #000000 50%, var(--_prism-violet) 16%),
    0 4px 22px -8px color-mix(in oklab, var(--_prism-cyan) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
  .akari-search-dialog__panel[data-akari-lit-hover]::after {
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 18%), transparent) 0%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 11%), transparent) 38%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 4.5%), transparent) 70%,
      transparent 100%
    ),
    linear-gradient(
      145deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 6.5%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 5%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 6%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 30%, var(--_prism-cyan) 14%) 0%,
      color-mix(in oklab, #000000 32%, var(--_prism-violet) 12%) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 220px) calc(var(--akari-light-y, -999px) - 220px),
    0 0,
    0 0;
  background-size:
    440px 440px,
    100% 100%,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, border-box;
  background-clip: padding-box, padding-box, border-box;
}

/* Outward-dissipating GPU-composited full-perimeter flame aura (z-index -2, strictly opacity envelope, zero blur shader) */
.akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
  .akari-search-dialog__aura {
  --_aura-pad: 124px;
  --_fade-end: 136px;
  display: block;
  position: absolute;
  inset: calc(-1 * var(--_aura-pad));
  z-index: -2;
  border-radius: calc(var(--_panel-radius, 28px) + var(--_aura-pad));
  overflow: hidden;
  pointer-events: none;
  opacity: 0;
  transition: opacity 1150ms cubic-bezier(0.25, 0.1, 0.25, 1);
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura {
  opacity: 0.94;
  transition: opacity 280ms cubic-bezier(0.2, 0, 0, 1);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura {
  opacity: 1;
}

/* Stationary 2-layer separable Gaussian full-perimeter feather mask (allocated only while active) */
.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura {
  -webkit-mask-image:
    linear-gradient(
      to right,
      transparent 0px,
      rgb(0 0 0 / 0.008) calc(var(--_fade-end) * 0.12),
      rgb(0 0 0 / 0.035) calc(var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.11) calc(var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.24) calc(var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.44) calc(var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.70) calc(var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.90) calc(var(--_fade-end) * 0.92),
      #000 var(--_fade-end),
      #000 calc(100% - var(--_fade-end)),
      rgb(0 0 0 / 0.90) calc(100% - var(--_fade-end) * 0.92),
      rgb(0 0 0 / 0.70) calc(100% - var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.44) calc(100% - var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.24) calc(100% - var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.11) calc(100% - var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.035) calc(100% - var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.008) calc(100% - var(--_fade-end) * 0.12),
      transparent 100%
    ),
    linear-gradient(
      to bottom,
      transparent 0px,
      rgb(0 0 0 / 0.008) calc(var(--_fade-end) * 0.12),
      rgb(0 0 0 / 0.035) calc(var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.11) calc(var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.24) calc(var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.44) calc(var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.70) calc(var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.90) calc(var(--_fade-end) * 0.92),
      #000 var(--_fade-end),
      #000 calc(100% - var(--_fade-end)),
      rgb(0 0 0 / 0.90) calc(100% - var(--_fade-end) * 0.92),
      rgb(0 0 0 / 0.70) calc(100% - var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.44) calc(100% - var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.24) calc(100% - var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.11) calc(100% - var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.035) calc(100% - var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.008) calc(100% - var(--_fade-end) * 0.12),
      transparent 100%
    );
  mask-image:
    linear-gradient(
      to right,
      transparent 0px,
      rgb(0 0 0 / 0.008) calc(var(--_fade-end) * 0.12),
      rgb(0 0 0 / 0.035) calc(var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.11) calc(var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.24) calc(var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.44) calc(var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.70) calc(var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.90) calc(var(--_fade-end) * 0.92),
      #000 var(--_fade-end),
      #000 calc(100% - var(--_fade-end)),
      rgb(0 0 0 / 0.90) calc(100% - var(--_fade-end) * 0.92),
      rgb(0 0 0 / 0.70) calc(100% - var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.44) calc(100% - var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.24) calc(100% - var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.11) calc(100% - var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.035) calc(100% - var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.008) calc(100% - var(--_fade-end) * 0.12),
      transparent 100%
    ),
    linear-gradient(
      to bottom,
      transparent 0px,
      rgb(0 0 0 / 0.008) calc(var(--_fade-end) * 0.12),
      rgb(0 0 0 / 0.035) calc(var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.11) calc(var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.24) calc(var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.44) calc(var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.70) calc(var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.90) calc(var(--_fade-end) * 0.92),
      #000 var(--_fade-end),
      #000 calc(100% - var(--_fade-end)),
      rgb(0 0 0 / 0.90) calc(100% - var(--_fade-end) * 0.92),
      rgb(0 0 0 / 0.70) calc(100% - var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.44) calc(100% - var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.24) calc(100% - var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.11) calc(100% - var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.035) calc(100% - var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.008) calc(100% - var(--_fade-end) * 0.12),
      transparent 100%
    );
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
}

/* Center pull-up bloom wrappers (outer envelope and halftone stencil remain 100% stationary) */
.akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-stage,
.akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-dot-stage {
  display: block;
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform-origin: 50% 50%;
  transform: scale(0.58, 0.50);
  opacity: 0;
  transition: none;
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-stage,
.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-dot-stage {
  transform: scale(1, 1);
  opacity: 1;
  will-change: transform, opacity;
  transition:
    transform 580ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 340ms cubic-bezier(0.2, 0, 0, 1);
}

.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-searching]):not([data-layout='fullscreen'])
  .akari-search-dialog__aura-stage,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-searching]):not([data-layout='fullscreen'])
  .akari-search-dialog__aura-dot-stage {
  transform: scale(0.84, 0.80);
  opacity: 1;
  will-change: transform;
  transition: transform 1150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.akari-search-dialog[data-surface='luminous'][data-layout='top-sheet']
  .akari-search-dialog__aura-stage,
.akari-search-dialog[data-surface='luminous'][data-layout='top-sheet']
  .akari-search-dialog__aura-dot-stage {
  transform-origin: 50% 0%;
}

/* Ambient shifting-color flame field (0 GPU layers when idle) */
.akari-search-dialog[data-surface='luminous']:not([data-searching]):not([data-flow-running])
  .akari-search-dialog__aura-glow,
.akari-search-dialog[data-surface='luminous']:not([data-searching]):not([data-flow-running])
  .akari-search-dialog__aura-dot-mask {
  display: none;
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow {
  display: block;
  position: absolute;
  inset: 0;
  pointer-events: none;
  will-change: transform, opacity;
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow--near,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow--near {
  background: linear-gradient(
    132deg var(--akari-in-oklab),
    color-mix(in oklab, var(--_prism-cyan) 28%, transparent) 0%,
    color-mix(in oklab, var(--_prism-mint) 24%, transparent) 24%,
    color-mix(in oklab, var(--_prism-violet) 30%, transparent) 50%,
    color-mix(in oklab, var(--_prism-magenta) 27%, transparent) 76%,
    color-mix(in oklab, var(--_prism-gold) 24%, transparent) 100%
  );
  animation: akari-search-radiate-near 2.8s cubic-bezier(0.42, 0, 0.58, 1) infinite;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow--near,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow--near {
  background: linear-gradient(
    132deg var(--akari-in-oklab),
    color-mix(in oklab, var(--_prism-cyan) 36%, transparent) 0%,
    color-mix(in oklab, var(--_prism-mint) 32%, transparent) 24%,
    color-mix(in oklab, var(--_prism-violet) 40%, transparent) 50%,
    color-mix(in oklab, var(--_prism-magenta) 36%, transparent) 76%,
    color-mix(in oklab, var(--_prism-gold) 32%, transparent) 100%
  );
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow--far,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow--far {
  background:
    radial-gradient(54% 48% at 22% 16%, color-mix(in oklab, var(--_prism-gold) 58%, transparent) 0%, color-mix(in oklab, var(--_prism-magenta) 34%, transparent) 46%, transparent 100%),
    radial-gradient(52% 46% at 78% 18%, color-mix(in oklab, var(--_prism-magenta) 60%, transparent) 0%, color-mix(in oklab, var(--_prism-violet) 34%, transparent) 46%, transparent 100%),
    radial-gradient(48% 58% at 90% 54%, color-mix(in oklab, var(--_prism-gold) 56%, transparent) 0%, color-mix(in oklab, var(--_prism-magenta) 30%, transparent) 48%, transparent 100%),
    radial-gradient(56% 48% at 76% 86%, color-mix(in oklab, var(--_prism-mint) 58%, transparent) 0%, color-mix(in oklab, var(--_prism-cyan) 32%, transparent) 46%, transparent 100%),
    radial-gradient(54% 48% at 24% 84%, color-mix(in oklab, var(--_prism-violet) 60%, transparent) 0%, color-mix(in oklab, var(--_prism-magenta) 32%, transparent) 46%, transparent 100%),
    radial-gradient(48% 58% at 10% 46%, color-mix(in oklab, var(--_prism-mint) 56%, transparent) 0%, color-mix(in oklab, var(--_prism-violet) 30%, transparent) 48%, transparent 100%);
  animation: akari-search-radiate-far 2.9s cubic-bezier(0.22, 0.61, 0.36, 1) -0.65s infinite;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow--far,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-glow--far {
  background:
    radial-gradient(54% 48% at 22% 16%, color-mix(in oklab, #ffffff 28%, var(--_prism-gold)) 0%, color-mix(in oklab, var(--_prism-magenta) 46%, transparent) 46%, transparent 100%),
    radial-gradient(52% 46% at 78% 18%, color-mix(in oklab, #ffffff 28%, var(--_prism-magenta)) 0%, color-mix(in oklab, var(--_prism-violet) 46%, transparent) 46%, transparent 100%),
    radial-gradient(48% 58% at 90% 54%, color-mix(in oklab, #ffffff 26%, var(--_prism-gold)) 0%, color-mix(in oklab, var(--_prism-magenta) 44%, transparent) 48%, transparent 100%),
    radial-gradient(56% 48% at 76% 86%, color-mix(in oklab, #ffffff 28%, var(--_prism-mint)) 0%, color-mix(in oklab, var(--_prism-cyan) 44%, transparent) 46%, transparent 100%),
    radial-gradient(54% 48% at 24% 84%, color-mix(in oklab, #ffffff 30%, var(--_prism-violet)) 0%, color-mix(in oklab, var(--_prism-magenta) 44%, transparent) 46%, transparent 100%),
    radial-gradient(48% 58% at 10% 46%, color-mix(in oklab, #ffffff 26%, var(--_prism-mint)) 0%, color-mix(in oklab, var(--_prism-violet) 42%, transparent) 48%, transparent 100%);
}

/* Concentric stationary 96x96 sparse 32-dot constellation stencils (exact shared cx/cy on 12px lattice) */
.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-dot-mask,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-dot-mask {
  display: block;
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  -webkit-mask-position: 0 0;
  mask-position: 0 0;
  -webkit-mask-size: 96px 96px;
  mask-size: 96px 96px;
  -webkit-mask-repeat: repeat;
  mask-repeat: repeat;
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-dot-mask--fine,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-dot-mask--fine {
  --_aura-dot-tile: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='96'%20height='96'%3E%3Ccircle%20cx='18'%20cy='6'%20r='0.95'/%3E%3Ccircle%20cx='30'%20cy='6'%20r='0.95'/%3E%3Ccircle%20cx='78'%20cy='6'%20r='0.95'/%3E%3Ccircle%20cx='6'%20cy='18'%20r='0.95'/%3E%3Ccircle%20cx='18'%20cy='18'%20r='0.95'/%3E%3Ccircle%20cx='30'%20cy='18'%20r='0.95'/%3E%3Ccircle%20cx='42'%20cy='18'%20r='0.95'/%3E%3Ccircle%20cx='78'%20cy='18'%20r='0.95'/%3E%3Ccircle%20cx='90'%20cy='18'%20r='0.95'/%3E%3Ccircle%20cx='18'%20cy='30'%20r='0.95'/%3E%3Ccircle%20cx='30'%20cy='30'%20r='0.95'/%3E%3Ccircle%20cx='66'%20cy='30'%20r='0.95'/%3E%3Ccircle%20cx='78'%20cy='30'%20r='0.95'/%3E%3Ccircle%20cx='42'%20cy='42'%20r='0.95'/%3E%3Ccircle%20cx='54'%20cy='42'%20r='0.95'/%3E%3Ccircle%20cx='66'%20cy='42'%20r='0.95'/%3E%3Ccircle%20cx='6'%20cy='54'%20r='0.95'/%3E%3Ccircle%20cx='42'%20cy='54'%20r='0.95'/%3E%3Ccircle%20cx='54'%20cy='54'%20r='0.95'/%3E%3Ccircle%20cx='66'%20cy='54'%20r='0.95'/%3E%3Ccircle%20cx='78'%20cy='54'%20r='0.95'/%3E%3Ccircle%20cx='6'%20cy='66'%20r='0.95'/%3E%3Ccircle%20cx='18'%20cy='66'%20r='0.95'/%3E%3Ccircle%20cx='54'%20cy='66'%20r='0.95'/%3E%3Ccircle%20cx='66'%20cy='66'%20r='0.95'/%3E%3Ccircle%20cx='18'%20cy='78'%20r='0.95'/%3E%3Ccircle%20cx='30'%20cy='78'%20r='0.95'/%3E%3Ccircle%20cx='90'%20cy='78'%20r='0.95'/%3E%3Ccircle%20cx='30'%20cy='90'%20r='0.95'/%3E%3Ccircle%20cx='42'%20cy='90'%20r='0.95'/%3E%3Ccircle%20cx='66'%20cy='90'%20r='0.95'/%3E%3Ccircle%20cx='78'%20cy='90'%20r='0.95'/%3E%3C/svg%3E");
  -webkit-mask-image: var(--_aura-dot-tile);
  mask-image: var(--_aura-dot-tile);
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-dot-mask--bold,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-dot-mask--bold {
  --_aura-dot-tile-bold: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='96'%20height='96'%3E%3Cdefs%3E%3CradialGradient%20id='b'%3E%3Cstop%20offset='0%25'%20stop-color='%23000'/%3E%3Cstop%20offset='60%25'%20stop-color='%23000'/%3E%3Cstop%20offset='86%25'%20stop-color='%23000'%20stop-opacity='.55'/%3E%3Cstop%20offset='100%25'%20stop-color='%23000'%20stop-opacity='0'/%3E%3C/radialGradient%3E%3C/defs%3E%3Cg%20fill='url(%23b)'%3E%3Ccircle%20cx='18'%20cy='6'%20r='2.45'/%3E%3Ccircle%20cx='30'%20cy='6'%20r='2.45'/%3E%3Ccircle%20cx='78'%20cy='6'%20r='2.45'/%3E%3Ccircle%20cx='6'%20cy='18'%20r='2.45'/%3E%3Ccircle%20cx='18'%20cy='18'%20r='2.45'/%3E%3Ccircle%20cx='30'%20cy='18'%20r='2.45'/%3E%3Ccircle%20cx='42'%20cy='18'%20r='2.45'/%3E%3Ccircle%20cx='78'%20cy='18'%20r='2.45'/%3E%3Ccircle%20cx='90'%20cy='18'%20r='2.45'/%3E%3Ccircle%20cx='18'%20cy='30'%20r='2.45'/%3E%3Ccircle%20cx='30'%20cy='30'%20r='2.45'/%3E%3Ccircle%20cx='66'%20cy='30'%20r='2.45'/%3E%3Ccircle%20cx='78'%20cy='30'%20r='2.45'/%3E%3Ccircle%20cx='42'%20cy='42'%20r='2.45'/%3E%3Ccircle%20cx='54'%20cy='42'%20r='2.45'/%3E%3Ccircle%20cx='66'%20cy='42'%20r='2.45'/%3E%3Ccircle%20cx='6'%20cy='54'%20r='2.45'/%3E%3Ccircle%20cx='42'%20cy='54'%20r='2.45'/%3E%3Ccircle%20cx='54'%20cy='54'%20r='2.45'/%3E%3Ccircle%20cx='66'%20cy='54'%20r='2.45'/%3E%3Ccircle%20cx='78'%20cy='54'%20r='2.45'/%3E%3Ccircle%20cx='6'%20cy='66'%20r='2.45'/%3E%3Ccircle%20cx='18'%20cy='66'%20r='2.45'/%3E%3Ccircle%20cx='54'%20cy='66'%20r='2.45'/%3E%3Ccircle%20cx='66'%20cy='66'%20r='2.45'/%3E%3Ccircle%20cx='18'%20cy='78'%20r='2.45'/%3E%3Ccircle%20cx='30'%20cy='78'%20r='2.45'/%3E%3Ccircle%20cx='90'%20cy='78'%20r='2.45'/%3E%3Ccircle%20cx='30'%20cy='90'%20r='2.45'/%3E%3Ccircle%20cx='42'%20cy='90'%20r='2.45'/%3E%3Ccircle%20cx='66'%20cy='90'%20r='2.45'/%3E%3Ccircle%20cx='78'%20cy='90'%20r='2.45'/%3E%3C/g%3E%3C/svg%3E");
  -webkit-mask-image: var(--_aura-dot-tile-bold);
  mask-image: var(--_aura-dot-tile-bold);
}

/* Sparse 3-patch localized flame reveals (fine base + tighter bold-core swelling dots) */
.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser {
  display: block;
  position: absolute;
  inset: 0;
  pointer-events: none;
  will-change: transform, opacity;
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser--a,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser--a {
  background:
    radial-gradient(26% 28% at 20% 14%, color-mix(in oklab, var(--_prism-cyan) 78%, #002233) 0%, color-mix(in oklab, var(--_prism-cyan) 44%, transparent) 44%, color-mix(in oklab, var(--_prism-cyan) 12%, transparent) 72%, transparent 100%),
    radial-gradient(24% 32% at 88% 48%, color-mix(in oklab, var(--_prism-mint) 80%, #002a1d) 0%, color-mix(in oklab, var(--_prism-cyan) 42%, transparent) 44%, color-mix(in oklab, var(--_prism-mint) 12%, transparent) 72%, transparent 100%),
    radial-gradient(28% 26% at 38% 88%, color-mix(in oklab, var(--_prism-violet) 80%, #180830) 0%, color-mix(in oklab, var(--_prism-violet) 42%, transparent) 44%, color-mix(in oklab, var(--_prism-violet) 12%, transparent) 72%, transparent 100%);
  animation: akari-search-laser-a 2.7s cubic-bezier(0.22, 0.61, 0.36, 1) infinite;
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser-peak--a,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser-peak--a {
  background:
    radial-gradient(15% 17% at 20% 14%, color-mix(in oklab, var(--_prism-cyan) 92%, #001824) 0%, color-mix(in oklab, var(--_prism-mint) 62%, transparent) 46%, transparent 100%),
    radial-gradient(14% 20% at 88% 48%, color-mix(in oklab, var(--_prism-mint) 92%, #001f15) 0%, color-mix(in oklab, var(--_prism-cyan) 60%, transparent) 46%, transparent 100%),
    radial-gradient(17% 15% at 38% 88%, color-mix(in oklab, var(--_prism-violet) 92%, #120624) 0%, color-mix(in oklab, var(--_prism-cyan) 58%, transparent) 46%, transparent 100%);
  animation: akari-search-laser-peak-a 2.7s cubic-bezier(0.22, 0.61, 0.36, 1) infinite;
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser--b,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser--b {
  background:
    radial-gradient(28% 26% at 76% 12%, color-mix(in oklab, var(--_prism-gold) 80%, #3d2000) 0%, color-mix(in oklab, var(--_prism-magenta) 42%, transparent) 44%, color-mix(in oklab, var(--_prism-gold) 12%, transparent) 72%, transparent 100%),
    radial-gradient(24% 32% at 12% 52%, color-mix(in oklab, var(--_prism-magenta) 80%, #380522) 0%, color-mix(in oklab, var(--_prism-violet) 42%, transparent) 44%, color-mix(in oklab, var(--_prism-magenta) 12%, transparent) 72%, transparent 100%),
    radial-gradient(26% 28% at 82% 84%, color-mix(in oklab, var(--_prism-violet) 80%, #180830) 0%, color-mix(in oklab, var(--_prism-magenta) 42%, transparent) 44%, color-mix(in oklab, var(--_prism-violet) 12%, transparent) 72%, transparent 100%);
  animation: akari-search-laser-b 3.7s cubic-bezier(0.22, 0.61, 0.36, 1) -1.6s infinite;
}

.akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser-peak--b,
.akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser-peak--b {
  background:
    radial-gradient(17% 15% at 76% 12%, color-mix(in oklab, var(--_prism-gold) 92%, #2c1700) 0%, color-mix(in oklab, var(--_prism-magenta) 60%, transparent) 46%, transparent 100%),
    radial-gradient(14% 20% at 12% 52%, color-mix(in oklab, var(--_prism-magenta) 92%, #2a0418) 0%, color-mix(in oklab, var(--_prism-violet) 60%, transparent) 46%, transparent 100%),
    radial-gradient(15% 17% at 82% 84%, color-mix(in oklab, var(--_prism-violet) 92%, #120624) 0%, color-mix(in oklab, var(--_prism-magenta) 60%, transparent) 46%, transparent 100%);
  animation: akari-search-laser-peak-b 3.7s cubic-bezier(0.22, 0.61, 0.36, 1) -1.6s infinite;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser--a,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser--a {
  background:
    radial-gradient(26% 28% at 20% 14%, color-mix(in oklab, #ffffff 34%, var(--_prism-cyan)) 0%, color-mix(in oklab, var(--_prism-cyan) 58%, transparent) 44%, color-mix(in oklab, var(--_prism-cyan) 18%, transparent) 72%, transparent 100%),
    radial-gradient(24% 32% at 88% 48%, color-mix(in oklab, #ffffff 36%, var(--_prism-mint)) 0%, color-mix(in oklab, var(--_prism-cyan) 56%, transparent) 44%, color-mix(in oklab, var(--_prism-mint) 18%, transparent) 72%, transparent 100%),
    radial-gradient(28% 26% at 38% 88%, color-mix(in oklab, #ffffff 36%, var(--_prism-violet)) 0%, color-mix(in oklab, var(--_prism-violet) 58%, transparent) 44%, color-mix(in oklab, var(--_prism-violet) 18%, transparent) 72%, transparent 100%);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser-peak--a,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser-peak--a {
  background:
    radial-gradient(15% 17% at 20% 14%, color-mix(in oklab, #ffffff 74%, var(--_prism-cyan)) 0%, color-mix(in oklab, #ffffff 32%, var(--_prism-mint)) 42%, transparent 100%),
    radial-gradient(14% 20% at 88% 48%, color-mix(in oklab, #ffffff 76%, var(--_prism-mint)) 0%, color-mix(in oklab, #ffffff 30%, var(--_prism-cyan)) 42%, transparent 100%),
    radial-gradient(17% 15% at 38% 88%, color-mix(in oklab, #ffffff 72%, var(--_prism-violet)) 0%, color-mix(in oklab, #ffffff 30%, var(--_prism-cyan)) 42%, transparent 100%);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser--b,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser--b {
  background:
    radial-gradient(28% 26% at 76% 12%, color-mix(in oklab, #ffffff 36%, var(--_prism-gold)) 0%, color-mix(in oklab, var(--_prism-magenta) 56%, transparent) 44%, color-mix(in oklab, var(--_prism-gold) 18%, transparent) 72%, transparent 100%),
    radial-gradient(24% 32% at 12% 52%, color-mix(in oklab, #ffffff 34%, var(--_prism-magenta)) 0%, color-mix(in oklab, var(--_prism-violet) 56%, transparent) 44%, color-mix(in oklab, var(--_prism-magenta) 18%, transparent) 72%, transparent 100%),
    radial-gradient(26% 28% at 82% 84%, color-mix(in oklab, #ffffff 36%, var(--_prism-violet)) 0%, color-mix(in oklab, var(--_prism-magenta) 56%, transparent) 44%, color-mix(in oklab, var(--_prism-violet) 18%, transparent) 72%, transparent 100%);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser-peak--b,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
  .akari-search-dialog__aura-laser-peak--b {
  background:
    radial-gradient(17% 15% at 76% 12%, color-mix(in oklab, #ffffff 74%, var(--_prism-gold)) 0%, color-mix(in oklab, #ffffff 30%, var(--_prism-magenta)) 42%, transparent 100%),
    radial-gradient(14% 20% at 12% 52%, color-mix(in oklab, #ffffff 72%, var(--_prism-magenta)) 0%, color-mix(in oklab, #ffffff 30%, var(--_prism-violet)) 42%, transparent 100%),
    radial-gradient(15% 17% at 82% 84%, color-mix(in oklab, #ffffff 72%, var(--_prism-violet)) 0%, color-mix(in oklab, #ffffff 30%, var(--_prism-magenta)) 42%, transparent 100%);
}

.akari-search-dialog[data-surface='luminous'][data-searching][data-layout='top-sheet']
  .akari-search-dialog__aura,
.akari-search-dialog[data-surface='luminous'][data-flow-running][data-layout='top-sheet']
  .akari-search-dialog__aura {
  --_aura-pad: 96px;
  --_fade-end: 108px;
  inset: 0 calc(-1 * var(--_aura-pad)) calc(-1 * var(--_aura-pad));
  border-radius: 0 0 calc(28px + var(--_aura-pad)) calc(28px + var(--_aura-pad));
  -webkit-mask-image:
    linear-gradient(
      to right,
      transparent 0px,
      rgb(0 0 0 / 0.008) calc(var(--_fade-end) * 0.12),
      rgb(0 0 0 / 0.035) calc(var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.11) calc(var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.24) calc(var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.44) calc(var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.70) calc(var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.90) calc(var(--_fade-end) * 0.92),
      #000 var(--_fade-end),
      #000 calc(100% - var(--_fade-end)),
      rgb(0 0 0 / 0.90) calc(100% - var(--_fade-end) * 0.92),
      rgb(0 0 0 / 0.70) calc(100% - var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.44) calc(100% - var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.24) calc(100% - var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.11) calc(100% - var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.035) calc(100% - var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.008) calc(100% - var(--_fade-end) * 0.12),
      transparent 100%
    ),
    linear-gradient(
      to bottom,
      #000 0px,
      #000 calc(100% - var(--_fade-end)),
      rgb(0 0 0 / 0.90) calc(100% - var(--_fade-end) * 0.92),
      rgb(0 0 0 / 0.70) calc(100% - var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.44) calc(100% - var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.24) calc(100% - var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.11) calc(100% - var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.035) calc(100% - var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.008) calc(100% - var(--_fade-end) * 0.12),
      transparent 100%
    );
  mask-image:
    linear-gradient(
      to right,
      transparent 0px,
      rgb(0 0 0 / 0.008) calc(var(--_fade-end) * 0.12),
      rgb(0 0 0 / 0.035) calc(var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.11) calc(var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.24) calc(var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.44) calc(var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.70) calc(var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.90) calc(var(--_fade-end) * 0.92),
      #000 var(--_fade-end),
      #000 calc(100% - var(--_fade-end)),
      rgb(0 0 0 / 0.90) calc(100% - var(--_fade-end) * 0.92),
      rgb(0 0 0 / 0.70) calc(100% - var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.44) calc(100% - var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.24) calc(100% - var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.11) calc(100% - var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.035) calc(100% - var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.008) calc(100% - var(--_fade-end) * 0.12),
      transparent 100%
    ),
    linear-gradient(
      to bottom,
      #000 0px,
      #000 calc(100% - var(--_fade-end)),
      rgb(0 0 0 / 0.90) calc(100% - var(--_fade-end) * 0.92),
      rgb(0 0 0 / 0.70) calc(100% - var(--_fade-end) * 0.82),
      rgb(0 0 0 / 0.44) calc(100% - var(--_fade-end) * 0.68),
      rgb(0 0 0 / 0.24) calc(100% - var(--_fade-end) * 0.54),
      rgb(0 0 0 / 0.11) calc(100% - var(--_fade-end) * 0.40),
      rgb(0 0 0 / 0.035) calc(100% - var(--_fade-end) * 0.26),
      rgb(0 0 0 / 0.008) calc(100% - var(--_fade-end) * 0.12),
      transparent 100%
    );
}

@media (max-width: 600px) {
  .akari-search-dialog[data-surface='luminous'][data-layout='modal']
    .akari-search-dialog__aura {
    --_aura-pad: 56px;
    --_fade-end: 64px;
  }
}

@keyframes akari-search-radiate-near {
  0%,
  100% {
    transform: translate3d(0, 2px, 0) scale(0.94, 0.91);
    opacity: 0.52;
  }
  35% {
    transform: translate3d(-4px, -4px, 0) scale(1.02, 1.03);
    opacity: 0.88;
  }
  70% {
    transform: translate3d(4px, -2px, 0) scale(1.04, 1.01);
    opacity: 0.74;
  }
}

@keyframes akari-search-radiate-far {
  0% {
    transform: translate3d(0, 8px, 0) scale(0.74, 0.66);
    opacity: 0;
  }
  22% {
    transform: translate3d(-5px, 0px, 0) scale(0.92, 0.88);
    opacity: 0.94;
  }
  56% {
    transform: translate3d(6px, -12px, 0) scale(1.08, 1.10);
    opacity: 0.76;
  }
  84% {
    transform: translate3d(-4px, -20px, 0) scale(1.17, 1.20);
    opacity: 0.16;
  }
  100% {
    transform: translate3d(0, -24px, 0) scale(1.22, 1.25);
    opacity: 0;
  }
}

@keyframes akari-search-laser-a {
  0% {
    transform: translate3d(0, 8px, 0) scale(0.72, 0.64);
    opacity: 0;
  }
  24% {
    transform: translate3d(-6px, -2px, 0) scale(0.93, 0.88);
    opacity: 1;
  }
  58% {
    transform: translate3d(6px, -14px, 0) scale(1.09, 1.12);
    opacity: 0.82;
  }
  86% {
    transform: translate3d(-4px, -22px, 0) scale(1.18, 1.22);
    opacity: 0.14;
  }
  100% {
    transform: translate3d(0, -26px, 0) scale(1.22, 1.26);
    opacity: 0;
  }
}

@keyframes akari-search-laser-peak-a {
  0% {
    transform: translate3d(0, 8px, 0) scale(0.72, 0.64);
    opacity: 0;
  }
  12% {
    opacity: 0;
  }
  30% {
    transform: translate3d(-5px, -4px, 0) scale(0.96, 0.92);
    opacity: 1;
  }
  54% {
    transform: translate3d(6px, -13px, 0) scale(1.08, 1.11);
    opacity: 0.82;
  }
  76% {
    opacity: 0;
  }
  100% {
    transform: translate3d(0, -26px, 0) scale(1.22, 1.26);
    opacity: 0;
  }
}

@keyframes akari-search-laser-b {
  0% {
    transform: translate3d(0, 6px, 0) scale(0.74, 0.66);
    opacity: 0;
  }
  26% {
    transform: translate3d(7px, -3px, 0) scale(0.95, 0.90);
    opacity: 0.96;
  }
  60% {
    transform: translate3d(-7px, -15px, 0) scale(1.10, 1.14);
    opacity: 0.78;
  }
  86% {
    transform: translate3d(4px, -22px, 0) scale(1.19, 1.23);
    opacity: 0.14;
  }
  100% {
    transform: translate3d(0, -26px, 0) scale(1.23, 1.27);
    opacity: 0;
  }
}

@keyframes akari-search-laser-peak-b {
  0% {
    transform: translate3d(0, 6px, 0) scale(0.74, 0.66);
    opacity: 0;
  }
  14% {
    opacity: 0;
  }
  32% {
    transform: translate3d(6px, -5px, 0) scale(0.98, 0.94);
    opacity: 0.96;
  }
  56% {
    transform: translate3d(-6px, -14px, 0) scale(1.09, 1.13);
    opacity: 0.78;
  }
  76% {
    opacity: 0;
  }
  100% {
    transform: translate3d(0, -26px, 0) scale(1.23, 1.27);
    opacity: 0;
  }
}

.akari-search-dialog[data-surface='luminous'][data-layout='fullscreen'] .akari-search-dialog__panel {
  border-radius: 0;
  box-shadow: none;
}

.akari-search-dialog[data-surface='luminous'][data-layout='fullscreen'] .akari-search-dialog__aura {
  display: none;
}

.akari-search-dialog[data-surface='luminous'][data-layout='fullscreen'] .akari-search-dialog__panel::after {
  display: none;
  border-radius: 0;
  box-shadow: none;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous'][data-layout='fullscreen']
  .akari-search-dialog__panel {
  box-shadow: none;
}

.akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous']
  .akari-search-dialog__bar {
  --akari-prismatic-angle: 132deg;
  --akari-prismatic-boost: 0;
  border: 1.5px solid transparent;
  background-color: transparent;
  background-image:
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 4.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 3.5%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 4%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 56%, var(--_prism-cyan) 14%) 0%,
      color-mix(in oklab, var(--_prism-violet) 16%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 80%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-violet) 4%, var(--md-sys-color-shadow, #000) 6%),
    0 6px 18px -8px color-mix(in oklab, var(--_prism-violet) 14%, transparent),
    0 2px 12px -5px color-mix(in oklab, var(--_prism-cyan) 12%, transparent);
  transition:
    background-color var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    border-color var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    --akari-prismatic-boost 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous']
  .akari-search-dialog__bar:is(:hover, :focus-within) {
  --akari-prismatic-boost: 1;
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 86%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-magenta) 7%, var(--md-sys-color-shadow, #000) 6%),
    0 9px 24px -8px color-mix(in oklab, var(--_prism-violet) 22%, transparent),
    0 4px 14px -5px color-mix(in oklab, var(--_prism-cyan) 18%, transparent);
}

.akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous'][data-searching]
  .akari-search-dialog__bar {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 88%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-shadow, #000) 6%),
    0 10px 26px -8px color-mix(in oklab, var(--_prism-violet) 26%, transparent),
    0 4px 16px -5px color-mix(in oklab, var(--_prism-cyan) 22%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous']
  .akari-search-dialog__bar {
  border-color: transparent;
  background-color: transparent;
  background-image:
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 8.5%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 7%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 28%, var(--_prism-cyan) 16%) 0%,
      color-mix(in oklab, var(--_prism-violet) 18%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 46%, transparent),
    0 6px 20px -8px color-mix(in oklab, var(--_prism-violet) 16%, #000000 22%),
    0 2px 12px -5px color-mix(in oklab, var(--_prism-cyan) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous']
  .akari-search-dialog__bar:is(:hover, :focus-within) {
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 26%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 50%, transparent),
    0 9px 26px -8px color-mix(in oklab, var(--_prism-violet) 26%, #000000 28%),
    0 4px 14px -5px color-mix(in oklab, var(--_prism-cyan) 22%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous'][data-searching]
  .akari-search-dialog__bar {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 28%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 52%, transparent),
    0 10px 28px -8px color-mix(in oklab, var(--_prism-violet) 32%, #000000 28%),
    0 4px 18px -5px color-mix(in oklab, var(--_prism-cyan) 26%, transparent);
}

.akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous']
  .akari-search-dialog__bar[data-akari-lit-hover] {
  --_sweep: calc(var(--akari-prismatic-boost, 0) * var(--akari-light-soft, 0));
  --_lit-shift: color-mix(
    in oklab,
    var(--_prism-cyan),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--_prism-magenta),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 18% + var(--_sweep) * 10%), transparent) 0%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 11% + var(--_sweep) * 7%), transparent) 44%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 4%), transparent) 74%,
      transparent 100%
    ),
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 4.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 3.5%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 4%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, color-mix(in oklab, #ffffff 74%, var(--_prism-cyan)) calc(var(--_sweep) * 100%), transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) calc(var(--_sweep) * 96%), transparent) 38%,
      color-mix(in oklab, var(--_prism-mint) calc(var(--_sweep) * 72%), transparent) 68%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--_sweep) * 84%), transparent) 55%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-gold) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 68%), transparent) 46%,
      color-mix(in oklab, var(--_prism-mint) calc(var(--_sweep) * 60%), transparent) 72%,
      transparent 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 56%, var(--_prism-cyan) 14%) 0%,
      color-mix(in oklab, var(--_prism-violet) 16%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 150px) calc(var(--akari-light-y, -999px) - 150px),
    0 0,
    calc(var(--akari-light-x, -999px) - 48px) calc(var(--akari-light-y, -999px) - 48px),
    calc(var(--akari-light-x, -999px) - 66px) calc(var(--akari-light-y, -999px) - 48px),
    calc(var(--akari-light-x, -999px) - 16px) calc(var(--akari-light-y, -999px) - 52px),
    0 0;
  background-size:
    300px 300px,
    100% 100%,
    96px 96px,
    104px 104px,
    94px 94px,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, border-box, border-box, border-box, border-box;
  background-clip: padding-box, padding-box, border-box, border-box, border-box, border-box;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous']
  .akari-search-dialog__bar[data-akari-lit-hover] {
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 24% + var(--_sweep) * 12%), transparent) 0%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 15% + var(--_sweep) * 8%), transparent) 44%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 6%), transparent) 74%,
      transparent 100%
    ),
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 8.5%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 7%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, color-mix(in oklab, #ffffff 74%, var(--_prism-cyan)) calc(var(--_sweep) * 100%), transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) calc(var(--_sweep) * 98%), transparent) 38%,
      color-mix(in oklab, var(--_prism-mint) calc(var(--_sweep) * 74%), transparent) 68%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--_sweep) * 86%), transparent) 55%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-gold) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 70%), transparent) 46%,
      color-mix(in oklab, var(--_prism-mint) calc(var(--_sweep) * 62%), transparent) 72%,
      transparent 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 28%, var(--_prism-cyan) 16%) 0%,
      color-mix(in oklab, var(--_prism-violet) 18%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 150px) calc(var(--akari-light-y, -999px) - 150px),
    0 0,
    calc(var(--akari-light-x, -999px) - 48px) calc(var(--akari-light-y, -999px) - 48px),
    calc(var(--akari-light-x, -999px) - 66px) calc(var(--akari-light-y, -999px) - 48px),
    calc(var(--akari-light-x, -999px) - 16px) calc(var(--akari-light-y, -999px) - 52px),
    0 0;
  background-size:
    300px 300px,
    100% 100%,
    96px 96px,
    104px 104px,
    94px 94px,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, border-box, border-box, border-box, border-box;
  background-clip: padding-box, padding-box, border-box, border-box, border-box, border-box;
}

.akari-search-dialog[data-surface='luminous'] .akari-search-result.is-active {
  --m3e-list-item-container-color: color-mix(in oklab, var(--akari-energy-base) 12%, transparent);
  --m3e-list-item-label-text-color: var(--md-sys-color-on-surface);
  --m3e-list-item-overline-color: var(--akari-energy-base);
  --m3e-list-item-supporting-text-color: var(--md-sys-color-on-surface-variant);
  --m3e-list-item-leading-color: var(--akari-energy-base);
}

.akari-search-dialog[data-surface='luminous'] .akari-search-result mark {
  border-radius: 4px;
  padding: 0 3px;
  background-color: color-mix(in oklab, var(--akari-energy-shift) 18%, transparent);
  color: var(--md-sys-color-on-surface);
}

.akari-search-dialog[data-surface='luminous'] .akari-search-dialog__hints kbd,
.akari-search-dialog[data-surface='luminous'] .akari-search-state__hint kbd {
  border-color: transparent;
  background-color: color-mix(in oklab, var(--akari-energy-base) 10%, transparent);
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 50%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dialog[data-surface='luminous']
  :is(.akari-search-dialog__hints kbd, .akari-search-state__hint kbd) {
  background-color: color-mix(in oklab, var(--akari-energy-base) 16%, transparent);
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent);
}

.akari-search-dialog[data-surface='luminous'] .akari-search-dialog__footer {
  border-block-start-color: color-mix(in oklab, var(--akari-energy-base) 14%, transparent);
}

.akari-search-dialog[data-surface='luminous'][data-layout='fullscreen']
  .akari-search-dialog__header {
  border-block-end-color: color-mix(in oklab, var(--akari-energy-base) 14%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .akari-search-result,
  .akari-search-dialog__results,
  .akari-search-stage-enter-active,
  .akari-search-stage-leave-active {
    transition: none;
  }

  .akari-search-dialog__clear {
    animation: none;
  }

  .akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
    .akari-search-dialog__aura,
  .akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-stage,
  .akari-search-dialog[data-surface='luminous']:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-dot-stage {
    transition: none;
  }

  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-glow,
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-glow,
  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser,
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser {
    animation: none;
  }

  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-glow--near,
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-glow--near {
    transform: none;
    opacity: 0.82;
  }

  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-glow--far,
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-glow--far,
  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser--a,
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser--a {
    transform: scale(0.96);
    opacity: 0.72;
  }

  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser--b,
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser--b {
    transform: scale(1.02);
    opacity: 0.54;
  }

  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser-peak--a,
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser-peak--a {
    transform: scale(0.96);
    opacity: 0.58;
  }

  .akari-search-dialog[data-surface='luminous'][data-searching]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser-peak--b,
  .akari-search-dialog[data-surface='luminous'][data-flow-running]:not([data-layout='fullscreen'])
    .akari-search-dialog__aura-laser-peak--b {
    transform: scale(1.02);
    opacity: 0.42;
  }

  .akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous']
    .akari-search-dialog__bar {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-search-dialog[data-surface='luminous'] .akari-search-dialog__aura,
  .akari-search-dialog[data-surface='luminous'] .akari-search-dialog__panel::after {
    display: none;
  }

  .akari-search-dialog[data-surface='luminous'] .akari-search-dialog__panel,
  .akari-search-dialog:not([data-layout='fullscreen'])[data-surface='luminous']
    .akari-search-dialog__bar {
    border: 1px solid ButtonBorder;
    background-image: none;
    background-color: Canvas;
    color: CanvasText;
    box-shadow: none;
  }
}
</style>
