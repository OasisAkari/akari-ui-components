<script lang="ts">
import type { AkariMediaMeta } from '../core'
import type {
  AkariHeroAlign,
  AkariHeroLayout,
  AkariHeroPatternName,
  AkariHeroScrim,
  ResolvedHero,
} from './hero'

export type PageHeroType = 'split' | 'banner' | 'minimal' | 'aurora'

export interface PageHeroProps {
  hero: ResolvedHero
  title: string
  scheme?: 'light' | 'dark'
  pattern?: AkariHeroPatternName | null
  type?: PageHeroType
  layout?: AkariHeroLayout
  hideText?: boolean
  align?: AkariHeroAlign
  scrim?: AkariHeroScrim
  height?: string
  backdrop?: string | false
  backdropProps?: Record<string, unknown>
  embedded?: boolean
  sharedId?: string
  sharedTransition?: boolean
  resolveImageUrl?: (src: string) => string
  resolveMediaMeta?: (src: string) => AkariMediaMeta | null
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useSlots, watch } from 'vue'
import '@m3e/web/loading-indicator'
import { useHeroBackdrops, useUiContext, useUiVariant } from '../core'
import { useSharedAnchor } from '../motion'
import {
  HERO_ALIGNS,
  HERO_LAYOUTS,
  HERO_SCRIMS,
  heroImageHref,
  sampleImageDominantColor,
} from './hero'

const PAGE_HERO_TYPES: readonly PageHeroType[] = ['split', 'banner', 'minimal', 'aurora']
const PAGE_HERO_LAYOUT_OPTIONS: readonly (AkariHeroLayout | '')[] = ['', ...HERO_LAYOUTS]
const PAGE_HERO_ALIGN_OPTIONS: readonly (AkariHeroAlign | '')[] = ['', ...HERO_ALIGNS]
const PAGE_HERO_SCRIM_OPTIONS: readonly (AkariHeroScrim | '')[] = ['', ...HERO_SCRIMS]

const props = withDefaults(defineProps<PageHeroProps>(), {
  scheme: undefined,
  pattern: undefined,
  layout: undefined,
  hideText: undefined,
  align: undefined,
  scrim: undefined,
  height: undefined,
  backdrop: undefined,
  backdropProps: undefined,
  embedded: false,
  sharedId: '',
  sharedTransition: false,
  resolveImageUrl: undefined,
  resolveMediaMeta: undefined,
})

const slots = useSlots()
const uiContext = useUiContext()
const heroBackdrops = useHeroBackdrops()

const resolvedVariant = useUiVariant(
  'PageHero',
  {
    get type() {
      return props.type
    },
    get layout(): AkariHeroLayout | '' | undefined {
      return props.layout
    },
    get align(): AkariHeroAlign | '' | undefined {
      return props.align
    },
    get scrim(): AkariHeroScrim | '' | undefined {
      return props.scrim
    },
    get backdrop() {
      return props.backdrop !== undefined ? props.backdrop : props.hero.backdrop
    },
  },
  {
    type: 'split',
    layout: '' as AkariHeroLayout | '',
    align: '' as AkariHeroAlign | '',
    scrim: '' as AkariHeroScrim | '',
    backdrop: '' as string | false,
  },
  {
    type: PAGE_HERO_TYPES,
    layout: PAGE_HERO_LAYOUT_OPTIONS,
    align: PAGE_HERO_ALIGN_OPTIONS,
    scrim: PAGE_HERO_SCRIM_OPTIONS,
  },
)

const effectiveLayout = computed<AkariHeroLayout | undefined>(() => {
  if (props.layout) return props.layout
  if (props.hero.layout) return props.hero.layout
  if (resolvedVariant.value.layout) return resolvedVariant.value.layout
  return undefined
})

const isTextless = computed<boolean>(() => {
  if (props.hideText !== undefined) return props.hideText
  if (props.hero.hideText !== undefined) return props.hero.hideText
  return effectiveLayout.value === 'image-only'
})

const effectiveAlign = computed<AkariHeroAlign | undefined>(() => {
  if (props.align) return props.align
  if (props.hero.align) return props.hero.align
  if (resolvedVariant.value.align) return resolvedVariant.value.align
  return undefined
})

const effectiveScrim = computed<AkariHeroScrim | undefined>(() => {
  if (props.scrim) return props.scrim
  if (props.hero.scrim) return props.hero.scrim
  if (resolvedVariant.value.scrim) return resolvedVariant.value.scrim
  return undefined
})

const effectiveHeight = computed<string | undefined>(() => {
  const fromProp = props.height?.trim()
  if (fromProp) return fromProp
  const fromHero = props.hero.height?.trim()
  if (fromHero) return fromHero
  return undefined
})

const resolveUrl = computed(
  () => props.resolveImageUrl ?? uiContext.value.resolveUrl,
)
const resolveMeta = computed(
  () => props.resolveMediaMeta ?? uiContext.value.resolveMediaMeta,
)

const src = computed(() => heroImageHref(props.hero.src, resolveUrl.value))
const darkSrc = computed(() =>
  props.hero.darkSrc ? heroImageHref(props.hero.darkSrc, resolveUrl.value) : '',
)
const hasMedia = computed(() => Boolean(src.value || darkSrc.value || slots.media))

const anchorId = computed(() => props.sharedId || uiContext.value.pagePath)
const anchorsEnabled = computed(() => Boolean(props.sharedTransition && anchorId.value))

const heroPlateAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'hero-plate',
  kind: 'box',
  enabled: () =>
    Boolean(
      anchorsEnabled.value &&
        resolvedVariant.value.type !== 'minimal' &&
        effectiveLayout.value !== 'minimal' &&
        !isTextless.value,
    ),
})
const eyebrowAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'eyebrow',
  kind: 'text',
  enabled: () => Boolean(anchorsEnabled.value && !slots.eyebrow && Boolean(props.hero.date)),
})
const titleAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'title',
  kind: 'text',
  enabled: () => Boolean(anchorsEnabled.value && !slots.title),
})
const subtitleAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'subtitle',
  kind: 'content',
  enabled: () => Boolean(anchorsEnabled.value && !slots.tagline && Boolean(props.hero.tagline)),
})
const coverAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'cover',
  kind: 'media',
  enabled: () => Boolean(anchorsEnabled.value && hasMedia.value),
})

function setAnchor(anchor: { anchorRef: { value: HTMLElement | null } }, el: unknown): void {
  anchor.anchorRef.value = el instanceof HTMLElement ? el : null
}

function setHeroPlateRef(el: unknown): void {
  setAnchor(heroPlateAnchor, el)
}

function setEyebrowRef(el: unknown): void {
  setAnchor(eyebrowAnchor, el)
}

function setTitleRef(el: unknown): void {
  setAnchor(titleAnchor, el)
}

function setSubtitleRef(el: unknown): void {
  setAnchor(subtitleAnchor, el)
}

function setCoverRef(el: unknown): void {
  setAnchor(coverAnchor, el)
}

const mounted = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const detectedScheme = ref<'light' | 'dark'>('light')
const lightImage = ref<HTMLImageElement | null>(null)
const darkImage = ref<HTMLImageElement | null>(null)
const lightLoaded = ref(false)
const darkLoaded = ref(false)
const sampledColors = ref<Record<string, string | null>>({})
const hasDark = computed(() => !!darkSrc.value)
const effectiveScheme = computed<'light' | 'dark'>(
  () => props.scheme ?? detectedScheme.value,
)
const loaded = computed(() =>
  effectiveScheme.value === 'dark' && hasDark.value
    ? darkLoaded.value
    : lightLoaded.value,
)

function readSchemeFromDom(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light'
  const scoped = rootRef.value?.closest('[scheme], [data-theme], .dark')
  if (scoped) {
    if (
      scoped.getAttribute('scheme') === 'dark' ||
      scoped.getAttribute('data-theme') === 'dark' ||
      scoped.classList.contains('dark')
    ) {
      return 'dark'
    }
    if (
      scoped.getAttribute('scheme') === 'light' ||
      scoped.getAttribute('data-theme') === 'light'
    ) {
      return 'light'
    }
  }
  const doc = document.documentElement
  return doc.getAttribute('scheme') === 'dark' ||
    doc.getAttribute('data-theme') === 'dark' ||
    doc.classList.contains('dark')
    ? 'dark'
    : 'light'
}

let schemeObserver: MutationObserver | null = null

const activeHeroSrc = computed(() =>
  effectiveScheme.value === 'dark' && props.hero.darkSrc
    ? props.hero.darkSrc
    : props.hero.src,
)

const resolvedHeroSeedColor = computed<string | null>(() => {
  if (props.hero.color === false) return null
  if (typeof props.hero.color === 'string' && props.hero.color !== 'auto') {
    return props.hero.color
  }
  if (activeHeroSrc.value) {
    const metaColor = resolveMeta.value(activeHeroSrc.value)?.color
    if (metaColor) return metaColor
    const sampled = sampledColors.value[activeHeroSrc.value]
    if (sampled) return sampled
  }
  return null
})

const heroRootStyle = computed<Record<string, string> | undefined>(() => {
  const style: Record<string, string> = {}
  if (resolvedHeroSeedColor.value) {
    style['--akari-media-color'] = resolvedHeroSeedColor.value
  }
  if (effectiveHeight.value) {
    style['--akari-hero-height'] = effectiveHeight.value
  }
  return Object.keys(style).length ? style : undefined
})

const overlayStyle = computed(() =>
  resolvedHeroSeedColor.value
    ? { '--akari-media-color': resolvedHeroSeedColor.value }
    : undefined,
)

const effectivePattern = computed<AkariHeroPatternName | null>(() => {
  if (props.pattern === null) return null
  if (props.pattern !== undefined) return props.pattern
  if (props.hero.pattern === 'none' || props.hero.pattern === 'auto') {
    return null
  }
  return props.hero.pattern
})

const backdropComponent = computed(() => {
  if (resolvedVariant.value.backdrop === false) return null
  if (resolvedVariant.value.backdrop) {
    return heroBackdrops.get(resolvedVariant.value.backdrop) ?? null
  }
  return heroBackdrops.get('default') ?? null
})

const hasBackdrop = computed(() => Boolean(slots.backdrop || backdropComponent.value))

const mergedBackdropProps = computed<Record<string, unknown>>(() => ({
  surface: 'backdrop',
  ...(effectivePattern.value ? { grid: 0 } : {}),
  ...(resolvedHeroSeedColor.value ? { color: resolvedHeroSeedColor.value } : {}),
  ...(props.hero.backdropProps ?? {}),
  ...(props.backdropProps ?? {}),
}))

function sampleImage(img: HTMLImageElement | null, key: string | undefined): void {
  if (!img || !key || props.hero.color === false) return
  if (typeof props.hero.color === 'string' && props.hero.color !== 'auto') return
  const color = sampleImageDominantColor(img)
  if (color && sampledColors.value[key] !== color) {
    sampledColors.value = { ...sampledColors.value, [key]: color }
  }
}

function markLightLoaded(): void {
  lightLoaded.value = true
  sampleImage(lightImage.value, props.hero.src)
}

function markDarkLoaded(): void {
  darkLoaded.value = true
  sampleImage(darkImage.value, props.hero.darkSrc)
}

function checkComplete(): void {
  if (lightImage.value?.complete) {
    lightLoaded.value = true
    sampleImage(lightImage.value, props.hero.src)
  }
  if (darkImage.value?.complete) {
    darkLoaded.value = true
    sampleImage(darkImage.value, props.hero.darkSrc)
  }
}

onMounted(() => {
  mounted.value = true
  detectedScheme.value = readSchemeFromDom()
  if (typeof MutationObserver !== 'undefined') {
    schemeObserver = new MutationObserver(() => {
      detectedScheme.value = readSchemeFromDom()
    })
    const opts: MutationObserverInit = {
      attributes: true,
      attributeFilter: ['scheme', 'data-theme', 'class'],
    }
    schemeObserver.observe(document.documentElement, opts)
    const scoped = rootRef.value?.closest('[scheme], [data-theme]')
    if (scoped && scoped !== document.documentElement) {
      schemeObserver.observe(scoped, opts)
    }
  }
  checkComplete()
})

onBeforeUnmount(() => {
  schemeObserver?.disconnect()
  schemeObserver = null
})

watch([src, darkSrc], async () => {
  lightLoaded.value = false
  darkLoaded.value = false
  await nextTick()
  checkComplete()
})
</script>

<template>
  <component
    :is="props.embedded ? 'div' : 'header'"
    ref="rootRef"
    class="akari-page-hero"
    :class="{ 'akari-page-hero--no-media': !hasMedia }"
    :data-type="resolvedVariant.type"
    :data-hero-layout="effectiveLayout"
    :data-hero-textless="isTextless ? '' : undefined"
    :data-hero-align="effectiveAlign"
    :data-hero-scrim="effectiveScrim"
    :data-scheme="scheme"
    :data-embedded="props.embedded ? 'true' : undefined"
    :data-has-backdrop="hasBackdrop ? 'true' : undefined"
    :data-akari-energy="resolvedVariant.type === 'aurora' ? '' : undefined"
    :data-akari-pattern="effectivePattern ?? undefined"
    :style="heroRootStyle"
  >
    <div
      class="akari-page-hero__text"
      data-akari-backdrop-host
      :data-akari-lit="(effectivePattern || resolvedVariant.type === 'aurora') && !isTextless && effectiveLayout !== 'full-bleed' ? 'custom' : undefined"
    >
      <div :ref="setHeroPlateRef" class="akari-page-hero__text-plate" aria-hidden="true">
        <slot
          name="backdrop"
          :hero="hero"
          :pattern="effectivePattern"
          :scheme="scheme"
          :backdrop-props="mergedBackdropProps"
        >
          <component
            :is="backdropComponent"
            v-if="backdropComponent"
            class="akari-page-hero__backdrop"
            v-bind="mergedBackdropProps"
            :hero="hero"
            :pattern="effectivePattern"
            :scheme="scheme"
            aria-hidden="true"
          />
        </slot>
        <template v-if="effectivePattern || resolvedVariant.type === 'aurora'">
          <span
            v-if="effectivePattern"
            class="akari-page-hero__pattern"
            data-akari-pattern-layer
            aria-hidden="true"
          ></span>
          <span class="akari-page-hero__light" aria-hidden="true">
            <span class="akari-page-hero__glow"></span>
            <span
              v-if="effectivePattern"
              class="akari-page-hero__focus"
              data-akari-pattern-layer
            ></span>
          </span>
        </template>
      </div>

      <slot name="eyebrow" :hero="hero">
        <time
          v-if="hero.date?.datetime"
          :ref="setEyebrowRef"
          class="akari-page-hero__date"
          :datetime="hero.date.datetime"
        >{{ hero.date.text }}</time>
        <p v-else-if="hero.date" :ref="setEyebrowRef" class="akari-page-hero__date">
          {{ hero.date.text }}
        </p>
      </slot>

      <slot name="title" :title="title">
        <h1
          :ref="setTitleRef"
          class="akari-page-hero__title"
          data-akari-page-title
          tabindex="-1"
        >{{ title }}</h1>
      </slot>

      <slot name="tagline" :tagline="hero.tagline">
        <p
          v-if="hero.tagline"
          :ref="setSubtitleRef"
          class="akari-page-hero__tagline"
        >
          {{ hero.tagline }}
        </p>
      </slot>

      <div v-if="$slots.actions" class="akari-page-hero__actions">
        <slot name="actions" :hero="hero" />
      </div>
    </div>

    <div
      v-if="hasMedia"
      :ref="setCoverRef"
      class="akari-page-hero__media"
      :data-akari-lit="(effectivePattern || resolvedVariant.type === 'aurora') ? 'custom' : undefined"
      data-akari-media="managed"
      :data-fit="hero.fit"
      :data-state="loaded ? 'loaded' : 'loading'"
      :style="hero.background ? { '--_background': hero.background } : undefined"
    >
      <template v-if="effectivePattern || resolvedVariant.type === 'aurora'">
        <span
          v-if="effectivePattern"
          class="akari-page-hero__pattern"
          data-akari-pattern-layer
          aria-hidden="true"
        ></span>
        <span class="akari-page-hero__light" aria-hidden="true">
          <span class="akari-page-hero__glow"></span>
          <span
            v-if="effectivePattern"
            class="akari-page-hero__focus"
            data-akari-pattern-layer
          ></span>
        </span>
      </template>

      <slot name="media" :hero="hero" :src="src" :dark-src="darkSrc" :loaded="loaded">
        <template v-if="darkSrc">
          <img
            ref="lightImage"
            class="akari-page-hero__image akari-page-hero__image--light"
            :src="src"
            :alt="hero.alt"
            :loading="props.sharedTransition ? 'eager' : 'lazy'"
            :decoding="props.sharedTransition ? 'sync' : 'async'"
            fetchpriority="high"
            @load="markLightLoaded"
            @error="markLightLoaded"
          />
          <img
            ref="darkImage"
            class="akari-page-hero__image akari-page-hero__image--dark"
            :src="darkSrc"
            :alt="hero.alt"
            :loading="props.sharedTransition ? 'eager' : 'lazy'"
            :decoding="props.sharedTransition ? 'sync' : 'async'"
            fetchpriority="high"
            @load="markDarkLoaded"
            @error="markDarkLoaded"
          />
        </template>
        <img
          v-else
          ref="lightImage"
          class="akari-page-hero__image"
          :src="src"
          :alt="hero.alt"
          :loading="props.sharedTransition ? 'eager' : 'lazy'"
          :decoding="props.sharedTransition ? 'sync' : 'async'"
          fetchpriority="high"
          @load="markLightLoaded"
          @error="markLightLoaded"
        />

        <Transition name="akari-media-fade">
          <span
            v-if="mounted && !loaded"
            class="akari-page-hero__loading"
            :style="overlayStyle"
            aria-hidden="true"
          >
            <m3e-loading-indicator></m3e-loading-indicator>
          </span>
        </Transition>
      </slot>
    </div>
  </component>
</template>

<style scoped>
.akari-page-hero {
  --_inset: var(--akari-ui-hero-inset, 8px);
  --_radius: var(
    --akari-ui-surface-radius,
    var(--md-sys-shape-corner-extra-large, 28px)
  );
  --_padding: var(--akari-ui-surface-padding, 24px);
  container-type: inline-size;
  display: grid;
  flex: none;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--_inset);
  margin-block: calc(var(--_inset) + var(--_padding) - var(--_radius)) 48px;
  margin-inline: calc(var(--_inset) - var(--_padding));
}

.akari-page-hero[data-type='banner'] {
  grid-template-columns: minmax(0, 1fr);
}

.akari-page-hero--no-media {
  grid-template-columns: minmax(0, 1fr);
}

.akari-page-hero[data-embedded='true'] {
  --_inset: var(--akari-article-media-inset, 10px);
  --_radius: var(
    --akari-article-surface-radius,
    var(--akari-ui-surface-radius, var(--md-sys-shape-corner-extra-large, 28px))
  );
  margin-block: 0;
  margin-inline: 0;
  padding: var(--_inset) var(--_inset) 4px;
}

.akari-page-hero[data-embedded='true'][data-type='minimal'] {
  padding: 24px 28px 8px;
}

.akari-page-hero[data-type='banner'] .akari-page-hero__media {
  min-height: clamp(220px, 34cqi, 380px);
}

.akari-page-hero[data-type='aurora'] {
  --akari-energy-source: var(
    --akari-ui-hero-energy,
    var(--akari-media-color, var(--md-sys-color-primary, #6750a4))
  );
  --akari-pattern-glow: 10%;
  --akari-pattern-spot: 0.14;
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__text::before {
  content: none;
}

.akari-page-hero[data-type='aurora']
  .akari-page-hero__text[data-akari-lit-active]::before {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-rim-x: inherit;
  --akari-light-rim-y: inherit;
  --akari-light-rx: inherit;
  --akari-light-ry: inherit;
  --akari-light-opacity: inherit;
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
  inset: -3px;
  z-index: -2;
  border-radius: inherit;
  pointer-events: none;
  opacity: var(--akari-light-opacity, 0);
  filter: blur(7.5px);
  background: radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-shift) 31%, transparent) 0%,
      color-mix(in oklab, var(--_lit-shift) 27.5%, transparent) 22%,
      color-mix(in oklab, var(--_lit-spark) 16%, transparent) 50%,
      color-mix(in oklab, var(--akari-energy-base) 5.5%, transparent) 76%,
      transparent 100%
    )
    calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) + 3px - var(--akari-light-rx, 136px) * 1.05)
    calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) + 3px - var(--akari-light-ry, 136px) * 1.05) /
    calc(var(--akari-light-rx, 136px) * 2.1)
    calc(var(--akari-light-ry, 136px) * 2.1) no-repeat;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__text[data-akari-lit-active]::before {
  background: radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-shift) 35%, transparent) 0%,
      color-mix(in oklab, var(--_lit-shift) 31%, transparent) 22%,
      color-mix(in oklab, var(--_lit-spark) 18%, transparent) 50%,
      color-mix(in oklab, var(--akari-energy-base) 6%, transparent) 76%,
      transparent 100%
    )
    calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) + 3px - var(--akari-light-rx, 136px) * 1.05)
    calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) + 3px - var(--akari-light-ry, 136px) * 1.05) /
    calc(var(--akari-light-rx, 136px) * 2.1)
    calc(var(--akari-light-ry, 136px) * 2.1) no-repeat;
}

.akari-page-hero[data-embedded='true'][data-type='aurora']
  .akari-page-hero__text[data-akari-lit-active]::before {
  inset: -1.5px;
  filter: blur(4px);
  opacity: calc(var(--akari-light-opacity, 0) * 0.6);
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__text-plate {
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
  border: 1.5px solid transparent;
  background:
    radial-gradient(
      ellipse 78% 72% at 12% 16%,
      color-mix(in oklab, var(--akari-energy-base) 4%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 72% 68% at 88% 20%,
      color-mix(in oklab, var(--akari-energy-shift) 4.5%, transparent) 0%,
      transparent 64%
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklab),
      color-mix(
        in oklab,
        var(--akari-energy-base) 2%,
        var(--akari-ui-hero-text-color, var(--md-sys-color-surface-container-low, #f7f2fa))
      ),
      color-mix(
        in oklab,
        var(--akari-energy-shift) 2%,
        var(--md-sys-color-surface-container, #f3edf7)
      )
    ) padding-box,
    linear-gradient(
      175deg,
      color-mix(in oklab, #ffffff 74%, transparent) 0%,
      color-mix(in oklab, #ffffff 20%, transparent) 42%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent) 100%
    ) border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 76%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, var(--akari-energy-base) 2%),
    -6px -4px 20px -14px
      color-mix(
        in oklab,
        var(--akari-energy-base) calc(9% * var(--akari-light-settle-gain, 1)),
        transparent
      ),
    6px 8px 22px -12px
      color-mix(
        in oklab,
        var(--akari-energy-shift) calc(10% * var(--akari-light-settle-gain, 1)),
        transparent
      );
}

.akari-page-hero[data-embedded='true'][data-type='aurora'] .akari-page-hero__text-plate {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 76%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, var(--akari-energy-base) 2%);
}

.akari-page-hero[data-type='aurora']
  .akari-page-hero__text[data-akari-lit-active]
  .akari-page-hero__text-plate {
  background:
    radial-gradient(
      ellipse 78% 72% at 12% 16%,
      color-mix(in oklab, var(--akari-energy-base) 4%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 72% 68% at 88% 20%,
      color-mix(in oklab, var(--akari-energy-shift) 4.5%, transparent) 0%,
      transparent 64%
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklab),
      color-mix(
        in oklab,
        var(--akari-energy-base) 2%,
        var(--akari-ui-hero-text-color, var(--md-sys-color-surface-container-low, #f7f2fa))
      ),
      color-mix(
        in oklab,
        var(--akari-energy-shift) 2%,
        var(--md-sys-color-surface-container, #f3edf7)
      )
    ) padding-box,
    radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-bevel-hi) var(--akari-light-alpha, 0%), transparent) 0%,
      color-mix(in oklab, var(--_lit-bevel-shoulder) calc(var(--akari-light-alpha, 0%) * 0.9), transparent) 22%,
      color-mix(in oklab, var(--_lit-shift) var(--akari-light-mid, 0%), transparent) 48%,
      color-mix(in oklab, var(--_lit-spark) var(--akari-light-sheen, 0%), transparent) 74%,
      transparent 100%
    ) calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - var(--akari-light-rx, 136px) * 1.15)
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - var(--akari-light-ry, 136px) * 1.15) /
      calc(var(--akari-light-rx, 136px) * 2.3) calc(var(--akari-light-ry, 136px) * 2.3)
      no-repeat border-box,
    linear-gradient(
      175deg,
      color-mix(in oklab, #ffffff 74%, transparent) 0%,
      color-mix(in oklab, #ffffff 20%, transparent) 42%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent) 100%
    ) border-box;
}

.akari-page-hero[data-embedded='true'][data-type='aurora']
  .akari-page-hero__text[data-akari-lit-active]
  .akari-page-hero__text-plate {
  background:
    radial-gradient(
      ellipse 78% 72% at 12% 16%,
      color-mix(in oklab, var(--akari-energy-base) 4%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 72% 68% at 88% 20%,
      color-mix(in oklab, var(--akari-energy-shift) 4.5%, transparent) 0%,
      transparent 64%
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklab),
      color-mix(
        in oklab,
        var(--akari-energy-base) 2%,
        var(--akari-ui-hero-text-color, var(--md-sys-color-surface-container-low, #f7f2fa))
      ),
      color-mix(
        in oklab,
        var(--akari-energy-shift) 2%,
        var(--md-sys-color-surface-container, #f3edf7)
      )
    ) padding-box,
    radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-bevel-hi) calc(var(--akari-light-alpha, 0%) * 0.8), transparent) 0%,
      color-mix(in oklab, var(--_lit-bevel-shoulder) calc(var(--akari-light-alpha, 0%) * 0.72), transparent) 22%,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-mid, 0%) * 0.8), transparent) 48%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-sheen, 0%) * 0.8), transparent) 74%,
      transparent 100%
    ) calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - var(--akari-light-rx, 136px) * 1.15)
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - var(--akari-light-ry, 136px) * 1.15) /
      calc(var(--akari-light-rx, 136px) * 2.3) calc(var(--akari-light-ry, 136px) * 2.3)
      no-repeat border-box,
    linear-gradient(
      175deg,
      color-mix(in oklab, #ffffff 74%, transparent) 0%,
      color-mix(in oklab, #ffffff 20%, transparent) 42%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent) 100%
    ) border-box;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__text-plate {
  background:
    radial-gradient(
      ellipse 78% 72% at 12% 16%,
      color-mix(in oklab, var(--akari-energy-base) 5.5%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 72% 68% at 88% 20%,
      color-mix(in oklab, var(--akari-energy-shift) 6%, transparent) 0%,
      transparent 64%
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklab),
      color-mix(
        in oklab,
        var(--akari-energy-base) 3%,
        var(--akari-ui-hero-text-color, var(--md-sys-color-surface-container-low, #1d1b20))
      ),
      color-mix(
        in oklab,
        var(--akari-energy-shift) 3%,
        var(--md-sys-color-surface-container, #211f26)
      )
    ) padding-box,
    linear-gradient(
      175deg,
      color-mix(in oklab, #ffffff 16%, transparent) 0%,
      color-mix(in oklab, #ffffff 4%, transparent) 42%,
      color-mix(in oklab, #000000 22%, transparent) 100%
    ) border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, var(--akari-energy-shift) 5%),
    inset 0 -1px 1.5px color-mix(in oklab, #000000 24%, transparent),
    -6px -4px 22px -14px
      color-mix(
        in oklab,
        var(--akari-energy-base) calc(12% * var(--akari-light-settle-gain, 1)),
        transparent
      ),
    6px 9px 24px -12px
      color-mix(
        in oklab,
        var(--akari-energy-shift) calc(13% * var(--akari-light-settle-gain, 1)),
        transparent
      );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-embedded='true'][data-type='aurora']
  .akari-page-hero__text-plate {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, var(--akari-energy-shift) 5%),
    inset 0 -1px 1.5px color-mix(in oklab, #000000 24%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__text[data-akari-lit-active]
  .akari-page-hero__text-plate {
  background:
    radial-gradient(
      ellipse 78% 72% at 12% 16%,
      color-mix(in oklab, var(--akari-energy-base) 5.5%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 72% 68% at 88% 20%,
      color-mix(in oklab, var(--akari-energy-shift) 6%, transparent) 0%,
      transparent 64%
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklab),
      color-mix(
        in oklab,
        var(--akari-energy-base) 3%,
        var(--akari-ui-hero-text-color, var(--md-sys-color-surface-container-low, #1d1b20))
      ),
      color-mix(
        in oklab,
        var(--akari-energy-shift) 3%,
        var(--md-sys-color-surface-container, #211f26)
      )
    ) padding-box,
    radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-bevel-hi) var(--akari-light-alpha, 0%), transparent) 0%,
      color-mix(in oklab, var(--_lit-bevel-shoulder) calc(var(--akari-light-alpha, 0%) * 0.9), transparent) 22%,
      color-mix(in oklab, var(--_lit-shift) var(--akari-light-mid, 0%), transparent) 48%,
      color-mix(in oklab, var(--_lit-spark) var(--akari-light-sheen, 0%), transparent) 74%,
      transparent 100%
    ) calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - var(--akari-light-rx, 136px) * 1.15)
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - var(--akari-light-ry, 136px) * 1.15) /
      calc(var(--akari-light-rx, 136px) * 2.3) calc(var(--akari-light-ry, 136px) * 2.3)
      no-repeat border-box,
    linear-gradient(
      175deg,
      color-mix(in oklab, #ffffff 16%, transparent) 0%,
      color-mix(in oklab, #ffffff 4%, transparent) 42%,
      color-mix(in oklab, #000000 22%, transparent) 100%
    ) border-box;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-embedded='true'][data-type='aurora']
  .akari-page-hero__text[data-akari-lit-active]
  .akari-page-hero__text-plate {
  background:
    radial-gradient(
      ellipse 78% 72% at 12% 16%,
      color-mix(in oklab, var(--akari-energy-base) 5.5%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 72% 68% at 88% 20%,
      color-mix(in oklab, var(--akari-energy-shift) 6%, transparent) 0%,
      transparent 64%
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklab),
      color-mix(
        in oklab,
        var(--akari-energy-base) 3%,
        var(--akari-ui-hero-text-color, var(--md-sys-color-surface-container-low, #1d1b20))
      ),
      color-mix(
        in oklab,
        var(--akari-energy-shift) 3%,
        var(--md-sys-color-surface-container, #211f26)
      )
    ) padding-box,
    radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-bevel-hi) calc(var(--akari-light-alpha, 0%) * 0.8), transparent) 0%,
      color-mix(in oklab, var(--_lit-bevel-shoulder) calc(var(--akari-light-alpha, 0%) * 0.72), transparent) 22%,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-mid, 0%) * 0.8), transparent) 48%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-sheen, 0%) * 0.8), transparent) 74%,
      transparent 100%
    ) calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - var(--akari-light-rx, 136px) * 1.15)
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - var(--akari-light-ry, 136px) * 1.15) /
      calc(var(--akari-light-rx, 136px) * 2.3) calc(var(--akari-light-ry, 136px) * 2.3)
      no-repeat border-box,
    linear-gradient(
      175deg,
      color-mix(in oklab, #ffffff 16%, transparent) 0%,
      color-mix(in oklab, #ffffff 4%, transparent) 42%,
      color-mix(in oklab, #000000 22%, transparent) 100%
    ) border-box;
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__glow {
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
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 11.5%, transparent) 0%,
    color-mix(in oklab, var(--_lit-spark) 7%, transparent) 38%,
    color-mix(in oklab, var(--akari-energy-base) 2.6%, transparent) 70%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__glow {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 15%, transparent) 0%,
    color-mix(in oklab, var(--_lit-spark) 9%, transparent) 38%,
    color-mix(in oklab, var(--akari-energy-base) 3.4%, transparent) 70%,
    transparent 100%
  );
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media {
  box-shadow:
    0 14px 34px -10px
      color-mix(
        in oklab,
        var(--akari-energy-base) calc(26% * var(--akari-light-settle-gain, 1)),
        transparent
      ),
    0 0 30px -6px
      color-mix(
        in oklab,
        var(--akari-energy-shift) calc(22% * var(--akari-light-settle-gain, 1)),
        transparent
      );
  transition: box-shadow var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media[data-akari-lit-hover] {
  box-shadow:
    0 18px 40px -10px
      color-mix(
        in oklab,
        var(--akari-energy-base) calc(34% * var(--akari-light-settle-gain, 1)),
        transparent
      ),
    0 0 38px -6px
      color-mix(
        in oklab,
        var(--akari-energy-shift) calc(28% * var(--akari-light-settle-gain, 1)),
        transparent
      );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media {
  box-shadow:
    0 16px 40px -10px
      color-mix(
        in oklab,
        var(--akari-energy-base) calc(40% * var(--akari-light-settle-gain, 1)),
        transparent
      ),
    0 0 38px -6px
      color-mix(
        in oklab,
        var(--akari-energy-shift) calc(32% * var(--akari-light-settle-gain, 1)),
        transparent
      );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media[data-akari-lit-hover] {
  box-shadow:
    0 20px 46px -10px
      color-mix(
        in oklab,
        var(--akari-energy-base) calc(50% * var(--akari-light-settle-gain, 1)),
        transparent
      ),
    0 0 46px -6px
      color-mix(
        in oklab,
        var(--akari-energy-shift) calc(40% * var(--akari-light-settle-gain, 1)),
        transparent
      );
}

.akari-page-hero[data-embedded='true'][data-type='aurora'] .akari-page-hero__media {
  box-shadow:
    0 10px 24px -10px
      color-mix(
        in oklab,
        var(--akari-energy-base) calc(22% * var(--akari-light-settle-gain, 1)),
        transparent
      ),
    0 0 20px -8px
      color-mix(
        in oklab,
        var(--akari-energy-shift) calc(16% * var(--akari-light-settle-gain, 1)),
        transparent
      );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-embedded='true'][data-type='aurora']
  .akari-page-hero__media {
  box-shadow:
    0 10px 24px -10px
      color-mix(
        in oklab,
        var(--akari-energy-base) calc(30% * var(--akari-light-settle-gain, 1)),
        transparent
      ),
    0 0 22px -8px
      color-mix(
        in oklab,
        var(--akari-energy-shift) calc(22% * var(--akari-light-settle-gain, 1)),
        transparent
      );
}

:root[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__media,
:root[data-akari-vt-capturing]
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media[data-akari-lit-hover],
:root[data-akari-vt-capturing]
  .akari-page-hero[data-embedded='true'][data-type='aurora']
  .akari-page-hero__media {
  box-shadow: none;
  transition: none;
}

:root[data-akari-light-settling='flight'] .akari-page-hero[data-type='aurora'] .akari-page-hero__media,
:root[data-akari-light-settling='flight'] .akari-page-hero[data-type='aurora'] .akari-page-hero__text-plate,
:root[data-akari-light-settling='hold'] .akari-page-hero[data-type='aurora'] .akari-page-hero__media,
:root[data-akari-light-settling='hold'] .akari-page-hero[data-type='aurora'] .akari-page-hero__text-plate {
  transition: none;
}

:root[data-akari-light-settling='fade'] .akari-page-hero[data-type='aurora'] .akari-page-hero__media,
:root[data-akari-light-settling='fade'] .akari-page-hero[data-type='aurora'] .akari-page-hero__text-plate {
  transition: box-shadow var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media[data-akari-lit-hover]::before {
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
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media[data-akari-lit-hover]::before {
  background: radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 5.8%), transparent) 0%,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 4.8%), transparent) 28%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 2.8%), transparent) 56%,
      color-mix(in oklab, var(--akari-energy-base) calc(var(--akari-light-soft, 0) * 1.1%), transparent) 80%,
      transparent 100%
    ) calc(var(--akari-light-x, -999px) - 320px)
      calc(var(--akari-light-y, -999px) - 320px) / 640px 640px no-repeat;
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media::after {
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
  --_media-bevel: linear-gradient(
    175deg var(--akari-in-oklab),
    color-mix(in oklab, #ffffff 52%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 12%, transparent) 48%,
    color-mix(in oklab, var(--md-sys-color-shadow, #000) 12%, transparent) 100%
  );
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
  background: var(--_media-bevel);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media::after {
  --_media-bevel: linear-gradient(
    175deg var(--akari-in-oklab),
    color-mix(in oklab, #ffffff 22%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 16%, transparent) 48%,
    color-mix(in oklab, #000000 26%, transparent) 100%
  );
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media[data-akari-lit-active]::after {
  background:
    radial-gradient(
      ellipse closest-side,
      color-mix(in oklab, var(--_lit-bevel-hi) calc(var(--akari-light-alpha, 0%) * 0.8), transparent) 0%,
      color-mix(in oklab, var(--_lit-bevel-shoulder) calc(var(--akari-light-alpha, 0%) * 0.72), transparent) 22%,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-mid, 0%) * 0.8), transparent) 48%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-sheen, 0%) * 0.8), transparent) 74%,
      transparent 100%
    ) calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - var(--akari-light-rx, 136px) * 1.15)
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - var(--akari-light-ry, 136px) * 1.15) /
      calc(var(--akari-light-rx, 136px) * 2.3) calc(var(--akari-light-ry, 136px) * 2.3) no-repeat,
    var(--_media-bevel);
}

[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__media::before,
[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__media::after {
  display: none;
  opacity: 0;
}

:root[data-akari-light-settling='flight']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media::before,
:root[data-akari-light-settling='flight']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media::after,
:root[data-akari-light-settling='hold']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media::before,
:root[data-akari-light-settling='hold']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media::after {
  opacity: 0;
  transition: none;
}

:root[data-akari-light-settling='fade']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media::after {
  transition: opacity var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

.akari-page-hero[data-type='minimal'] {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 24px;
  margin-block: 0 32px;
  margin-inline: 0;
}

.akari-page-hero[data-type='minimal'] .akari-page-hero__text {
  min-height: 0;
  padding: 0;
  border-radius: 0;
}

.akari-page-hero[data-type='minimal'][data-has-backdrop='true'] .akari-page-hero__text {
  padding: clamp(20px, 3cqi, 32px);
  border-radius: var(--md-sys-shape-corner-large, 16px);
}

.akari-page-hero[data-type='minimal'] .akari-page-hero__text-plate {
  background-color: transparent;
}

.akari-page-hero[data-type='minimal'] .akari-page-hero__media {
  width: clamp(96px, 16cqi, 160px);
  aspect-ratio: 1;
  border-radius: var(--md-sys-shape-corner-large, 16px);
}

.akari-page-hero__text,
.akari-page-hero__media {
  --akari-light-x: 50%;
  --akari-light-y: 50%;
  --_ink: var(--md-sys-color-on-surface, #1d1b20);
  position: relative;
  min-width: 0;
  border-radius: calc(var(--_radius) - var(--_inset));
  isolation: isolate;
}

.akari-page-hero__text {
  z-index: 2;
  display: flex;
  flex-direction: column;
  justify-content: center;
  box-sizing: border-box;
  min-height: clamp(240px, 32cqi, 400px);
  padding: clamp(24px, 4.5cqi, 56px);
  overflow: visible;
  background-color: transparent;
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-page-hero__text-plate {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-soft: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  isolation: isolate;
  overflow: hidden;
  pointer-events: none;
  background-color: var(
    --akari-ui-hero-text-color,
    var(--md-sys-color-surface-container, #f3edf7)
  );
}

.akari-page-hero__backdrop {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  z-index: 0;
  border-radius: inherit;
  pointer-events: none;
}

.akari-page-hero__pattern,
.akari-page-hero__light,
.akari-page-hero__glow,
.akari-page-hero__focus {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}

.akari-page-hero__text-plate > .akari-page-hero__pattern {
  z-index: 1;
}

.akari-page-hero__text-plate > .akari-page-hero__light {
  z-index: 2;
}

.akari-page-hero[data-has-backdrop='true'] {
  --akari-pattern-spot: 0.34;
}

.akari-page-hero[data-has-backdrop='true']
  .akari-page-hero__text-plate
  > .akari-page-hero__pattern {
  opacity: 0.13;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-has-backdrop='true']
  .akari-page-hero__text-plate
  > .akari-page-hero__pattern {
  opacity: 0.16;
}

.akari-page-hero__pattern,
.akari-page-hero__focus {
  background-color: var(--_ink);
  -webkit-mask-image: var(--akari-pattern-tile), var(--_reach);
  mask-image: var(--akari-pattern-tile), var(--_reach);
  -webkit-mask-size: var(--akari-pattern-size), 100% 100%;
  mask-size: var(--akari-pattern-size), 100% 100%;
  -webkit-mask-repeat: repeat, no-repeat;
  mask-repeat: repeat, no-repeat;
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
}

.akari-page-hero__pattern {
  --_reach: radial-gradient(circle at 100% 0%, #000, transparent 75%);
  opacity: 0.07;
  animation: akari-hero-pattern-in var(--md-sys-motion-duration-long-2, 500ms)
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)) both;
}

@keyframes akari-hero-pattern-in {
  from {
    opacity: 0;
  }
}

:dir(rtl) .akari-page-hero__pattern,
[dir='rtl'] .akari-page-hero__pattern {
  --_reach: radial-gradient(circle at 0% 0%, #000, transparent 75%);
}

.akari-page-hero__media .akari-page-hero__pattern {
  --_reach: radial-gradient(circle at 0% 100%, #000, transparent 75%);
}

:dir(rtl) .akari-page-hero__media .akari-page-hero__pattern,
[dir='rtl'] .akari-page-hero__media .akari-page-hero__pattern {
  --_reach: radial-gradient(circle at 100% 100%, #000, transparent 75%);
}

.akari-page-hero__light,
.akari-page-hero__glow,
.akari-page-hero__focus {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-soft: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
}

.akari-page-hero__light {
  opacity: 0;
  transition: opacity var(--md-sys-motion-duration-medium-2, 300ms)
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1));
}

.akari-page-hero__glow {
  inset: auto;
  top: 0;
  left: 0;
  width: 660px;
  height: 660px;
  border-radius: 50%;
  will-change: transform;
  transform: translate3d(
    calc(var(--akari-light-x, 0px) - 50%),
    calc(var(--akari-light-y, 0px) - 50%),
    0
  );
  background: radial-gradient(
    circle closest-side,
    color-mix(
        in oklab,
        var(--md-sys-color-primary, #6750a4)
          calc(var(--akari-pattern-glow, 4.5%) * 0.9),
        transparent
      )
      0%,
    color-mix(
        in oklab,
        var(--md-sys-color-primary, #6750a4)
          calc(var(--akari-pattern-glow, 4.5%) * 0.76),
        transparent
      )
      28%,
    color-mix(
        in oklab,
        var(--md-sys-color-primary, #6750a4)
          calc(var(--akari-pattern-glow, 4.5%) * 0.42),
        transparent
      )
      58%,
    color-mix(
        in oklab,
        var(--md-sys-color-primary, #6750a4)
          calc(var(--akari-pattern-glow, 4.5%) * 0.14),
        transparent
      )
      82%,
    transparent 100%
  );
}

.akari-page-hero__focus {
  --_reach: radial-gradient(
    circle 280px at var(--akari-light-x) var(--akari-light-y),
    #000 0%,
    rgb(0 0 0 / 0.78) 28%,
    rgb(0 0 0 / 0.38) 58%,
    rgb(0 0 0 / 0.12) 82%,
    transparent 100%
  );
  opacity: var(--akari-pattern-spot, 0.28);
}

:root[data-akari-hover]
  :is(.akari-page-hero__text, .akari-page-hero__media):hover
  .akari-page-hero__light {
  opacity: 1;
}

:root[data-akari-hover]
  :is(.akari-page-hero__text, .akari-page-hero__media)[data-akari-lit-hover]
  .akari-page-hero__light {
  opacity: min(1, var(--akari-light-soft, 0));
  transition: none;
}

:root[data-akari-vt-capturing] .akari-page-hero__light,
:root[data-akari-light-settling='flight'] .akari-page-hero__light,
:root[data-akari-light-settling='hold'] .akari-page-hero__light,
:root[data-akari-hover][data-akari-vt-capturing]
  :is(.akari-page-hero__text, .akari-page-hero__media):is(:hover, [data-akari-lit-hover])
  .akari-page-hero__light,
:root[data-akari-hover][data-akari-light-settling='flight']
  :is(.akari-page-hero__text, .akari-page-hero__media):is(:hover, [data-akari-lit-hover])
  .akari-page-hero__light,
:root[data-akari-hover][data-akari-light-settling='hold']
  :is(.akari-page-hero__text, .akari-page-hero__media):is(:hover, [data-akari-lit-hover])
  .akari-page-hero__light {
  opacity: 0;
  transition: none;
}

:root[data-akari-light-settling='fade']
  :is(.akari-page-hero__text, .akari-page-hero__media):not([data-akari-lit-hover])
  .akari-page-hero__light {
  transition: opacity var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

.akari-page-hero__date {
  margin: 0 0 24px;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: var(--md-sys-typescale-title-medium-font-size, 1rem);
  font-weight: var(--md-sys-typescale-title-medium-font-weight, 500);
  line-height: var(--md-sys-typescale-title-medium-line-height, 1.5rem);
  letter-spacing: var(--md-sys-typescale-title-medium-tracking, 0.009375rem);
}

.akari-page-hero__title {
  margin: 0;
  inline-size: fit-content;
  max-inline-size: 100%;
  font-size: clamp(2rem, 4.6cqi, 3.5625rem);
  font-weight: 400;
  line-height: 1.12;
  letter-spacing: -0.015625em;
  overflow-wrap: anywhere;
}

.akari-page-hero__title:focus-visible {
  outline: 2px solid var(--md-sys-color-primary, #6750a4);
  outline-offset: 4px;
  border-radius: 6px;
}

.akari-page-hero__tagline {
  margin: 16px 0 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-body-large-font-size, 1rem);
  line-height: var(--md-sys-typescale-body-large-line-height, 1.5rem);
  letter-spacing: var(--md-sys-typescale-body-large-tracking, 0.03125rem);
}

.akari-page-hero[data-has-backdrop='true'] .akari-page-hero__tagline {
  color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #1d1b20) 86%,
    var(--md-sys-color-on-surface-variant, #49454f)
  );
}

.akari-page-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-block-start: 24px;
}

.akari-page-hero__media {
  z-index: 1;
  overflow: hidden;
  background-color: var(
    --_background,
    var(
      --akari-ui-hero-media-color,
      var(--md-sys-color-primary-container, #eaddff)
    )
  );
}

.akari-page-hero__image {
  position: absolute;
  inset: 0;
  display: block;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.akari-page-hero__media[data-fit='contain'] .akari-page-hero__image {
  padding: clamp(16px, 3cqi, 40px);
  object-fit: contain;
}

.akari-page-hero__loading {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  border-radius: inherit;
  background-color: color-mix(
    in oklab,
    var(--akari-media-color, var(--md-sys-color-primary, #6750a4)) 16%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
  color: color-mix(
    in oklab,
    var(--akari-media-color, var(--md-sys-color-primary, #6750a4)) 72%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
  pointer-events: none;
}

.akari-page-hero__media[data-fit='contain'] .akari-page-hero__loading {
  inset: clamp(16px, 3cqi, 40px);
}

.akari-page-hero__loading m3e-loading-indicator {
  --m3e-loading-indicator-container-size: 40px;
  --m3e-loading-indicator-active-indicator-color: color-mix(
    in oklab,
    var(--akari-media-color, var(--md-sys-color-primary, #6750a4)) 72%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
  color: color-mix(
    in oklab,
    var(--akari-media-color, var(--md-sys-color-primary, #6750a4)) 72%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
}

.akari-page-hero[data-scheme='dark'] .akari-page-hero__image--light {
  display: none;
}

.akari-page-hero[data-scheme='light'] .akari-page-hero__image--dark {
  display: none;
}

/* -------------------------------------------------------------------------
 * Decoupled hero layout variants (compatible with `aurora` & standard types)
 * ------------------------------------------------------------------------- */
.akari-page-hero[data-hero-align='center'] > .akari-page-hero__text {
  align-items: center;
  text-align: center;
}

.akari-page-hero[data-hero-align='center'] > .akari-page-hero__text .akari-page-hero__actions {
  justify-content: center;
}

.akari-page-hero[data-hero-align='end'] > .akari-page-hero__text {
  align-items: flex-end;
  text-align: end;
}

.akari-page-hero[data-hero-align='end'] > .akari-page-hero__text .akari-page-hero__actions {
  justify-content: flex-end;
}

@media (min-width: 840px) {
  .akari-page-hero[data-hero-layout='split-reverse']:not(.akari-page-hero--no-media) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .akari-page-hero[data-hero-layout='split-reverse']:not(.akari-page-hero--no-media)
    > .akari-page-hero__media {
    grid-column: 1;
    grid-row: 1;
  }

  .akari-page-hero[data-hero-layout='split-reverse']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text {
    grid-column: 2;
    grid-row: 1;
  }
}

.akari-page-hero[data-hero-layout='banner'] {
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: auto;
}

.akari-page-hero[data-hero-layout='banner'] > .akari-page-hero__text {
  min-height: clamp(160px, 20cqi, 240px);
  padding: clamp(24px, 3.6cqi, 44px);
}

.akari-page-hero[data-hero-layout='banner'] > .akari-page-hero__media {
  min-height: var(--akari-hero-height, clamp(240px, 34cqi, 400px));
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media) {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(var(--akari-hero-height, clamp(300px, 38cqi, 460px)), auto);
  grid-auto-rows: auto;
  gap: 0;
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media {
  grid-area: 1 / 1;
  z-index: 1;
  min-height: 100%;
  border-radius: calc(var(--_radius) - var(--_inset));
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text {
  grid-area: 1 / 1;
  z-index: 2;
  justify-content: flex-end;
  align-items: flex-start;
  min-height: 100%;
  padding: clamp(28px, 4.5cqi, 52px);
  border-radius: calc(var(--_radius) - var(--_inset));
  background-color: transparent;
  color: var(--md-sys-color-on-surface, #1d1b20);
  pointer-events: none;
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text {
  justify-content: center;
  align-items: center;
  text-align: center;
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-align='end']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text {
  justify-content: flex-end;
  align-items: flex-end;
  text-align: end;
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > :is(.akari-page-hero__date, .akari-page-hero__title, .akari-page-hero__tagline, .akari-page-hero__actions) {
  position: relative;
  z-index: 1;
  max-inline-size: min(64ch, 100%);
  pointer-events: auto;
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text::before,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]::before {
  content: none;
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate
  > :is(.akari-page-hero__backdrop, .akari-page-hero__pattern, .akari-page-hero__light) {
  display: none;
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate {
  border: 0;
  box-shadow: none;
  background-color: transparent;
  background-image: linear-gradient(
    to top,
    color-mix(
      in oklab,
      var(--md-sys-color-surface-container-low, #f7f2fa) 88%,
      transparent
    ) 0%,
    color-mix(
      in oklab,
      var(--md-sys-color-surface-container-low, #f7f2fa) 62%,
      transparent
    ) 38%,
    color-mix(
      in oklab,
      var(--md-sys-color-surface-container-low, #f7f2fa) 16%,
      transparent
    ) 72%,
    transparent 100%
  );
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title {
  text-shadow: 0 1px 16px
    color-mix(
      in oklab,
      var(--md-sys-color-surface-container-low, #ffffff) 65%,
      transparent
    );
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline {
  color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #1d1b20) 86%,
    var(--md-sys-color-on-surface-variant, #49454f)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate {
  border: 0;
  box-shadow: none;
  background-color: transparent;
  background-image: linear-gradient(
    to top,
    color-mix(in oklab, #0c0a12 82%, var(--akari-energy-base, #000) 8%) 0%,
    color-mix(in oklab, #0c0a12 52%, transparent) 42%,
    color-mix(in oklab, #0c0a12 12%, transparent) 76%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text {
  color: #f8f6fc;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__date,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__date {
  color: color-mix(in oklab, #f8f6fc 92%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title {
  text-shadow: 0 2px 18px color-mix(in oklab, #000000 52%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline {
  color: color-mix(in oklab, #f8f6fc 84%, transparent);
  text-shadow: 0 1px 12px color-mix(in oklab, #000000 48%, transparent);
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate {
  background-image: radial-gradient(
    ellipse 78% 72% at 50% 50%,
    color-mix(
      in oklab,
      var(--md-sys-color-surface-container-low, #f7f2fa) 84%,
      transparent
    ) 0%,
    color-mix(
      in oklab,
      var(--md-sys-color-surface-container-low, #f7f2fa) 48%,
      transparent
    ) 54%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate {
  background-image: radial-gradient(
    ellipse 78% 72% at 50% 50%,
    color-mix(in oklab, #0c0a12 74%, var(--akari-energy-base, #000) 8%) 0%,
    color-mix(in oklab, #0c0a12 38%, transparent) 58%,
    transparent 100%
  );
}

/* Forced scrim="dark" */
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate {
  background-image: linear-gradient(
    to top,
    color-mix(in oklab, #0c0a12 84%, var(--akari-energy-base, #000) 8%) 0%,
    color-mix(in oklab, #0c0a12 54%, transparent) 42%,
    color-mix(in oklab, #0c0a12 14%, transparent) 78%,
    transparent 100%
  );
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate {
  background-image: radial-gradient(
    ellipse 78% 72% at 50% 50%,
    color-mix(in oklab, #0c0a12 76%, var(--akari-energy-base, #000) 8%) 0%,
    color-mix(in oklab, #0c0a12 40%, transparent) 58%,
    transparent 100%
  );
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text {
  color: #f8f6fc;
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__date,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__date {
  color: color-mix(in oklab, #f8f6fc 92%, transparent);
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title {
  text-shadow: 0 2px 18px color-mix(in oklab, #000000 54%, transparent);
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline {
  color: color-mix(in oklab, #f8f6fc 86%, transparent);
  text-shadow: 0 1px 12px color-mix(in oklab, #000000 48%, transparent);
}

/* Forced scrim="light" */
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate {
  background-image: linear-gradient(
    to top,
    color-mix(in oklab, #f8f5fc 90%, transparent) 0%,
    color-mix(in oklab, #f8f5fc 66%, transparent) 40%,
    color-mix(in oklab, #f8f5fc 20%, transparent) 74%,
    transparent 100%
  );
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='light'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='light'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate {
  background-image: radial-gradient(
    ellipse 78% 72% at 50% 50%,
    color-mix(in oklab, #f8f5fc 86%, transparent) 0%,
    color-mix(in oklab, #f8f5fc 52%, transparent) 54%,
    transparent 100%
  );
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text {
  color: #1d1b20;
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__date,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__date {
  color: #2b2730;
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title {
  text-shadow: 0 1px 14px color-mix(in oklab, #ffffff 68%, transparent);
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline {
  color: color-mix(in oklab, #1d1b20 84%, transparent);
  text-shadow: none;
}

/* Forced scrim="none" */
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='none']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='none']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='none']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='none']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='none']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed'][data-hero-scrim='none']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-page-hero__text-plate {
  background: none;
}

/* Decoupled minimal layout (preserved even under aurora) */
.akari-page-hero[data-hero-layout='minimal'] {
  grid-template-columns: minmax(0, 1fr) auto;
  grid-auto-rows: auto;
  align-items: center;
  gap: 24px;
  margin-block: 0 32px;
  margin-inline: 0;
}

.akari-page-hero[data-hero-layout='minimal'][data-embedded='true'] {
  padding: 24px 28px 8px;
  margin-block-end: 0;
}

.akari-page-hero[data-hero-layout='minimal'] > .akari-page-hero__text {
  min-height: 0;
  padding: 0;
  border-radius: 0;
}

.akari-page-hero[data-hero-layout='minimal'][data-has-backdrop='true'] > .akari-page-hero__text {
  padding: clamp(20px, 3cqi, 32px);
  border-radius: var(--md-sys-shape-corner-large, 16px);
}

.akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text::before,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]::before {
  content: none;
}

.akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora'][data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate {
  border: 0;
  background: none;
  box-shadow: none;
}

.akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate
  > :is(.akari-page-hero__pattern, .akari-page-hero__light) {
  display: none;
}

.akari-page-hero[data-hero-layout='minimal'] > .akari-page-hero__media {
  width: clamp(96px, 16cqi, 160px);
  aspect-ratio: 1;
  min-height: 0;
  border-radius: var(--md-sys-shape-corner-large, 16px);
}

/* Textless / image-only (pure artwork with sr-only accessible heading) */
.akari-page-hero[data-hero-textless]:not(.akari-page-hero--no-media),
.akari-page-hero[data-hero-layout='image-only']:not(.akari-page-hero--no-media) {
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: auto;
  gap: 0;
}

.akari-page-hero[data-hero-textless]:not(.akari-page-hero--no-media) > .akari-page-hero__text,
.akari-page-hero[data-hero-layout='image-only']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text {
  position: absolute;
  width: 1px;
  height: 1px;
  min-height: 0;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  pointer-events: none;
}

.akari-page-hero[data-hero-textless]:not(.akari-page-hero--no-media)
  > .akari-page-hero__text::before,
.akari-page-hero[data-hero-layout='image-only']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text::before {
  content: none;
}

.akari-page-hero[data-hero-textless]:not(.akari-page-hero--no-media) > .akari-page-hero__media,
.akari-page-hero[data-hero-layout='image-only']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media {
  grid-column: 1;
  grid-row: 1;
  width: 100%;
  aspect-ratio: auto;
  min-height: var(--akari-hero-height, clamp(260px, 38cqi, 460px));
  border-radius: calc(var(--_radius) - var(--_inset));
}

@media (max-width: 839.98px) {
  .akari-page-hero {
    grid-template-columns: minmax(0, 1fr);
    grid-auto-rows: 1fr;
    margin-block-end: 32px;
  }

  .akari-page-hero[data-hero-layout='split-reverse'] > .akari-page-hero__media,
  .akari-page-hero[data-hero-layout='split-reverse'] > .akari-page-hero__text {
    grid-column: auto;
    grid-row: auto;
  }

  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media) {
    grid-template-rows: minmax(var(--akari-hero-height, clamp(240px, 56cqi, 360px)), auto);
    grid-auto-rows: auto;
  }

  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text {
    padding: 22px 24px;
  }

  .akari-page-hero[data-hero-textless]:not(.akari-page-hero--no-media) > .akari-page-hero__media,
  .akari-page-hero[data-hero-layout='image-only']:not(.akari-page-hero--no-media)
    > .akari-page-hero__media {
    min-height: var(--akari-hero-height, clamp(200px, 46cqi, 320px));
  }

  .akari-page-hero[data-embedded='true'] {
    margin-block-end: 0;
  }

  .akari-page-hero[data-type='minimal'],
  .akari-page-hero[data-hero-layout='minimal'] {
    grid-template-columns: minmax(0, 1fr);
    grid-auto-rows: auto;
  }

  .akari-page-hero[data-hero-layout='minimal'] > .akari-page-hero__media {
    width: clamp(88px, 28cqi, 132px);
  }

  .akari-page-hero__title {
    font-size: clamp(2rem, 7cqi, 2.8125rem);
  }

  .akari-page-hero__media {
    aspect-ratio: auto;
  }
}

@media (max-width: 640px) {
  .akari-page-hero[data-embedded='true'][data-type='minimal'] {
    padding: 18px 20px 6px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-page-hero__pattern {
    animation: none;
  }

  .akari-page-hero__light,
  .akari-page-hero[data-type='aurora'] .akari-page-hero__media,
  .akari-page-hero[data-type='aurora'] .akari-page-hero__text-plate,
  :root[data-akari-light-settling='fade']
    .akari-page-hero[data-type='aurora']
    .akari-page-hero__media,
  :root[data-akari-light-settling='fade']
    .akari-page-hero[data-type='aurora']
    .akari-page-hero__text-plate,
  :root[data-akari-light-settling='fade']
    .akari-page-hero[data-type='aurora']
    .akari-page-hero__media::after,
  :root[data-akari-light-settling='fade']
    :is(.akari-page-hero__text, .akari-page-hero__media):not([data-akari-lit-hover])
    .akari-page-hero__light {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-page-hero__pattern,
  .akari-page-hero__light {
    display: none;
  }

  .akari-page-hero__loading {
    background-color: Canvas;
  }

  .akari-page-hero__loading m3e-loading-indicator {
    --m3e-loading-indicator-active-indicator-color: CanvasText;
    color: CanvasText;
  }

  .akari-page-hero[data-type='aurora'] .akari-page-hero__text::before {
    display: none;
  }

  .akari-page-hero[data-type='aurora'] .akari-page-hero__text-plate {
    border-color: CanvasText;
    background: Canvas;
    box-shadow: none;
  }

  .akari-page-hero[data-type='aurora'] .akari-page-hero__media {
    box-shadow: none;
  }

  .akari-page-hero[data-type='aurora'] .akari-page-hero__media::before,
  .akari-page-hero[data-type='aurora'] .akari-page-hero__media::after {
    display: none;
  }

  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    > .akari-page-hero__text-plate,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    > .akari-page-hero__text-plate {
    background: Canvas;
    border: 1px solid CanvasText;
  }

  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text {
    color: CanvasText;
  }

  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    .akari-page-hero__title,
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    .akari-page-hero__tagline {
    text-shadow: none;
  }
}
</style>

<style>
:root:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero:not([data-scheme])
  .akari-page-hero__image--light {
  display: none;
}

:root:not([scheme='dark']):not([data-theme='dark']):not(.dark)
  .akari-page-hero:not([data-scheme])
  .akari-page-hero__image--dark {
  display: none;
}
</style>
