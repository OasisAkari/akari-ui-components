<script lang="ts">
import type {
  AkariHeroAlign,
  AkariHeroFit,
  AkariHeroLayout,
  AkariHeroPatternName,
  AkariHeroScrim,
  ResolvedHero,
} from '../reading'

export type ArticleHeaderType = 'cover' | 'split' | 'banner' | 'editorial' | 'minimal' | 'aurora'

export interface ArticleHeaderProps {
  title: string
  subtitle?: string
  date?: string
  formattedDate?: string
  lastUpdated?: string
  formattedLastUpdated?: string
  categories?: readonly string[]
  cover?: string
  coverDark?: string
  coverFit?: AkariHeroFit
  coverBackground?: string
  pattern?: AkariHeroPatternName | null
  accentColor?: string
  accentColorDark?: string
  views?: number
  readingTime?: string | number
  author?: string
  sharedId?: string
  sharedTransition?: boolean
  backdrop?: string | false
  backdropProps?: Record<string, unknown>
  type?: ArticleHeaderType
  heroLayout?: AkariHeroLayout
  heroAlign?: AkariHeroAlign
  heroScrim?: AkariHeroScrim
  heroHeight?: string
  hideText?: boolean
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/calendar_today'
import '@m3e/icons/outlined/schedule'
import '@m3e/icons/outlined/visibility'
import '@m3e/icons/outlined/tag'

import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, useSlots, watch } from 'vue'
import {
  isExternalUrl,
  isSafeUrl,
  useComponentI18n,
  useHeroBackdrops,
  useUiContext,
  useUiVariant,
} from '../core'
import { useSharedAnchor } from '../motion'
import { useLazyMedia } from '../primitives'
import { PageHero, sampleImageDominantColor, type PageHeroType } from '../reading'
import { AKARI_ARTICLE_SURFACE_KEY } from './context'
import { BLOG_ARTICLE_HEADER_LOCALES } from './i18n'

const props = withDefaults(defineProps<ArticleHeaderProps>(), {
  subtitle: '',
  date: '',
  formattedDate: '',
  lastUpdated: '',
  formattedLastUpdated: '',
  categories: () => [],
  cover: '',
  coverDark: '',
  coverFit: 'cover',
  coverBackground: '',
  pattern: undefined,
  accentColor: '',
  accentColorDark: '',
  views: undefined,
  readingTime: undefined,
  author: '',
  sharedId: '',
  sharedTransition: false,
  backdrop: undefined,
  backdropProps: undefined,
  heroLayout: undefined,
  heroAlign: undefined,
  heroScrim: undefined,
  heroHeight: undefined,
  hideText: undefined,
})

const emit = defineEmits<{
  selectCategory: [category: string]
}>()

const slots = useSlots()
const heroBackdrops = useHeroBackdrops()

const ARTICLE_HEADER_TYPES: readonly ArticleHeaderType[] = [
  'cover',
  'split',
  'banner',
  'editorial',
  'minimal',
  'aurora',
]
const ARTICLE_HEADER_PATTERNS: readonly (AkariHeroPatternName | null)[] = [
  'dots',
  'grid',
  'plus',
  'diagonal',
  'waves',
  null,
]
const variant = useUiVariant(
  'ArticleHeader',
  {
    get type() {
      return props.type
    },
    get pattern() {
      return props.pattern
    },
    get backdrop() {
      return props.backdrop
    },
  },
  {
    type: 'cover',
    pattern: 'dots' as AkariHeroPatternName | null,
    backdrop: '' as string | false,
  },
  { type: ARTICLE_HEADER_TYPES, pattern: ARTICLE_HEADER_PATTERNS },
)
const resolvedType = computed<ArticleHeaderType>(() => variant.value.type)
const resolvedPattern = computed<AkariHeroPatternName | null>(() => {
  if (props.pattern === null) return null
  return variant.value.pattern
})
const resolvedBackdrop = computed<string | false>(() => variant.value.backdrop)
const forwardedPageHeroBackdrop = computed<string | false | undefined>(() =>
  resolvedBackdrop.value === '' ? undefined : resolvedBackdrop.value,
)
const bodyBackdropComponent = computed(() => {
  if (resolvedBackdrop.value === false) return null
  if (resolvedBackdrop.value) {
    return heroBackdrops.get(resolvedBackdrop.value) ?? null
  }
  return heroBackdrops.get('default') ?? null
})
const uiContext = useUiContext()
const { t } = useComponentI18n('blogArticleHeader', BLOG_ARTICLE_HEADER_LOCALES)
const headerElRef = ref<HTMLElement | null>(null)
const lightCoverImg = ref<HTMLImageElement | null>(null)
const darkCoverImg = ref<HTMLImageElement | null>(null)
const sampledCoverColors = ref<Record<string, string | null>>({})
const effectiveScheme = ref<'light' | 'dark'>('light')

const DARK_SELECTOR = '[scheme="dark"], [data-theme="dark"], .dark'
let schemeObserver: MutationObserver | null = null

function syncEffectiveScheme(): void {
  if (typeof document === 'undefined') return
  const scopedDark = Boolean(headerElRef.value?.closest(DARK_SELECTOR))
  const rootDark = document.documentElement.matches(DARK_SELECTOR)
  effectiveScheme.value = scopedDark || rootDark ? 'dark' : 'light'
}

onMounted(() => {
  syncEffectiveScheme()
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    const observer = new MutationObserver(syncEffectiveScheme)
    const opts: MutationObserverInit = {
      attributes: true,
      attributeFilter: ['scheme', 'data-theme', 'class'],
    }
    observer.observe(document.documentElement, opts)
    const scopedHost = headerElRef.value?.parentElement?.closest('[scheme], [data-theme]')
    if (scopedHost && scopedHost !== document.documentElement) {
      observer.observe(scopedHost, opts)
    }
    schemeObserver = observer
  }
  checkCompleteCovers()
})

onBeforeUnmount(() => {
  schemeObserver?.disconnect()
  schemeObserver = null
})

const activeAccentColor = computed(() =>
  effectiveScheme.value === 'dark'
    ? props.accentColorDark || props.accentColor
    : props.accentColor || props.accentColorDark,
)

function resolveMediaUrl(raw?: string): string {
  const value = (raw ?? '').trim()
  if (!value || !isSafeUrl(value)) return ''
  return isExternalUrl(value) ? value : uiContext.value.resolveUrl(value)
}

const resolvedCover = computed(() => resolveMediaUrl(props.cover))
const resolvedCoverDark = computed(() => resolveMediaUrl(props.coverDark))
const hasCover = computed(() => Boolean(resolvedCover.value || resolvedCoverDark.value))
const activeCoverSrc = computed(() =>
  effectiveScheme.value === 'dark' && resolvedCoverDark.value
    ? resolvedCoverDark.value
    : resolvedCover.value,
)

function sampleCoverImage(src: string, img: HTMLImageElement | null): void {
  if (!src || !img) return
  if (activeAccentColor.value) return
  if (uiContext.value.resolveMediaMeta(src)?.color) return
  if (Object.prototype.hasOwnProperty.call(sampledCoverColors.value, src)) return
  const color = sampleImageDominantColor(img)
  sampledCoverColors.value = {
    ...sampledCoverColors.value,
    [src]: color,
  }
}

function onLightCoverLoad(): void {
  sampleCoverImage(resolvedCover.value, lightCoverImg.value)
}

function onDarkCoverLoad(): void {
  sampleCoverImage(resolvedCoverDark.value, darkCoverImg.value)
}

function checkCompleteCovers(): void {
  if (lightCoverImg.value?.complete && lightCoverImg.value.naturalWidth > 0) {
    sampleCoverImage(resolvedCover.value, lightCoverImg.value)
  }
  if (darkCoverImg.value?.complete && darkCoverImg.value.naturalWidth > 0) {
    sampleCoverImage(resolvedCoverDark.value, darkCoverImg.value)
  }
}

watch([resolvedCover, resolvedCoverDark], () => {
  void nextTick(checkCompleteCovers)
})

const bodyHeroSeedColor = computed<string | null>(
  () =>
    activeAccentColor.value ||
    uiContext.value.resolveMediaMeta(activeCoverSrc.value)?.color ||
    sampledCoverColors.value[activeCoverSrc.value] ||
    null,
)

const mergedBackdropProps = computed<Record<string, unknown>>(() => ({
  surface: 'backdrop',
  ...(bodyHeroSeedColor.value ? { color: bodyHeroSeedColor.value } : {}),
  ...(props.backdropProps ?? {}),
}))

const usesPageHero = computed(
  () =>
    resolvedType.value === 'split' ||
    resolvedType.value === 'banner' ||
    resolvedType.value === 'aurora' ||
    (resolvedType.value === 'minimal' && hasCover.value),
)
const hasBodyBackdrop = computed(() =>
  Boolean(!usesPageHero.value && (slots.backdrop || bodyBackdropComponent.value)),
)
const pageHeroConfig = computed<ResolvedHero>(() => ({
  src: resolvedCover.value || resolvedCoverDark.value,
  darkSrc: resolvedCover.value && resolvedCoverDark.value ? resolvedCoverDark.value : undefined,
  alt: props.title,
  tagline: props.subtitle || undefined,
  background: props.coverBackground || undefined,
  fit: props.coverFit ?? 'cover',
  color: activeAccentColor.value || (hasCover.value ? 'auto' : false),
  pattern: resolvedPattern.value ?? 'none',
}))
const identityUrl = (url: string) => url
const displayDate = computed(() => props.formattedDate || props.date)
const displayLastUpdated = computed(() => props.formattedLastUpdated || props.lastUpdated)

const readingTimeText = computed(() => {
  if (props.readingTime === undefined || props.readingTime === null || props.readingTime === '') {
    return ''
  }
  if (typeof props.readingTime === 'number') {
    return t('readingTime', { minutes: props.readingTime })
  }
  const trimmed = props.readingTime.trim()
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return t('readingTime', { minutes: trimmed })
  }
  return trimmed
})

const viewsText = computed(() =>
  typeof props.views === 'number' && Number.isFinite(props.views)
    ? t('views', { count: props.views })
    : '',
)

const hasMeta = computed(() =>
  Boolean(displayDate.value || readingTimeText.value || viewsText.value || props.author),
)

const accentStyle = computed<Record<string, string> | undefined>(() => {
  const style: Record<string, string> = {}
  if (props.accentColor) style['--akari-article-accent'] = props.accentColor
  if (props.accentColorDark) style['--akari-article-accent-dark'] = props.accentColorDark
  return Object.keys(style).length ? style : undefined
})

const surfaceContext = inject(AKARI_ARTICLE_SURFACE_KEY, null)
const isEmbedded = computed(() => Boolean(surfaceContext?.value))

const anchorId = computed(
  () => props.sharedId || surfaceContext?.value.sharedId || uiContext.value.pagePath,
)
const anchorsEnabled = computed(() =>
  Boolean((props.sharedTransition || surfaceContext?.value.sharedTransition) && anchorId.value),
)

const surfaceAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'surface',
  kind: 'box',
  enabled: () => Boolean(anchorsEnabled.value && !isEmbedded.value),
})
const coverAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'cover',
  kind: 'media',
  enabled: () => Boolean(anchorsEnabled.value && !usesPageHero.value),
})
const titleAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'title',
  kind: 'text',
  enabled: () => Boolean(anchorsEnabled.value && !usesPageHero.value),
})
const isHeroTextless = computed(
  () =>
    usesPageHero.value &&
    (props.hideText === true ||
      (props.hideText !== false && props.heroLayout === 'image-only')),
)

const metaAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'meta',
  kind: 'text',
  enabled: () => Boolean(anchorsEnabled.value && !isHeroTextless.value),
})
const categoriesAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'categories',
  kind: 'text',
  enabled: () => Boolean(anchorsEnabled.value && !isHeroTextless.value && props.categories.length > 0),
})
const subtitleAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'subtitle',
  kind: 'content',
  enabled: () => Boolean(anchorsEnabled.value && !usesPageHero.value && Boolean(props.subtitle)),
})
const updatedAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'updated',
  kind: 'content',
  enabled: () => Boolean(anchorsEnabled.value && !isHeroTextless.value && Boolean(displayLastUpdated.value)),
})

function setAnchor(anchor: { anchorRef: { value: HTMLElement | null } }, el: unknown): void {
  anchor.anchorRef.value = el instanceof HTMLElement ? el : null
}

const mediaContainerRef = ref<HTMLElement | null>(null)
useLazyMedia(mediaContainerRef, { selector: 'img' })
</script>

<template>
  <header
    ref="headerElRef"
    class="akari-article-header"
    :class="[
      `akari-article-header--type-${resolvedType}`,
      {
        'akari-article-header--has-cover': hasCover && (resolvedType !== 'minimal' || usesPageHero),
        'akari-article-header--embedded': isEmbedded,
        'akari-article-header--page-hero': usesPageHero,
      },
    ]"
    :style="accentStyle"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-embedded="isEmbedded ? 'true' : undefined"
    :data-akari-energy="resolvedType === 'aurora' ? '' : undefined"
  >
    <div
      v-if="!isEmbedded"
      :ref="(el) => setAnchor(surfaceAnchor, el)"
      class="akari-article-header__surface"
      aria-hidden="true"
    ></div>

    <PageHero
      v-if="usesPageHero"
      :hero="pageHeroConfig"
      :title="props.title"
      :type="resolvedType as PageHeroType"
      :layout="props.heroLayout"
      :align="props.heroAlign"
      :scrim="props.heroScrim"
      :height="props.heroHeight"
      :hide-text="props.hideText"
      :scheme="effectiveScheme"
      :pattern="resolvedPattern"
      :backdrop="forwardedPageHeroBackdrop"
      :backdrop-props="props.backdropProps"
      :embedded="true"
      :shared-id="anchorId"
      :shared-transition="anchorsEnabled"
      :resolve-image-url="identityUrl"
      class="akari-article-header__hero"
    >
      <template v-if="$slots.backdrop" #backdrop="slotProps">
        <slot name="backdrop" v-bind="slotProps" />
      </template>
      <template v-if="props.categories.length" #eyebrow>
        <div
          :ref="(el) => setAnchor(categoriesAnchor, el)"
          class="akari-article-header__categories akari-article-header__hero-categories"
        >
          <button
            v-for="category in props.categories"
            :key="category"
            type="button"
            class="akari-article-header__chip"
            @click="emit('selectCategory', category)"
          >
            <m3e-icon name="tag" aria-hidden="true"></m3e-icon>
            <span>{{ category }}</span>
          </button>
        </div>
      </template>

      <template v-if="hasMeta || displayLastUpdated" #actions>
        <div class="akari-article-header__hero-meta">
          <div
            v-if="hasMeta"
            :ref="(el) => setAnchor(metaAnchor, el)"
            class="akari-article-header__meta"
          >
            <span v-if="displayDate" class="akari-article-header__meta-item">
              <m3e-icon name="calendar_today" aria-hidden="true"></m3e-icon>
              <time v-if="props.date" :datetime="props.date">{{ displayDate }}</time>
              <span v-else>{{ displayDate }}</span>
            </span>
            <span v-if="readingTimeText" class="akari-article-header__meta-item">
              <m3e-icon name="schedule" aria-hidden="true"></m3e-icon>
              <span>{{ readingTimeText }}</span>
            </span>
            <span v-if="viewsText" class="akari-article-header__meta-item">
              <m3e-icon name="visibility" aria-hidden="true"></m3e-icon>
              <span>{{ viewsText }}</span>
            </span>
            <span v-if="props.author" class="akari-article-header__meta-item">
              <span>{{ t('byAuthor', { author: props.author }) }}</span>
            </span>
          </div>

          <p
            v-if="displayLastUpdated"
            :ref="(el) => setAnchor(updatedAnchor, el)"
            class="akari-article-header__updated"
          >
            <m3e-icon name="schedule" aria-hidden="true"></m3e-icon>
            <time v-if="props.lastUpdated" :datetime="props.lastUpdated">
              {{ t('lastUpdated', { date: displayLastUpdated }) }}
            </time>
            <span v-else>{{ t('lastUpdated', { date: displayLastUpdated }) }}</span>
          </p>
        </div>
      </template>
    </PageHero>

    <template v-else>
      <div
        v-if="hasCover && resolvedType !== 'minimal'"
        :ref="(el) => setAnchor(coverAnchor, el)"
        class="akari-article-header__media"
        data-akari-media="managed"
      >
        <div ref="mediaContainerRef" class="akari-article-header__media-inner">
          <img
            v-if="resolvedCover"
            ref="lightCoverImg"
            class="akari-article-header__cover"
            :class="{ 'akari-article-header__cover--light': Boolean(resolvedCoverDark) }"
            :src="resolvedCover"
            :alt="props.title"
            loading="eager"
            :decoding="anchorsEnabled ? 'sync' : 'async'"
            @load="onLightCoverLoad"
          />
          <img
            v-if="resolvedCoverDark"
            ref="darkCoverImg"
            class="akari-article-header__cover akari-article-header__cover--dark"
            :src="resolvedCoverDark"
            :alt="props.title"
            loading="eager"
            :decoding="anchorsEnabled ? 'sync' : 'async'"
            @load="onDarkCoverLoad"
          />
        </div>
      </div>

      <div
        class="akari-article-header__body"
        :data-akari-backdrop-host="hasBodyBackdrop ? '' : undefined"
        :data-has-backdrop="hasBodyBackdrop ? 'true' : undefined"
      >
        <div v-if="hasBodyBackdrop" class="akari-article-header__text-plate" aria-hidden="true">
          <slot name="backdrop" :backdrop-props="mergedBackdropProps">
            <component
              :is="bodyBackdropComponent"
              v-if="bodyBackdropComponent"
              class="akari-article-header__backdrop"
              v-bind="mergedBackdropProps"
              aria-hidden="true"
            />
          </slot>
        </div>

        <div
          v-if="props.categories.length"
          :ref="(el) => setAnchor(categoriesAnchor, el)"
          class="akari-article-header__categories"
        >
          <button
            v-for="category in props.categories"
            :key="category"
            type="button"
            class="akari-article-header__chip"
            @click="emit('selectCategory', category)"
          >
            <m3e-icon name="tag" aria-hidden="true"></m3e-icon>
            <span>{{ category }}</span>
          </button>
        </div>

        <h1 :ref="(el) => setAnchor(titleAnchor, el)" class="akari-article-header__title" tabindex="-1">
          {{ props.title }}
        </h1>

        <p
          v-if="props.subtitle"
          :ref="(el) => setAnchor(subtitleAnchor, el)"
          class="akari-article-header__subtitle"
        >
          {{ props.subtitle }}
        </p>

        <div v-if="hasMeta" :ref="(el) => setAnchor(metaAnchor, el)" class="akari-article-header__meta">
          <span v-if="displayDate" class="akari-article-header__meta-item">
            <m3e-icon name="calendar_today" aria-hidden="true"></m3e-icon>
            <time v-if="props.date" :datetime="props.date">{{ displayDate }}</time>
            <span v-else>{{ displayDate }}</span>
          </span>
          <span v-if="readingTimeText" class="akari-article-header__meta-item">
            <m3e-icon name="schedule" aria-hidden="true"></m3e-icon>
            <span>{{ readingTimeText }}</span>
          </span>
          <span v-if="viewsText" class="akari-article-header__meta-item">
            <m3e-icon name="visibility" aria-hidden="true"></m3e-icon>
            <span>{{ viewsText }}</span>
          </span>
          <span v-if="props.author" class="akari-article-header__meta-item">
            <span>{{ t('byAuthor', { author: props.author }) }}</span>
          </span>
        </div>

        <p
          v-if="displayLastUpdated"
          :ref="(el) => setAnchor(updatedAnchor, el)"
          class="akari-article-header__updated"
        >
          <m3e-icon name="schedule" aria-hidden="true"></m3e-icon>
          <time v-if="props.lastUpdated" :datetime="props.lastUpdated">
            {{ t('lastUpdated', { date: displayLastUpdated }) }}
          </time>
          <span v-else>{{ t('lastUpdated', { date: displayLastUpdated }) }}</span>
        </p>
      </div>
    </template>
  </header>
</template>

<style scoped>
.akari-article-header {
  --_accent: var(--akari-article-accent, var(--md-sys-color-primary, #6750a4));
  --_header-radius: var(--akari-article-surface-radius, var(--md-sys-shape-corner-extra-large, 28px));
  --_media-inset: var(--akari-article-media-inset, 10px);
  --_media-radius: max(16px, calc(var(--_header-radius) - var(--_media-inset)));
  position: relative;
  display: flex;
  flex-direction: column;
  margin-block: 0 28px;
  border-radius: var(--_header-radius);
  color: var(--md-sys-color-on-surface, #1d1b20);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-header {
  --_accent: var(
    --akari-article-accent-dark,
    var(--akari-article-accent, var(--md-sys-color-primary, #d0bcff))
  );
}

.akari-article-header__surface {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  pointer-events: none;
}

.akari-article-header--type-cover .akari-article-header__surface {
  background: color-mix(in oklab, var(--_accent) 7%, var(--md-sys-color-surface-container-low, #f7f2fa));
  border: 1px solid transparent;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-header--type-cover
  .akari-article-header__surface {
  background: color-mix(in oklab, var(--_accent) 10%, var(--md-sys-color-surface-container-low, #1d1b20));
}

.akari-article-header--page-hero:not(.akari-article-header--embedded) .akari-article-header__surface {
  background: color-mix(in oklab, var(--_accent) 4%, var(--md-sys-color-surface-container-low, #f7f2fa));
  border: 1px solid transparent;
}

.akari-article-header__hero {
  position: relative;
  z-index: 1;
  --akari-ui-hero-text-color: color-mix(
    in oklab,
    var(--_accent) 9%,
    var(--md-sys-color-surface-container, #f3edf7)
  );
  --akari-ui-hero-media-color: color-mix(
    in oklab,
    var(--_accent) 16%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-header__hero {
  --akari-ui-hero-text-color: color-mix(
    in oklab,
    var(--_accent) 12%,
    var(--md-sys-color-surface-container, #211f26)
  );
  --akari-ui-hero-media-color: color-mix(
    in oklab,
    var(--_accent) 18%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
}

.akari-article-header--type-aurora {
  --akari-energy-source: var(--_accent);
}

.akari-article-header--type-aurora .akari-article-header__hero {
  --akari-ui-hero-energy: var(--_accent);
  --akari-ui-hero-text-color: var(--md-sys-color-surface-container-low, #f7f2fa);
  --akari-ui-hero-media-color: color-mix(
    in oklab,
    var(--_accent) 8%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-header--type-aurora
  .akari-article-header__hero {
  --akari-ui-hero-text-color: var(--md-sys-color-surface-container, #211f26);
  --akari-ui-hero-media-color: color-mix(
    in oklab,
    var(--_accent) 10%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
}

.akari-article-header__hero-categories {
  margin-block-end: 16px;
}

.akari-article-header__hero-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  inline-size: 100%;
}

.akari-article-header__hero[data-hero-align='center'] .akari-article-header__hero-meta {
  align-items: center;
}

.akari-article-header__hero[data-hero-align='center'] .akari-article-header__meta {
  justify-content: center;
}

.akari-article-header__hero[data-hero-align='center'] .akari-article-header__updated {
  align-self: center;
}

.akari-article-header__hero[data-hero-align='end'] .akari-article-header__hero-meta {
  align-items: flex-end;
}

.akari-article-header__hero[data-hero-align='end'] .akari-article-header__meta {
  justify-content: flex-end;
}

.akari-article-header__hero[data-hero-align='end'] .akari-article-header__updated {
  align-self: flex-end;
}

.akari-article-header__hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']
  .akari-article-header__meta,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-header__hero[data-hero-layout='full-bleed']:not([data-hero-scrim='light'])
  .akari-article-header__meta,
.akari-article-header__hero[data-hero-layout='full-bleed'][data-scheme='dark']:not([data-hero-scrim='light'])
  .akari-article-header__meta {
  color: color-mix(in oklab, #f8f6fc 86%, transparent);
  text-shadow: 0 1px 10px color-mix(in oklab, #000000 45%, transparent);
}

.akari-article-header__hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']
  .akari-article-header__updated,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-header__hero[data-hero-layout='full-bleed']:not([data-hero-scrim='light'])
  .akari-article-header__updated,
.akari-article-header__hero[data-hero-layout='full-bleed'][data-scheme='dark']:not([data-hero-scrim='light'])
  .akari-article-header__updated {
  background: color-mix(in oklab, #0c0a12 52%, transparent);
  color: color-mix(in oklab, #f8f6fc 90%, transparent);
}

.akari-article-header__hero[data-hero-layout='full-bleed'][data-hero-scrim='light']
  .akari-article-header__meta,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-header__hero[data-hero-layout='full-bleed'][data-hero-scrim='light']
  .akari-article-header__meta {
  color: color-mix(in oklab, #1d1b20 82%, transparent);
  text-shadow: none;
}

.akari-article-header__hero[data-hero-layout='full-bleed'][data-hero-scrim='light']
  .akari-article-header__updated,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-header__hero[data-hero-layout='full-bleed'][data-hero-scrim='light']
  .akari-article-header__updated {
  background: color-mix(in oklab, #f8f5fc 72%, transparent);
  color: #1d1b20;
}

.akari-article-header--type-cover {
  overflow: hidden;
}

.akari-article-header--embedded {
  margin-block: 0;
  border-radius: 0;
  background: transparent;
}

.akari-article-header--type-cover .akari-article-header__media {
  margin: var(--_media-inset) var(--_media-inset) 0;
  border-radius: var(--_media-radius);
}

.akari-article-header--type-cover .akari-article-header__body {
  padding: 20px 28px 24px;
}

.akari-article-header--embedded.akari-article-header--type-cover .akari-article-header__body {
  padding-block-end: 8px;
}

.akari-article-header--embedded.akari-article-header--type-editorial .akari-article-header__body,
.akari-article-header--embedded.akari-article-header--type-minimal .akari-article-header__body {
  padding: 24px 28px 8px;
}

.akari-article-header--type-editorial {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.akari-article-header--type-editorial .akari-article-header__media {
  order: 2;
  border-radius: var(--_media-radius);
  overflow: hidden;
  border: 1px solid transparent;
}

.akari-article-header--embedded.akari-article-header--type-editorial .akari-article-header__media {
  margin: 0 28px 8px;
}

.akari-article-header--type-minimal .akari-article-header__body {
  padding: 0;
}

.akari-article-header__media {
  position: relative;
  z-index: 1;
  overflow: hidden;
  aspect-ratio: 21 / 9;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
}

.akari-article-header__media-inner {
  inline-size: 100%;
  block-size: 100%;
}

.akari-article-header__cover {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  margin: 0;
  border-radius: 0;
  object-fit: cover;
}

.akari-article-header__cover--dark {
  display: none;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-header__cover--light {
  display: none;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-header__cover--dark {
  display: block;
}

.akari-article-header__body {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.akari-article-header__body[data-has-backdrop='true'] {
  isolation: isolate;
  overflow: hidden;
  border-radius: var(--_media-radius);
}

.akari-article-header--type-cover .akari-article-header__body[data-has-backdrop='true'] {
  margin: var(--_media-inset);
  padding: 20px 24px;
}

.akari-article-header--type-editorial .akari-article-header__body[data-has-backdrop='true'],
.akari-article-header--type-minimal .akari-article-header__body[data-has-backdrop='true'] {
  padding: 24px 28px;
}

.akari-article-header--embedded.akari-article-header--type-editorial
  .akari-article-header__body[data-has-backdrop='true'],
.akari-article-header--embedded.akari-article-header--type-minimal
  .akari-article-header__body[data-has-backdrop='true'] {
  margin: var(--_media-inset) 24px 8px;
  padding: 24px 28px;
}

.akari-article-header__text-plate {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
}

.akari-article-header__backdrop {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  border-radius: inherit;
  pointer-events: none;
}

.akari-article-header__categories {
  position: relative;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  inline-size: fit-content;
  max-inline-size: 100%;
}

.akari-article-header__chip {
  position: relative;
  z-index: 1;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 12px;
  border: 1px solid transparent;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background-color: color-mix(
    in oklab,
    var(--_accent) 12%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  color: var(--_accent);
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 16px;
  cursor: pointer;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 50%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 4%, transparent),
    0 1px 3px -2px color-mix(in oklab, var(--_accent) 10%, transparent);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    border-color var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    color var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 320ms cubic-bezier(0.38, 1.21, 0.22, 1));
}

.akari-article-header__chip:hover {
  background-color: color-mix(
    in oklab,
    var(--_accent) 20%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  border-color: transparent;
  transform: translate3d(0, -1.5px, 0);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 66%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent),
    0 4px 12px -4px color-mix(in oklab, var(--_accent) 26%, transparent);
}

.akari-article-header__chip:active {
  transform: translate3d(0, 0, 0) scale(0.96);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 36%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, transparent),
    0 1px 2px -1px color-mix(in oklab, var(--_accent) 12%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-header__chip {
  background-color: color-mix(
    in oklab,
    var(--_accent) 16%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  border-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 32%, transparent),
    0 1px 3px -2px color-mix(in oklab, #000000 30%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-header__chip:hover {
  background-color: color-mix(
    in oklab,
    var(--_accent) 24%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  border-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 24%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 38%, transparent),
    0 4px 12px -4px color-mix(in oklab, var(--_accent) 28%, color-mix(in oklab, #000000 30%, transparent));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-header__chip:active {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 12%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 40%, transparent),
    0 1px 2px -1px color-mix(in oklab, #000000 32%, transparent);
}

.akari-article-header--type-aurora .akari-article-header__chip {
  border-color: transparent;
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base) 13%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 10%, color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent)),
    0 1px 4px -2px color-mix(in oklab, var(--akari-energy-base) 12%, transparent);
}

.akari-article-header--type-aurora .akari-article-header__chip::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(
    135deg var(--akari-in-oklab),
    color-mix(in oklab, var(--akari-energy-base) 12%, transparent),
    color-mix(in oklab, var(--akari-energy-shift) 18%, transparent)
  );
  opacity: 0;
  transition: opacity var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-article-header--type-aurora .akari-article-header__chip:hover {
  border-color: transparent;
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift) 21%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  transform: translate3d(0, -1.5px, 0);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 88%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-shift) 16%, color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent)),
    0 5px 14px -4px color-mix(in oklab, var(--akari-energy-shift) 34%, transparent);
}

.akari-article-header--type-aurora .akari-article-header__chip:hover::before {
  opacity: 1;
}

.akari-article-header--type-aurora .akari-article-header__chip:focus-visible::before {
  opacity: 0.85;
}

.akari-article-header--type-aurora .akari-article-header__chip:active {
  transform: translate3d(0, 0, 0) scale(0.96);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 54%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 14%, color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent)),
    0 1px 3px -2px color-mix(in oklab, var(--akari-energy-base) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-header--type-aurora
  .akari-article-header__chip {
  border-color: transparent;
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base) 18%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 20%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 38%, transparent),
    0 2px 6px -2px color-mix(in oklab, #000000 36%, var(--akari-energy-base) 8%);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-header--type-aurora
  .akari-article-header__chip:hover {
  border-color: transparent;
  background-color: color-mix(
    in oklab,
    var(--akari-energy-shift) 26%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 30%, var(--akari-energy-shift) 12%),
    inset 0 -1px 1px color-mix(in oklab, #000000 44%, transparent),
    0 6px 16px -4px color-mix(in oklab, var(--akari-energy-shift) 34%, color-mix(in oklab, #000000 34%, transparent));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-header--type-aurora
  .akari-article-header__chip:active {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 14%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 46%, transparent),
    0 1px 4px -2px color-mix(in oklab, #000000 38%, transparent);
}

.akari-article-header__chip:focus-visible {
  outline: 2px solid var(--_accent);
  outline-offset: 2px;
}

.akari-article-header__chip m3e-icon {
  --m3e-icon-size: 14px;
}

.akari-article-header__title {
  position: relative;
  z-index: 1;
  margin: 0;
  inline-size: fit-content;
  max-inline-size: 100%;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: clamp(1.75rem, 3.4vw, 2.75rem);
  font-weight: 600;
  line-height: 1.18;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.akari-article-header__title:focus-visible {
  outline: 2px solid var(--_accent);
  outline-offset: 4px;
  border-radius: 6px;
}

.akari-article-header__subtitle {
  position: relative;
  z-index: 1;
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 1.0625rem;
  line-height: 1.5;
}

.akari-article-header__meta {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  inline-size: fit-content;
  max-inline-size: 100%;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 13px;
  line-height: 20px;
}

.akari-article-header__meta-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.akari-article-header__meta-item m3e-icon {
  --m3e-icon-size: 16px;
}

.akari-article-header__updated {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  margin: 4px 0 0;
  padding: 6px 12px;
  border-radius: var(--md-sys-shape-corner-small, 8px);
  background: color-mix(in oklab, var(--_accent) 10%, var(--md-sys-color-surface-container, #f3edf7));
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 12px;
  line-height: 18px;
}

.akari-article-header__updated m3e-icon {
  --m3e-icon-size: 15px;
  color: var(--_accent);
}

@media (max-width: 640px) {
  .akari-article-header--type-cover .akari-article-header__body {
    padding: 18px 20px;
  }

  .akari-article-header--embedded.akari-article-header--type-editorial .akari-article-header__media {
    margin-inline: 20px;
  }

  .akari-article-header__media {
    aspect-ratio: 16 / 9;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-article-header__chip,
  .akari-article-header--type-aurora .akari-article-header__chip::before {
    transition: none;
  }

  .akari-article-header__chip:hover,
  .akari-article-header__chip:active,
  .akari-article-header--type-aurora .akari-article-header__chip:hover,
  .akari-article-header--type-aurora .akari-article-header__chip:active {
    transform: none;
  }
}

@media (forced-colors: active) {
  .akari-article-header--type-aurora .akari-article-header__chip::before {
    display: none;
  }

  .akari-article-header--type-cover .akari-article-header__surface,
  .akari-article-header--page-hero:not(.akari-article-header--embedded) .akari-article-header__surface,
  .akari-article-header--type-editorial .akari-article-header__media {
    border-color: CanvasText;
  }

  .akari-article-header__chip,
  .akari-article-header__chip:hover {
    border: 1px solid ButtonText;
    background-color: Canvas;
    color: ButtonText;
    box-shadow: none;
  }
}
</style>
