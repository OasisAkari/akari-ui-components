<script lang="ts">
import type { AkariMotionScheme } from '../motion'
import type { TocItem } from './toc'

export type ReadingFabsType = 'tonal' | 'luminous'

export interface ReadingFabsProps {
  enabled?: boolean
  showToc?: boolean
  showBackToTop?: boolean
  maxDepth?: number
  overline?: string
  headings?: readonly TocItem[]
  contentSelector?: string
  refreshKey?: string | number
  motion?: AkariMotionScheme
  threshold?: number
  type?: ReadingFabsType
}
</script>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  useId,
  watch,
} from 'vue'
import '@m3e/web/icon'
import '@m3e/icons/outlined/format_list_bulleted'
import '@m3e/icons/outlined/keyboard_arrow_up'

import { useComponentI18n, useUiContext, useUiVariant } from '../core'
import { cubicBezier, prefersReducedMotion } from '../motion'
import { READING_LOCALES } from './i18n'
import { findActiveHeading, onScrollSettled, readTocHeadings } from './toc'

const READING_FABS_TYPES: readonly ReadingFabsType[] = ['tonal', 'luminous']

// The window size at which the table of contents leaves its column.
const COMPACT = '(max-width: 959.98px)'
// The scroll back to the top eases on the standard curve, longer for a
// longer way.
const ease = cubicBezier(0.2, 0, 0, 1)
const scrollDuration = (distance: number) =>
  Math.min(900, Math.max(400, 300 + distance * 0.12))
// The extended button: leading space, icon, gap and trailing space.
const EXTENDED_FRAME = 16 + 24 + 12 + 20

const props = withDefaults(defineProps<ReadingFabsProps>(), {
  enabled: true,
  showToc: true,
  showBackToTop: true,
  maxDepth: 3,
  overline: undefined,
  headings: undefined,
  contentSelector: undefined,
  refreshKey: undefined,
  motion: 'expressive',
  threshold: 0,
})

const uiContext = useUiContext()
const { t } = useComponentI18n('reading', READING_LOCALES)

const resolvedVariant = useUiVariant(
  'ReadingFabs',
  {
    get type() {
      return props.type
    },
  },
  { type: 'tonal' },
  { type: READING_FABS_TYPES },
)

const tocId = `akari-toc-sheet-${useId()}`
const topButton = ref<HTMLElement | null>(null)
const topLabel = ref<HTMLElement | null>(null)
const sheet = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)

const effectiveSelector = computed(
  () => props.contentSelector?.trim() || uiContext.value.contentSelector || 'main',
)
const effectiveRefreshKey = computed(() =>
  props.refreshKey !== undefined ? props.refreshKey : uiContext.value.pagePath,
)
const effectiveOverline = computed(() => props.overline || t('tocOverline'))

/* ------------------------------------------------------------------ */
/* Back to the top                                                     */
/* ------------------------------------------------------------------ */

const scrolled = ref(false)
const returning = ref(false)
const extendedWidth = ref(0)
let tween = 0
let scrollFrame = 0

const interrupts = ['wheel', 'touchstart', 'keydown'] as const

function stop(): void {
  if (tween) cancelAnimationFrame(tween)
  tween = 0
  returning.value = false
  for (const name of interrupts) window.removeEventListener(name, onInput)
}

function onInput(event: Event): void {
  if (event.target instanceof Node && topButton.value?.contains(event.target)) {
    return
  }
  stop()
}

function toTop(): void {
  if (returning.value) {
    stop()
    return
  }
  const from = window.scrollY
  if (from <= 0) return
  if (prefersReducedMotion()) {
    window.scrollTo({ top: 0, behavior: 'instant' })
    return
  }

  returning.value = true
  const start = performance.now()
  const duration = scrollDuration(from)
  const step = (now: number) => {
    const progress = Math.min(1, (now - start) / duration)
    window.scrollTo({ top: from * (1 - ease(progress)), behavior: 'instant' })
    if (progress < 1) tween = requestAnimationFrame(step)
    else stop()
  }
  tween = requestAnimationFrame(step)
  for (const name of interrupts) {
    window.addEventListener(name, onInput, { passive: true })
  }
}

function measureLabel(): void {
  const label = topLabel.value
  if (label) extendedWidth.value = EXTENDED_FRAME + Math.ceil(label.scrollWidth)
}

/* ------------------------------------------------------------------ */
/* Table of contents on compact windows                                */
/* ------------------------------------------------------------------ */

const compact = ref(false)
const headings = ref<TocItem[]>([])
const activeIndex = ref(0)
const tocOpen = ref(false)
const tocSettled = ref(false)
const listHeight = ref(0)
let settleTimer: ReturnType<typeof setTimeout> | undefined
const indicator = ref({ top: 0, height: 0 })
const indicatorAnimated = ref(false)
let holding = false
let cancelHold: (() => void) | undefined
let headingElements: HTMLElement[] = []
let media: MediaQueryList | undefined

const tocAvailable = computed(
  () =>
    props.enabled &&
    props.showToc &&
    compact.value &&
    headings.value.length > 0,
)

const minLevel = computed(() =>
  headings.value.length
    ? Math.min(...headings.value.map((heading) => heading.level))
    : 2,
)

function findContentRoot(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  try {
    return document.querySelector<HTMLElement>(effectiveSelector.value)
  } catch {
    return null
  }
}

function readHeadings(): void {
  if (props.headings !== undefined) {
    headings.value = [...props.headings]
    headingElements =
      typeof document !== 'undefined'
        ? props.headings
            .map((item) => document.getElementById(item.id))
            .filter((el): el is HTMLElement => el instanceof HTMLElement)
        : []
    return
  }

  const read = readTocHeadings(findContentRoot(), props.maxDepth)
  headingElements = read.elements
  headings.value = read.headings
}

function readingLine(): number {
  const padding = Number.parseFloat(
    getComputedStyle(document.documentElement).scrollPaddingTop,
  )
  return (Number.isFinite(padding) ? padding : 64) + 48
}

function updateActive(): void {
  if (headingElements.length) {
    activeIndex.value = findActiveHeading(headingElements, readingLine())
  }
}

function measureIndicator(): void {
  const item = list.value?.querySelectorAll<HTMLElement>(
    '.akari-toc-sheet__item',
  )[activeIndex.value]
  indicator.value = item
    ? { top: item.offsetTop, height: item.offsetHeight }
    : { top: 0, height: 0 }
}

function measureList(): void {
  const content = list.value
  const box = sheet.value?.getBoundingClientRect()
  if (!content || !box) return
  const appBar =
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        '--akari-ui-app-bar-height',
      ),
    ) || 64
  const room = box.bottom - 56 - appBar - 16
  listHeight.value = Math.max(
    0,
    Math.min(content.scrollHeight, room, window.innerHeight * 0.6),
  )
}

function settle(): void {
  clearTimeout(settleTimer)
  if (tocOpen.value) tocSettled.value = true
}

function onSheetTransitionEnd(event: TransitionEvent): void {
  if (event.target === sheet.value && event.propertyName === 'height') {
    settle()
  }
}

function openToc(): void {
  readHeadings()
  updateActive()
  measureList()
  tocOpen.value = true
  tocSettled.value = false
  indicatorAnimated.value = false
  clearTimeout(settleTimer)
  settleTimer = setTimeout(settle, prefersReducedMotion() ? 0 : 800)
  void nextTick(() => {
    const items = list.value?.querySelectorAll<HTMLElement>('a')
    const item = items?.[activeIndex.value]
    const scroller = panel.value
    if (item && scroller && list.value) {
      const top =
        item.getBoundingClientRect().top - list.value.getBoundingClientRect().top
      scroller.scrollTop = top - (listHeight.value - item.offsetHeight) / 2
    }
    item?.focus({ preventScroll: true })
    measureIndicator()
    requestAnimationFrame(() => {
      indicatorAnimated.value = true
    })
  })
}

function closeToc(returnFocus = true): void {
  if (!tocOpen.value) return
  tocOpen.value = false
  resumeFollowing()
  tocSettled.value = false
  clearTimeout(settleTimer)
  if (returnFocus && sheet.value?.contains(document.activeElement)) {
    bar.value?.focus()
  }
}

function toggleToc(): void {
  if (tocOpen.value) closeToc()
  else openToc()
}

function resumeFollowing(): void {
  cancelHold?.()
  cancelHold = undefined
  holding = false
  if (tocOpen.value) updateActive()
}

function onItemClick(event: MouseEvent, index: number): void {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }
  const target = headingElements[index]
  if (!target) return
  event.preventDefault()
  holding = true
  activeIndex.value = index
  cancelHold?.()
  cancelHold = onScrollSettled(resumeFollowing)
  target.scrollIntoView({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block: 'start',
  })
  history.replaceState(history.state, '', `#${target.id}`)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && tocOpen.value) {
    event.preventDefault()
    closeToc()
  }
}

function onMedia(): void {
  compact.value = media?.matches ?? false
  if (!compact.value) closeToc(false)
}

/* ------------------------------------------------------------------ */

function onScroll(): void {
  if (scrollFrame) return
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0
    scrolled.value = window.scrollY > props.threshold
    if (tocOpen.value && !holding) updateActive()
  })
}

function onFontsLoaded(): void {
  measureLabel()
}

function refresh(): void {
  readHeadings()
}

if (props.headings !== undefined) {
  headings.value = [...props.headings]
}

watch(effectiveRefreshKey, () => {
  closeToc(false)
  readHeadings()
})

watch(
  () => [props.maxDepth, effectiveSelector.value, props.headings],
  () => readHeadings(),
  { deep: true },
)

watch(activeIndex, () => {
  void nextTick(measureIndicator)
})

watch(
  () => t('backToTop'),
  () => {
    void nextTick(measureLabel)
  },
)

onMounted(() => {
  media = window.matchMedia(COMPACT)
  media.addEventListener('change', onMedia)
  onMedia()
  scrolled.value = window.scrollY > props.threshold
  readHeadings()
  measureLabel()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onKeydown)
  document.fonts?.addEventListener('loadingdone', onFontsLoaded)
})

onUnmounted(() => {
  stop()
  clearTimeout(settleTimer)
  cancelHold?.()
  if (scrollFrame) cancelAnimationFrame(scrollFrame)
  media?.removeEventListener('change', onMedia)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onKeydown)
  document.fonts?.removeEventListener('loadingdone', onFontsLoaded)
})

defineExpose({
  refresh,
})
</script>

<template>
  <div
    v-if="enabled"
    class="akari-fabs"
    :data-type="resolvedVariant.type"
    :data-akari-energy="resolvedVariant.type === 'luminous' ? '' : undefined"
    :data-motion="motion"
    :data-toc-open="tocOpen ? '' : undefined"
  >
    <div class="akari-fabs__scrim" aria-hidden="true" @click="closeToc()"></div>

    <section
      v-if="tocAvailable"
      ref="sheet"
      class="akari-toc-sheet"
      :data-open="tocOpen ? '' : undefined"
      :data-settled="tocSettled ? '' : undefined"
      :style="{ '--_list': `${listHeight}px` }"
      @transitionend="onSheetTransitionEnd"
    >
      <nav
        :id="tocId"
        ref="panel"
        class="akari-toc-sheet__panel"
        :aria-label="effectiveOverline"
        :inert="tocOpen ? undefined : true"
      >
        <ul ref="list" class="akari-toc-sheet__list">
          <li v-for="(heading, index) in headings" :key="heading.id">
            <a
              class="akari-toc-sheet__item"
              :href="`#${heading.id}`"
              target="_self"
              :aria-current="index === activeIndex ? 'location' : undefined"
              :style="{ '--_level': heading.level - minLevel }"
              @click="onItemClick($event, index)"
            >{{ heading.text }}</a>
          </li>
        </ul>
        <div
          v-if="headings.length"
          class="akari-toc-sheet__indicator"
          :class="{ 'is-animated': indicatorAnimated }"
          :style="{
            top: `${indicator.top}px`,
            height: `${indicator.height}px`,
          }"
          aria-hidden="true"
        ></div>
      </nav>
      <button
        ref="bar"
        type="button"
        class="akari-toc-sheet__bar"
        :aria-label="t('tocButton')"
        :aria-expanded="tocOpen"
        :aria-controls="tocId"
        @click="toggleToc"
      >
        <m3e-icon name="format_list_bulleted"></m3e-icon>
        <span class="akari-toc-sheet__label" aria-hidden="true">
          {{ t('tocButton') }}
        </span>
      </button>
    </section>

    <div
      v-if="showBackToTop"
      class="akari-fabs__slot"
      :data-shown="scrolled ? '' : undefined"
    >
      <button
        ref="topButton"
        type="button"
        class="akari-fab"
        :data-extended="returning ? '' : undefined"
        :style="{ '--_extended': `${extendedWidth}px` }"
        :aria-label="t('backToTop')"
        :tabindex="scrolled ? undefined : -1"
        :aria-hidden="scrolled ? undefined : 'true'"
        @click="toTop"
      >
        <m3e-icon name="keyboard_arrow_up"></m3e-icon>
        <span ref="topLabel" class="akari-fab__label" aria-hidden="true">
          {{ t('backToTop') }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.akari-fabs {
  --_space: 16px;
  position: fixed;
  inset-block-end: var(--_space);
  inset-inline-end: var(--_space);
  z-index: var(--akari-ui-z-fabs, 3);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  pointer-events: none;
}

.akari-fabs[data-toc-open] {
  z-index: var(--akari-ui-z-fabs-open, 5);
}

.akari-fabs__scrim {
  position: fixed;
  inset: 0;
  z-index: -1;
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-scrim, #000) 32%,
    transparent
  );
  opacity: 0;
  visibility: hidden;
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    visibility var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-fabs[data-toc-open] .akari-fabs__scrim {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}

.akari-fab,
.akari-toc-sheet__bar {
  position: relative;
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 12px;
  box-sizing: border-box;
  height: 56px;
  padding-inline: 16px;
  border: 0;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background-color: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
  font: inherit;
  font-size: var(--md-sys-typescale-label-large-font-size, 0.875rem);
  font-weight: var(--md-sys-typescale-label-large-font-weight, 500);
  line-height: var(--md-sys-typescale-label-large-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-label-large-tracking, 0.00714em);
  white-space: nowrap;
  overflow: hidden;
  cursor: pointer;
  pointer-events: auto;
  -webkit-tap-highlight-color: transparent;
}

.akari-fab m3e-icon,
.akari-toc-sheet__bar m3e-icon {
  flex: none;
  font-size: 24px;
}

/* State layer. */
.akari-fab::before,
.akari-toc-sheet__bar::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background-color: currentColor;
  opacity: 0;
  transition: opacity var(--md-sys-motion-duration-short-3, 150ms) linear;
}

.akari-fab:hover::before,
.akari-toc-sheet__bar:hover::before {
  opacity: 0.08;
}

.akari-fab:focus-visible::before,
.akari-fab:active::before,
.akari-toc-sheet__bar:focus-visible::before,
.akari-toc-sheet__bar:active::before {
  opacity: 0.1;
}

.akari-fab:focus-visible,
.akari-toc-sheet__bar:focus-visible {
  outline: 3px solid var(--md-sys-color-secondary, #625b71);
  outline-offset: 2px;
}

.akari-fabs__slot {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  height: 0;
  margin-block-start: 0;
  transition:
    height var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    margin var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

.akari-fabs__slot[data-shown] {
  height: 56px;
  margin-block-start: var(--_space);
}

.akari-fab {
  width: 56px;
  box-shadow: var(--akari-ui-elevation-level1, 0 1px 2px rgb(0 0 0 / 0.16));
  opacity: 0;
  transform: scale(0.6);
  visibility: hidden;
  transition:
    width var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    transform var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    visibility var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    box-shadow var(--md-sys-motion-duration-short-4, 200ms) linear;
}

.akari-fabs__slot[data-shown] .akari-fab {
  opacity: 1;
  transform: none;
  visibility: visible;
}

.akari-fab:hover {
  box-shadow: var(--akari-ui-elevation-level2, 0 2px 6px rgb(0 0 0 / 0.18));
}

.akari-fab[data-extended] {
  width: var(--_extended);
}

.akari-fab__label,
.akari-toc-sheet__label {
  opacity: 0;
  transition: opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-fab[data-extended] .akari-fab__label {
  opacity: 1;
}

.akari-toc-sheet {
  --_width: min(calc(100vw - 2 * var(--_space)), 360px);
  display: flex;
  flex: none;
  flex-direction: column;
  box-sizing: border-box;
  width: 56px;
  height: 56px;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  box-shadow: var(--akari-ui-elevation-level1, 0 1px 2px rgb(0 0 0 / 0.16));
  overflow: hidden;
  pointer-events: auto;
  transition:
    width var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    height var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    border-radius var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    box-shadow var(--md-sys-motion-duration-short-4, 200ms) linear;
}

.akari-toc-sheet:not([data-open]):hover {
  box-shadow: var(--akari-ui-elevation-level2, 0 2px 6px rgb(0 0 0 / 0.18));
}

.akari-toc-sheet[data-open] {
  width: var(--_width);
  height: calc(var(--_list) + 56px);
  border-radius: var(--md-sys-shape-corner-extra-large, 28px);
  box-shadow: var(--akari-ui-elevation-level2, 0 2px 6px rgb(0 0 0 / 0.18));
}

.akari-toc-sheet__panel {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  opacity: 0;
  transition: opacity var(--md-sys-motion-duration-short-2, 100ms) linear;
}

.akari-toc-sheet[data-open][data-settled] .akari-toc-sheet__panel {
  overflow-y: auto;
}

.akari-toc-sheet[data-open] .akari-toc-sheet__panel {
  opacity: 1;
  transition: opacity var(--md-sys-motion-duration-medium-1, 250ms) linear
    var(--md-sys-motion-duration-short-2, 100ms);
}

.akari-toc-sheet__list {
  width: var(--_width);
  margin: 0;
  padding: 12px 0;
  list-style: none;
}

.akari-toc-sheet__item {
  position: relative;
  display: block;
  margin-inline: 12px;
  padding-block: 8px;
  padding-inline: calc(16px + 12px * var(--_level)) 16px;
  overflow: hidden;
  border-radius: var(--md-sys-shape-corner-large-increased, 20px);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-body-large-font-size, 1rem);
  line-height: var(--md-sys-typescale-body-large-line-height, 1.5rem);
  letter-spacing: var(--md-sys-typescale-body-large-tracking, 0.03125rem);
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
  outline: none;
}

.akari-toc-sheet__item::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background-color: var(--md-sys-color-on-surface, #1d1b20);
  opacity: 0;
  transition: opacity var(--md-sys-motion-duration-short-3, 150ms) linear;
}

.akari-toc-sheet__item:hover::before {
  opacity: 0.08;
}

.akari-toc-sheet__item:active::before {
  opacity: 0.1;
}

.akari-toc-sheet__item:focus-visible {
  outline: 3px solid var(--md-sys-color-secondary, #625b71);
  outline-offset: -3px;
}

.akari-toc-sheet__item[aria-current] {
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-weight: var(--md-sys-typescale-emphasized-body-large-font-weight, 500);
}

.akari-toc-sheet__indicator {
  position: absolute;
  inset-inline: 12px;
  box-sizing: border-box;
  border: 1px solid var(--md-sys-color-outline, #79747e);
  border-radius: var(--md-sys-shape-corner-large-increased, 20px);
  pointer-events: none;
}

.akari-toc-sheet__indicator.is-animated {
  transition:
    top var(--md-sys-motion-duration-long-1, 450ms)
      var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)),
    height var(--md-sys-motion-duration-long-1, 450ms)
      var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1));
}

.akari-toc-sheet__bar {
  width: 100%;
  border-radius: inherit;
}

.akari-toc-sheet[data-open] .akari-toc-sheet__label {
  opacity: 1;
}

@media (min-width: 840px) {
  .akari-fabs {
    --_space: 24px;
  }
}

.akari-fabs:not([data-type='luminous']) .akari-toc-sheet__indicator {
  border-color: transparent;
  background-color: var(--md-sys-color-secondary-container, #e8def8);
}

.akari-fabs:not([data-type='luminous']) .akari-toc-sheet__item[aria-current] {
  color: var(--md-sys-color-on-secondary-container, #1d192b);
}

.akari-fabs[data-type='luminous'] .akari-fab,
.akari-fabs[data-type='luminous'] .akari-toc-sheet {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 13%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
  background-image: linear-gradient(
    135deg in oklab,
    color-mix(
      in oklab,
      var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 10%,
      transparent
    ),
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 13%,
      transparent
    )
  );
  color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 84%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 76%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, transparent),
    0 8px 22px -8px
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 28%,
        color-mix(in oklab, var(--md-sys-color-shadow, #000) 14%, transparent)
      );
}

.akari-fabs[data-type='luminous'] :is(.akari-fab, .akari-toc-sheet:not([data-open]))[data-akari-lit-hover] {
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4))
          calc(var(--akari-light-soft, 0) * 18%),
        transparent
      ) 0%,
      color-mix(
        in oklab,
        var(--akari-energy-spark, var(--md-sys-color-primary, #6750a4))
          calc(var(--akari-light-soft, 0) * 9%),
        transparent
      ) 54%,
      transparent 100%
    ),
    linear-gradient(
      135deg in oklab,
      color-mix(
        in oklab,
        var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 10%,
        transparent
      ),
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 13%,
        transparent
      )
    );
  background-size:
    320px 320px,
    100% 100%;
  background-position:
    calc(var(--akari-light-x, -999px) - 160px)
      calc(var(--akari-light-y, -999px) - 160px),
    0 0;
  background-repeat: no-repeat;
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet__bar,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet__bar {
  background-color: transparent;
  color: inherit;
}

.akari-fabs[data-type='luminous'] .akari-fab:hover,
.akari-fabs[data-type='luminous'] .akari-toc-sheet:not([data-open]):hover {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 86%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent),
    0 12px 28px -8px
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 34%,
        color-mix(in oklab, var(--md-sys-color-shadow, #000) 16%, transparent)
      );
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet__indicator {
  border-color: transparent;
  background-color: transparent;
  background-image: linear-gradient(
    135deg in oklab,
    color-mix(
      in oklab,
      var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 14%,
      transparent
    ),
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 10%,
      transparent
    )
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 72%, transparent),
    0 4px 12px -6px
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 22%,
        transparent
      );
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet__item[aria-current] {
  color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 82%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item {
  isolation: isolate;
  background-color: transparent;
  background-image: none;
  background-repeat: no-repeat;
  background-origin: padding-box;
  background-clip: padding-box;
  outline: 2px solid transparent;
  outline-offset: 0px;
  transform: none;
  transition:
    color var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    text-shadow var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 280ms cubic-bezier(0.38, 1.21, 0.22, 1)),
    outline-color var(--md-sys-motion-duration-short-4, 180ms)
      var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)),
    outline-offset var(--md-sys-motion-spring-fast-spatial, 260ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item::before {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  z-index: -1;
  pointer-events: none;
  background-color: transparent;
  background-image: radial-gradient(
    circle closest-side,
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 16%,
      transparent
    ) 0%,
    color-mix(
      in oklab,
      var(--akari-energy-spark, var(--md-sys-color-primary, #6750a4)) 8%,
      transparent
    ) 54%,
    transparent 100%
  );
  background-size: 260px 260px;
  background-position: center;
  background-repeat: no-repeat;
  box-shadow:
    inset 0 1px 0.5px transparent,
    inset 0 -1px 1px transparent;
  opacity: 0;
  transition:
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    background-color var(--md-sys-motion-spring-fast-effects, 180ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-fast-effects, 180ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item[data-akari-lit-hover]::before {
  background-position:
    calc(var(--akari-light-x) - 130px)
      calc(var(--akari-light-y) - 130px);
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:hover::before {
  opacity: 1;
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:active {
  transform: scale(0.975);
  outline: 2px solid
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 76%,
      transparent
    );
  outline-offset: 2px;
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:active::before {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 12%,
    transparent
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 68%, transparent),
    inset 0 -1px 1px
      color-mix(
        in oklab,
        var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 10%,
        transparent
      );
  opacity: 1;
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:focus-visible {
  outline: 2px solid
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 76%,
      transparent
    );
  outline-offset: 2px;
}

.akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:hover:not([aria-current]),
.akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:active:not([aria-current]) {
  color: var(--md-sys-color-on-surface, #1d1b20);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-fab,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #d0bcff)) 18%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  background-image: linear-gradient(
    135deg in oklab,
    color-mix(
      in oklab,
      var(--akari-energy-base, var(--md-sys-color-primary, #d0bcff)) 13%,
      transparent
    ),
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 16%,
      transparent
    )
  );
  color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 60%,
    var(--md-sys-color-on-surface, #e6e0e9)
  );
  box-shadow:
    inset 0 1px 0.5px
      color-mix(
        in oklab,
        #ffffff 20%,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 10%
      ),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 38%, transparent),
    0 10px 26px -8px
      color-mix(
        in oklab,
        #000000 54%,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 20%
      );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  :is(.akari-fab, .akari-toc-sheet:not([data-open]))[data-akari-lit-hover] {
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff))
          calc(var(--akari-light-soft, 0) * 24%),
        transparent
      ) 0%,
      color-mix(
        in oklab,
        var(--akari-energy-spark, var(--md-sys-color-primary, #d0bcff))
          calc(var(--akari-light-soft, 0) * 12%),
        transparent
      ) 54%,
      transparent 100%
    ),
    linear-gradient(
      135deg in oklab,
      color-mix(
        in oklab,
        var(--akari-energy-base, var(--md-sys-color-primary, #d0bcff)) 13%,
        transparent
      ),
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 16%,
        transparent
      )
    );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-fab:hover,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet:not([data-open]):hover {
  box-shadow:
    inset 0 1px 0.5px
      color-mix(
        in oklab,
        #ffffff 28%,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 12%
      ),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 44%, transparent),
    0 14px 32px -8px
      color-mix(
        in oklab,
        #000000 58%,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 28%
      );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet__indicator {
  border-color: transparent;
  background-color: transparent;
  background-image: linear-gradient(
    135deg in oklab,
    color-mix(
      in oklab,
      var(--akari-energy-base, var(--md-sys-color-primary, #d0bcff)) 22%,
      transparent
    ),
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 16%,
      transparent
    )
  );
  box-shadow:
    inset 0 1px 0.5px
      color-mix(
        in oklab,
        #ffffff 20%,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 10%
      ),
    0 6px 14px -6px
      color-mix(
        in oklab,
        #000000 46%,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 18%
      );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet__item[aria-current] {
  color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 68%,
    var(--md-sys-color-on-surface, #e6e0e9)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet
  .akari-toc-sheet__item::before {
  background-image: radial-gradient(
    circle closest-side,
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 22%,
      transparent
    ) 0%,
    color-mix(
      in oklab,
      var(--akari-energy-spark, var(--md-sys-color-primary, #d0bcff)) 11%,
      transparent
    ) 54%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet
  .akari-toc-sheet__item:active {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 86%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet
  .akari-toc-sheet__item:active::before {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 18%,
    transparent
  );
  box-shadow:
    inset 0 1px 0.5px
      color-mix(
        in oklab,
        #ffffff 20%,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 10%
      ),
    inset 0 -1px 1.2px color-mix(in oklab, #000000 36%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet
  .akari-toc-sheet__item:focus-visible {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 86%,
    transparent
  );
}

html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] .akari-fab,
html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] .akari-toc-sheet,
html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] .akari-toc-sheet__indicator {
  background-image: none;
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 78%, transparent),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 16%, transparent),
    0 1px 2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent);
}

html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] .akari-fab:hover,
html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] .akari-toc-sheet:not([data-open]):hover,
html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] :is(.akari-fab, .akari-toc-sheet:not([data-open]))[data-akari-lit-hover] {
  background-image: none;
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 82%, transparent),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 28%, transparent),
    0 1px 2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 10%, transparent);
}

html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-fab,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet__indicator {
  background-image: none;
  box-shadow:
    inset 0 1px 0
      color-mix(
        in oklab,
        #ffffff 18%,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 10%
      ),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 22%, transparent),
    0 1px 2px color-mix(in oklab, #000000 34%, transparent);
}

html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-fab:hover,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet:not([data-open]):hover,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  :is(.akari-fab, .akari-toc-sheet:not([data-open]))[data-akari-lit-hover] {
  background-image: none;
  box-shadow:
    inset 0 1px 0
      color-mix(
        in oklab,
        #ffffff 24%,
        var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 12%
      ),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 34%, transparent),
    0 1px 2px color-mix(in oklab, #000000 38%, transparent);
}

html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item {
  transition: none;
}

html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:active {
  transform: none;
}

html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item::before,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet
  .akari-toc-sheet__item::before {
  background-image: none;
  box-shadow: none;
  transition: none;
}

html[data-akari-gpu-tier='bad'] .akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:hover::before {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #6750a4)) 10%,
    transparent
  );
}

html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-fabs[data-type='luminous']
  .akari-toc-sheet
  .akari-toc-sheet__item:hover::before {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 14%,
    transparent
  );
}

@media (forced-colors: active) {
  .akari-fabs:not([data-type='luminous']) .akari-toc-sheet__indicator {
    border-color: CanvasText;
    background-color: transparent;
  }

  .akari-fabs[data-type='luminous'] .akari-fab,
  .akari-fabs[data-type='luminous'] .akari-toc-sheet,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-fabs[data-type='luminous']
    .akari-fab,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-fabs[data-type='luminous']
    .akari-toc-sheet {
    background-image: none;
    box-shadow: none;
    border: 1px solid CanvasText;
  }

  .akari-fabs[data-type='luminous'] .akari-toc-sheet__indicator,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-fabs[data-type='luminous']
    .akari-toc-sheet__indicator {
    background-image: none;
    box-shadow: none;
    border-color: CanvasText;
  }

  .akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item::before,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-fabs[data-type='luminous']
    .akari-toc-sheet
    .akari-toc-sheet__item::before {
    background-image: none;
    background-color: transparent;
    box-shadow: none;
  }

  .akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:focus-visible {
    outline-color: Highlight;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-fabs__scrim,
  .akari-fabs__slot,
  .akari-fab,
  .akari-fab__label,
  .akari-toc-sheet,
  .akari-toc-sheet__panel,
  .akari-toc-sheet__label,
  .akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item,
  .akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item::before,
  .akari-toc-sheet__indicator.is-animated {
    transition: none;
  }

  .akari-fabs[data-type='luminous'] .akari-toc-sheet .akari-toc-sheet__item:active {
    transform: none;
  }
}

@media print {
  .akari-fabs {
    display: none;
  }
}
</style>
