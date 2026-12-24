<script lang="ts">
export type ReviewToolType = 'floating' | 'compact' | 'luminous'

export interface ReviewToolProps {
  type?: ReviewToolType
  quickPhrases?: string[]
  contentSelector?: string
  highlightName?: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useComponentI18n, useUiContext, useUiVariant } from '../core'
import { getPhrasePunctuation, REVIEW_LOCALES } from './i18n'
import { useReview, type ReviewAnnotation } from './useReview'

const DEFAULT_HIGHLIGHT_NAME = 'akari-ui-review'

const props = defineProps<ReviewToolProps>()

const resolvedVariant = useUiVariant(
  'ReviewTool',
  props as Record<string, unknown> & { type?: ReviewToolType },
  { type: 'floating' },
  { type: ['floating', 'compact', 'luminous'] },
)

const uiContext = useUiContext()
const { locale, t } = useComponentI18n('review', REVIEW_LOCALES)
const review = useReview()

const activeSelector = computed(
  () =>
    props.contentSelector?.trim() ||
    review.contentSelector.value ||
    uiContext.value.contentSelector ||
    'main',
)
const activeQuickPhrases = computed<string[]>(() =>
  props.quickPhrases !== undefined ? props.quickPhrases : review.quickPhrases.value,
)
const HIGHLIGHT_NAME_PATTERN = /^[a-zA-Z0-9_-]+$/

const activeHighlightName = computed(() => {
  const candidate = props.highlightName?.trim()
  if (candidate && HIGHLIGHT_NAME_PATTERN.test(candidate)) {
    return candidate
  }
  return DEFAULT_HIGHLIGHT_NAME
})
const isCompact = computed(() => resolvedVariant.value.type === 'compact')

const editorOpen = ref(false)
const quote = ref('')
const comment = ref('')
const editorStyle = ref<Record<string, string>>({})
const editor = ref<HTMLElement | null>(null)
const textarea = ref<HTMLTextAreaElement | null>(null)
const viewerOpen = ref(false)
const activeAnnotation = ref<ReviewAnnotation | null>(null)
const viewerStyle = ref<Record<string, string>>({})
const viewer = ref<HTMLElement | null>(null)
let anchorRange: Range | null = null
let activeRange: Range | null = null
let annotationRanges: { item: ReviewAnnotation; range: Range }[] = []
let viewportFrame = 0
let customHighlightStyleEl: HTMLStyleElement | null = null

function removeCustomHighlightStyle(): void {
  if (customHighlightStyleEl) {
    customHighlightStyleEl.remove()
    customHighlightStyleEl = null
  }
}

function syncCustomHighlightStyle(name: string): void {
  if (typeof document === 'undefined') return
  if (name === DEFAULT_HIGHLIGHT_NAME || !HIGHLIGHT_NAME_PATTERN.test(name)) {
    removeCustomHighlightStyle()
    return
  }
  if (!customHighlightStyleEl) {
    customHighlightStyleEl = document.createElement('style')
    customHighlightStyleEl.setAttribute('data-akari-review-highlight', name)
    document.head.appendChild(customHighlightStyleEl)
  } else {
    customHighlightStyleEl.setAttribute('data-akari-review-highlight', name)
  }
  customHighlightStyleEl.textContent = `::highlight(${name}) {
  background: color-mix(in srgb, var(--md-sys-color-primary, #6750a4) 26%, transparent);
  text-decoration: underline;
  text-decoration-color: var(--md-sys-color-primary, #6750a4);
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
  -webkit-text-decoration-skip-ink: none;
  text-decoration-skip-ink: none;
}`
}

function clearHighlight(name = activeHighlightName.value): void {
  if (typeof window === 'undefined') return
  const api = (
    window as unknown as {
      CSS?: { highlights?: Map<string, unknown> }
    }
  ).CSS
  api?.highlights?.delete(name)
}

function findContentRoot(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  try {
    return document.querySelector<HTMLElement>(activeSelector.value)
  } catch {
    return null
  }
}

function closeEditor(): void {
  editorOpen.value = false
  anchorRange = null
  quote.value = ''
  comment.value = ''
  editorStyle.value = {}
}

function closeViewer(): void {
  viewerOpen.value = false
  activeAnnotation.value = null
  activeRange = null
  viewerStyle.value = {}
}

function rectOf(range: Range | null): DOMRect | null {
  if (!range || typeof window === 'undefined') return null
  const rect = range.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  if (rect.bottom < 0 || rect.top > window.innerHeight) return null
  return rect
}

function floatingStyle(
  rect: DOMRect,
  width: number,
  idealHeight: number,
): Record<string, string> {
  if (isCompact.value) return {}
  const margin = 12
  const gap = 10
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  const safeWidth = Math.min(width, viewportWidth - margin * 2)
  const left = Math.round(
    Math.min(
      Math.max(margin, rect.left + rect.width / 2 - safeWidth / 2),
      viewportWidth - safeWidth - margin,
    ),
  )
  const below = rect.bottom + gap
  const above = rect.top - gap
  const spaceBelow = Math.max(0, viewportHeight - below - margin)
  const spaceAbove = Math.max(0, above - margin)
  const safeHeight = Math.min(idealHeight, viewportHeight - margin * 2)
  const openBelow = spaceBelow >= Math.min(safeHeight, 220) || spaceBelow >= spaceAbove
  let top = openBelow ? below : above - safeHeight
  if (top < margin) top = margin
  if (top + safeHeight > viewportHeight - margin) {
    top = Math.max(margin, viewportHeight - margin - safeHeight)
  }
  return {
    left: `${left}px`,
    top: `${Math.round(top)}px`,
    width: `${safeWidth}px`,
  }
}

function positionEditor(): void {
  if (!editorOpen.value) return
  if (isCompact.value) {
    editorStyle.value = {}
    return
  }
  const rect = rectOf(anchorRange)
  if (!rect) {
    closeEditor()
    return
  }
  const measured = editor.value?.offsetHeight || 320
  editorStyle.value = floatingStyle(
    rect,
    Math.min(360, window.innerWidth - 24),
    Math.min(Math.max(measured, 240), 440),
  )
}

function positionViewer(): void {
  if (!viewerOpen.value) return
  if (isCompact.value) {
    viewerStyle.value = {}
    return
  }
  const rect = rectOf(activeRange)
  if (!rect) {
    closeViewer()
    return
  }
  const measured = viewer.value?.offsetHeight || 220
  viewerStyle.value = floatingStyle(rect, Math.min(340, window.innerWidth - 24), measured)
}

function onViewportChange(): void {
  if (isCompact.value || viewportFrame) return
  viewportFrame = window.requestAnimationFrame(() => {
    viewportFrame = 0
    positionEditor()
    positionViewer()
  })
}

function removeActiveAnnotation(): void {
  if (activeAnnotation.value) review.removeAnnotation(activeAnnotation.value.id)
  closeViewer()
  void nextTick(paintHighlights)
}

function captureSelection(event: MouseEvent): void {
  if (!review.enabled.value) return
  if (
    event.target instanceof Element &&
    event.target.closest('.akari-review__editor, .akari-review__compact-bar')
  ) {
    return
  }

  const root = findContentRoot()
  const selection = window.getSelection()
  if (!root || !selection || selection.isCollapsed || selection.rangeCount === 0) {
    return
  }

  const range = selection.getRangeAt(0)
  if (!root.contains(range.commonAncestorContainer)) return

  const text = selection.toString().replace(/\s+/g, ' ').trim()
  if (text.length < 2) return

  closeViewer()
  quote.value = text
  comment.value = ''
  editorOpen.value = true
  anchorRange = range.cloneRange()
  void nextTick(() => {
    positionEditor()
    textarea.value?.focus()
  })
}

type CaretDocument = Document & {
  caretRangeFromPoint?: (x: number, y: number) => Range | null
  caretPositionFromPoint?: (x: number, y: number) => {
    offsetNode: Node
    offset: number
  } | null
}

function annotationAt(x: number, y: number): { item: ReviewAnnotation; range: Range } | null {
  for (const match of annotationRanges) {
    for (const rect of Array.from(match.range.getClientRects())) {
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return match
      }
    }
  }

  const doc = document as CaretDocument
  let caret: Range | null = null
  if (doc.caretRangeFromPoint) {
    caret = doc.caretRangeFromPoint(x, y)
  } else if (doc.caretPositionFromPoint) {
    const point = doc.caretPositionFromPoint(x, y)
    if (point) {
      caret = document.createRange()
      caret.setStart(point.offsetNode, point.offset)
      caret.collapse(true)
    }
  }
  if (!caret) return null
  return (
    annotationRanges.find(({ range }) =>
      range.isPointInRange(caret.startContainer, caret.startOffset),
    ) ?? null
  )
}

function onContentClick(event: MouseEvent): void {
  const target = event.target instanceof Element ? event.target : null
  if (
    target?.closest('.akari-review__editor, .akari-review__viewer, .akari-review__compact-bar')
  ) {
    return
  }

  const root = findContentRoot()
  if (!root) return
  if (!target || !root.contains(target)) {
    closeViewer()
    return
  }
  if (editorOpen.value) return

  const selection = window.getSelection()
  if (selection && !selection.isCollapsed) return
  if (target.closest('a, button, summary, input, textarea, select, label')) {
    return
  }

  const found = annotationAt(event.clientX, event.clientY)
  if (!found) {
    closeViewer()
    return
  }

  closeEditor()
  activeAnnotation.value = found.item
  activeRange = found.range.cloneRange()
  viewerOpen.value = true
  void nextTick(positionViewer)
}

function insertPhrase(phrase: string): void {
  const field = textarea.value
  const start = field?.selectionStart ?? comment.value.length
  const end = field?.selectionEnd ?? start
  const before = comment.value.slice(0, start)
  const after = comment.value.slice(end)
  const { separator, terminator } = getPhrasePunctuation(locale.value)
  const needsSep = before.length > 0 && !/[。；;，,、،.\s]$/.test(before)
  const inserted = `${needsSep ? separator : ''}${phrase}${terminator}`
  comment.value = `${before}${inserted}${after}`
  const cursor = before.length + inserted.length
  void nextTick(() => {
    field?.focus()
    field?.setSelectionRange(cursor, cursor)
  })
}

function save(): void {
  review.addAnnotation(quote.value, comment.value)
  closeEditor()
  void nextTick(paintHighlights)
}

interface TextPoint {
  node: Text
  start: number
  end: number
}

const BLOCK_SELECTOR =
  'p, li, h1, h2, h3, h4, h5, h6, pre, blockquote, td, th, dt, dd, figcaption'

function collectText(root: HTMLElement): { points: TextPoint[]; text: string } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const points: TextPoint[] = []
  let text = ''
  let lastBlock: Element | null = null
  let node: Node | null = walker.nextNode()

  while (node) {
    if (node instanceof Text && node.data) {
      const parent = node.parentElement
      if (parent && !parent.closest('script, style, .akari-review')) {
        const block = parent.closest(BLOCK_SELECTOR) ?? parent
        const afterBreak =
          node.previousSibling instanceof HTMLElement && node.previousSibling.tagName === 'BR'
        if (block !== lastBlock || afterBreak) {
          if (text && !text.endsWith(' ')) {
            text += ' '
            points.push({ node, start: 0, end: 0 })
          }
          lastBlock = block
        }
        for (let i = 0; i < node.data.length; i += 1) {
          const char = node.data[i]
          if (char === undefined) continue
          if (/\s/.test(char)) {
            if (!text.endsWith(' ')) {
              text += ' '
              points.push({ node, start: i, end: i + 1 })
            }
          } else {
            text += char
            points.push({ node, start: i, end: i + 1 })
          }
        }
      }
    }
    node = walker.nextNode()
  }
  return { points, text }
}

function rangeFor(
  points: TextPoint[],
  text: string,
  needle: string,
  from: number,
): Range | null {
  const index = text.indexOf(needle, from)
  if (index < 0 || !needle.length) return null

  const start = points[index]
  const end = points[index + needle.length - 1]
  if (!start || !end) return null

  try {
    const range = document.createRange()
    range.setStart(start.node, start.start)
    range.setEnd(end.node, end.end)
    return range
  } catch {
    return null
  }
}

function paintHighlights(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const highlightName = activeHighlightName.value
  if (!review.enabled.value) {
    annotationRanges = []
    clearHighlight(highlightName)
    return
  }
  const api = (
    window as unknown as {
      CSS?: { highlights?: Map<string, unknown> }
    }
  ).CSS
  const HighlightCtor = (
    window as unknown as {
      Highlight?: new (...ranges: Range[]) => unknown
    }
  ).Highlight
  const root = findContentRoot()
  if (!root) {
    annotationRanges = []
    clearHighlight(highlightName)
    return
  }

  const { points, text } = collectText(root)
  const ranges: Range[] = []
  const matches: { item: ReviewAnnotation; range: Range }[] = []
  const seen = new Map<string, number>()

  for (const item of review.current.value) {
    const start = seen.get(item.quote) ?? 0
    const range = rangeFor(points, text, item.quote, start)
    if (range) {
      ranges.push(range)
      matches.push({ item, range })
      seen.set(item.quote, start + item.quote.length)
    }
  }
  annotationRanges = matches

  if (!api?.highlights || !HighlightCtor) return
  if (ranges.length) {
    api.highlights.set(highlightName, new HighlightCtor(...ranges))
  } else {
    api.highlights.delete(highlightName)
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  if (editorOpen.value) closeEditor()
  else if (viewerOpen.value) closeViewer()
}

watch(
  () => uiContext.value.pagePath,
  () => {
    closeEditor()
    closeViewer()
    void nextTick(paintHighlights)
  },
)

watch(
  () => activeSelector.value,
  () => {
    void nextTick(paintHighlights)
  },
)

watch(
  () => review.enabled.value,
  (isEnabled) => {
    if (!isEnabled) {
      closeEditor()
      closeViewer()
      annotationRanges = []
      clearHighlight()
    } else {
      void nextTick(paintHighlights)
    }
  },
)

watch(
  activeHighlightName,
  (next, prev) => {
    if (prev) clearHighlight(prev)
    syncCustomHighlightStyle(next)
    void nextTick(paintHighlights)
  },
)

watch(
  () => review.current.value.map((item) => item.id).join(','),
  () => {
    if (
      activeAnnotation.value &&
      !review.current.value.some((item) => item.id === activeAnnotation.value?.id)
    ) {
      closeViewer()
    }
    void nextTick(paintHighlights)
  },
)

onMounted(() => {
  syncCustomHighlightStyle(activeHighlightName.value)
  window.addEventListener('mouseup', captureSelection)
  window.addEventListener('click', onContentClick)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', onViewportChange, true)
  window.addEventListener('resize', onViewportChange)
  void nextTick(paintHighlights)
})

onUnmounted(() => {
  if (viewportFrame) window.cancelAnimationFrame(viewportFrame)
  window.removeEventListener('mouseup', captureSelection)
  window.removeEventListener('click', onContentClick)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', onViewportChange, true)
  window.removeEventListener('resize', onViewportChange)
  annotationRanges = []
  clearHighlight()
  removeCustomHighlightStyle()
})
</script>

<template>
  <div
    class="akari-review"
    :data-type="resolvedVariant.type"
    :data-akari-energy="resolvedVariant.type === 'luminous' ? '' : undefined"
  >
    <div
      v-if="isCompact"
      class="akari-review__compact-bar"
      role="region"
      :aria-label="t('title')"
    >
      <button
        type="button"
        class="akari-review__compact-toggle"
        :aria-pressed="review.enabled.value"
        @click="review.toggleEnabled"
      >
        {{ review.enabled.value ? t('compactActive') : t('compactToggle') }}
      </button>
      <span class="akari-review__compact-count">
        {{ t('compactCount', { count: review.current.value.length }) }}
      </span>
      <button
        type="button"
        class="akari-review__compact-export"
        :disabled="!review.total.value"
        @click="review.copyExport"
      >
        {{ t('compactExport') }}
      </button>
    </div>

    <Transition name="akari-review-pop">
      <form
        v-if="editorOpen"
        ref="editor"
        class="akari-review__editor"
        :class="{ 'akari-review__editor--compact': isCompact }"
        :style="editorStyle"
        :aria-label="t('editorLabel')"
        @submit.prevent="save"
        @click.stop
      >
        <p class="akari-review__quote">{{ quote }}</p>
        <div
          v-if="activeQuickPhrases.length"
          class="akari-review__phrases"
          :aria-label="t('quickPhrasesLabel')"
        >
          <span class="akari-review__phrases-label">{{ t('quickPhrasesLabel') }}</span>
          <button
            v-for="phrase in activeQuickPhrases"
            :key="phrase"
            type="button"
            @click="insertPhrase(phrase)"
          >
            {{ phrase }}
          </button>
        </div>
        <textarea
          ref="textarea"
          v-model="comment"
          rows="4"
          :placeholder="t('commentPlaceholder')"
        ></textarea>
        <div class="akari-review__editor-actions">
          <button type="button" @click="closeEditor">{{ t('cancel') }}</button>
          <button type="submit" class="akari-review__primary">{{ t('save') }}</button>
        </div>
      </form>
    </Transition>

    <Transition name="akari-review-pop">
      <div
        v-if="viewerOpen && activeAnnotation"
        ref="viewer"
        class="akari-review__viewer"
        :class="{ 'akari-review__viewer--compact': isCompact }"
        :style="viewerStyle"
        role="dialog"
        :aria-label="t('viewerLabel')"
        @click.stop
      >
        <p class="akari-review__quote">{{ activeAnnotation.quote }}</p>
        <p v-if="activeAnnotation.comment" class="akari-review__comment">
          {{ activeAnnotation.comment }}
        </p>
        <div class="akari-review__editor-actions">
          <button type="button" @click="removeActiveAnnotation">
            {{ t('removeAnnotation') }}
          </button>
          <button type="button" @click="closeViewer">{{ t('close') }}</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.akari-review {
  --_surface: var(--md-sys-color-surface, #fefefe);
  --_surface-high: var(--md-sys-color-surface-container-high, #f3f1f5);
  --_surface-low: var(--md-sys-color-surface-container-low, #f8f6fa);
  --_on-surface: var(--md-sys-color-on-surface, #1d1b20);
  --_on-surface-variant: var(--md-sys-color-on-surface-variant, #49454f);
  --_outline: var(--md-sys-color-outline, #79747e);
  --_outline-variant: var(--md-sys-color-outline-variant, #cac4d0);
  --_primary: var(--md-sys-color-primary, #6750a4);
  --_on-primary: var(--md-sys-color-on-primary, #ffffff);
  --_secondary-container: var(--md-sys-color-secondary-container, #e8def8);
  --_on-secondary-container: var(--md-sys-color-on-secondary-container, #1d192b);
  --_radius: var(--akari-ui-radius, 16px);
  --_z-overlay: var(--akari-ui-z-overlay, 90);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-review {
  --_surface: var(--md-sys-color-surface, #141218);
  --_surface-high: var(--md-sys-color-surface-container-high, #2b2930);
  --_surface-low: var(--md-sys-color-surface-container-low, #1d1b20);
  --_on-surface: var(--md-sys-color-on-surface, #e6e0e9);
  --_on-surface-variant: var(--md-sys-color-on-surface-variant, #cac4d0);
  --_outline: var(--md-sys-color-outline, #938f99);
  --_outline-variant: var(--md-sys-color-outline-variant, #49454f);
  --_primary: var(--md-sys-color-primary, #d0bcff);
  --_on-primary: var(--md-sys-color-on-primary, #381e72);
  --_secondary-container: var(--md-sys-color-secondary-container, #4a4458);
  --_on-secondary-container: var(--md-sys-color-on-secondary-container, #e8def8);
}

.akari-review__compact-bar {
  position: fixed;
  inset-block-end: 16px;
  inset-inline-end: 16px;
  z-index: var(--_z-overlay);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid var(--_outline-variant);
  border-radius: 999px;
  background: var(--_surface-high);
  color: var(--_on-surface);
  font-size: 0.75rem;
}

.akari-review__compact-toggle,
.akari-review__compact-export {
  min-height: 28px;
  padding: 0 10px;
  border: 1px solid var(--_outline);
  border-radius: 999px;
  background: transparent;
  color: var(--_on-surface);
  font: inherit;
  cursor: pointer;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9));
}

.akari-review__compact-toggle:active:not(:disabled),
.akari-review__compact-export:active:not(:disabled) {
  transform: scale(0.96);
}

.akari-review__compact-toggle[aria-pressed='true'] {
  border-color: var(--_primary);
  background: var(--_primary);
  color: var(--_on-primary);
}

.akari-review__compact-export:disabled {
  opacity: 0.45;
  cursor: default;
}

.akari-review__compact-count {
  color: var(--_on-surface-variant);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.akari-review__editor,
.akari-review__viewer {
  position: fixed;
  z-index: var(--_z-overlay);
  box-sizing: border-box;
  padding: 12px;
  border: 1px solid var(--_outline);
  border-radius: var(--_radius);
  background: var(--_surface-high);
  color: var(--_on-surface);
  overflow: visible;
}

.akari-review__viewer {
  z-index: calc(var(--_z-overlay) + 1);
}

.akari-review[data-type='luminous'] {
  --akari-energy-source: var(--_primary);
}

.akari-review[data-type='luminous'] .akari-review__editor,
.akari-review[data-type='luminous'] .akari-review__viewer {
  border: none;
  background: linear-gradient(
    145deg var(--akari-in-oklab),
    var(--_surface-high),
    color-mix(in oklab, var(--akari-energy-base) 6%, var(--_surface-low))
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, transparent),
    0 10px 26px -10px color-mix(in oklab, var(--akari-energy-shift) 14%, color-mix(in oklab, #000 14%, transparent));
  transition:
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 320ms cubic-bezier(0.38, 1.21, 0.22, 1));
}

.akari-review[data-type='luminous'] .akari-review__editor:is(:hover, :focus-within),
.akari-review[data-type='luminous'] .akari-review__viewer:is(:hover, :focus-within) {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 82%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent),
    0 14px 32px -10px color-mix(in oklab, var(--akari-energy-shift) 20%, color-mix(in oklab, #000 16%, transparent));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-review[data-type='luminous']
  .akari-review__editor,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-review[data-type='luminous']
  .akari-review__viewer {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 48%, transparent),
    0 12px 30px -10px color-mix(in oklab, #000000 50%, var(--akari-energy-shift) 14%);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-review[data-type='luminous']
  .akari-review__editor:is(:hover, :focus-within),
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-review[data-type='luminous']
  .akari-review__viewer:is(:hover, :focus-within) {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 26%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 52%, transparent),
    0 16px 36px -10px color-mix(in oklab, #000000 54%, var(--akari-energy-shift) 22%);
}

.akari-review__editor--compact,
.akari-review__viewer--compact {
  inset-block-end: 64px;
  inset-inline-end: 16px;
  inline-size: min(320px, calc(100vw - 32px));
}

.akari-review__comment {
  margin: 0;
  color: var(--_on-surface);
  font-size: 0.875rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.akari-review__quote {
  margin: 0 0 8px;
  color: var(--_on-surface-variant);
  font-size: 0.8125rem;
  line-height: 1.5;
}

.akari-review__phrases {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-block-end: 8px;
}

.akari-review__phrases-label {
  margin-inline-end: 2px;
  color: var(--_on-surface-variant);
  font-size: 0.75rem;
}

.akari-review-pop-enter-active {
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9));
}

.akari-review-pop-leave-active {
  transition:
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    transform var(--md-sys-motion-duration-short-3, 150ms)
      var(--md-sys-motion-easing-emphasized-accelerate, cubic-bezier(0.3, 0, 0.8, 0.15));
}

.akari-review-pop-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.96);
}

.akari-review-pop-leave-to {
  opacity: 0;
  transform: translateY(4px) scale(0.97);
}

.akari-review__phrases button {
  min-height: 28px;
  padding: 0 9px;
  border: 1px solid var(--_outline-variant);
  border-radius: 999px;
  background: var(--_surface-low);
  color: var(--_on-surface-variant);
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9));
}

.akari-review__phrases button:active:not(:disabled) {
  transform: scale(0.96);
}

.akari-review__phrases button:hover,
.akari-review__phrases button:focus-visible {
  border-color: var(--_primary);
  background: var(--_secondary-container);
  color: var(--_on-secondary-container);
}

.akari-review__editor textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 80px;
  padding: 8px;
  border: 1px solid var(--_outline);
  border-radius: 10px;
  background: var(--_surface);
  color: var(--_on-surface);
  font: inherit;
  font-size: 0.875rem;
  line-height: 1.5;
  resize: vertical;
  transition:
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-review__editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-block-start: 8px;
}

.akari-review__editor-actions button {
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid var(--_outline);
  border-radius: 999px;
  background: transparent;
  color: var(--_on-surface);
  font: inherit;
  font-size: 0.8125rem;
  cursor: pointer;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9));
}

.akari-review__editor-actions button:active:not(:disabled) {
  transform: scale(0.96);
}

.akari-review__primary {
  background: var(--_primary) !important;
  border-color: var(--_primary) !important;
  color: var(--_on-primary) !important;
}

@media (prefers-reduced-motion: reduce) {
  .akari-review-pop-enter-active,
  .akari-review-pop-leave-active,
  .akari-review__editor,
  .akari-review__viewer,
  .akari-review__compact-toggle,
  .akari-review__compact-export,
  .akari-review__phrases button,
  .akari-review__editor textarea,
  .akari-review__editor-actions button {
    transition: none;
  }

  .akari-review-pop-enter-from,
  .akari-review-pop-leave-to,
  .akari-review__compact-toggle:active:not(:disabled),
  .akari-review__compact-export:active:not(:disabled),
  .akari-review__phrases button:active:not(:disabled),
  .akari-review__editor-actions button:active:not(:disabled) {
    transform: none;
  }
}
</style>

<style>
::highlight(akari-ui-review) {
  background: color-mix(in srgb, var(--md-sys-color-primary, #6750a4) 26%, transparent);
  text-decoration: underline;
  text-decoration-color: var(--md-sys-color-primary, #6750a4);
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
  -webkit-text-decoration-skip-ink: none;
  text-decoration-skip-ink: none;
}
</style>
