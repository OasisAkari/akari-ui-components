<script lang="ts">
export type LinkCardType = 'compact' | 'cover' | 'post'
export type LinkCardSurface = 'tonal' | 'luminous'
export type LinkCardImageFit = 'contain' | 'cover' | 'pixelated'

export interface LinkCardProps {
  title: string
  description?: string
  url?: string
  image?: string
  imageFit?: LinkCardImageFit
  accentColor?: string
  accentColorDark?: string
  domain?: string
  date?: string
  tags?: readonly string[]
  readingTime?: string | number
  type?: LinkCardType
  surface?: LinkCardSurface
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
const LINK_CARD_SURFACES: readonly LinkCardSurface[] = ['tonal', 'luminous']
const LINK_CARD_IMAGE_FITS: readonly LinkCardImageFit[] = ['contain', 'cover', 'pixelated']
type LinkCardImageFitOption = 'auto' | LinkCardImageFit

const props = withDefaults(defineProps<LinkCardProps>(), {
  description: '',
  url: '',
  image: '',
  imageFit: undefined,
  surface: undefined,
  accentColor: '',
  accentColorDark: '',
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
    get surface() {
      return props.surface
    },
    get imageFit(): LinkCardImageFitOption | undefined {
      return props.imageFit
    },
  },
  {
    type: 'compact',
    surface: 'tonal' as LinkCardSurface,
    imageFit: 'auto' as LinkCardImageFitOption,
  },
  {
    type: LINK_CARD_TYPES,
    surface: LINK_CARD_SURFACES,
    imageFit: LINK_CARD_IMAGE_FITS,
  },
)
const resolvedType = computed<LinkCardType>(() => variant.value.type)
const resolvedSurface = computed<LinkCardSurface>(() => variant.value.surface)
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
const accentStyle = computed<Record<string, string> | undefined>(() => {
  const style: Record<string, string> = {}
  if (props.accentColor) style['--akari-link-accent'] = props.accentColor
  if (props.accentColorDark) style['--akari-link-accent-dark'] = props.accentColorDark
  return Object.keys(style).length ? style : undefined
})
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
    :class="[`link-card--type-${resolvedType}`, `link-card--surface-${resolvedSurface}`]"
    :style="accentStyle"
    :href="resolvedHref"
    :target="external ? '_blank' : undefined"
    :rel="external ? 'noreferrer noopener' : undefined"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-surface="resolvedSurface"
    :data-akari-energy="resolvedSurface === 'luminous' ? '' : undefined"
    :data-akari-energy-surface="resolvedSurface === 'luminous' ? '' : undefined"
    :data-akari-lit="resolvedSurface === 'luminous' ? 'custom' : undefined"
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
        <span v-if="hasMeta" class="link-card__meta">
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
        </span>
        <span class="link-card__title">{{ props.title }}</span>
        <span v-if="props.description" class="link-card__description">{{ props.description }}</span>
        <ul v-if="props.tags.length" class="link-card__tags">
          <li v-for="tag in props.tags" :key="tag" class="link-card__tag">{{ tag }}</li>
        </ul>
      </span>
      <span v-if="hasFooter" class="link-card__footer">
        <slot name="footer">
          <m3e-icon :name="external ? 'open_in_new' : 'link'" aria-hidden="true"></m3e-icon>
          <span class="link-card__host">{{ host }}</span>
        </slot>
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
          <span v-if="hasFooter" class="link-card__footer">
            <slot name="footer">
              <m3e-icon :name="external ? 'open_in_new' : 'link'" aria-hidden="true"></m3e-icon>
              <span class="link-card__host">{{ host }}</span>
            </slot>
          </span>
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
          <ul v-if="props.tags.length" class="link-card__tags">
            <li v-for="tag in props.tags" :key="tag" class="link-card__tag">{{ tag }}</li>
          </ul>
          <span v-if="hasFooter" class="link-card__footer">
            <slot name="footer">
              <m3e-icon :name="external ? 'open_in_new' : 'link'" aria-hidden="true"></m3e-icon>
              <span class="link-card__host">{{ host }}</span>
            </slot>
          </span>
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
  </component>
</template>

<style scoped>
.link-card {
  --link-card-radius: var(
    --akari-ui-link-card-radius,
    var(--md-sys-shape-corner-large-increased, 20px)
  );
  --_link-accent: var(--akari-link-accent, var(--md-sys-color-primary, #6750a4));
  --link-card-bg: color-mix(
    in srgb,
    var(--_link-accent) 5%,
    var(--md-sys-color-surface-container, #f3edf7)
  );
  --link-card-fg: var(--md-sys-color-on-surface, #1d1b20);
  --link-card-muted: var(--md-sys-color-on-surface-variant, #49454f);
  position: relative;
  display: flex;
  flex-direction: column;
  margin: 16px 0;
  padding: 0;
  border: none;
  border-radius: var(--link-card-radius);
  background: var(--link-card-bg);
  box-shadow:
    0 1px 3px color-mix(in srgb, var(--md-sys-color-shadow, #000) 6%, transparent),
    0 4px 12px -4px color-mix(in srgb, var(--md-sys-color-shadow, #000) 6%, transparent);
  color: var(--link-card-fg);
  text-decoration: none;
  overflow: visible;
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .link-card {
  --_link-accent: var(
    --akari-link-accent-dark,
    var(--akari-link-accent, var(--md-sys-color-primary, #d0bcff))
  );
  --link-card-bg: color-mix(
    in srgb,
    var(--_link-accent) 7%,
    var(--md-sys-color-surface-container, #211f26)
  );
  box-shadow:
    0 1px 3px color-mix(in srgb, var(--md-sys-color-shadow, #000) 18%, transparent),
    0 4px 12px -4px color-mix(in srgb, var(--md-sys-color-shadow, #000) 24%, transparent);
}

a.link-card:not(.link-card--surface-luminous)::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  box-shadow:
    0 14px 32px -8px color-mix(
      in srgb,
      var(--_link-accent) 20%,
      color-mix(in srgb, var(--md-sys-color-shadow, #000) 16%, transparent)
    ),
    0 6px 14px -4px color-mix(in srgb, var(--md-sys-color-shadow, #000) 10%, transparent);
  transition: opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) a.link-card:not(.link-card--surface-luminous)::after {
  box-shadow:
    0 16px 36px -8px color-mix(in srgb, var(--md-sys-color-shadow, #000) 52%, transparent),
    0 6px 16px -4px color-mix(
      in srgb,
      var(--_link-accent) 22%,
      color-mix(in srgb, var(--md-sys-color-shadow, #000) 34%, transparent)
    );
}

a.link-card:not(.link-card--surface-luminous):is(:hover, :focus-visible) {
  background-color: color-mix(
    in oklab,
    var(--_link-accent) 16%,
    var(--md-sys-color-surface-container, #f3edf7)
  );
  transform: translateY(-2px);
}

a.link-card:not(.link-card--surface-luminous):is(:hover, :focus-visible)::after {
  opacity: 1;
}

:is([scheme='dark'], [data-theme='dark'], .dark) a.link-card:not(.link-card--surface-luminous):is(:hover, :focus-visible) {
  background-color: color-mix(
    in oklab,
    var(--_link-accent) 22%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
}

a.link-card:active {
  transform: translateY(0) scale(0.992);
}

a.link-card:focus-visible {
  outline: 3px solid var(--_link-accent);
  outline-offset: 2px;
}

/* Surface: luminous (borderless outward energy + cursor-driven 3D emboss) */
.link-card--surface-luminous {
  --akari-energy-source: var(--_link-accent);
  --akari-energy-radius: var(--link-card-radius);
  box-shadow: none;
  background: transparent;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .link-card--surface-luminous {
  box-shadow: none;
  background: transparent;
}

.link-card--surface-luminous::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, var(--akari-energy-base) 2%),
    0 6px 20px -10px color-mix(in oklab, var(--akari-energy-base) 6%, color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent)),
    0 2px 8px -6px color-mix(in oklab, var(--akari-energy-shift) 4%, transparent);
  transition: box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .link-card--surface-luminous::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, var(--akari-energy-shift) 5%),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 32%, transparent),
    0 10px 24px -12px color-mix(in oklab, #000000 46%, var(--akari-energy-base) 6%),
    0 3px 10px -6px color-mix(in oklab, var(--akari-energy-shift) 6%, transparent);
}

a.link-card--surface-luminous:is(:hover, :focus-visible) {
  transform: translateY(-2px);
}

a.link-card--surface-luminous:is(:hover, :focus-visible)::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 82%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, var(--akari-energy-base) 3%),
    0 16px 34px -10px color-mix(in oklab, var(--akari-energy-base) 12%, color-mix(in oklab, var(--md-sys-color-shadow, #000) 11%, transparent)),
    0 6px 16px -6px color-mix(in oklab, var(--akari-energy-shift) 8%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  a.link-card--surface-luminous:is(:hover, :focus-visible)::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 22%, var(--akari-energy-shift) 6%),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 54%, transparent),
    0 16px 36px -10px color-mix(in oklab, #000000 56%, var(--akari-energy-base) 16%),
    0 6px 18px -6px color-mix(in oklab, var(--akari-energy-shift) 12%, transparent);
}

.link-card--surface-luminous .link-card__media {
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
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
}

.link-card--surface-luminous[data-akari-lit-hover] .link-card__media::before {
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
  background-image: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 4.2%), transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 3.5%), transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 2.1%), transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) calc(var(--akari-light-soft, 0) * 0.8%), transparent) 80%,
    transparent 100%
  );
  background-position: calc(var(--akari-light-x, -999px) - 320px)
    calc(var(--akari-light-y, -999px) - 320px);
  background-size: 640px 640px;
  background-repeat: no-repeat;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .link-card--surface-luminous[data-akari-lit-hover]
  .link-card__media::before {
  background-image: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 5.8%), transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 4.8%), transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 2.8%), transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) calc(var(--akari-light-soft, 0) * 1.1%), transparent) 80%,
    transparent 100%
  );
}

.link-card--surface-luminous .link-card__media::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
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
  .link-card--surface-luminous
  .link-card__media::after {
  background-image: linear-gradient(
    to bottom,
    color-mix(in oklab, #ffffff 20%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 16%, transparent) 46%,
    color-mix(in oklab, #000000 26%, transparent) 100%
  );
}

.link-card--surface-luminous[data-akari-lit-active] .link-card__media::after {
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
  .link-card--surface-luminous[data-akari-lit-active]
  .link-card__media::after {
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

.link-card--surface-luminous .link-card__media,
.link-card--surface-luminous .link-card__content,
.link-card--surface-luminous .link-card__footer,
.link-card--surface-luminous .link-card__main,
.link-card--surface-luminous .link-card__post-layout {
  position: relative;
  z-index: 1;
}

.link-card__main {
  display: flex;
  flex: 1;
  gap: 0;
  align-items: stretch;
}

.link-card__copy,
.link-card__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-inline-size: 0;
}

.link-card__copy {
  padding: 14px 16px;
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
}

/* compact */
.link-card__media--compact {
  position: relative;
  flex: none;
  inline-size: clamp(92px, 28%, 124px);
  block-size: auto;
  min-block-size: 88px;
  margin: 0;
  border-radius: var(--link-card-radius);
  background: color-mix(
    in oklab,
    var(--_link-accent) 9%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
}

.link-card__media--compact img {
  object-fit: var(--akari-ui-link-card-image-fit, contain);
}

.link-card__media--compact img:not(.link-card__img--fit-cover) {
  box-sizing: border-box;
  padding: 14px;
}

.link-card__media img.link-card__img--fit-contain {
  object-fit: contain;
}

.link-card__media img.link-card__img--fit-cover {
  object-fit: cover;
  padding: 0;
}

.link-card__media--compact img.link-card__img--fit-cover {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
  padding: 0;
}

.link-card__media img.link-card__img--fit-pixelated {
  object-fit: contain;
  image-rendering: pixelated;
}

/* cover */
.link-card__media--cover {
  inline-size: 100%;
  aspect-ratio: 16 / 9;
  margin: 0;
  border-radius: var(--link-card-radius);
}

.link-card__media--cover img {
  object-fit: cover;
}

.link-card--type-cover .link-card__content {
  padding: 16px 18px;
}

.link-card--type-cover .link-card__footer {
  margin-block-start: auto;
  padding: 0 18px 16px;
}

/* post */
.link-card__post-layout {
  display: flex;
  flex: 1;
  gap: 0;
  align-items: stretch;
  justify-content: space-between;
}

.link-card__post-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  min-inline-size: 0;
  padding: 18px 20px;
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
  position: relative;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
}

.link-card__tag {
  position: relative;
  z-index: 1;
  padding: 2px 10px;
  border-radius: 999px;
  background-color: color-mix(
    in oklab,
    var(--_link-accent) 12%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  color: var(--_link-accent);
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .link-card__tag {
  background-color: color-mix(
    in oklab,
    var(--_link-accent) 16%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
}

.link-card--surface-luminous .link-card__tag {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base) 14%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 68%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 10%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .link-card--surface-luminous .link-card__tag {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base) 18%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 36%, transparent);
}

.link-card__media--post {
  flex: none;
  inline-size: clamp(148px, 34%, 220px);
  aspect-ratio: 4 / 3;
  margin: 0;
  border-radius: var(--link-card-radius);
}

.link-card__media--post img {
  object-fit: cover;
}

/* footer */
.link-card__footer {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-block-start: auto;
  padding-block-start: 6px;
  border: none;
  color: var(--link-card-muted);
  font-size: 12px;
  line-height: 18px;
}

.link-card__footer :deep(m3e-icon) {
  --m3e-icon-size: 14px;
  flex: none;
  transition: color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

a.link-card:hover .link-card__footer :deep(m3e-icon) {
  color: var(--_link-accent);
}

.link-card__host {
  min-inline-size: 0;
  overflow-wrap: anywhere;
}

@media (max-width: 640px) {
  .link-card__copy {
    padding: 12px 14px;
  }

  .link-card__media--compact {
    inline-size: 88px;
  }

  .link-card__media--compact img:not(.link-card__img--fit-cover) {
    padding: 10px;
  }

  .link-card__post-layout {
    flex-direction: column-reverse;
  }

  .link-card__post-copy {
    padding: 16px 18px;
  }

  .link-card__media--post {
    inline-size: 100%;
    aspect-ratio: 16 / 9;
    border-radius: var(--link-card-radius);
  }
}

[data-akari-vt-capturing] .link-card--surface-luminous .link-card__media::before,
[data-akari-vt-capturing] .link-card--surface-luminous .link-card__media::after {
  display: none;
  opacity: 0;
}

:root[data-akari-light-settling='flight'] .link-card--surface-luminous .link-card__media::before,
:root[data-akari-light-settling='flight'] .link-card--surface-luminous .link-card__media::after,
:root[data-akari-light-settling='hold'] .link-card--surface-luminous .link-card__media::before,
:root[data-akari-light-settling='hold'] .link-card--surface-luminous .link-card__media::after {
  opacity: 0;
  transition: none;
}

:root[data-akari-light-settling='fade'] .link-card--surface-luminous .link-card__media::after {
  transition: opacity var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

@media (prefers-reduced-motion: reduce) {
  .link-card,
  a.link-card::after,
  .link-card__footer :deep(m3e-icon),
  :root[data-akari-light-settling='fade'] .link-card--surface-luminous .link-card__media::after {
    transition: none;
  }

  a.link-card:hover,
  a.link-card:active {
    transform: none;
  }
}

@media (forced-colors: active) {
  .link-card--surface-luminous .link-card__media::before,
  .link-card--surface-luminous .link-card__media::after {
    display: none;
  }
}
</style>
