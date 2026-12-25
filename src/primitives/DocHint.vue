<script lang="ts">
import type { App } from 'vue'

export type DocHintKind = 'detail' | 'tip' | 'rule' | 'limit'
export type DocHintPosition =
  | 'above'
  | 'below'
  | 'before'
  | 'after'
  | 'above-before'
  | 'above-after'
  | 'below-before'
  | 'below-after'
export type DocHintExpandDirection = 'auto' | 'start' | 'end'
export type DocHintType = 'pill' | 'badge' | 'icon' | 'underline' | 'luminous'

export type DocHintProps = {
  label?: string
  title?: string
  text?: string
  kind?: DocHintKind
  position?: DocHintPosition
  expandDirection?: DocHintExpandDirection
  type?: DocHintType
}

const DOC_HINT_TYPES = ['pill', 'badge', 'icon', 'underline', 'luminous'] as const

// Track the single currently open hint per Vue App instance across tooltips and sheets.
const appClosers = new WeakMap<App, () => void>()
let fallbackCloser: (() => void) | null = null
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/web/tooltip'
import '@m3e/icons/outlined/info'
import '@m3e/icons/outlined/lightbulb'
import '@m3e/icons/outlined/rule'
import '@m3e/icons/outlined/error'
import '@m3e/icons/outlined/keyboard_arrow_down'

import {
  computed,
  getCurrentInstance,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  watch,
} from 'vue'
import {
  parseInlineNodes,
  splitInlineParagraphs,
  useComponentI18n,
  useUiContext,
  useUiVariant,
} from '../core'
import { DOC_HINT_LOCALES, type DocHintMessages } from './i18n'

interface RichTooltipElement extends HTMLElement {
  isOpen?: boolean
  show?: () => Promise<void> | void
  hide?: (restoreFocus?: boolean) => void
}

const OPEN_DELAY_MS = 60
const HIDE_DELAY_MS = 200
const VIEWPORT_MARGIN_PX = 12
const TOOLTIP_VERTICAL_GAP_PX = 8
const MOBILE_MEDIA_QUERY = '(max-width: 640px)'
const SWIPE_DISMISS_PX = 50

const KIND_ICON: Record<DocHintKind, string> = {
  detail: 'info',
  tip: 'lightbulb',
  rule: 'rule',
  limit: 'error',
}

const KIND_LABEL_KEY: Record<DocHintKind, keyof DocHintMessages & string> = {
  detail: 'detail',
  tip: 'tip',
  rule: 'rule',
  limit: 'limit',
}

const props = withDefaults(defineProps<DocHintProps>(), {
  label: '',
  title: '',
  text: '',
  kind: 'detail',
  position: 'above',
  expandDirection: 'auto',
})

const instance = getCurrentInstance()
const appContextApp = instance?.appContext.app ?? null

const uiContext = useUiContext()
const variant = useUiVariant('DocHint', props, { type: 'pill' }, { type: DOC_HINT_TYPES })
const resolvedType = computed<DocHintType>(() => variant.value.type)
const { t } = useComponentI18n('docHint', DOC_HINT_LOCALES)

const uid = useId()
const triggerId = computed(() => `doc-hint-trigger-${uid}`)
const tooltipId = computed(() => `doc-hint-panel-${uid}`)
const sheetTitleId = computed(() => `doc-hint-sheet-title-${uid}`)

const normalizedKind = computed<DocHintKind>(() =>
  props.kind in KIND_ICON ? props.kind : 'detail',
)
const kindIcon = computed(() => KIND_ICON[normalizedKind.value])
const resolvedLabel = computed(
  () => props.label.trim() || t(KIND_LABEL_KEY[normalizedKind.value]),
)
const headingText = computed(() => props.title.trim() || resolvedLabel.value)
const triggerAriaLabel = computed(() =>
  t('openLabel', { label: headingText.value }),
)
const paragraphs = computed(() => {
  if (!props.text) {
    return []
  }
  return splitInlineParagraphs(props.text).map((line) =>
    parseInlineNodes(line, {
      resolveUrl: uiContext.value.resolveUrl,
      allowRelativeMdNormalize: true,
    }),
  )
})

const mounted = ref(false)
const isMobile = ref(false)
const rootEl = ref<HTMLElement | null>(null)
const autoAlignEnd = ref(false)
const alignEnd = computed(() => {
  if (props.expandDirection === 'start') return true
  if (props.expandDirection === 'end') return false
  return autoAlignEnd.value
})
const triggerEl = ref<HTMLButtonElement | null>(null)
const tooltipEl = ref<RichTooltipElement | null>(null)
const isOpen = ref(false)
const sheetOpen = ref(false)
const pinned = ref(false)
const openedByHover = ref(false)
const hoveringTrigger = ref(false)
const hoveringTooltip = ref(false)
const dragOffsetY = ref(0)
const draggingSheet = ref(false)

const sheetDragStyle = computed<Record<string, string> | undefined>(() => {
  if (dragOffsetY.value <= 0) {
    return undefined
  }
  return {
    transform: `translateY(${dragOffsetY.value}px)`,
    ...(draggingSheet.value ? { transition: 'none' } : {}),
  }
})

let openTimer: ReturnType<typeof setTimeout> | null = null
let hideTimer: ReturnType<typeof setTimeout> | null = null
let boundBase: Element | null = null
let positionObserver: MutationObserver | null = null
let observedBase: HTMLElement | null = null
let positionActive = false
let clampingPosition = false
let clampRafId: number | null = null
let documentListenersBound = false
let mediaQuery: MediaQueryList | null = null
let touchStartY: number | null = null
let disposed = false

function isMousePointer(event: Event): boolean {
  if ('pointerType' in event && typeof event.pointerType === 'string') {
    return !event.pointerType || event.pointerType === 'mouse'
  }
  return true
}

function clearOpenTimer(): void {
  if (openTimer !== null) {
    clearTimeout(openTimer)
    openTimer = null
  }
}

function clearHideTimer(): void {
  if (hideTimer !== null) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
}

function clearTimers(): void {
  clearOpenTimer()
  clearHideTimer()
}

function getActiveCloser(): (() => void) | null {
  return appContextApp ? (appClosers.get(appContextApp) ?? null) : fallbackCloser
}

function setActiveCloser(closer: (() => void) | null): void {
  if (appContextApp) {
    if (closer) {
      appClosers.set(appContextApp, closer)
    } else {
      appClosers.delete(appContextApp)
    }
  } else {
    fallbackCloser = closer
  }
}

function claimActiveCloser(): void {
  const current = getActiveCloser()
  if (current && current !== closeSelf) {
    current()
  }
  setActiveCloser(closeSelf)
}

function releaseActiveCloser(): void {
  if (getActiveCloser() === closeSelf) {
    setActiveCloser(null)
  }
}

function closeSelf(): void {
  closeHint(false)
}

function showTooltip(): void {
  if (isMobile.value) {
    return
  }
  const tooltip = tooltipEl.value
  if (!tooltip || typeof tooltip.show !== 'function') {
    return
  }
  claimActiveCloser()
  positionActive = true
  startPositionTracking()
  void Promise.resolve(tooltip.show()).then(() => {
    if (positionActive && !isMobile.value) {
      clampTooltipToViewport()
    }
  })
}

function hideTooltip(restoreFocus = false): void {
  const tooltip = tooltipEl.value
  if (tooltip && typeof tooltip.hide === 'function') {
    tooltip.hide(restoreFocus)
  }
  if (restoreFocus && triggerEl.value && document.activeElement !== triggerEl.value) {
    triggerEl.value.focus()
  }
}

function openSheet(): void {
  clearTimers()
  claimActiveCloser()
  dragOffsetY.value = 0
  draggingSheet.value = false
  sheetOpen.value = true
  isOpen.value = true
  pinned.value = true
  openedByHover.value = false
  bindDocumentListeners()
}

function closeHint(restoreFocus = false): void {
  clearTimers()
  pinned.value = false
  openedByHover.value = false
  hoveringTooltip.value = false
  dragOffsetY.value = 0
  draggingSheet.value = false
  releaseActiveCloser()
  if (sheetOpen.value) {
    sheetOpen.value = false
    isOpen.value = false
    unbindDocumentListeners()
    if (restoreFocus) {
      triggerEl.value?.focus()
    }
    return
  }
  hideTooltip(restoreFocus)
  isOpen.value = false
  positionActive = false
  unbindDocumentListeners()
  stopPositionTracking()
}

function scheduleHide(): void {
  clearHideTimer()
  hideTimer = setTimeout(() => {
    hideTimer = null
    if (pinned.value || hoveringTrigger.value || hoveringTooltip.value) {
      return
    }
    closeHint(false)
  }, HIDE_DELAY_MS)
}

function matchesBoundary(ancestor: Element): boolean {
  const baseSelector = 'p, li, td, th, blockquote, dd, dt, h1, h2, h3, h4, h5, h6'
  const extra = uiContext.value.contentSelector?.trim()
  const selector = extra ? `${extra}, ${baseSelector}` : baseSelector
  try {
    return ancestor.matches(selector)
  } catch {
    return ancestor.matches(baseSelector)
  }
}

function updateExpandDirection(): void {
  if (props.expandDirection !== 'auto') {
    return
  }
  if (typeof window === 'undefined' || isMobile.value || resolvedType.value !== 'pill') {
    autoAlignEnd.value = false
    return
  }
  if (isOpen.value) {
    return
  }
  const root = rootEl.value
  if (!root) {
    return
  }
  const rootRect = root.getBoundingClientRect()
  const expandInner = triggerEl.value?.querySelector<HTMLElement>('.doc-hint__expand-inner')
  const extraWidth = expandInner ? expandInner.scrollWidth : 0
  const estimatedExtra =
    extraWidth > 0 ? extraWidth : Math.max(48, resolvedLabel.value.length * 14 + 22)
  const expandedWidth = rootRect.width + estimatedExtra

  let boundLeft = VIEWPORT_MARGIN_PX
  let boundRight = window.innerWidth - VIEWPORT_MARGIN_PX
  let ancestor = root.parentElement
  while (ancestor && ancestor !== document.body && ancestor !== document.documentElement) {
    const overflowX = window.getComputedStyle(ancestor).overflowX
    if (
      overflowX === 'hidden' ||
      overflowX === 'clip' ||
      overflowX === 'auto' ||
      overflowX === 'scroll' ||
      matchesBoundary(ancestor)
    ) {
      const rect = ancestor.getBoundingClientRect()
      boundLeft = Math.max(boundLeft, rect.left + 4)
      boundRight = Math.min(boundRight, rect.right - 4)
    }
    ancestor = ancestor.parentElement
  }

  const isRtl = window.getComputedStyle(root).direction === 'rtl'
  const availableForward = isRtl ? rootRect.right - boundLeft : boundRight - rootRect.left
  const availableBackward = isRtl ? boundRight - rootRect.left : rootRect.right - boundLeft
  autoAlignEnd.value = availableForward < expandedWidth && availableBackward > availableForward
}

function onRootPointerEnterCapture(event: Event): void {
  const trigger = triggerEl.value
  if (!trigger || !(event.target instanceof Node) || !trigger.contains(event.target)) {
    return
  }
  // Intercept before m3e-rich-tooltip's HoverController so pinned text-only hints stay open.
  event.stopPropagation()
  if (isMobile.value || !isMousePointer(event)) {
    return
  }
  updateExpandDirection()
  hoveringTrigger.value = true
  clearHideTimer()
  if (isOpen.value || openTimer !== null) {
    return
  }
  openTimer = setTimeout(() => {
    openTimer = null
    if (!hoveringTrigger.value || isMobile.value) {
      return
    }
    openedByHover.value = true
    showTooltip()
  }, OPEN_DELAY_MS)
}

function onRootPointerLeaveCapture(event: Event): void {
  const trigger = triggerEl.value
  if (!trigger || !(event.target instanceof Node) || !trigger.contains(event.target)) {
    return
  }
  event.stopPropagation()
  if (isMobile.value || !isMousePointer(event)) {
    return
  }
  hoveringTrigger.value = false
  clearOpenTimer()
  if (pinned.value || hoveringTooltip.value) {
    return
  }
  scheduleHide()
}

function onRootFocusCapture(event: Event): void {
  const trigger = triggerEl.value
  if (!trigger || !(event.target instanceof Node) || !trigger.contains(event.target)) {
    return
  }
  event.stopPropagation()
  if (event.type === 'focusin') {
    updateExpandDirection()
  }
}

function onBasePointerEnter(event: Event): void {
  event.stopPropagation()
  if (!isMousePointer(event)) {
    return
  }
  hoveringTooltip.value = true
  clearHideTimer()
}

function onBasePointerLeave(event: Event): void {
  event.stopPropagation()
  if (!isMousePointer(event)) {
    return
  }
  hoveringTooltip.value = false
  if (pinned.value || hoveringTrigger.value) {
    return
  }
  scheduleHide()
}

function detachBaseHoverListeners(): void {
  if (!boundBase) {
    return
  }
  boundBase.removeEventListener('pointerenter', onBasePointerEnter, true)
  boundBase.removeEventListener('pointerleave', onBasePointerLeave, true)
  boundBase = null
}

function attachBaseHoverListeners(): void {
  const base = tooltipEl.value?.shadowRoot?.querySelector('.base') ?? null
  if (!base || base === boundBase) {
    return
  }
  detachBaseHoverListeners()
  base.addEventListener('pointerenter', onBasePointerEnter, true)
  base.addEventListener('pointerleave', onBasePointerLeave, true)
  boundBase = base
}

function clampTooltipToViewport(): void {
  if (clampingPosition || typeof window === 'undefined' || isMobile.value) {
    return
  }
  const base = tooltipEl.value?.shadowRoot?.querySelector<HTMLElement>('.base')
  if (!base) {
    return
  }
  const rect = base.getBoundingClientRect()
  const width = base.offsetWidth || rect.width
  const height = base.offsetHeight || rect.height
  if (!width || !height) {
    return
  }
  const currentLeftEdge = (rect.left + rect.right) / 2 - width / 2
  const currentTopEdge = (rect.top + rect.bottom) / 2 - height / 2
  const currentBottomEdge = currentTopEdge + height

  const anchorEl =
    resolvedType.value === 'underline' || resolvedType.value === 'badge'
      ? triggerEl.value
      : (rootEl.value ?? triggerEl.value)
  const triggerRect = anchorEl?.getBoundingClientRect()
  const isRtl = rootEl.value ? window.getComputedStyle(rootEl.value).direction === 'rtl' : false
  const viewportWidth = window.innerWidth
  const maxRight = viewportWidth - VIEWPORT_MARGIN_PX

  let desiredLeft = currentLeftEdge
  if (triggerRect && triggerRect.width) {
    if (props.position === 'above-after' || props.position === 'below-after') {
      desiredLeft = isRtl ? triggerRect.left : triggerRect.right - width
    } else if (props.position === 'above-before' || props.position === 'below-before') {
      desiredLeft = isRtl ? triggerRect.right - width : triggerRect.left
    }
  }
  if (viewportWidth - width < VIEWPORT_MARGIN_PX * 3) {
    desiredLeft = Math.round((viewportWidth - width) / 2)
  } else {
    desiredLeft = Math.min(Math.max(desiredLeft, VIEWPORT_MARGIN_PX), maxRight - width)
  }
  const shiftX = desiredLeft - currentLeftEdge

  let shiftY = 0
  if (triggerRect && triggerRect.height) {
    if (currentBottomEdge <= triggerRect.top + 2) {
      const desiredTop = Math.max(
        VIEWPORT_MARGIN_PX,
        triggerRect.top - TOOLTIP_VERTICAL_GAP_PX - height,
      )
      shiftY = desiredTop - currentTopEdge
    } else if (currentTopEdge >= triggerRect.bottom - 2) {
      const maxBottomTop = Math.max(
        VIEWPORT_MARGIN_PX,
        window.innerHeight - VIEWPORT_MARGIN_PX - height,
      )
      const desiredTop = Math.min(maxBottomTop, triggerRect.bottom + TOOLTIP_VERTICAL_GAP_PX)
      shiftY = desiredTop - currentTopEdge
    }
  }

  if (Math.abs(shiftX) < 0.5 && Math.abs(shiftY) < 0.5) {
    return
  }
  clampingPosition = true
  try {
    if (Math.abs(shiftX) >= 0.5) {
      const currentLeft = Number.parseFloat(base.style.left)
      if (Number.isFinite(currentLeft)) {
        base.style.left = `${currentLeft + shiftX}px`
      } else {
        const currentRight = Number.parseFloat(base.style.right)
        if (Number.isFinite(currentRight)) {
          base.style.right = `${currentRight - shiftX}px`
        }
      }
    }
    if (Math.abs(shiftY) >= 0.5) {
      const currentTop = Number.parseFloat(base.style.top)
      if (Number.isFinite(currentTop)) {
        base.style.top = `${currentTop + shiftY}px`
      }
    }
  } finally {
    clampingPosition = false
  }
}

function scheduleClamp(): void {
  if (typeof requestAnimationFrame === 'undefined') {
    clampTooltipToViewport()
    return
  }
  if (clampRafId !== null) {
    cancelAnimationFrame(clampRafId)
  }
  clampRafId = requestAnimationFrame(() => {
    clampRafId = null
    if (positionActive && !isMobile.value) {
      clampTooltipToViewport()
    }
  })
}

function stopPositionTracking(): void {
  if (clampRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(clampRafId)
    clampRafId = null
  }
  if (positionObserver) {
    positionObserver.disconnect()
    positionObserver = null
  }
  observedBase = null
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', scheduleClamp)
  }
}

function startPositionTracking(): void {
  if (isMobile.value) {
    stopPositionTracking()
    return
  }
  const base = tooltipEl.value?.shadowRoot?.querySelector<HTMLElement>('.base')
  if (!base) {
    return
  }
  if (positionObserver && observedBase === base) {
    clampTooltipToViewport()
    return
  }
  stopPositionTracking()
  clampTooltipToViewport()
  if (typeof MutationObserver !== 'undefined') {
    positionObserver = new MutationObserver(() => {
      if (positionActive && !clampingPosition) {
        clampTooltipToViewport()
      }
    })
    positionObserver.observe(base, { attributes: true, attributeFilter: ['style'] })
    observedBase = base
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', scheduleClamp, { passive: true })
  }
}

function onDocumentKeyDown(event: KeyboardEvent): void {
  if (!isOpen.value) {
    return
  }
  if (
    event.key === 'Escape' &&
    !event.shiftKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey
  ) {
    event.preventDefault()
    event.stopPropagation()
    closeHint(true)
  }
}

function onDocumentPointerDown(event: PointerEvent): void {
  if (!isOpen.value || isMobile.value) {
    return
  }
  const path = event.composedPath()
  if (
    (triggerEl.value && path.includes(triggerEl.value)) ||
    (tooltipEl.value && path.includes(tooltipEl.value)) ||
    (boundBase && path.includes(boundBase))
  ) {
    return
  }
  closeHint(false)
}

function bindDocumentListeners(): void {
  if (documentListenersBound || typeof document === 'undefined') {
    return
  }
  document.addEventListener('keydown', onDocumentKeyDown, true)
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  documentListenersBound = true
}

function unbindDocumentListeners(): void {
  if (!documentListenersBound || typeof document === 'undefined') {
    return
  }
  document.removeEventListener('keydown', onDocumentKeyDown, true)
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  documentListenersBound = false
}

function onRootClickCapture(event: MouseEvent): void {
  const trigger = triggerEl.value
  if (!trigger || !(event.target instanceof Node) || !trigger.contains(event.target)) {
    return
  }
  event.stopPropagation()
  clearTimers()
  if (isMobile.value) {
    if (sheetOpen.value) {
      closeHint(false)
    } else {
      openSheet()
    }
    return
  }
  if (!isOpen.value) {
    updateExpandDirection()
    pinned.value = true
    openedByHover.value = false
    showTooltip()
    return
  }
  if (openedByHover.value && !pinned.value) {
    pinned.value = true
    openedByHover.value = false
    return
  }
  closeHint(false)
}

function onBodyClick(event: MouseEvent): void {
  const target = event.target
  if (!(target instanceof Element)) {
    return
  }
  if (target.closest('a')) {
    closeHint(false)
  }
}

function onExpandTransitionEnd(): void {
  if (isOpen.value && !isMobile.value) {
    scheduleClamp()
  }
}

function onTooltipBeforeToggle(event: Event): void {
  const state = (event as ToggleEvent).newState
  if (state === 'open') {
    if (!isMobile.value) {
      positionActive = true
      startPositionTracking()
    }
  } else if (state === 'closed') {
    positionActive = false
  }
}

function onTooltipToggle(event: Event): void {
  const state = (event as ToggleEvent).newState
  if (state === 'open') {
    if (isMobile.value) {
      hideTooltip(false)
      return
    }
    isOpen.value = true
    positionActive = true
    claimActiveCloser()
    attachBaseHoverListeners()
    bindDocumentListeners()
    startPositionTracking()
  } else if (state === 'closed' && !sheetOpen.value) {
    isOpen.value = false
    positionActive = false
    pinned.value = false
    openedByHover.value = false
    hoveringTooltip.value = false
    releaseActiveCloser()
    clearTimers()
    unbindDocumentListeners()
    stopPositionTracking()
  }
}

function onSheetTouchStart(event: TouchEvent): void {
  const touch = event.touches[0]
  if (event.touches.length !== 1 || !touch) {
    return
  }
  touchStartY = touch.clientY
  draggingSheet.value = true
}

function onSheetTouchMove(event: TouchEvent): void {
  const touch = event.touches[0]
  if (touchStartY === null || event.touches.length !== 1 || !touch) {
    return
  }
  const delta = touch.clientY - touchStartY
  dragOffsetY.value = delta > 0 ? delta : 0
}

function onSheetTouchEnd(): void {
  if (touchStartY === null) {
    return
  }
  const shouldClose = dragOffsetY.value > SWIPE_DISMISS_PX
  touchStartY = null
  draggingSheet.value = false
  if (shouldClose) {
    closeHint(false)
  } else {
    dragOffsetY.value = 0
  }
}

function onMediaChange(event: MediaQueryListEvent | MediaQueryList): void {
  const nextMobile = event.matches
  if (nextMobile !== isMobile.value && isOpen.value) {
    closeHint(false)
  }
  isMobile.value = nextMobile
}

watch(isMobile, (mobile) => {
  if (mobile && isOpen.value && !sheetOpen.value) {
    closeHint(false)
  }
})

watch(resolvedType, () => {
  autoAlignEnd.value = false
  hoveringTrigger.value = false
  if (isOpen.value || sheetOpen.value) {
    closeHint(false)
  } else {
    clearTimers()
    pinned.value = false
    openedByHover.value = false
    hoveringTooltip.value = false
    dragOffsetY.value = 0
    draggingSheet.value = false
  }
})

onMounted(() => {
  mounted.value = true
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia(MOBILE_MEDIA_QUERY)
    isMobile.value = mediaQuery.matches
    mediaQuery.addEventListener('change', onMediaChange)
  }
  attachBaseHoverListeners()
  if (typeof customElements !== 'undefined' && typeof customElements.whenDefined === 'function') {
    void customElements.whenDefined('m3e-rich-tooltip').then(() => {
      if (!disposed) {
        attachBaseHoverListeners()
      }
    })
  }
})

onBeforeUnmount(() => {
  disposed = true
  positionActive = false
  clearTimers()
  releaseActiveCloser()
  unbindDocumentListeners()
  stopPositionTracking()
  detachBaseHoverListeners()
  mediaQuery?.removeEventListener('change', onMediaChange)
  mediaQuery = null
})
</script>

<template>
  <span
    ref="rootEl"
    class="doc-hint"
    :class="[
      `doc-hint--${normalizedKind}`,
      `doc-hint--type-${resolvedType}`,
      { 'doc-hint--open': isOpen, 'doc-hint--align-end': alignEnd },
    ]"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    @click.capture="onRootClickCapture"
    @pointerenter.capture="onRootPointerEnterCapture"
    @pointerleave.capture="onRootPointerLeaveCapture"
    @focusin.capture="onRootFocusCapture"
    @focusout.capture="onRootFocusCapture"
  >
    <button
      :id="triggerId"
      ref="triggerEl"
      type="button"
      class="doc-hint__trigger"
      :aria-expanded="isOpen ? 'true' : 'false'"
      aria-haspopup="dialog"
      :aria-controls="isMobile ? sheetTitleId : tooltipId"
      :aria-describedby="isMobile ? undefined : tooltipId"
      :aria-label="triggerAriaLabel"
    >
      <template v-if="resolvedType === 'underline'">
        <span class="doc-hint__underline-text">{{ resolvedLabel }}</span>
      </template>
      <template v-else-if="resolvedType === 'badge' || resolvedType === 'luminous'">
        <m3e-icon class="doc-hint__icon" :name="kindIcon" aria-hidden="true"></m3e-icon>
        <span class="doc-hint__label">{{ resolvedLabel }}</span>
        <m3e-icon class="doc-hint__cue" name="keyboard_arrow_down" aria-hidden="true"></m3e-icon>
      </template>
      <template v-else>
        <m3e-icon class="doc-hint__icon" :name="kindIcon" aria-hidden="true"></m3e-icon>
        <span
          v-if="resolvedType === 'pill'"
          class="doc-hint__expand"
          @transitionend="onExpandTransitionEnd"
        >
          <span class="doc-hint__expand-inner">
            <span class="doc-hint__label">{{ resolvedLabel }}</span>
            <m3e-icon class="doc-hint__cue" name="keyboard_arrow_down" aria-hidden="true"></m3e-icon>
          </span>
        </span>
      </template>
    </button>
    <m3e-rich-tooltip
      :id="tooltipId"
      ref="tooltipEl"
      class="doc-hint__tooltip"
      :class="`doc-hint--${normalizedKind}`"
      :for="triggerId"
      :position="props.position"
      touch-gestures="off"
      @beforetoggle="onTooltipBeforeToggle"
      @toggle="onTooltipToggle"
    >
      <span v-if="props.title" slot="subhead" class="doc-hint__title">
        <m3e-icon class="doc-hint__title-icon" :name="kindIcon" aria-hidden="true"></m3e-icon>
        <span class="doc-hint__title-text">{{ props.title }}</span>
      </span>
      <span class="doc-hint__body" @click="onBodyClick">
        <span
          v-for="(nodes, paraIndex) in paragraphs"
          :key="paraIndex"
          class="doc-hint__para"
        >
          <template v-for="(node, nodeIndex) in nodes" :key="nodeIndex">
            <a
              v-if="'link' in node"
              class="doc-hint__link"
              :href="node.link.href"
              :target="node.link.external ? '_blank' : undefined"
              :rel="node.link.external ? 'noreferrer noopener' : undefined"
            >
              <template v-for="(child, childIndex) in node.link.children" :key="childIndex">
                <code v-if="'code' in child" class="doc-hint__code">{{ child.code }}</code>
                <template v-else>{{ child.text }}</template>
              </template>
            </a>
            <code v-else-if="'code' in node" class="doc-hint__code">{{ node.code }}</code>
            <template v-else>{{ node.text }}</template>
          </template>
        </span>
        <span v-if="$slots.default" class="doc-hint__para doc-hint__slot">
          <slot />
        </span>
      </span>
    </m3e-rich-tooltip>
    <Teleport v-if="mounted && isMobile" to="body">
      <Transition name="doc-hint-sheet">
        <div
          v-if="sheetOpen"
          class="doc-hint-sheet__overlay"
          @click.self="closeHint(false)"
        >
          <div
            class="doc-hint-sheet"
            :class="`doc-hint--${normalizedKind}`"
            role="dialog"
            aria-modal="true"
            :aria-labelledby="sheetTitleId"
            :style="sheetDragStyle"
          >
            <button
              type="button"
              class="doc-hint-sheet__handle"
              :aria-label="headingText"
              @click="closeHint(false)"
              @touchstart.passive="onSheetTouchStart"
              @touchmove.passive="onSheetTouchMove"
              @touchend="onSheetTouchEnd"
              @touchcancel="onSheetTouchEnd"
            >
              <span class="doc-hint-sheet__pill" aria-hidden="true"></span>
            </button>
            <div class="doc-hint-sheet__header">
              <m3e-icon class="doc-hint-sheet__icon" :name="kindIcon" aria-hidden="true"></m3e-icon>
              <span :id="sheetTitleId" class="doc-hint-sheet__title">{{ headingText }}</span>
            </div>
            <div class="doc-hint-sheet__body" @click="onBodyClick">
              <p
                v-for="(nodes, paraIndex) in paragraphs"
                :key="paraIndex"
                class="doc-hint-sheet__para"
              >
                <template v-for="(node, nodeIndex) in nodes" :key="nodeIndex">
                  <a
                    v-if="'link' in node"
                    class="doc-hint__link"
                    :href="node.link.href"
                    :target="node.link.external ? '_blank' : undefined"
                    :rel="node.link.external ? 'noreferrer noopener' : undefined"
                  >
                    <template v-for="(child, childIndex) in node.link.children" :key="childIndex">
                      <code v-if="'code' in child" class="doc-hint__code">{{ child.code }}</code>
                      <template v-else>{{ child.text }}</template>
                    </template>
                  </a>
                  <code v-else-if="'code' in node" class="doc-hint__code">{{ node.code }}</code>
                  <template v-else>{{ node.text }}</template>
                </template>
              </p>
              <div v-if="$slots.default" class="doc-hint-sheet__para doc-hint__slot">
                <slot />
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </span>
</template>

<style scoped>
/* Inline progressive-disclosure hint badges & rich tooltips (M3E Expressive). */
.doc-hint {
  position: relative;
  display: inline-block;
  inline-size: 20px;
  block-size: 20px;
  margin-inline: 2px;
  vertical-align: middle;
  line-height: 1;
  --doc-hint-bg: var(--akari-ui-doc-hint-bg, var(--md-sys-color-primary-container, #eaddff));
  --doc-hint-fg: var(--akari-ui-doc-hint-fg, var(--md-sys-color-on-primary-container, #21005d));
  --doc-hint-accent: var(--akari-ui-doc-hint-accent, var(--md-sys-color-primary, #6750a4));
}

.doc-hint:hover,
.doc-hint:focus-within,
.doc-hint--open {
  z-index: var(--akari-ui-z-popover, 20);
}

.doc-hint--detail {
  --doc-hint-bg: var(--md-sys-color-primary-container, #eaddff);
  --doc-hint-fg: var(--md-sys-color-on-primary-container, #21005d);
  --doc-hint-accent: var(--md-sys-color-primary, #6750a4);
}

.doc-hint--tip {
  --doc-hint-bg: var(--md-sys-color-tertiary-container, #ffd8e4);
  --doc-hint-fg: var(--md-sys-color-on-tertiary-container, #31111d);
  --doc-hint-accent: var(--md-sys-color-tertiary, #7d5260);
}

.doc-hint--rule {
  --doc-hint-bg: var(--md-sys-color-secondary-container, #e8def8);
  --doc-hint-fg: var(--md-sys-color-on-secondary-container, #1d192b);
  --doc-hint-accent: var(--md-sys-color-secondary, #625b71);
}

.doc-hint--limit {
  --doc-hint-bg: color-mix(
    in srgb,
    var(--md-sys-color-error-container, #f9dedc) 28%,
    var(--md-sys-color-surface-container-lowest, #fff)
  );
  --doc-hint-fg: var(--md-sys-color-on-error-container, #410e0b);
  --doc-hint-accent: var(--md-sys-color-error, #b3261e);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint--limit {
  --doc-hint-bg: color-mix(
    in srgb,
    var(--md-sys-color-error-container, #8c1d18) 55%,
    var(--md-sys-color-surface-container-low, #1d1b20)
  );
  --doc-hint-fg: color-mix(in srgb, var(--md-sys-color-on-error-container, #f9dedc) 80%, #fff);
}

.doc-hint__trigger {
  position: absolute;
  inset-block-start: 0;
  inset-inline-start: 0;
  z-index: 1;
  display: inline-flex;
  gap: 0;
  align-items: center;
  justify-content: center;
  block-size: 20px;
  inline-size: 20px;
  box-sizing: border-box;
  margin: 0;
  padding: 3px;
  border: none;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background: var(--doc-hint-bg);
  color: var(--doc-hint-fg);
  box-shadow: none;
  filter: none;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: 0.01em;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    box-shadow var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    filter var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.doc-hint__trigger:active {
  transform: scale(0.95);
}

.doc-hint--align-end .doc-hint__trigger {
  inset-inline-start: auto;
  inset-inline-end: 0;
}

.doc-hint__trigger:hover,
.doc-hint--open .doc-hint__trigger {
  background-color: color-mix(in oklab, var(--doc-hint-fg) 8%, var(--doc-hint-bg));
  filter:
    drop-shadow(0 1px 4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 14%, transparent))
    drop-shadow(0 1px 2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint__trigger:hover,
:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint--open .doc-hint__trigger {
  background-color: color-mix(in oklab, var(--doc-hint-fg) 10%, var(--doc-hint-bg));
}

.doc-hint__trigger:focus-visible {
  outline: 3px solid var(--doc-hint-accent);
  outline-offset: 2px;
}

/* Variant: icon (compact circular trigger, no expanding label pill). */
.doc-hint--type-icon .doc-hint__trigger {
  inline-size: 20px;
  padding: 3px;
}

/* Variant: badge & luminous (in-flow pill with label visible by default). */
.doc-hint--type-badge,
.doc-hint--type-luminous {
  inline-size: auto;
  block-size: auto;
  vertical-align: middle;
}

.doc-hint--type-badge .doc-hint__trigger,
.doc-hint--type-luminous .doc-hint__trigger {
  position: relative;
  inset: auto;
  inline-size: auto;
  max-inline-size: min(100%, calc(100vw - 24px));
  block-size: 20px;
  gap: 3px;
  padding-block: 3px;
  padding-inline: 5px 4px;
}

.doc-hint--type-badge.doc-hint--align-end .doc-hint__trigger,
.doc-hint--type-luminous.doc-hint--align-end .doc-hint__trigger {
  flex-direction: row-reverse;
  padding-inline: 4px 5px;
}

.doc-hint--type-badge .doc-hint__label,
.doc-hint--type-luminous .doc-hint__label {
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  padding-inline: 0;
}

.doc-hint--type-badge .doc-hint__cue,
.doc-hint--type-luminous .doc-hint__cue {
  padding-inline: 0;
}

.doc-hint--type-luminous {
  --akari-energy-source: var(--doc-hint-accent);
}

.doc-hint--type-luminous .doc-hint__trigger {
  isolation: isolate;
  overflow: hidden;
  background-color: color-mix(in oklab, var(--akari-energy-base) 6%, var(--doc-hint-bg));
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 55%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 6%, transparent),
    0 1px 3px -1px color-mix(in oklab, var(--akari-energy-shift) 10%, transparent);
  filter: none;
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    box-shadow var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.doc-hint--type-luminous .doc-hint__trigger::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0.55;
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 13%, var(--doc-hint-bg)),
    color-mix(in oklab, var(--akari-energy-shift) 15%, var(--doc-hint-bg))
  );
  transition: opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

.doc-hint--type-luminous .doc-hint__trigger:is(:hover, :focus-visible, [aria-expanded='true']),
.doc-hint--type-luminous.doc-hint--open .doc-hint__trigger {
  background-color: color-mix(in oklab, var(--akari-energy-base) 10%, var(--doc-hint-bg));
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 68%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 10%, transparent),
    0 2px 7px -2px color-mix(in oklab, var(--akari-energy-shift) 16%, transparent);
  filter: none;
}

.doc-hint--type-luminous .doc-hint__trigger:is(:hover, :focus-visible, [aria-expanded='true'])::before,
.doc-hint--type-luminous.doc-hint--open .doc-hint__trigger::before {
  opacity: 1;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .doc-hint--type-luminous
  .doc-hint__trigger {
  background-color: color-mix(in oklab, var(--akari-energy-base) 9%, var(--doc-hint-bg));
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 38%, transparent),
    0 1px 4px -1px color-mix(in oklab, var(--akari-energy-shift) 12%, transparent);
  filter: none;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .doc-hint--type-luminous
  .doc-hint__trigger::before {
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 16%, var(--doc-hint-bg)),
    color-mix(in oklab, var(--akari-energy-shift) 19%, var(--doc-hint-bg))
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .doc-hint--type-luminous
  .doc-hint__trigger:is(:hover, :focus-visible, [aria-expanded='true']),
:is([scheme='dark'], [data-theme='dark'], .dark)
  .doc-hint--type-luminous.doc-hint--open
  .doc-hint__trigger {
  background-color: color-mix(in oklab, var(--akari-energy-base) 13%, var(--doc-hint-bg));
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 26%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 44%, transparent),
    0 2px 8px -2px color-mix(in oklab, var(--akari-energy-shift) 20%, transparent);
  filter: none;
}

/* Variant: underline (editorial inline dotted/dashed text trigger). */
.doc-hint--type-underline {
  display: inline;
  inline-size: auto;
  block-size: auto;
  margin-inline: 0;
  vertical-align: baseline;
  line-height: inherit;
}

.doc-hint--type-underline .doc-hint__trigger {
  position: static;
  display: inline;
  inline-size: auto;
  block-size: auto;
  min-inline-size: 0;
  max-inline-size: none;
  padding: 0 1px;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
  letter-spacing: inherit;
  white-space: normal;
  box-shadow: none;
  filter: none;
  text-decoration: underline dotted var(--doc-hint-accent);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 3px;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    text-decoration-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.doc-hint--type-underline .doc-hint__trigger:active {
  transform: none;
}

.doc-hint--type-underline .doc-hint__trigger:hover,
.doc-hint--type-underline.doc-hint--open .doc-hint__trigger {
  background-color: color-mix(in oklab, var(--doc-hint-accent) 12%, transparent);
  color: var(--doc-hint-accent);
  box-shadow: none;
  filter: none;
}

.doc-hint--type-underline .doc-hint__underline-text {
  font: inherit;
}

.doc-hint__icon {
  position: relative;
  z-index: 2;
  --m3e-icon-size: 14px;
  flex: none;
  color: var(--doc-hint-fg);
}

.doc-hint__expand {
  position: absolute;
  inset-block-start: 0;
  inset-inline-start: 0;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  block-size: 20px;
  inline-size: max-content;
  max-inline-size: calc(100vw - 24px);
  box-sizing: border-box;
  padding-block: 3px;
  padding-inline: 20px 4px;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background: var(--doc-hint-bg);
  color: var(--doc-hint-fg);
  contain: layout style;
  pointer-events: none;
  opacity: 0;
  clip-path: inset(0 calc(100% - 20px) 0 0 round 999px);
  transition:
    clip-path var(--md-sys-motion-duration-short-4, 200ms)
      var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1)),
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.doc-hint--align-end .doc-hint__expand {
  inset-inline-start: auto;
  inset-inline-end: 0;
  padding-inline: 4px 20px;
  clip-path: inset(0 0 0 calc(100% - 20px) round 999px);
}

:is([dir='rtl'], :dir(rtl)) .doc-hint__expand {
  clip-path: inset(0 0 0 calc(100% - 20px) round 999px);
}

:is([dir='rtl'], :dir(rtl)) .doc-hint--align-end .doc-hint__expand {
  clip-path: inset(0 calc(100% - 20px) 0 0 round 999px);
}

.doc-hint__expand-inner {
  display: inline-flex;
  gap: 2px;
  align-items: center;
  min-inline-size: 0;
  overflow: hidden;
  white-space: nowrap;
  transform: translateX(-4px);
  transition: transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.doc-hint--align-end .doc-hint__expand-inner {
  flex-direction: row-reverse;
}

.doc-hint--align-end .doc-hint__expand-inner,
:is([dir='rtl'], :dir(rtl)) .doc-hint__expand-inner {
  transform: translateX(4px);
}

:is([dir='rtl'], :dir(rtl)) .doc-hint--align-end .doc-hint__expand-inner {
  transform: translateX(-4px);
}

.doc-hint__label {
  padding-inline-start: 4px;
  line-height: 1.25;
}

.doc-hint--align-end .doc-hint__label {
  padding-inline-start: 0;
  padding-inline-end: 4px;
}

.doc-hint__cue {
  --m3e-icon-size: 13px;
  flex: none;
  box-sizing: content-box;
  padding-inline-end: 3px;
  opacity: 0.78;
  transition:
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.doc-hint--align-end .doc-hint__cue {
  padding-inline-start: 3px;
  padding-inline-end: 0;
}

.doc-hint__trigger:hover .doc-hint__expand,
.doc-hint__trigger:focus-visible .doc-hint__expand,
.doc-hint--open .doc-hint__trigger .doc-hint__expand {
  clip-path: inset(0 0 0 0 round 999px);
  opacity: 1;
  pointer-events: auto;
  background: color-mix(in srgb, var(--doc-hint-fg) 8%, var(--doc-hint-bg));
  transition:
    clip-path var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint__trigger:hover .doc-hint__expand,
:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint__trigger:focus-visible .doc-hint__expand,
:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint--open .doc-hint__trigger .doc-hint__expand {
  background: color-mix(in srgb, var(--doc-hint-fg) 10%, var(--doc-hint-bg));
}

.doc-hint__trigger:hover .doc-hint__expand-inner,
.doc-hint__trigger:focus-visible .doc-hint__expand-inner,
.doc-hint--open .doc-hint__trigger .doc-hint__expand-inner {
  transform: translateX(0);
}

.doc-hint--open .doc-hint__cue,
.doc-hint__trigger[aria-expanded='true'] .doc-hint__cue {
  opacity: 1;
  transform: rotate(180deg);
}

@media (max-width: 640px) {
  .doc-hint__expand {
    display: none;
  }
}

@media (pointer: coarse) {
  .doc-hint:not(.doc-hint--type-underline) .doc-hint__trigger::after {
    content: '';
    position: absolute;
    inset: -10px -8px;
  }
}

.doc-hint__tooltip {
  z-index: var(--akari-ui-z-popover, 20);
  white-space: normal;
  text-align: start;
  font-style: normal;
  letter-spacing: normal;
  text-transform: none;
  text-indent: 0;
  --m3e-rich-tooltip-max-width: min(360px, calc(100vw - 24px));
  --m3e-rich-tooltip-shape: var(--md-sys-shape-corner-large, 16px);
  --m3e-rich-tooltip-container-color: var(--md-sys-color-surface-container-highest, #ece6f0);
  --m3e-rich-tooltip-padding-top: 14px;
  --m3e-rich-tooltip-padding-bottom: 14px;
  --m3e-rich-tooltip-padding-inline: 16px;
  --m3e-rich-tooltip-subhead-color: var(--md-sys-color-on-surface, #1d1b20);
  --m3e-rich-tooltip-subhead-font-size: 14px;
  --m3e-rich-tooltip-subhead-font-weight: 600;
  --m3e-rich-tooltip-subhead-line-height: 20px;
  --m3e-rich-tooltip-subhead-bottom-space: 6px;
  --m3e-rich-tooltip-supporting-text-color: var(--md-sys-color-on-surface-variant, #49454f);
  --m3e-rich-tooltip-supporting-text-font-size: 13px;
  --m3e-rich-tooltip-supporting-text-font-weight: 400;
  --m3e-rich-tooltip-supporting-text-line-height: 21px;
  --md-sys-elevation-level3:
    0 3px 12px -2px color-mix(in srgb, var(--md-sys-color-shadow, #000) 14%, transparent),
    0 2px 6px 0 color-mix(in srgb, var(--md-sys-color-shadow, #000) 8%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint__tooltip {
  --md-sys-elevation-level3:
    0 4px 16px -2px color-mix(in srgb, var(--md-sys-color-shadow, #000) 40%, transparent),
    0 2px 8px 0 color-mix(in srgb, var(--md-sys-color-shadow, #000) 28%, transparent);
}

.doc-hint__title {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  color: var(--md-sys-color-on-surface, #1d1b20);
  white-space: normal;
}

.doc-hint__title-icon {
  --m3e-icon-size: 16px;
  flex: none;
  color: var(--doc-hint-accent);
}

.doc-hint__title-text {
  min-inline-size: 0;
}

.doc-hint__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  white-space: normal;
  text-align: start;
  overflow-wrap: anywhere;
}

.doc-hint__para {
  display: block;
}

.doc-hint__body :deep(code),
.doc-hint__code {
  padding: 1px 5px;
  border: none;
  border-radius: 5px;
  background: color-mix(in srgb, var(--md-sys-color-on-surface, #1d1b20) 9%, transparent);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 12px;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint__body :deep(code),
:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint__code {
  background: color-mix(in srgb, var(--md-sys-color-on-surface, #e6e0e9) 14%, transparent);
}

.doc-hint__body :deep(a),
.doc-hint__link {
  color: var(--md-sys-color-primary, #6750a4);
  text-decoration: underline;
  text-underline-offset: 2px;
  border-radius: 4px;
  transition: background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.doc-hint__link:hover,
.doc-hint__body :deep(a:hover) {
  background: color-mix(in srgb, var(--md-sys-color-primary, #6750a4) 10%, transparent);
}

.doc-hint__link code,
.doc-hint__body :deep(a code) {
  background: color-mix(in srgb, var(--md-sys-color-primary, #6750a4) 12%, transparent);
  color: var(--md-sys-color-primary, #6750a4);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint__link code,
:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint__body :deep(a code) {
  background: color-mix(in srgb, var(--md-sys-color-primary, #d0bcff) 18%, transparent);
}

/* Mobile M3E Expressive modal bottom sheet (<= 640px). */
.doc-hint-sheet__overlay {
  position: fixed;
  inset: 0;
  z-index: var(--akari-ui-z-sheet, 200);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: color-mix(in srgb, var(--md-sys-color-scrim, #000) 32%, transparent);
}

.doc-hint-sheet {
  --doc-hint-bg: var(--md-sys-color-primary-container, #eaddff);
  --doc-hint-fg: var(--md-sys-color-on-primary-container, #21005d);
  --doc-hint-accent: var(--md-sys-color-primary, #6750a4);
  inline-size: 100%;
  max-block-size: 70dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 10px 20px calc(24px + env(safe-area-inset-bottom, 0px));
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-large, 28px)
    var(--md-sys-shape-corner-extra-large, 28px) 0 0;
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
  color: var(--md-sys-color-on-surface, #1d1b20);
  box-shadow: 0 -4px 24px color-mix(in srgb, var(--md-sys-color-shadow, #000) 16%, transparent);
  transition: transform var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint-sheet {
  box-shadow: 0 -6px 28px color-mix(in srgb, var(--md-sys-color-shadow, #000) 42%, transparent);
}

.doc-hint-sheet.doc-hint--tip {
  --doc-hint-accent: var(--md-sys-color-tertiary, #7d5260);
}

.doc-hint-sheet.doc-hint--rule {
  --doc-hint-accent: var(--md-sys-color-secondary, #625b71);
}

.doc-hint-sheet.doc-hint--limit {
  --doc-hint-accent: var(--md-sys-color-error, #b3261e);
}

.doc-hint-sheet__handle {
  display: flex;
  align-items: center;
  justify-content: center;
  inline-size: 100%;
  padding: 2px 0 14px;
  border: none;
  background: transparent;
  cursor: pointer;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
}

.doc-hint-sheet__pill {
  display: block;
  inline-size: 36px;
  block-size: 4px;
  border-radius: 999px;
  background: color-mix(
    in srgb,
    var(--md-sys-color-on-surface-variant, #49454f) 40%,
    transparent
  );
}

.doc-hint-sheet__header {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-block-end: 10px;
}

.doc-hint-sheet__icon {
  --m3e-icon-size: 20px;
  flex: none;
  color: var(--doc-hint-accent);
}

.doc-hint-sheet__title {
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
}

.doc-hint-sheet__body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 15px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.doc-hint-sheet__para {
  margin: 0;
}

.doc-hint-sheet__body .doc-hint__code {
  font-size: 13px;
}

.doc-hint-sheet__body :deep(code) {
  padding: 1px 5px;
  border: none;
  border-radius: 5px;
  background: color-mix(in srgb, var(--md-sys-color-on-surface, #1d1b20) 9%, transparent);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 13px;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .doc-hint-sheet__body :deep(code) {
  background: color-mix(in srgb, var(--md-sys-color-on-surface, #e6e0e9) 14%, transparent);
}

.doc-hint-sheet__body :deep(a) {
  color: var(--md-sys-color-primary, #6750a4);
  text-decoration: underline;
  text-underline-offset: 2px;
  border-radius: 4px;
}

.doc-hint-sheet-enter-active {
  transition: opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

.doc-hint-sheet-leave-active {
  transition: opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.doc-hint-sheet-enter-active .doc-hint-sheet {
  transition: transform var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
}

.doc-hint-sheet-leave-active .doc-hint-sheet {
  transition: transform var(--md-sys-motion-duration-short-4, 200ms)
    var(--md-sys-motion-easing-emphasized-accelerate, cubic-bezier(0.3, 0, 0.8, 0.15));
}

.doc-hint-sheet-enter-from,
.doc-hint-sheet-leave-to {
  opacity: 0;
}

.doc-hint-sheet-enter-from .doc-hint-sheet,
.doc-hint-sheet-leave-to .doc-hint-sheet {
  transform: translateY(100%);
}

@media (prefers-reduced-motion: reduce) {
  .doc-hint__trigger,
  .doc-hint--type-luminous .doc-hint__trigger::before,
  .doc-hint__expand,
  .doc-hint__expand-inner,
  .doc-hint__cue,
  .doc-hint__link,
  .doc-hint__body :deep(a),
  .doc-hint-sheet,
  .doc-hint-sheet-enter-active,
  .doc-hint-sheet-leave-active,
  .doc-hint-sheet-enter-active .doc-hint-sheet,
  .doc-hint-sheet-leave-active .doc-hint-sheet {
    transition: none;
  }

  .doc-hint__expand-inner {
    transform: none;
  }
}
</style>
