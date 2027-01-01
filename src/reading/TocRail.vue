<script lang="ts">
import type { TocItem } from './toc'

export type TocRailType = 'indicator' | 'minimal' | 'luminous'

export interface TocRailProps {
  enabled?: boolean
  maxDepth?: number
  overline?: string
  headings?: readonly TocItem[]
  contentSelector?: string
  refreshKey?: string | number
  type?: TocRailType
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
import { useComponentI18n, useUiContext, useUiVariant } from '../core'
import { prefersReducedMotion } from '../motion'
import { READING_LOCALES } from './i18n'
import {
  findActiveHeading,
  focusHeading,
  onScrollSettled,
  readTocHeadings,
} from './toc'

const TOC_RAIL_TYPES: readonly TocRailType[] = ['indicator', 'minimal', 'luminous']

// Beyond this many entries the list scrolls inside the table of contents.
const MAX_VISIBLE_ITEMS = 15
// A heading becomes current once its top passes this far below the app bar.
const READING_LINE_OFFSET = 96

const props = withDefaults(defineProps<TocRailProps>(), {
  enabled: true,
  maxDepth: 3,
  overline: undefined,
  headings: undefined,
  contentSelector: undefined,
  refreshKey: undefined,
})

const uiContext = useUiContext()
const { t } = useComponentI18n('reading', READING_LOCALES)

const resolvedVariant = useUiVariant(
  'TocRail',
  {
    get type() {
      return props.type
    },
  },
  { type: 'indicator' },
  { type: TOC_RAIL_TYPES },
)

const titleId = `akari-toc-title-${useId()}`
const scroller = ref<HTMLElement | null>(null)
const trackEl = ref<HTMLElement | null>(null)
const listEl = ref<HTMLUListElement | null>(null)
// Plain array indexed like `headings`: a ref array filled from v-for does
// not guarantee source order.
let itemElements: HTMLAnchorElement[] = []
const headings = ref<TocItem[]>([])
const activeIndex = ref(0)
const indicator = ref({ top: 0, height: 0 })
const indicatorAnimated = ref(false)
const cap = ref<number | null>(null)
const scrollable = ref(false)

let headingElements: HTMLElement[] = []
let headingElementIndices: number[] = []
let frame = 0
let measureFrame = 0
let animateFrame = 0
let refreshToken = 0
let followScroll = true
let cancelSettle: (() => void) | undefined
let resizeObserver: ResizeObserver | undefined
let contentObserver: ResizeObserver | undefined
let contentUpdateTimer: ReturnType<typeof setTimeout> | undefined
let cachedAppBarHeight = 64

const effectiveSelector = computed(
  () => props.contentSelector?.trim() || uiContext.value.contentSelector || 'main',
)
const effectiveRefreshKey = computed(() =>
  props.refreshKey !== undefined ? props.refreshKey : uiContext.value.pagePath,
)
const effectiveOverline = computed(() => props.overline || t('tocOverline'))
const activeId = computed(() => headings.value[activeIndex.value]?.id ?? '')
const visible = computed(() => props.enabled && headings.value.length > 0)

// The page title is the article's h1, so entries start at h2.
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
    headingElements = []
    headingElementIndices = []
    if (typeof document !== 'undefined') {
      props.headings.forEach((item, index) => {
        const el = document.getElementById(item.id)
        if (el instanceof HTMLElement) {
          headingElements.push(el)
          headingElementIndices.push(index)
        }
      })
    }
    return
  }

  const read = readTocHeadings(findContentRoot(), props.maxDepth)
  headingElements = read.elements
  headingElementIndices = headingElements.map((_, index) => index)
  headings.value = read.headings
}

function syncAppBarHeight(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    cachedAppBarHeight = 64
    return
  }
  const appBar = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(
      '--akari-ui-app-bar-height',
    ),
  )
  cachedAppBarHeight = Number.isFinite(appBar) ? appBar : 64
}

function readingLine(): number {
  return cachedAppBarHeight + READING_LINE_OFFSET
}

function findActive(): number {
  const found = findActiveHeading(headingElements, readingLine())
  return headingElementIndices[found] ?? 0
}

function update(): void {
  frame = 0
  if (followScroll && headingElements.length) {
    activeIndex.value = findActive()
  }
}

function scheduleUpdate(): void {
  if (!frame && typeof requestAnimationFrame !== 'undefined') {
    frame = requestAnimationFrame(update)
  }
}

function scheduleContentUpdate(): void {
  if (contentUpdateTimer !== undefined) {
    clearTimeout(contentUpdateTimer)
  }
  contentUpdateTimer = setTimeout(() => {
    contentUpdateTimer = undefined
    scheduleUpdate()
  }, 120)
}

function onWindowResize(): void {
  syncAppBarHeight()
  scheduleUpdate()
}

function setItemElement(element: unknown, index: number): void {
  if (element instanceof HTMLAnchorElement) itemElements[index] = element
}

function offsetTopInTrack(element: HTMLElement): number {
  const track = trackEl.value
  if (!track) return element.offsetTop
  let top = element.offsetTop
  let parent = element.offsetParent as HTMLElement | null
  while (parent && parent !== track && track.contains(parent)) {
    top += parent.offsetTop
    parent = parent.offsetParent as HTMLElement | null
  }
  return top
}

function measure(): void {
  measureFrame = 0
  const items = listEl.value
    ? Array.from(listEl.value.querySelectorAll<HTMLAnchorElement>('.akari-toc__item'))
    : itemElements
  const overflowItem = items[MAX_VISIBLE_ITEMS]
  const nextCap =
    items.length > MAX_VISIBLE_ITEMS && overflowItem
      ? offsetTopInTrack(overflowItem)
      : null
  if (cap.value !== nextCap) {
    cap.value = nextCap
  }

  const container = scroller.value
  const track = trackEl.value
  const nextScrollable =
    nextCap !== null ||
    Boolean(
      container &&
        track &&
        container.clientHeight > 0 &&
        track.offsetHeight > container.clientHeight + 1,
    )
  if (scrollable.value !== nextScrollable) {
    scrollable.value = nextScrollable
  }

  const item = items[activeIndex.value]
  const nextTop = item ? offsetTopInTrack(item) : 0
  const nextHeight = item ? item.offsetHeight : 0
  if (
    Math.abs(indicator.value.top - nextTop) >= 0.5 ||
    Math.abs(indicator.value.height - nextHeight) >= 0.5
  ) {
    indicator.value = { top: nextTop, height: nextHeight }
  }
}

function scheduleMeasure(): void {
  if (!measureFrame && typeof requestAnimationFrame !== 'undefined') {
    measureFrame = requestAnimationFrame(measure)
  }
}

/** Keeps the current entry in the middle of a scrolling list. */
function centerActive(smooth: boolean): void {
  if (!scrollable.value) return
  const container = scroller.value
  const items = listEl.value
    ? Array.from(listEl.value.querySelectorAll<HTMLAnchorElement>('.akari-toc__item'))
    : itemElements
  const item = items[activeIndex.value]
  if (!container || !item) return
  if (container.scrollHeight <= container.clientHeight) return

  container.scrollTo({
    top: offsetTopInTrack(item) - (container.clientHeight - item.offsetHeight) / 2,
    behavior: smooth ? 'smooth' : 'auto',
  })
}

function resumeFollowing(): void {
  cancelSettle?.()
  cancelSettle = undefined
  followScroll = true
  scheduleUpdate()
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

  const target =
    props.headings !== undefined
      ? typeof document !== 'undefined'
        ? document.getElementById(headings.value[index]?.id ?? '')
        : null
      : headingElements[index]
  if (!target) return

  event.preventDefault()

  // Hold the selection on the clicked entry while the page travels to it.
  followScroll = false
  activeIndex.value = index
  cancelSettle?.()
  cancelSettle = onScrollSettled(resumeFollowing)

  const reduced = prefersReducedMotion()
  target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  focusHeading(target)
  history.replaceState(history.state, '', `#${target.id}`)
}

async function refresh(): Promise<void> {
  const token = ++refreshToken
  if (animateFrame) {
    cancelAnimationFrame(animateFrame)
    animateFrame = 0
  }
  if (contentUpdateTimer !== undefined) {
    clearTimeout(contentUpdateTimer)
    contentUpdateTimer = undefined
  }
  indicatorAnimated.value = false
  syncAppBarHeight()
  readHeadings()
  itemElements = []
  activeIndex.value = headingElements.length ? findActive() : 0
  await nextTick()
  if (token !== refreshToken) return
  measure()
  centerActive(false)
  observeItems()
  // Let the first placement land without sliding there.
  if (typeof requestAnimationFrame !== 'undefined') {
    animateFrame = requestAnimationFrame(() => {
      animateFrame = 0
      if (token === refreshToken) {
        indicatorAnimated.value = true
      }
    })
  }
}

function observeItems(): void {
  if (typeof ResizeObserver === 'undefined') return
  resizeObserver?.disconnect()
  if (scroller.value || trackEl.value || listEl.value) {
    resizeObserver = new ResizeObserver(() => scheduleMeasure())
    if (scroller.value) resizeObserver.observe(scroller.value)
    if (trackEl.value) resizeObserver.observe(trackEl.value)
    if (listEl.value) resizeObserver.observe(listEl.value)
  }

  // Headings move when the article reflows (fonts, images, components
  // upgrading) without the window scrolling. Debounce height animation ticks.
  contentObserver?.disconnect()
  const content = findContentRoot()
  if (content) {
    contentObserver = new ResizeObserver(() => scheduleContentUpdate())
    contentObserver.observe(content)
  }
}

if (props.headings !== undefined) {
  headings.value = [...props.headings]
}

watch(activeIndex, async () => {
  await nextTick()
  measure()
  centerActive(true)
})

watch(effectiveRefreshKey, () => {
  scroller.value?.scrollTo({ top: 0 })
  if (props.enabled) void refresh()
})

watch(
  () => [props.enabled, props.maxDepth, effectiveSelector.value, props.headings],
  () => {
    if (props.enabled) void refresh()
  },
  { deep: true },
)

watch(
  () => [resolvedVariant.value.type, props.maxDepth],
  () => {
    if (!props.enabled) return
    measure()
  },
  { flush: 'post' },
)

onMounted(() => {
  window.addEventListener('scroll', scheduleUpdate, { passive: true })
  window.addEventListener('resize', onWindowResize)
  document.fonts?.addEventListener('loadingdone', scheduleMeasure)
  if (props.enabled) void refresh()
})

onUnmounted(() => {
  refreshToken += 1
  window.removeEventListener('scroll', scheduleUpdate)
  window.removeEventListener('resize', onWindowResize)
  document.fonts?.removeEventListener('loadingdone', scheduleMeasure)
  cancelSettle?.()
  if (contentUpdateTimer !== undefined) {
    clearTimeout(contentUpdateTimer)
    contentUpdateTimer = undefined
  }
  if (frame) cancelAnimationFrame(frame)
  if (measureFrame) cancelAnimationFrame(measureFrame)
  if (animateFrame) cancelAnimationFrame(animateFrame)
  resizeObserver?.disconnect()
  contentObserver?.disconnect()
})

defineExpose({
  refresh,
  headings,
  activeId,
})
</script>

<template>
  <nav
    v-if="visible"
    class="akari-toc"
    :data-type="resolvedVariant.type"
    :data-akari-energy="resolvedVariant.type === 'luminous' ? '' : undefined"
    :aria-labelledby="titleId"
  >
    <p :id="titleId" class="akari-toc__overline">{{ effectiveOverline }}</p>

    <div
      ref="scroller"
      class="akari-toc__scroller"
      :data-scrollable="scrollable ? '' : undefined"
      :style="cap === null ? undefined : { '--_cap': `${cap}px` }"
    >
      <div ref="trackEl" class="akari-toc__track">
        <ul ref="listEl" class="akari-toc__list">
          <li v-for="(heading, index) in headings" :key="heading.id">
            <a
              :ref="(element) => setItemElement(element, index)"
              class="akari-toc__item"
              :href="`#${heading.id}`"
              target="_self"
              :aria-current="index === activeIndex ? 'location' : undefined"
              :style="{ '--_level': heading.level - minLevel }"
              @click="onItemClick($event, index)"
            >{{ heading.text }}</a>
          </li>
        </ul>
        <div
          v-if="(resolvedVariant.type === 'indicator' || resolvedVariant.type === 'luminous') && headings.length"
          class="akari-toc__indicator"
          :class="{ 'is-animated': indicatorAnimated }"
          :style="{
            top: `${indicator.top}px`,
            height: `${indicator.height}px`,
          }"
          aria-hidden="true"
        ></div>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.akari-toc {
  position: sticky;
  top: calc(
    var(--akari-ui-app-bar-height, 64px) + var(--akari-ui-toc-offset, 128px)
  );
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: var(--akari-toc-width, 208px);
  max-height: calc(
    100dvh - var(--akari-ui-app-bar-height, 64px) -
      var(--akari-ui-toc-offset, 128px) - var(--akari-ui-gap, 16px)
  );
  overflow: clip;
  overflow-clip-margin: 20px;
  transition:
    width var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    opacity var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    visibility var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

.akari-toc__overline {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  width: var(--akari-toc-width, 208px);
  flex: none;
  margin: 0 0 -8px;
  padding-inline: 16px;
  padding-block-end: 0;
  overflow: hidden;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-label-small-font-size, 0.6875rem);
  font-weight: var(--md-sys-typescale-label-small-font-weight, 500);
  line-height: var(--md-sys-typescale-label-small-line-height, 1rem);
  letter-spacing: var(--md-sys-typescale-label-small-tracking, 0.03125rem);
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Shows at most fifteen entries; longer lists scroll here. */
.akari-toc__scroller {
  box-sizing: border-box;
  width: calc(var(--akari-toc-width, 208px) + 32px);
  margin-inline: -16px;
  flex: 0 1 auto;
  min-height: 0;
  max-height: var(--_cap, none);
  overflow: clip;
  overflow-clip-margin: 20px;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--md-sys-color-outline-variant, #cac4d0) transparent;
}

.akari-toc__scroller[data-scrollable] {
  overflow-x: hidden;
  overflow-y: auto;
  overflow-clip-margin: 0px;
  scrollbar-gutter: stable;
}

.akari-toc__scroller:hover {
  scrollbar-color: var(--md-sys-color-outline, #79747e) transparent;
}

.akari-toc__track {
  position: relative;
  isolation: isolate;
  padding: 16px;
  overflow: clip;
}

.akari-toc__list {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.akari-toc__item {
  position: relative;
  display: block;
  padding-block: 8px;
  padding-inline: calc(16px + 12px * var(--_level, 0)) 16px;
  border-radius: var(--md-sys-shape-corner-large-increased, 20px);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-body-large-font-size, 1rem);
  font-weight: var(--md-sys-typescale-body-large-font-weight, 400);
  line-height: var(--md-sys-typescale-body-large-line-height, 1.5rem);
  letter-spacing: var(--md-sys-typescale-body-large-tracking, 0.03125rem);
  text-decoration: none;
  outline: none;
  transition:
    color var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    text-shadow var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1));
}

.akari-toc[data-type='minimal'] .akari-toc__list {
  border-inline-start: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
}

.akari-toc[data-type='minimal'] .akari-toc__item {
  border-radius: 0;
  border-inline-start: 2px solid transparent;
  margin-inline-start: -1px;
  font-size: var(--md-sys-typescale-body-medium-font-size, 0.875rem);
  line-height: var(--md-sys-typescale-body-medium-line-height, 1.25rem);
}

.akari-toc[data-type='minimal'] .akari-toc__item[aria-current] {
  border-inline-start-color: var(--md-sys-color-primary, #6750a4);
  color: var(--md-sys-color-primary, #6750a4);
}

/* State layer. */
.akari-toc__item::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background-color: var(--md-sys-color-on-surface, #1d1b20);
  opacity: 0;
  transition: opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-toc__item:hover::before {
  opacity: 0.08;
}

.akari-toc__item:active::before {
  opacity: 0.1;
}

.akari-toc__item:focus-visible {
  outline: 3px solid var(--md-sys-color-secondary, #625b71);
  outline-offset: -3px;
}

.akari-toc__item[aria-current] {
  color: var(--md-sys-color-on-surface, #1d1b20);
  text-shadow: 0 0 0.45px currentColor;
}

.akari-toc__indicator {
  position: absolute;
  inset-inline: 16px;
  z-index: 0;
  box-sizing: border-box;
  border: 1px solid var(--md-sys-color-outline, #79747e);
  border-radius: var(--md-sys-shape-corner-large-increased, 20px);
  pointer-events: none;
}

.akari-toc[data-type='indicator'] .akari-toc__indicator {
  border-color: transparent;
  background-color: var(--md-sys-color-secondary-container, #e8def8);
}

.akari-toc[data-type='indicator'] .akari-toc__item[aria-current] {
  color: var(--md-sys-color-on-secondary-container, #1d192b);
}

.akari-toc[data-type='luminous'] {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
}

.akari-toc[data-type='luminous'] .akari-toc__item[aria-current] {
  color: var(--akari-energy-base);
}

.akari-toc[data-type='luminous'] .akari-toc__item {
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

.akari-toc[data-type='luminous'] .akari-toc__item::before {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  z-index: -1;
  pointer-events: none;
  background-color: transparent;
  background-image: radial-gradient(
    circle closest-side,
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary)) 16%,
      transparent
    ) 0%,
    color-mix(
      in oklab,
      var(--akari-energy-spark, var(--md-sys-color-primary)) 8%,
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

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-toc[data-type='luminous']
  .akari-toc__item::before {
  background-image: radial-gradient(
    circle closest-side,
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary)) 22%,
      transparent
    ) 0%,
    color-mix(
      in oklab,
      var(--akari-energy-spark, var(--md-sys-color-primary)) 11%,
      transparent
    ) 54%,
    transparent 100%
  );
}

.akari-toc[data-type='luminous'] .akari-toc__item[data-akari-lit-hover]::before {
  background-position:
    calc(var(--akari-light-x) - 130px)
      calc(var(--akari-light-y) - 130px);
}

.akari-toc[data-type='luminous'] .akari-toc__item:hover::before {
  opacity: 1;
}

.akari-toc[data-type='luminous'] .akari-toc__item:active {
  transform: scale(0.975);
  outline: 2px solid
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary)) 76%,
      transparent
    );
  outline-offset: 2px;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-toc[data-type='luminous']
  .akari-toc__item:active {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary)) 86%,
    transparent
  );
}

.akari-toc[data-type='luminous'] .akari-toc__item:active::before {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary)) 12%,
    transparent
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 68%, transparent),
    inset 0 -1px 1px
      color-mix(
        in oklab,
        var(--akari-energy-base, var(--md-sys-color-primary)) 10%,
        transparent
      );
  opacity: 1;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-toc[data-type='luminous']
  .akari-toc__item:active::before {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary)) 18%,
    transparent
  );
  box-shadow:
    inset 0 1px 0.5px
      color-mix(
        in oklab,
        #ffffff 20%,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 10%
      ),
    inset 0 -1px 1.2px color-mix(in oklab, #000000 36%, transparent);
}

.akari-toc[data-type='luminous'] .akari-toc__item:focus-visible {
  outline: 2px solid
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary)) 76%,
      transparent
    );
  outline-offset: 2px;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-toc[data-type='luminous']
  .akari-toc__item:focus-visible {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary)) 86%,
    transparent
  );
}

.akari-toc[data-type='luminous'] .akari-toc__item:hover:not([aria-current]),
.akari-toc[data-type='luminous'] .akari-toc__item:active:not([aria-current]) {
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-toc[data-type='luminous'] .akari-toc__indicator {
  border: none;
  background: linear-gradient(
    135deg var(--akari-in-oklab),
    color-mix(in oklab, var(--akari-energy-base) 7%, transparent),
    color-mix(in oklab, var(--akari-energy-shift) 8%, transparent)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 58%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 7%, transparent),
    0 4px 12px -6px color-mix(in oklab, var(--akari-energy-shift) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-toc[data-type='luminous']
  .akari-toc__indicator {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1px 1.5px color-mix(in oklab, #000000 44%, transparent),
    0 5px 14px -6px color-mix(in oklab, var(--akari-energy-shift) 16%, transparent);
}

.akari-toc__indicator.is-animated {
  transition:
    top var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    height var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1));
}

html[data-akari-gpu-tier='bad'] .akari-toc[data-type='luminous'] .akari-toc__item,
html[data-akari-gpu-tier='bad'] .akari-toc[data-type='luminous'] .akari-toc__item::before,
html[data-akari-gpu-tier='bad'] .akari-toc[data-type='luminous'] .akari-toc__indicator.is-animated {
  transition: none;
}

html[data-akari-gpu-tier='bad'] .akari-toc[data-type='luminous'] .akari-toc__item:active {
  transform: none;
}

html[data-akari-gpu-tier='bad'] .akari-toc[data-type='luminous'] .akari-toc__item::before,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-toc[data-type='luminous']
  .akari-toc__item::before {
  background-image: none;
  box-shadow: none;
}

html[data-akari-gpu-tier='bad'] .akari-toc[data-type='luminous'] .akari-toc__item:hover::before {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary)) 10%,
    transparent
  );
}

html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-toc[data-type='luminous']
  .akari-toc__item:hover::before {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary)) 14%,
    transparent
  );
}

html[data-akari-gpu-tier='bad'] .akari-toc[data-type='luminous'] .akari-toc__indicator {
  background-image: none;
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 78%, transparent),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-base, var(--md-sys-color-primary)) 16%, transparent),
    0 1px 2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent);
}

html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-toc[data-type='luminous']
  .akari-toc__indicator {
  background-image: none;
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 18%, var(--akari-energy-shift, var(--md-sys-color-primary)) 10%),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary)) 22%, transparent),
    0 1px 2px color-mix(in oklab, #000000 34%, transparent);
}

/* Compact windows give the whole width to the article. */
@media (max-width: 959.98px) {
  .akari-toc {
    width: 0;
    height: 0;
    max-height: 0;
    opacity: 0;
    overflow-clip-margin: 0px;
    visibility: hidden;
    pointer-events: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-toc,
  .akari-toc__item,
  .akari-toc__item::before,
  .akari-toc[data-type='luminous'] .akari-toc__item,
  .akari-toc[data-type='luminous'] .akari-toc__item::before,
  .akari-toc__indicator.is-animated {
    transition: none;
  }

  .akari-toc[data-type='luminous'] .akari-toc__item:active {
    transform: none;
  }
}

@media (forced-colors: active) {
  .akari-toc__item[aria-current] {
    text-shadow: none;
  }

  .akari-toc__indicator,
  .akari-toc[data-type='indicator'] .akari-toc__indicator {
    border-color: CanvasText;
    background-color: transparent;
  }

  .akari-toc[data-type='luminous'] .akari-toc__item::before,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-toc[data-type='luminous']
    .akari-toc__item::before {
    background-image: none;
    background-color: transparent;
    box-shadow: none;
  }

  .akari-toc[data-type='luminous'] .akari-toc__item:focus-visible {
    outline-color: Highlight;
  }
}
</style>
