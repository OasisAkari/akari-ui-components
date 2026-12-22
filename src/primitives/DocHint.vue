<script lang="ts">
export type DocHintKind = 'detail' | 'tip' | 'rule' | 'limit'
export type DocHintPosition = 'above' | 'below' | 'above-after' | 'below-after'
export type DocHintType = 'pill' | 'icon' | 'underline'

export type DocHintProps = {
  label?: string
  title?: string
  text?: string
  kind?: DocHintKind
  position?: DocHintPosition
  type?: DocHintType
}

// Track the single currently open hint across desktop tooltips and mobile bottom sheets.
let activeCloser: (() => void) | null = null
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/web/tooltip'
import '@m3e/icons/outlined/info'
import '@m3e/icons/outlined/lightbulb'
import '@m3e/icons/outlined/rule'
import '@m3e/icons/outlined/error'
import '@m3e/icons/outlined/keyboard_arrow_down'

import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import {
  isExternalUrl,
  isSafeUrl,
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

type TextSegment = { text: string } | { code: string }
type InlineNode =
  | TextSegment
  | { link: { href: string; external: boolean; children: TextSegment[] } }

const OPEN_DELAY_MS = 60
const HIDE_DELAY_MS = 200
const VIEWPORT_MARGIN_PX = 12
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

function parseInlineCode(text: string): TextSegment[] {
  if (!text) {
    return []
  }
  const segments: TextSegment[] = []
  let cursor = 0
  while (cursor < text.length) {
    const start = text.indexOf('`', cursor)
    if (start < 0) {
      segments.push({ text: text.slice(cursor) })
      break
    }
    const end = text.indexOf('`', start + 1)
    if (end < 0) {
      segments.push({ text: text.slice(cursor) })
      break
    }
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start) })
    }
    const code = text.slice(start + 1, end)
    if (code) {
      segments.push({ code })
    }
    cursor = end + 1
  }
  return segments
}

function findMarkdownLinkEnd(
  text: string,
  start: number,
): { label: string; href: string; end: number } | null {
  let bracketDepth = 0
  let closeBracket = -1
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '`') {
      const codeEnd = text.indexOf('`', i + 1)
      if (codeEnd >= 0) {
        i = codeEnd
        continue
      }
    } else if (ch === '[') {
      bracketDepth += 1
    } else if (ch === ']') {
      bracketDepth -= 1
      if (bracketDepth === 0) {
        closeBracket = i
        break
      }
    }
  }
  if (closeBracket < 0 || text[closeBracket + 1] !== '(') {
    return null
  }
  let parenDepth = 1
  let closeParen = -1
  for (let i = closeBracket + 2; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '(') {
      parenDepth += 1
    } else if (ch === ')') {
      parenDepth -= 1
      if (parenDepth === 0) {
        closeParen = i
        break
      }
    } else if (ch && /\s/.test(ch)) {
      return null
    }
  }
  if (closeParen < 0) {
    return null
  }
  const label = text.slice(start + 1, closeBracket)
  const href = text.slice(closeBracket + 2, closeParen).trim()
  if (!label || !href) {
    return null
  }
  return { label, href, end: closeParen + 1 }
}

function splitParagraphLines(text: string): string[] {
  const lines: string[] = []
  let current = ''
  let inCode = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '`') {
      if (!inCode) {
        if (text.indexOf('`', i + 1) >= 0) {
          inCode = true
        }
      } else {
        inCode = false
      }
      current += ch
      continue
    }
    if (!inCode) {
      if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') {
          i += 1
        }
        const trimmed = current.trim()
        if (trimmed) {
          lines.push(trimmed)
        }
        current = ''
        continue
      }
      if (ch === '\\' && text[i + 1] === 'n') {
        i += 1
        const trimmed = current.trim()
        if (trimmed) {
          lines.push(trimmed)
        }
        current = ''
        continue
      }
    }
    current += ch
  }
  const trailing = current.trim()
  if (trailing) {
    lines.push(trailing)
  }
  return lines
}

const props = withDefaults(defineProps<DocHintProps>(), {
  label: '',
  title: '',
  text: '',
  kind: 'detail',
  position: 'above',
})

const uiContext = useUiContext()
const variant = useUiVariant('DocHint', props, { type: 'pill' })
const resolvedType = computed<DocHintType>(() => variant.value.type)
const { t } = useComponentI18n('docHint', DOC_HINT_LOCALES)

function resolveHref(rawHref: string): { href: string; external: boolean } | null {
  const trimmed = rawHref.trim()
  if (!trimmed || !isSafeUrl(trimmed)) {
    return null
  }
  if (isExternalUrl(trimmed)) {
    return { href: trimmed, external: true }
  }
  if (trimmed.startsWith('#')) {
    return { href: trimmed, external: false }
  }
  const hashIndex = trimmed.indexOf('#')
  const withoutHash = hashIndex >= 0 ? trimmed.slice(0, hashIndex) : trimmed
  const hash = hashIndex >= 0 ? trimmed.slice(hashIndex) : ''
  const queryIndex = withoutHash.indexOf('?')
  let path = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash
  const query = queryIndex >= 0 ? withoutHash.slice(queryIndex) : ''
  if (/\/index\.md$/i.test(path)) {
    path = path.replace(/index\.md$/i, '')
  } else if (/^index\.md$/i.test(path)) {
    path = './'
  } else if (/\.md$/i.test(path)) {
    path = path.slice(0, -3)
  }
  const normalized = `${path}${query}${hash}`
  const resolved = normalized.startsWith('/')
    ? uiContext.value.resolveUrl(normalized)
    : normalized
  return { href: resolved, external: false }
}

function parseInlineNodes(line: string): InlineNode[] {
  const nodes: InlineNode[] = []
  let cursor = 0
  while (cursor < line.length) {
    const codeStart = line.indexOf('`', cursor)
    const linkStart = line.indexOf('[', cursor)
    const next =
      codeStart < 0
        ? linkStart
        : linkStart < 0
          ? codeStart
          : Math.min(codeStart, linkStart)
    if (next < 0) {
      nodes.push({ text: line.slice(cursor) })
      break
    }
    if (next > cursor) {
      nodes.push({ text: line.slice(cursor, next) })
    }
    if (next === linkStart) {
      const parsedLink = findMarkdownLinkEnd(line, next)
      if (parsedLink) {
        const resolved = resolveHref(parsedLink.href)
        if (resolved) {
          nodes.push({
            link: {
              href: resolved.href,
              external: resolved.external,
              children: parseInlineCode(parsedLink.label),
            },
          })
        } else {
          nodes.push(...parseInlineCode(parsedLink.label))
        }
        cursor = parsedLink.end
        continue
      }
      nodes.push({ text: '[' })
      cursor = next + 1
      continue
    }
    const codeEnd = line.indexOf('`', next + 1)
    if (codeEnd < 0) {
      nodes.push({ text: line.slice(next) })
      break
    }
    const code = line.slice(next + 1, codeEnd)
    if (code) {
      nodes.push({ code })
    }
    cursor = codeEnd + 1
  }
  return nodes.reduce<InlineNode[]>((merged, node) => {
    const prev = merged[merged.length - 1]
    if ('text' in node && prev && 'text' in prev) {
      prev.text += node.text
    } else {
      merged.push(node)
    }
    return merged
  }, [])
}

function parseParagraphs(text: string): InlineNode[][] {
  if (!text) {
    return []
  }
  return splitParagraphLines(text).map((line) => parseInlineNodes(line))
}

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
const paragraphs = computed(() => parseParagraphs(props.text))

const mounted = ref(false)
const isMobile = ref(false)
const rootEl = ref<HTMLElement | null>(null)
const alignEnd = ref(false)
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

function claimActiveCloser(): void {
  if (activeCloser && activeCloser !== closeSelf) {
    activeCloser()
  }
  activeCloser = closeSelf
}

function releaseActiveCloser(): void {
  if (activeCloser === closeSelf) {
    activeCloser = null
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
  void tooltip.show()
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
  const baseSelector = 'p, li, td, th, blockquote, dd, dt, h1, h2, h3, h4, h5, h6, .vp-doc'
  const extra = uiContext.value.contentSelector?.trim()
  const selector = extra ? `${extra}, ${baseSelector}` : baseSelector
  try {
    return ancestor.matches(selector)
  } catch {
    return ancestor.matches(baseSelector)
  }
}

function updateExpandDirection(): void {
  if (typeof window === 'undefined' || isMobile.value || resolvedType.value !== 'pill') {
    alignEnd.value = false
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
  alignEnd.value = availableForward < expandedWidth && availableBackward > availableForward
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
  if (!rect.width) {
    return
  }
  const viewportWidth = window.innerWidth
  const maxRight = viewportWidth - VIEWPORT_MARGIN_PX
  let shiftX = 0
  if (viewportWidth - rect.width < VIEWPORT_MARGIN_PX * 3) {
    shiftX = Math.round((viewportWidth - rect.width) / 2) - rect.left
  } else if (rect.left < VIEWPORT_MARGIN_PX) {
    shiftX = VIEWPORT_MARGIN_PX - rect.left
  } else if (rect.right > maxRight) {
    shiftX = maxRight - rect.right
  }
  if (Math.abs(shiftX) < 0.5) {
    return
  }
  clampingPosition = true
  try {
    const currentLeft = Number.parseFloat(base.style.left)
    if (Number.isFinite(currentLeft)) {
      base.style.left = `${currentLeft + shiftX}px`
    } else {
      const currentRight = Number.parseFloat(base.style.right)
      if (Number.isFinite(currentRight)) {
        base.style.right = `${currentRight - shiftX}px`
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
    if (isOpen.value && !isMobile.value) {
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
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', scheduleClamp)
  }
}

function startPositionTracking(): void {
  stopPositionTracking()
  if (isMobile.value) {
    return
  }
  const base = tooltipEl.value?.shadowRoot?.querySelector<HTMLElement>('.base')
  if (!base) {
    return
  }
  clampTooltipToViewport()
  scheduleClamp()
  if (typeof MutationObserver !== 'undefined') {
    positionObserver = new MutationObserver(() => {
      if (isOpen.value && !clampingPosition) {
        clampTooltipToViewport()
      }
    })
    positionObserver.observe(base, { attributes: true, attributeFilter: ['style'] })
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

function onTooltipToggle(event: Event): void {
  const state = (event as ToggleEvent).newState
  if (state === 'open') {
    if (isMobile.value) {
      hideTooltip(false)
      return
    }
    isOpen.value = true
    claimActiveCloser()
    attachBaseHoverListeners()
    bindDocumentListeners()
    startPositionTracking()
  } else if (state === 'closed' && !sheetOpen.value) {
    isOpen.value = false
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

<style>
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
  z-index: 20;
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

:is([scheme='dark'], [data-theme='dark']) .doc-hint--limit {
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
  inline-size: max-content;
  min-inline-size: 20px;
  max-inline-size: calc(100vw - 24px);
  box-sizing: border-box;
  margin: 0;
  padding: 3px;
  border: none;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background: var(--doc-hint-bg);
  color: var(--doc-hint-fg);
  box-shadow: none;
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
    background-color 180ms
      var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1)),
    box-shadow 180ms
      var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.doc-hint--align-end .doc-hint__trigger {
  inset-inline-start: auto;
  inset-inline-end: 0;
}

.doc-hint__trigger:hover,
.doc-hint--open .doc-hint__trigger {
  background: color-mix(in srgb, var(--doc-hint-fg) 8%, var(--doc-hint-bg));
  box-shadow:
    0 1px 4px color-mix(in srgb, var(--md-sys-color-shadow, #000) 14%, transparent),
    0 1px 2px color-mix(in srgb, var(--md-sys-color-shadow, #000) 8%, transparent);
}

:is([scheme='dark'], [data-theme='dark']) .doc-hint__trigger:hover,
:is([scheme='dark'], [data-theme='dark']) .doc-hint--open .doc-hint__trigger {
  background: color-mix(in srgb, var(--doc-hint-fg) 10%, var(--doc-hint-bg));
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
  text-decoration: underline dotted var(--doc-hint-accent);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 3px;
  transition:
    background-color 160ms
      var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1)),
    color 160ms
      var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1)),
    text-decoration-color 160ms
      var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.doc-hint--type-underline .doc-hint__trigger:hover,
.doc-hint--type-underline.doc-hint--open .doc-hint__trigger {
  background: color-mix(in srgb, var(--doc-hint-accent) 12%, transparent);
  color: var(--doc-hint-accent);
  box-shadow: none;
}

.doc-hint--type-underline .doc-hint__underline-text {
  font: inherit;
}

.doc-hint__icon {
  --m3e-icon-size: 14px;
  flex: none;
  color: var(--doc-hint-fg);
}

.doc-hint__expand {
  display: inline-grid;
  grid-template-columns: 0fr;
  opacity: 0;
  transition:
    grid-template-columns 200ms
      var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1)),
    opacity 160ms ease;
}

.doc-hint__expand-inner {
  display: inline-flex;
  gap: 2px;
  align-items: center;
  min-inline-size: 0;
  overflow: hidden;
  white-space: nowrap;
}

.doc-hint__label {
  padding-inline-start: 4px;
  line-height: 1.25;
}

.doc-hint__cue {
  --m3e-icon-size: 13px;
  flex: none;
  box-sizing: content-box;
  padding-inline-end: 3px;
  opacity: 0.78;
  transition: transform 180ms
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.doc-hint__trigger:hover .doc-hint__expand,
.doc-hint__trigger:focus-visible .doc-hint__expand,
.doc-hint--open .doc-hint__expand {
  grid-template-columns: 1fr;
  opacity: 1;
}

.doc-hint--open .doc-hint__cue {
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

:is([scheme='dark'], [data-theme='dark']) .doc-hint__tooltip {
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

.doc-hint__body code,
.doc-hint__code {
  padding: 1px 5px;
  border: none;
  border-radius: 5px;
  background: color-mix(in srgb, var(--md-sys-color-on-surface, #1d1b20) 9%, transparent);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 12px;
}

:is([scheme='dark'], [data-theme='dark']) .doc-hint__body code,
:is([scheme='dark'], [data-theme='dark']) .doc-hint__code {
  background: color-mix(in srgb, var(--md-sys-color-on-surface, #e6e0e9) 14%, transparent);
}

.doc-hint__body a,
.doc-hint__link {
  color: var(--md-sys-color-primary, #6750a4);
  text-decoration: underline;
  text-underline-offset: 2px;
  border-radius: 4px;
  transition: background-color 150ms
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.doc-hint__link:hover,
.doc-hint__body a:hover {
  background: color-mix(in srgb, var(--md-sys-color-primary, #6750a4) 10%, transparent);
}

.doc-hint__link code,
.doc-hint__body a code {
  background: color-mix(in srgb, var(--md-sys-color-primary, #6750a4) 12%, transparent);
  color: var(--md-sys-color-primary, #6750a4);
}

:is([scheme='dark'], [data-theme='dark']) .doc-hint__link code,
:is([scheme='dark'], [data-theme='dark']) .doc-hint__body a code {
  background: color-mix(in srgb, var(--md-sys-color-primary, #d0bcff) 18%, transparent);
}

/* Mobile M3E Expressive modal bottom sheet (<= 640px). */
.doc-hint-sheet__overlay {
  position: fixed;
  inset: 0;
  z-index: 200;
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
  transition: transform 240ms
    var(--md-sys-motion-easing-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1));
}

:is([scheme='dark'], [data-theme='dark']) .doc-hint-sheet {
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

.doc-hint-sheet-enter-active,
.doc-hint-sheet-leave-active {
  transition: opacity 220ms
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.doc-hint-sheet-enter-active .doc-hint-sheet,
.doc-hint-sheet-leave-active .doc-hint-sheet {
  transition: transform 260ms
    var(--md-sys-motion-easing-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1));
}

.doc-hint-sheet-leave-active .doc-hint-sheet {
  transition-duration: 200ms;
  transition-timing-function: var(
    --md-sys-motion-easing-emphasized-accelerate,
    cubic-bezier(0.3, 0, 0.8, 0.15)
  );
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
  .doc-hint__expand,
  .doc-hint__cue,
  .doc-hint__link,
  .doc-hint-sheet,
  .doc-hint-sheet-enter-active,
  .doc-hint-sheet-leave-active,
  .doc-hint-sheet-enter-active .doc-hint-sheet,
  .doc-hint-sheet-leave-active .doc-hint-sheet {
    transition: none;
  }
}
</style>
