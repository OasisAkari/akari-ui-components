<script lang="ts">
export type PostCardType = 'elevated' | 'filled' | 'outlined' | 'luminous'
export type PostCardCoverPosition = 'top' | 'side' | 'end' | 'overlay'

export interface PostCardNavigatePayload {
  url: string
  sharedId: string
  event: MouseEvent
}

export type PostCardProps = {
  title: string
  url?: string
  excerpt?: string
  date?: string
  formattedDate?: string
  categories?: readonly string[]
  cover?: string
  coverDark?: string
  accentColor?: string
  accentColorDark?: string
  views?: number
  readingTime?: string | number
  pinned?: boolean
  sharedId?: string
  sharedTransition?: boolean
  type?: PostCardType
  coverPosition?: PostCardCoverPosition
}

const POST_CARD_TYPES = ['elevated', 'filled', 'outlined', 'luminous'] as const
const POST_CARD_COVER_POSITIONS = ['top', 'side', 'end', 'overlay'] as const
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/tag'
import '@m3e/icons/outlined/calendar_today'
import '@m3e/icons/outlined/schedule'
import '@m3e/icons/outlined/visibility'
import '@m3e/icons/outlined/article'

import { computed, ref, useSlots, type ComponentPublicInstance } from 'vue'
import {
  isExternalUrl,
  isSafeUrl,
  useComponentI18n,
  useUiContext,
  useUiVariant,
} from '../core'
import { useSharedAnchor } from '../motion'
import { useLazyMedia } from '../primitives'
import { BLOG_POST_CARD_LOCALES } from './i18n'

const props = withDefaults(defineProps<PostCardProps>(), {
  url: '',
  excerpt: '',
  date: '',
  formattedDate: '',
  categories: () => [],
  cover: '',
  coverDark: '',
  accentColor: '',
  accentColorDark: '',
  views: undefined,
  readingTime: undefined,
  pinned: false,
  sharedId: '',
  sharedTransition: false,
})

const emit = defineEmits<{
  navigate: [payload: PostCardNavigatePayload]
  selectCategory: [category: string]
}>()

const slots = useSlots()
const uiContext = useUiContext()
const variant = useUiVariant(
  'PostCard',
  {
    get type() {
      return props.type
    },
    get coverPosition() {
      return props.coverPosition
    },
  },
  { type: 'elevated', coverPosition: 'top' },
  { type: POST_CARD_TYPES, coverPosition: POST_CARD_COVER_POSITIONS },
)
const resolvedType = computed<PostCardType>(() => variant.value.type)
const resolvedCoverPosition = computed<PostCardCoverPosition>(() => variant.value.coverPosition)
const { t } = useComponentI18n('blogPostCard', BLOG_POST_CARD_LOCALES)

function resolveLink(raw?: string): { href: string; external: boolean } | null {
  const trimmed = raw?.trim() ?? ''
  if (!trimmed || !isSafeUrl(trimmed)) return null
  const external = isExternalUrl(trimmed)
  return {
    href: external ? trimmed : uiContext.value.resolveUrl(trimmed),
    external,
  }
}

function resolveMediaUrl(raw?: string): string | null {
  const trimmed = raw?.trim() ?? ''
  if (!trimmed || !isSafeUrl(trimmed)) return null
  return isExternalUrl(trimmed) ? trimmed : uiContext.value.resolveUrl(trimmed)
}

const resolvedLink = computed(() => resolveLink(props.url))
const resolvedCover = computed(() => resolveMediaUrl(props.cover))
const resolvedCoverDark = computed(() => resolveMediaUrl(props.coverDark))
const hasCover = computed(() => Boolean(resolvedCover.value))
const hasDualCover = computed(() => Boolean(resolvedCover.value && resolvedCoverDark.value))

const displayDate = computed(() => props.formattedDate || props.date)
const readingTimeLabel = computed(() => {
  if (props.readingTime === undefined || props.readingTime === '') return ''
  if (typeof props.readingTime === 'number') {
    return t('readingTime', { minutes: props.readingTime })
  }
  return props.readingTime
})
const viewsLabel = computed(() => {
  if (props.views === undefined || !Number.isFinite(props.views)) return ''
  return t('views', { count: props.views })
})

const accentStyle = computed<Record<string, string> | undefined>(() => {
  const style: Record<string, string> = {}
  if (props.accentColor) style['--akari-post-accent'] = props.accentColor
  if (props.accentColorDark) style['--akari-post-accent-dark'] = props.accentColorDark
  return Object.keys(style).length ? style : undefined
})

const resolvedSharedId = computed(() => props.sharedId || resolvedLink.value?.href || '')
const sharedEnabled = computed(() => Boolean(props.sharedTransition && resolvedSharedId.value))

const surfaceAnchor = useSharedAnchor({
  id: resolvedSharedId,
  slot: 'surface',
  kind: 'box',
  enabled: sharedEnabled,
})
const coverAnchor = useSharedAnchor({
  id: resolvedSharedId,
  slot: 'cover',
  kind: 'media',
  enabled: sharedEnabled,
})
const titleAnchor = useSharedAnchor({
  id: resolvedSharedId,
  slot: 'title',
  kind: 'text',
  enabled: sharedEnabled,
})
const metaAnchor = useSharedAnchor({
  id: resolvedSharedId,
  slot: 'meta',
  kind: 'text',
  enabled: sharedEnabled,
})
const categoriesAnchor = useSharedAnchor({
  id: resolvedSharedId,
  slot: 'categories',
  kind: 'text',
  enabled: () => Boolean(sharedEnabled.value && props.categories.length > 0),
})
const hasContentBlock = computed(() => Boolean(props.excerpt || slots.footer))
const contentAnchor = useSharedAnchor({
  id: resolvedSharedId,
  slot: 'content',
  kind: 'content',
  enabled: () => Boolean(sharedEnabled.value && hasContentBlock.value),
})

const mediaRef = ref<HTMLElement | null>(null)
useLazyMedia(mediaRef)

function toElement(el: Element | ComponentPublicInstance | null): HTMLElement | null {
  return el instanceof HTMLElement ? el : null
}

function setSurfaceRef(el: Element | ComponentPublicInstance | null): void {
  surfaceAnchor.anchorRef.value = toElement(el)
}

function setCoverRef(el: Element | ComponentPublicInstance | null): void {
  const htmlEl = toElement(el)
  coverAnchor.anchorRef.value = htmlEl
  mediaRef.value = htmlEl
}

function setTitleRef(el: Element | ComponentPublicInstance | null): void {
  titleAnchor.anchorRef.value = toElement(el)
}

function setMetaRef(el: Element | ComponentPublicInstance | null): void {
  metaAnchor.anchorRef.value = toElement(el)
}

function setCategoriesRef(el: Element | ComponentPublicInstance | null): void {
  categoriesAnchor.anchorRef.value = toElement(el)
}

function setContentRef(el: Element | ComponentPublicInstance | null): void {
  contentAnchor.anchorRef.value = toElement(el)
}

function onNavigate(event: MouseEvent): void {
  const link = resolvedLink.value
  if (!link || link.external) return
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return
  }
  emit('navigate', {
    url: link.href,
    sharedId: resolvedSharedId.value,
    event,
  })
}

function onCategoryClick(category: string): void {
  emit('selectCategory', category)
}
</script>

<template>
  <article
    class="akari-post-card"
    :class="[
      `akari-post-card--type-${resolvedType}`,
      `akari-post-card--cover-${resolvedCoverPosition}`,
      {
        'akari-post-card--has-cover': hasCover,
        'akari-post-card--dual-cover': hasDualCover,
        'akari-post-card--pinned': props.pinned,
        'akari-post-card--clickable': Boolean(resolvedLink),
      },
    ]"
    :data-type="resolvedType"
    :data-cover-position="resolvedCoverPosition"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
    :style="accentStyle"
  >
    <div
      :ref="setSurfaceRef"
      class="akari-post-card__surface"
      :data-akari-energy-surface="resolvedType === 'luminous' ? '' : undefined"
      aria-hidden="true"
    ></div>

    <div v-if="hasCover" :ref="setCoverRef" class="akari-post-card__media" data-akari-media="managed">
      <img
        class="akari-post-card__cover akari-post-card__cover--light"
        :src="resolvedCover!"
        :alt="props.title"
        :loading="sharedEnabled ? 'eager' : 'lazy'"
        :decoding="sharedEnabled ? 'sync' : 'async'"
      />
      <img
        v-if="hasDualCover"
        class="akari-post-card__cover akari-post-card__cover--dark"
        :src="resolvedCoverDark!"
        :alt="props.title"
        :loading="sharedEnabled ? 'eager' : 'lazy'"
        :decoding="sharedEnabled ? 'sync' : 'async'"
      />
    </div>

    <div class="akari-post-card__body">
      <div
        v-if="props.pinned || displayDate || readingTimeLabel || viewsLabel"
        :ref="setMetaRef"
        class="akari-post-card__meta"
      >
        <span v-if="props.pinned" class="akari-post-card__pinned">
          <m3e-icon name="article" aria-hidden="true"></m3e-icon>
          {{ t('pinned') }}
        </span>
        <span v-if="displayDate" class="akari-post-card__meta-item">
          <m3e-icon name="calendar_today" aria-hidden="true"></m3e-icon>
          <time v-if="props.date" :datetime="props.date">{{ displayDate }}</time>
          <span v-else>{{ displayDate }}</span>
        </span>
        <span v-if="readingTimeLabel" class="akari-post-card__meta-item">
          <m3e-icon name="schedule" aria-hidden="true"></m3e-icon>
          {{ readingTimeLabel }}
        </span>
        <span v-if="viewsLabel" class="akari-post-card__meta-item">
          <m3e-icon name="visibility" aria-hidden="true"></m3e-icon>
          {{ viewsLabel }}
        </span>
      </div>

      <h2 class="akari-post-card__title">
        <a
          v-if="resolvedLink"
          class="akari-post-card__link"
          :href="resolvedLink.href"
          :target="resolvedLink.external ? '_blank' : undefined"
          :rel="resolvedLink.external ? 'noreferrer noopener' : undefined"
          @click="onNavigate"
        >
          <span :ref="setTitleRef" class="akari-post-card__title-text">{{ props.title }}</span>
        </a>
        <span v-else :ref="setTitleRef" class="akari-post-card__title-text">{{ props.title }}</span>
      </h2>

      <div v-if="props.excerpt" :ref="setContentRef" class="akari-post-card__content">
        <p class="akari-post-card__excerpt">
          {{ props.excerpt }}
        </p>
      </div>

      <div
        v-if="props.categories.length > 0 || $slots.footer"
        class="akari-post-card__footer"
      >
        <div
          v-if="props.categories.length > 0"
          :ref="setCategoriesRef"
          class="akari-post-card__categories"
        >
          <button
            v-for="category in props.categories"
            :key="category"
            type="button"
            class="akari-post-card__chip"
            @click.stop.prevent="onCategoryClick(category)"
          >
            <m3e-icon name="tag" aria-hidden="true"></m3e-icon>
            <span>{{ category }}</span>
          </button>
        </div>
        <div
          v-if="$slots.footer"
          :ref="!props.excerpt ? setContentRef : undefined"
          class="akari-post-card__extra"
        >
          <slot name="footer" />
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.akari-post-card {
  --akari-post-card-radius: var(--akari-ui-surface-radius, var(--md-sys-shape-corner-large, 20px));
  --akari-post-card-accent: var(--akari-post-accent, var(--md-sys-color-primary, #6750a4));
  --akari-post-card-side-width: clamp(180px, 34%, 300px);
  --akari-post-card-side-aspect: 4 / 3;
  --akari-post-card-title-size: 19px;
  --akari-post-card-body-padding: 18px 20px;
  --akari-post-card-excerpt-lines: 3;
  --_media-inset: var(--akari-post-card-media-inset, 0px);
  --_media-radius: max(12px, calc(var(--akari-post-card-radius) - var(--_media-inset)));
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  border-radius: var(--akari-post-card-radius);
  background: transparent;
  color: var(--md-sys-color-on-surface, #1d1b20);
  overflow: visible;
  transition: transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-post-card {
  --akari-post-card-accent: var(
    --akari-post-accent-dark,
    var(--akari-post-accent, var(--md-sys-color-primary, #d0bcff))
  );
}

.akari-post-card__surface {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  background: var(--md-sys-color-surface-container, #f3edf7);
  border: none;
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    border-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

.akari-post-card:not(.akari-post-card--type-luminous) .akari-post-card__surface::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  box-shadow:
    0 14px 32px -8px color-mix(
      in oklab,
      var(--akari-post-card-accent) 20%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 16%, transparent)
    ),
    0 6px 14px -4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 10%, transparent);
  transition: opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card:not(.akari-post-card--type-luminous)
  .akari-post-card__surface::after {
  box-shadow:
    0 16px 36px -8px color-mix(in oklab, var(--md-sys-color-shadow, #000) 52%, transparent),
    0 6px 16px -4px color-mix(
      in oklab,
      var(--akari-post-card-accent) 22%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 34%, transparent)
    );
}

.akari-post-card--type-elevated .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 5%,
    var(--md-sys-color-surface-container, #f3edf7)
  );
  border: none;
  box-shadow:
    0 1px 3px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent),
    0 4px 12px -4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-elevated
  .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 7%,
    var(--md-sys-color-surface-container, #211f26)
  );
  box-shadow:
    0 1px 3px color-mix(in oklab, var(--md-sys-color-shadow, #000) 18%, transparent),
    0 4px 12px -4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 24%, transparent);
}

.akari-post-card--type-filled .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 9%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
  border: none;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-filled
  .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 12%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
}

.akari-post-card--type-outlined {
  --_media-inset: var(--akari-post-card-media-inset, 1px);
}

.akari-post-card--type-outlined .akari-post-card__surface {
  background: var(--md-sys-color-surface, #fef7ff);
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-outlined
  .akari-post-card__surface {
  background: var(--md-sys-color-surface, #141218);
}

/* Variant: luminous (borderless outward energy + cursor-driven 3D emboss) */
.akari-post-card--type-luminous {
  --akari-energy-source: var(--akari-post-card-accent);
  --akari-energy-radius: var(--akari-post-card-radius);
  --_media-inset: var(--akari-post-card-media-inset, 0px);
}

.akari-post-card--type-luminous .akari-post-card__surface {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-rim-x: inherit;
  --akari-light-rim-y: inherit;
  --akari-light-rx: inherit;
  --akari-light-ry: inherit;
  --akari-light-soft: inherit;
  --akari-light-edge-x: inherit;
  --akari-light-edge-y: inherit;
  --akari-light-alpha: inherit;
  --akari-light-mid: inherit;
  --akari-light-sheen: inherit;
  --akari-light-opacity: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
  position: absolute;
  inset: 0;
  z-index: -1;
  border: none;
  background: transparent;
}

.akari-post-card--type-luminous.akari-post-card--has-cover .akari-post-card__surface {
  --akari-energy-soft-scale: 0.65;
}

.akari-post-card--type-luminous.akari-post-card--has-cover[data-akari-lit-hover]::before {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-soft: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
  --_lit-shift: color-mix(
    in oklab,
    var(--akari-energy-shift),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--akari-energy-spark),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  pointer-events: none;
  background: radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 4.2%), transparent) 0%,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 3.5%), transparent) 28%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 2.1%), transparent) 56%,
      color-mix(in oklab, var(--akari-energy-base) calc(var(--akari-light-soft, 0) * 0.8%), transparent) 80%,
      transparent 100%
    ) calc(var(--akari-light-x, -999px) - 320px)
      calc(var(--akari-light-y, -999px) - 320px) / 640px 640px no-repeat;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous.akari-post-card--has-cover[data-akari-lit-hover]::before {
  background: radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 5.5%), transparent) 0%,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 4.6%), transparent) 28%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 2.7%), transparent) 56%,
      color-mix(in oklab, var(--akari-energy-base) calc(var(--akari-light-soft, 0) * 1.0%), transparent) 80%,
      transparent 100%
    ) calc(var(--akari-light-x, -999px) - 320px)
      calc(var(--akari-light-y, -999px) - 320px) / 640px 640px no-repeat;
}

.akari-post-card--type-luminous.akari-post-card--has-cover[data-akari-lit-active]::after {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-rim-x: inherit;
  --akari-light-rim-y: inherit;
  --akari-light-rx: inherit;
  --akari-light-ry: inherit;
  --akari-light-alpha: inherit;
  --akari-light-mid: inherit;
  --akari-light-sheen: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
  --_lit-shift: color-mix(
    in oklab,
    var(--akari-energy-shift),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--akari-energy-spark),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  --_lit-bevel-hi: color-mix(
    in oklab,
    #ffffff var(--akari-energy-bevel-white, 54%),
    var(--_lit-shift)
  );
  --_lit-bevel-shoulder: color-mix(
    in oklab,
    #ffffff var(--akari-energy-bevel-shoulder-white, 36%),
    var(--_lit-shift)
  );
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  box-sizing: border-box;
  padding: 1.5px;
  border-radius: inherit;
  pointer-events: none;
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  background: radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-bevel-hi) var(--akari-light-alpha, 0%), transparent) 0%,
      color-mix(in oklab, var(--_lit-bevel-shoulder) calc(var(--akari-light-alpha, 0%) * 0.9), transparent) 22%,
      color-mix(in oklab, var(--_lit-shift) var(--akari-light-mid, 0%), transparent) 48%,
      color-mix(in oklab, var(--_lit-spark) var(--akari-light-sheen, 0%), transparent) 74%,
      transparent 100%
    ) calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - var(--akari-light-rx, 136px) * 1.15)
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - var(--akari-light-ry, 136px) * 1.15) /
      calc(var(--akari-light-rx, 136px) * 2.3) calc(var(--akari-light-ry, 136px) * 2.3) no-repeat;
}

.akari-post-card--type-luminous .akari-post-card__media {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-rim-x: inherit;
  --akari-light-rim-y: inherit;
  --akari-light-rx: inherit;
  --akari-light-ry: inherit;
  --akari-light-soft: inherit;
  --akari-light-alpha: inherit;
  --akari-light-mid: inherit;
  --akari-light-sheen: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
}

.akari-post-card--type-luminous[data-akari-lit-hover] .akari-post-card__media::before {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-soft: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
  --_lit-shift: color-mix(
    in oklab,
    var(--akari-energy-shift),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--akari-energy-spark),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  border-radius: inherit;
  pointer-events: none;
  background-image: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 4.2%), transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 3.4%), transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 1.9%), transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) calc(var(--akari-light-soft, 0) * 0.7%), transparent) 80%,
    transparent 100%
  );
  background-position: calc(var(--akari-light-x, -999px) - 320px)
    calc(var(--akari-light-y, -999px) - 320px);
  background-size: 640px 640px;
  background-repeat: no-repeat;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous[data-akari-lit-hover]
  .akari-post-card__media::before {
  background-image: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 5.8%), transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 4.6%), transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 2.6%), transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) calc(var(--akari-light-soft, 0) * 1.0%), transparent) 80%,
    transparent 100%
  );
}

.akari-post-card--type-luminous:not(.akari-post-card--cover-overlay) .akari-post-card__media::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 3;
  box-sizing: border-box;
  padding: 1.5px;
  border-radius: inherit;
  pointer-events: none;
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  background-image: linear-gradient(
    to bottom,
    color-mix(in oklab, #ffffff 52%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 12%, transparent) 46%,
    color-mix(in oklab, var(--md-sys-color-shadow, #000) 12%, transparent) 100%
  );
  background-position: 0 0;
  background-size: 100% 100%;
  background-repeat: no-repeat;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous:not(.akari-post-card--cover-overlay)
  .akari-post-card__media::after {
  background-image: linear-gradient(
    to bottom,
    color-mix(in oklab, #ffffff 20%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 16%, transparent) 46%,
    color-mix(in oklab, #000000 26%, transparent) 100%
  );
}

.akari-post-card--type-luminous:not(.akari-post-card--cover-overlay)[data-akari-lit-active]
  .akari-post-card__media::after {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-rim-x: inherit;
  --akari-light-rim-y: inherit;
  --akari-light-rx: inherit;
  --akari-light-ry: inherit;
  --akari-light-alpha: inherit;
  --akari-light-mid: inherit;
  --akari-light-sheen: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
  --_lit-shift: color-mix(
    in oklab,
    var(--akari-energy-shift),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--akari-energy-spark),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  --_lit-bevel-hi: color-mix(
    in oklab,
    #ffffff var(--akari-energy-bevel-white, 54%),
    var(--_lit-shift)
  );
  --_lit-bevel-shoulder: color-mix(
    in oklab,
    #ffffff var(--akari-energy-bevel-shoulder-white, 36%),
    var(--_lit-shift)
  );
  background-image:
    radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-bevel-hi) var(--akari-light-alpha, 0%), transparent) 0%,
      color-mix(in oklab, var(--_lit-bevel-shoulder) calc(var(--akari-light-alpha, 0%) * 0.9), transparent) 22%,
      color-mix(in oklab, var(--_lit-shift) var(--akari-light-mid, 0%), transparent) 48%,
      color-mix(in oklab, var(--_lit-spark) var(--akari-light-sheen, 0%), transparent) 74%,
      transparent 100%
    ),
    linear-gradient(
      to bottom,
      color-mix(in oklab, #ffffff 52%, transparent) 0%,
      color-mix(in oklab, var(--akari-energy-shift) 12%, transparent) 46%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 12%, transparent) 100%
    );
  background-position:
    calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - var(--akari-light-rx, 136px) * 1.15)
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - var(--akari-light-ry, 136px) * 1.15),
    0 0;
  background-size:
    calc(var(--akari-light-rx, 136px) * 2.3) calc(var(--akari-light-ry, 136px) * 2.3),
    100% 100%;
  background-repeat: no-repeat, no-repeat;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous:not(.akari-post-card--cover-overlay)[data-akari-lit-active]
  .akari-post-card__media::after {
  background-image:
    radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-bevel-hi) var(--akari-light-alpha, 0%), transparent) 0%,
      color-mix(in oklab, var(--_lit-bevel-shoulder) calc(var(--akari-light-alpha, 0%) * 0.9), transparent) 22%,
      color-mix(in oklab, var(--_lit-shift) var(--akari-light-mid, 0%), transparent) 48%,
      color-mix(in oklab, var(--_lit-spark) var(--akari-light-sheen, 0%), transparent) 74%,
      transparent 100%
    ),
    linear-gradient(
      to bottom,
      color-mix(in oklab, #ffffff 20%, transparent) 0%,
      color-mix(in oklab, var(--akari-energy-shift) 16%, transparent) 46%,
      color-mix(in oklab, #000000 26%, transparent) 100%
    );
}

.akari-post-card--type-luminous .akari-post-card__surface::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, var(--akari-energy-base) 2%),
    0 6px 20px -10px color-mix(
      in oklab,
      color-mix(in oklab, var(--akari-energy-base) 6%, color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent))
        calc(100% * var(--akari-light-settle-gain, 1)),
      transparent
    ),
    0 2px 8px -6px color-mix(in oklab, var(--akari-energy-shift) calc(4% * var(--akari-light-settle-gain, 1)), transparent);
  transition: box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous
  .akari-post-card__surface::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, var(--akari-energy-shift) 5%),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 32%, transparent),
    0 10px 24px -12px color-mix(
      in oklab,
      color-mix(in oklab, #000000 46%, var(--akari-energy-base) 6%)
        calc(100% * var(--akari-light-settle-gain, 1)),
      transparent
    ),
    0 3px 10px -6px color-mix(in oklab, var(--akari-energy-shift) calc(6% * var(--akari-light-settle-gain, 1)), transparent);
}

.akari-post-card--type-luminous:is(
  .akari-post-card--clickable:hover,
  .akari-post-card--clickable:has(.akari-post-card__link:focus-visible)
) .akari-post-card__surface::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 82%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, var(--akari-energy-base) 3%),
    0 16px 34px -10px color-mix(
      in oklab,
      color-mix(in oklab, var(--akari-energy-base) 12%, color-mix(in oklab, var(--md-sys-color-shadow, #000) 11%, transparent))
        calc(100% * var(--akari-light-settle-gain, 1)),
      transparent
    ),
    0 6px 16px -6px color-mix(in oklab, var(--akari-energy-shift) calc(8% * var(--akari-light-settle-gain, 1)), transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous:is(
    .akari-post-card--clickable:hover,
    .akari-post-card--clickable:has(.akari-post-card__link:focus-visible)
  ) .akari-post-card__surface::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 22%, var(--akari-energy-shift) 6%),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 54%, transparent),
    0 16px 36px -10px color-mix(
      in oklab,
      color-mix(in oklab, #000000 56%, var(--akari-energy-base) 16%)
        calc(100% * var(--akari-light-settle-gain, 1)),
      transparent
    ),
    0 6px 18px -6px color-mix(in oklab, var(--akari-energy-shift) calc(12% * var(--akari-light-settle-gain, 1)), transparent);
}

.akari-post-card--clickable:hover {
  transform: translateY(-2px);
}

:is(
  .akari-post-card:not(.akari-post-card--type-luminous).akari-post-card--clickable:hover,
  .akari-post-card:not(.akari-post-card--type-luminous).akari-post-card--clickable:has(.akari-post-card__link:focus-visible)
) .akari-post-card__surface::after {
  opacity: 1;
}

.akari-post-card--type-elevated:is(
  .akari-post-card--clickable:hover,
  .akari-post-card--clickable:has(.akari-post-card__link:focus-visible)
) .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 16%,
    var(--md-sys-color-surface-container, #f3edf7)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-elevated:is(
    .akari-post-card--clickable:hover,
    .akari-post-card--clickable:has(.akari-post-card__link:focus-visible)
  ) .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 22%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
}

.akari-post-card--type-filled:is(
  .akari-post-card--clickable:hover,
  .akari-post-card--clickable:has(.akari-post-card__link:focus-visible)
) .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 20%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-filled:is(
    .akari-post-card--clickable:hover,
    .akari-post-card--clickable:has(.akari-post-card__link:focus-visible)
  ) .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 26%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
}

.akari-post-card--type-outlined:is(
  .akari-post-card--clickable:hover,
  .akari-post-card--clickable:has(.akari-post-card__link:focus-visible)
) .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 14%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  border-color: color-mix(
    in oklab,
    var(--akari-post-card-accent) 38%,
    var(--md-sys-color-outline-variant, #cac4d0)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-outlined:is(
    .akari-post-card--clickable:hover,
    .akari-post-card--clickable:has(.akari-post-card__link:focus-visible)
  ) .akari-post-card__surface {
  background: color-mix(
    in oklab,
    var(--akari-post-card-accent) 20%,
    var(--md-sys-color-surface-container-low, #1d1b20)
  );
}

.akari-post-card--clickable:active {
  transform: translateY(0) scale(0.992);
}

[data-akari-vt-capturing] .akari-post-card--clickable:hover,
[data-akari-vt-capturing] .akari-post-card--clickable:active {
  transform: none;
}

[data-akari-vt-capturing] .akari-post-card__surface {
  box-shadow: none;
}

[data-akari-vt-capturing] .akari-post-card:not(.akari-post-card--type-luminous) .akari-post-card__surface::before,
[data-akari-vt-capturing] .akari-post-card:not(.akari-post-card--type-luminous) .akari-post-card__surface::after,
[data-akari-vt-capturing] .akari-post-card--type-luminous::before,
[data-akari-vt-capturing] .akari-post-card--type-luminous::after,
[data-akari-vt-capturing] .akari-post-card--type-luminous .akari-post-card__media::before,
[data-akari-vt-capturing] .akari-post-card--type-luminous:not(.akari-post-card--cover-overlay) .akari-post-card__media::after {
  display: none;
  opacity: 0;
}

:root[data-akari-vt-capturing] .akari-post-card--type-luminous .akari-post-card__surface::after,
:root[data-akari-light-settling='flight'] .akari-post-card--type-luminous .akari-post-card__surface::after,
:root[data-akari-light-settling='hold'] .akari-post-card--type-luminous .akari-post-card__surface::after {
  transition: none;
}

:root[data-akari-light-settling='flight'] .akari-post-card--type-luminous::before,
:root[data-akari-light-settling='flight'] .akari-post-card--type-luminous::after,
:root[data-akari-light-settling='flight'] .akari-post-card--type-luminous .akari-post-card__media::before,
:root[data-akari-light-settling='flight'] .akari-post-card--type-luminous:not(.akari-post-card--cover-overlay) .akari-post-card__media::after,
:root[data-akari-light-settling='hold'] .akari-post-card--type-luminous::before,
:root[data-akari-light-settling='hold'] .akari-post-card--type-luminous::after,
:root[data-akari-light-settling='hold'] .akari-post-card--type-luminous .akari-post-card__media::before,
:root[data-akari-light-settling='hold'] .akari-post-card--type-luminous:not(.akari-post-card--cover-overlay) .akari-post-card__media::after {
  opacity: 0;
  transition: none;
}

:root[data-akari-light-settling='fade']
  .akari-post-card--type-luminous:not(.akari-post-card--cover-overlay)
  .akari-post-card__media::after {
  transition: opacity var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

:root[data-akari-light-settling='fade']
  .akari-post-card--type-luminous
  .akari-post-card__surface::after {
  transition: box-shadow var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

.akari-post-card--cover-side.akari-post-card--has-cover {
  flex-direction: row;
  align-items: stretch;
}

.akari-post-card--cover-end.akari-post-card--has-cover {
  flex-direction: row-reverse;
  align-items: stretch;
}

.akari-post-card__media {
  position: relative;
  z-index: 0;
  flex: none;
  aspect-ratio: 16 / 9;
  margin: var(--_media-inset) var(--_media-inset) 0;
  overflow: hidden;
  border-radius: var(--_media-radius);
  background: var(--md-sys-color-surface-container-high, #ece6f0);
}

.akari-post-card--cover-side .akari-post-card__media {
  inline-size: var(--akari-post-card-side-width);
  aspect-ratio: var(--akari-post-card-side-aspect);
  margin-block: var(--_media-inset);
  margin-inline: var(--_media-inset) 0;
  border-radius: var(--_media-radius);
}

.akari-post-card--cover-end .akari-post-card__media {
  inline-size: var(--akari-post-card-side-width);
  aspect-ratio: var(--akari-post-card-side-aspect);
  margin-block: var(--_media-inset);
  margin-inline: 0 var(--_media-inset);
  border-radius: var(--_media-radius);
}

.akari-post-card--cover-overlay {
  justify-content: flex-end;
  min-block-size: 240px;
}

.akari-post-card--cover-overlay .akari-post-card__media {
  position: absolute;
  inset: var(--_media-inset);
  margin: 0;
  aspect-ratio: auto;
  border-radius: var(--_media-radius);
}

.akari-post-card--cover-overlay .akari-post-card__media::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    color-mix(in oklab, #000 72%, transparent) 0%,
    color-mix(in oklab, #000 28%, transparent) 55%,
    transparent 100%
  );
  pointer-events: none;
}

.akari-post-card__cover {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  margin: 0;
  object-fit: cover;
}

.akari-post-card__cover--dark {
  display: none;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--dual-cover
  .akari-post-card__cover--light {
  display: none;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--dual-cover
  .akari-post-card__cover--dark {
  display: block;
}

.akari-post-card__body {
  z-index: 2;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  min-inline-size: 0;
  padding: var(--akari-post-card-body-padding);
}

.akari-post-card--cover-top.akari-post-card--has-cover .akari-post-card__body {
  padding: 16px 20px 18px;
}

.akari-post-card__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
}

.akari-post-card--cover-overlay .akari-post-card__body {
  z-index: 2;
  flex: 0 1 auto;
  color: #fff;
}

.akari-post-card--cover-overlay .akari-post-card__content {
  flex: none;
}

.akari-post-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
  inline-size: fit-content;
  max-inline-size: 100%;
  font-size: 12px;
  line-height: 1.4;
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.akari-post-card--cover-overlay .akari-post-card__meta {
  color: color-mix(in oklab, #fff 88%, transparent);
}

.akari-post-card__meta-item,
.akari-post-card__pinned {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}

.akari-post-card__meta m3e-icon,
.akari-post-card__chip m3e-icon {
  --m3e-icon-size: 14px;
}

.akari-post-card__pinned {
  padding: 2px 8px;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background-color: color-mix(
    in oklab,
    var(--akari-post-card-accent) 14%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  color: var(--akari-post-card-accent);
  font-weight: 600;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-post-card__pinned {
  background-color: color-mix(
    in oklab,
    var(--akari-post-card-accent) 18%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
}

.akari-post-card--type-luminous .akari-post-card__pinned {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base) 14%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 62%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 10%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous
  .akari-post-card__pinned {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base) 18%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 36%, transparent);
}

.akari-post-card--cover-overlay .akari-post-card__pinned,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--cover-overlay
  .akari-post-card__pinned {
  background-color: color-mix(in oklab, #ffffff 20%, transparent);
  color: #fff;
}

.akari-post-card--type-luminous.akari-post-card--cover-overlay .akari-post-card__pinned,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous.akari-post-card--cover-overlay
  .akari-post-card__pinned {
  background-color: color-mix(in oklab, #ffffff 20%, transparent);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 36%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 14%, transparent);
}

.akari-post-card__title {
  margin: 0;
  font-size: var(--akari-post-card-title-size);
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: -0.01em;
}

.akari-post-card__title-text {
  display: block;
  inline-size: fit-content;
  max-inline-size: 100%;
}

.akari-post-card__link {
  color: inherit;
  text-decoration: none;
  outline: none;
}

.akari-post-card__link::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  border-radius: inherit;
}

.akari-post-card__link:focus-visible::after {
  outline: 3px solid var(--akari-post-card-accent);
  outline-offset: 2px;
}

.akari-post-card__excerpt {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  display: -webkit-box;
  -webkit-line-clamp: var(--akari-post-card-excerpt-lines);
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.akari-post-card--cover-overlay .akari-post-card__excerpt {
  color: color-mix(in oklab, #fff 84%, transparent);
}

.akari-post-card__footer {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-block-start: auto;
  padding-block-start: 4px;
}

.akari-post-card__categories {
  position: relative;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  inline-size: fit-content;
  max-inline-size: 100%;
}

.akari-post-card__chip {
  position: relative;
  z-index: 3;
  isolation: isolate;
  display: inline-flex;
  gap: 4px;
  align-items: center;
  padding: 4px 10px;
  border: none;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background-color: color-mix(
    in oklab,
    var(--akari-post-card-accent) 12%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  color: var(--akari-post-card-accent);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.25;
  cursor: pointer;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 48%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 4%, transparent),
    0 1px 3px -2px color-mix(in oklab, var(--akari-post-card-accent) 10%, transparent);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    color var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 320ms cubic-bezier(0.38, 1.21, 0.22, 1));
}

.akari-post-card__chip:hover {
  background-color: color-mix(
    in oklab,
    var(--akari-post-card-accent) 20%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  transform: translate3d(0, -1.5px, 0);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 64%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent),
    0 4px 12px -4px color-mix(in oklab, var(--akari-post-card-accent) 26%, transparent);
}

.akari-post-card__chip:active {
  transform: translate3d(0, 0, 0) scale(0.95);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 34%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, transparent),
    0 1px 2px -1px color-mix(in oklab, var(--akari-post-card-accent) 12%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-post-card__chip {
  background-color: color-mix(
    in oklab,
    var(--akari-post-card-accent) 16%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 32%, transparent),
    0 1px 3px -2px color-mix(in oklab, #000000 30%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-post-card__chip:hover {
  background-color: color-mix(
    in oklab,
    var(--akari-post-card-accent) 24%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 24%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 38%, transparent),
    0 4px 12px -4px color-mix(in oklab, var(--akari-post-card-accent) 28%, color-mix(in oklab, #000000 30%, transparent));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-post-card__chip:active {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 12%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 40%, transparent),
    0 1px 2px -1px color-mix(in oklab, #000000 32%, transparent);
}

.akari-post-card--type-luminous .akari-post-card__chip {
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

.akari-post-card--type-luminous .akari-post-card__chip::before {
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

.akari-post-card--type-luminous .akari-post-card__chip:hover {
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

.akari-post-card--type-luminous .akari-post-card__chip:hover::before {
  opacity: 1;
}

.akari-post-card--type-luminous .akari-post-card__chip:focus-visible::before {
  opacity: 0.85;
}

.akari-post-card--type-luminous .akari-post-card__chip:active {
  transform: translate3d(0, 0, 0) scale(0.95);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 54%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 14%, color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent)),
    0 1px 3px -2px color-mix(in oklab, var(--akari-energy-base) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous
  .akari-post-card__chip {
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
  .akari-post-card--type-luminous
  .akari-post-card__chip:hover {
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
  .akari-post-card--type-luminous
  .akari-post-card__chip:active {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 14%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 46%, transparent),
    0 1px 4px -2px color-mix(in oklab, #000000 38%, transparent);
}

.akari-post-card__chip:focus-visible {
  outline: 2px solid var(--akari-post-card-accent);
  outline-offset: 2px;
}

.akari-post-card--cover-overlay .akari-post-card__chip,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--cover-overlay
  .akari-post-card__chip,
.akari-post-card--type-luminous.akari-post-card--cover-overlay .akari-post-card__chip,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous.akari-post-card--cover-overlay
  .akari-post-card__chip {
  background-color: color-mix(in oklab, #ffffff 20%, transparent);
  color: #fff;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 36%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 14%, transparent),
    0 1px 3px -2px color-mix(in oklab, #000000 24%, transparent);
}

.akari-post-card--cover-overlay .akari-post-card__chip:hover,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--cover-overlay
  .akari-post-card__chip:hover,
.akari-post-card--type-luminous.akari-post-card--cover-overlay .akari-post-card__chip:hover,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-post-card--type-luminous.akari-post-card--cover-overlay
  .akari-post-card__chip:hover {
  background-color: color-mix(in oklab, #ffffff 30%, transparent);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 48%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 18%, transparent),
    0 4px 12px -4px color-mix(in oklab, #000000 32%, transparent);
}

.akari-post-card--type-luminous.akari-post-card--cover-overlay .akari-post-card__chip::before {
  display: none;
}

.akari-post-card__extra {
  position: relative;
  z-index: 3;
}

@media (max-width: 640px) {
  .akari-post-card--cover-side.akari-post-card--has-cover,
  .akari-post-card--cover-end.akari-post-card--has-cover {
    flex-direction: column;
  }

  .akari-post-card--cover-side .akari-post-card__media,
  .akari-post-card--cover-end .akari-post-card__media {
    inline-size: auto;
    aspect-ratio: 16 / 9;
    margin: var(--_media-inset) var(--_media-inset) 0;
    border-radius: var(--_media-radius);
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-post-card,
  .akari-post-card__surface,
  .akari-post-card__chip,
  .akari-post-card--type-luminous .akari-post-card__chip::before,
  :root[data-akari-light-settling='fade']
    .akari-post-card--type-luminous:not(.akari-post-card--cover-overlay)
    .akari-post-card__media::after,
  :root[data-akari-light-settling='fade']
    .akari-post-card--type-luminous
    .akari-post-card__surface::after {
    transition: none;
  }

  .akari-post-card--clickable:hover,
  .akari-post-card__chip:hover,
  .akari-post-card__chip:active,
  .akari-post-card--type-luminous .akari-post-card__chip:hover,
  .akari-post-card--type-luminous .akari-post-card__chip:active {
    transform: none;
  }
}

@media (forced-colors: active) {
  .akari-post-card--type-luminous::before,
  .akari-post-card--type-luminous::after,
  .akari-post-card--type-luminous .akari-post-card__media::before,
  .akari-post-card--type-luminous:not(.akari-post-card--cover-overlay) .akari-post-card__media::after,
  .akari-post-card--type-luminous .akari-post-card__chip::before {
    display: none;
  }
}
</style>
