<script lang="ts">
export type LinkCardType = 'compact' | 'cover' | 'post'
export type LinkCardImageFit = 'contain' | 'cover' | 'pixelated'

export interface LinkCardProps {
  title: string
  description?: string
  url?: string
  image?: string
  imageFit?: LinkCardImageFit
  domain?: string
  date?: string
  tags?: readonly string[]
  readingTime?: string | number
  type?: LinkCardType
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/link'
import '@m3e/icons/outlined/calendar_today'
import '@m3e/icons/outlined/schedule'
import '@m3e/icons/outlined/open_in_new'

import { computed, useSlots } from 'vue'
import { isExternalUrl, isSafeUrl, useComponentI18n, useUiContext, useUiVariant } from '../core'
import { LINK_CARD_LOCALES } from './i18n'

const LINK_CARD_TYPES: readonly LinkCardType[] = ['compact', 'cover', 'post']
const LINK_CARD_IMAGE_FITS: readonly LinkCardImageFit[] = ['contain', 'cover', 'pixelated']
type LinkCardImageFitOption = 'auto' | LinkCardImageFit

const props = withDefaults(defineProps<LinkCardProps>(), {
  description: '',
  url: '',
  image: '',
  imageFit: undefined,
  domain: '',
  date: '',
  tags: () => [],
  readingTime: undefined,
})

const slots = useSlots()
const uiContext = useUiContext()
const variant = useUiVariant(
  'LinkCard',
  {
    get type() {
      return props.type
    },
    get imageFit(): LinkCardImageFitOption | undefined {
      return props.imageFit
    },
  },
  { type: 'compact', imageFit: 'auto' as LinkCardImageFitOption },
  { type: LINK_CARD_TYPES, imageFit: LINK_CARD_IMAGE_FITS },
)
const resolvedType = computed<LinkCardType>(() => variant.value.type)
const resolvedImageFit = computed<LinkCardImageFit | undefined>(() =>
  variant.value.imageFit === 'auto' ? undefined : variant.value.imageFit,
)
const { t } = useComponentI18n('linkCard', LINK_CARD_LOCALES)

const hasSafeUrl = computed(() => Boolean(props.url && isSafeUrl(props.url)))
const external = computed(() => hasSafeUrl.value && isExternalUrl(props.url))

const resolvedHref = computed<string | undefined>(() => {
  if (!hasSafeUrl.value) {
    return undefined
  }
  return external.value ? props.url : uiContext.value.resolveUrl(props.url)
})

const resolvedImage = computed(() => {
  if (!props.image || !isSafeUrl(props.image)) {
    return ''
  }
  return isExternalUrl(props.image) ? props.image : uiContext.value.resolveUrl(props.image)
})

const host = computed(() => {
  if (props.domain) {
    return props.domain
  }
  if (!hasSafeUrl.value) {
    return ''
  }
  if (!external.value) {
    return ''
  }
  try {
    return new URL(props.url).host
  } catch {
    return props.url
  }
})

const readingTimeLabel = computed(() => {
  if (props.readingTime === undefined || props.readingTime === '') {
    return ''
  }
  if (typeof props.readingTime === 'number') {
    return t('readingTime', { minutes: props.readingTime })
  }
  return props.readingTime.trim()
})

const hasMeta = computed(() => Boolean(slots.meta || props.date || readingTimeLabel.value))
const hasFooter = computed(() => Boolean(slots.footer || host.value))
const rootTag = computed(() => {
  if (resolvedHref.value) {
    return 'a'
  }
  return resolvedType.value === 'post' ? 'article' : 'div'
})
</script>

<template>
  <component
    :is="rootTag"
    class="link-card"
    :class="`link-card--type-${resolvedType}`"
    :href="resolvedHref"
    :target="external ? '_blank' : undefined"
    :rel="external ? 'noreferrer noopener' : undefined"
    data-akari-block="flow"
    :data-type="resolvedType"
  >
    <div
      v-if="resolvedImage && resolvedType === 'cover'"
      class="link-card__media link-card__media--cover"
      data-akari-media="managed"
    >
      <img
        :src="resolvedImage"
        :class="resolvedImageFit ? `link-card__img--fit-${resolvedImageFit}` : undefined"
        alt=""
        loading="lazy"
      />
    </div>

    <template v-if="resolvedType === 'cover'">
      <span class="link-card__content">
        <span class="link-card__title">{{ props.title }}</span>
        <span v-if="props.description" class="link-card__description">{{ props.description }}</span>
      </span>
    </template>

    <template v-else-if="resolvedType === 'post'">
      <div class="link-card__post-layout">
        <div class="link-card__post-copy">
          <div v-if="hasMeta" class="link-card__meta">
            <slot name="meta">
              <span v-if="props.date" class="link-card__meta-item">
                <m3e-icon name="calendar_today" aria-hidden="true"></m3e-icon>
                <time :datetime="props.date">{{ props.date }}</time>
              </span>
              <span v-if="readingTimeLabel" class="link-card__meta-item">
                <m3e-icon name="schedule" aria-hidden="true"></m3e-icon>
                <span>{{ readingTimeLabel }}</span>
              </span>
            </slot>
          </div>
          <span class="link-card__title">{{ props.title }}</span>
          <span v-if="props.description" class="link-card__description">{{ props.description }}</span>
          <ul v-if="props.tags.length" class="link-card__tags">
            <li v-for="tag in props.tags" :key="tag" class="link-card__tag">{{ tag }}</li>
          </ul>
        </div>
        <div
          v-if="resolvedImage"
          class="link-card__media link-card__media--post"
          data-akari-media="managed"
        >
          <img
            :src="resolvedImage"
            :class="resolvedImageFit ? `link-card__img--fit-${resolvedImageFit}` : undefined"
            alt=""
            loading="lazy"
          />
        </div>
      </div>
    </template>

    <template v-else>
      <span class="link-card__main">
        <span class="link-card__copy">
          <span class="link-card__title">{{ props.title }}</span>
          <span v-if="props.description" class="link-card__description">{{ props.description }}</span>
        </span>
        <span
          v-if="resolvedImage"
          class="link-card__media link-card__media--compact"
          data-akari-media="managed"
        >
          <img
            class="link-card__image"
            :class="resolvedImageFit ? `link-card__img--fit-${resolvedImageFit}` : undefined"
            :src="resolvedImage"
            alt=""
            loading="lazy"
          />
        </span>
      </span>
    </template>

    <span v-if="hasFooter" class="link-card__footer">
      <slot name="footer">
        <m3e-icon :name="external ? 'open_in_new' : 'link'" aria-hidden="true"></m3e-icon>
        <span class="link-card__host">{{ host }}</span>
      </slot>
    </span>
  </component>
</template>

<style scoped>
.link-card {
  --link-card-radius: var(--akari-ui-link-card-radius, var(--md-sys-shape-corner-large, 16px));
  --link-card-border: var(--md-sys-color-outline-variant, #cac4d0);
  --link-card-bg: var(--md-sys-color-surface-container-lowest, #fff);
  --link-card-fg: var(--md-sys-color-on-surface, #1d1b20);
  --link-card-muted: var(--md-sys-color-on-surface-variant, #49454f);
  position: relative;
  display: block;
  margin: 16px 0;
  padding: 14px;
  border: 1px solid var(--link-card-border);
  border-radius: var(--link-card-radius);
  background: var(--link-card-bg);
  color: var(--link-card-fg);
  text-decoration: none;
  overflow: visible;
  transition:
    border-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .link-card {
  --link-card-bg: var(--md-sys-color-surface-container-low, #1d1b20);
}

a.link-card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  box-shadow:
    0 4px 14px -2px color-mix(in srgb, var(--md-sys-color-shadow, #000) 10%, transparent),
    0 1px 4px color-mix(in srgb, var(--md-sys-color-shadow, #000) 6%, transparent);
  transition: opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) a.link-card::after {
  box-shadow:
    0 4px 16px -2px color-mix(in srgb, var(--md-sys-color-shadow, #000) 40%, transparent),
    0 2px 6px color-mix(in srgb, var(--md-sys-color-shadow, #000) 28%, transparent);
}

a.link-card:hover {
  border-color: var(--md-sys-color-primary, #6750a4);
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
  transform: translateY(-2px);
}

a.link-card:hover::after {
  opacity: 1;
}

:is([scheme='dark'], [data-theme='dark'], .dark) a.link-card:hover {
  background: var(--md-sys-color-surface-container, #211f26);
}

a.link-card:active {
  transform: translateY(0) scale(0.992);
}

a.link-card:focus-visible {
  outline: 3px solid var(--md-sys-color-primary, #6750a4);
  outline-offset: 2px;
}

.link-card__main {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.link-card__copy,
.link-card__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-inline-size: 0;
}

.link-card__title {
  display: block;
  color: var(--link-card-fg);
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
  overflow-wrap: anywhere;
}

.link-card__description {
  display: block;
  color: var(--link-card-muted);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

.link-card__media {
  overflow: hidden;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
}

.link-card__media img {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  margin: 0;
  transition: transform var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
}

a.link-card:hover .link-card__media img:not(.link-card__img--fit-pixelated) {
  transform: scale(1.03);
}

/* compact */
.link-card__media--compact {
  flex: none;
  inline-size: 76px;
  block-size: 76px;
  border-radius: 8px;
  background: var(--akari-ui-link-card-media-bg, transparent);
}

.link-card__media--compact img {
  object-fit: var(--akari-ui-link-card-image-fit, contain);
}

.link-card__media img.link-card__img--fit-contain {
  object-fit: contain;
}

.link-card__media img.link-card__img--fit-cover {
  object-fit: cover;
}

.link-card__media img.link-card__img--fit-pixelated {
  object-fit: contain;
  image-rendering: pixelated;
}

/* cover */
.link-card--type-cover {
  padding: 0;
}

.link-card__media--cover {
  inline-size: 100%;
  aspect-ratio: 16 / 9;
  border-start-start-radius: calc(var(--link-card-radius) - 1px);
  border-start-end-radius: calc(var(--link-card-radius) - 1px);
  border-block-end: 1px solid var(--link-card-border);
}

.link-card__media--cover img {
  object-fit: cover;
}

.link-card--type-cover .link-card__content {
  padding: 14px 16px 0;
}

.link-card--type-cover .link-card__footer {
  margin-block-start: 12px;
  padding: 10px 16px 14px;
}

/* post */
.link-card--type-post {
  padding: 18px 20px;
}

.link-card__post-layout {
  display: flex;
  gap: 18px;
  align-items: flex-start;
  justify-content: space-between;
}

.link-card__post-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  min-inline-size: 0;
}

.link-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  align-items: center;
  color: var(--link-card-muted);
  font-size: 12px;
  line-height: 18px;
}

.link-card__meta-item {
  display: inline-flex;
  gap: 5px;
  align-items: center;
}

.link-card__meta-item m3e-icon {
  --m3e-icon-size: 14px;
}

.link-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
}

.link-card__tag {
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
  font-size: 12px;
  line-height: 18px;
}

.link-card__media--post {
  flex: none;
  inline-size: 168px;
  aspect-ratio: 4 / 3;
  border-radius: 12px;
}

.link-card__media--post img {
  object-fit: cover;
}

/* footer */
.link-card__footer {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-block-start: 12px;
  padding-block-start: 10px;
  border-block-start: 1px solid var(--link-card-border);
  color: var(--link-card-muted);
  font-size: 12px;
  line-height: 18px;
}

.link-card__footer :deep(m3e-icon) {
  --m3e-icon-size: 14px;
  flex: none;
  transition:
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

a.link-card:hover .link-card__footer :deep(m3e-icon) {
  color: var(--md-sys-color-primary, #6750a4);
  transform: scale(1.1);
}

.link-card__host {
  min-inline-size: 0;
  overflow-wrap: anywhere;
}

@media (max-width: 640px) {
  .link-card {
    padding: 12px;
  }

  .link-card--type-cover {
    padding: 0;
  }

  .link-card__media--compact {
    inline-size: 64px;
    block-size: 64px;
  }

  .link-card__post-layout {
    flex-direction: column-reverse;
    gap: 12px;
  }

  .link-card__media--post {
    inline-size: 100%;
    aspect-ratio: 16 / 9;
  }
}

@media (prefers-reduced-motion: reduce) {
  .link-card,
  a.link-card::after,
  .link-card__media img,
  .link-card__footer :deep(m3e-icon) {
    transition: none;
  }

  a.link-card:hover,
  a.link-card:active,
  a.link-card:hover .link-card__media img:not(.link-card__img--fit-pixelated),
  a.link-card:hover .link-card__footer :deep(m3e-icon) {
    transform: none;
  }
}
</style>
