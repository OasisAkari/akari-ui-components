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
  videoSrc?: string
  videoDarkSrc?: string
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
  videoSrc: undefined,
  videoDarkSrc: undefined,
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

const src = computed(() => (props.hero.src ? heroImageHref(props.hero.src, resolveUrl.value) : ''))
const darkSrc = computed(() =>
  props.hero.darkSrc ? heroImageHref(props.hero.darkSrc, resolveUrl.value) : '',
)
const rawLightVideoSrc = computed(() =>
  (props.videoSrc !== undefined ? props.videoSrc : props.hero.videoSrc ?? '').trim(),
)
const rawDarkVideoSrc = computed(() =>
  (props.videoDarkSrc !== undefined ? props.videoDarkSrc : props.hero.videoDarkSrc ?? '').trim(),
)
const resolvedVideoSrc = computed(() =>
  rawLightVideoSrc.value ? heroImageHref(rawLightVideoSrc.value, resolveUrl.value) : '',
)
const resolvedDarkVideoSrc = computed(() =>
  rawDarkVideoSrc.value ? heroImageHref(rawDarkVideoSrc.value, resolveUrl.value) : '',
)
const hasMedia = computed(() =>
  Boolean(src.value || darkSrc.value || resolvedVideoSrc.value || resolvedDarkVideoSrc.value || slots.media),
)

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
        effectiveLayout.value !== 'full-bleed' &&
        !isTextless.value,
    ),
})
const eyebrowAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'eyebrow',
  kind: 'text',
  enabled: () =>
    Boolean(
      anchorsEnabled.value &&
        !isTextless.value &&
        !slots.eyebrow &&
        Boolean(props.hero.date),
    ),
})
const titleAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'title',
  kind: 'text',
  enabled: () => Boolean(anchorsEnabled.value && !isTextless.value && !slots.title),
})
const subtitleAnchor = useSharedAnchor({
  id: anchorId,
  slot: 'subtitle',
  kind: 'content',
  enabled: () =>
    Boolean(
      anchorsEnabled.value &&
        !isTextless.value &&
        !slots.tagline &&
        Boolean(props.hero.tagline),
    ),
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
let gpuTierObserver: MutationObserver | null = null
let motionQuery: MediaQueryList | null = null
let intersectionObserver: IntersectionObserver | null = null
let armRaf = 0
let armIdleHandle: number | null = null
let armTimer: ReturnType<typeof setTimeout> | null = null

const prefersReducedMotion = ref(false)
const isBadGpu = ref(false)
const videoReady = ref(false)
const videoFailed = ref(false)
const videoLoadArmed = ref(false)
const isInViewport = ref(true)
const isPageVisible = ref(true)
const videoRef = ref<HTMLVideoElement | null>(null)

const activeVideoSrc = computed(() =>
  effectiveScheme.value === 'dark' && resolvedDarkVideoSrc.value
    ? resolvedDarkVideoSrc.value
    : resolvedVideoSrc.value,
)
const hasVideo = computed(() => Boolean(activeVideoSrc.value))
const showVideo = computed(
  () =>
    hasVideo.value &&
    !prefersReducedMotion.value &&
    !isBadGpu.value &&
    !videoFailed.value,
)
const videoPoster = computed(() => {
  const poster = effectiveScheme.value === 'dark' && darkSrc.value ? darkSrc.value : src.value
  return poster || undefined
})

function cancelVideoArm(): void {
  if (armRaf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(armRaf)
  }
  armRaf = 0
  if (armIdleHandle !== null && typeof window !== 'undefined') {
    const cancelIdle = (
      window as Window & { cancelIdleCallback?: (id: number) => void }
    ).cancelIdleCallback
    cancelIdle?.(armIdleHandle)
    armIdleHandle = null
  }
  if (armTimer !== null) {
    clearTimeout(armTimer)
    armTimer = null
  }
}

function scheduleVideoArm(): void {
  if (videoLoadArmed.value || typeof window === 'undefined') return
  cancelVideoArm()
  const arm = () => {
    armIdleHandle = null
    armTimer = null
    videoLoadArmed.value = true
  }
  const requestIdle = (
    window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout?: number },
      ) => number
    }
  ).requestIdleCallback
  const afterPaint = () => {
    armRaf = 0
    if (typeof requestIdle === 'function') {
      armIdleHandle = requestIdle(arm, { timeout: 300 })
    } else {
      armTimer = setTimeout(arm, 150)
    }
  }
  if (typeof requestAnimationFrame === 'function') {
    armRaf = requestAnimationFrame(afterPaint)
  } else {
    armTimer = setTimeout(arm, 150)
  }
}

function syncPlayback(): void {
  const el = videoRef.value
  if (!el || !videoLoadArmed.value) return
  if (showVideo.value && isInViewport.value && isPageVisible.value) {
    const promise = el.play()
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {
        // Autoplay blocked by browser policy; static image stays visible underneath.
      })
    }
  } else {
    el.pause()
  }
}

function onVideoReady(): void {
  videoReady.value = true
  syncPlayback()
}

function onVideoError(): void {
  videoFailed.value = true
  videoReady.value = false
}

function onMotionChange(event: MediaQueryListEvent): void {
  prefersReducedMotion.value = event.matches
  syncPlayback()
}

function onVisibilityChange(): void {
  if (typeof document === 'undefined') return
  isPageVisible.value = !document.hidden
  syncPlayback()
}

function observeVideo(el: HTMLVideoElement | null): void {
  intersectionObserver?.disconnect()
  intersectionObserver = null
  if (!el || typeof IntersectionObserver === 'undefined') return
  intersectionObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0]
      if (!entry) return
      isInViewport.value = entry.isIntersecting
      syncPlayback()
    },
    { rootMargin: '240px 0px 240px 0px', threshold: 0 },
  )
  intersectionObserver.observe(el)
}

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
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    prefersReducedMotion.value = motionQuery.matches
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', onMotionChange)
    }
  }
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
  if (typeof document !== 'undefined') {
    isBadGpu.value = document.documentElement.dataset.akariGpuTier === 'bad'
    if (typeof MutationObserver !== 'undefined') {
      gpuTierObserver = new MutationObserver(() => {
        const nextBad = document.documentElement.dataset.akariGpuTier === 'bad'
        if (nextBad !== isBadGpu.value) {
          isBadGpu.value = nextBad
          if (nextBad) {
            cancelVideoArm()
          }
          syncPlayback()
        }
      })
      gpuTierObserver.observe(document.documentElement, {
        subtree: false,
        attributes: true,
        attributeFilter: ['data-akari-gpu-tier'],
      })
    }
    isPageVisible.value = !document.hidden
    document.addEventListener('visibilitychange', onVisibilityChange)
  }
  observeVideo(videoRef.value)
  if (showVideo.value) {
    scheduleVideoArm()
  }
  if (videoRef.value && videoRef.value.readyState >= 2) {
    videoReady.value = true
    syncPlayback()
  }
  checkComplete()
})

onBeforeUnmount(() => {
  cancelVideoArm()
  if (typeof motionQuery?.removeEventListener === 'function') {
    motionQuery.removeEventListener('change', onMotionChange)
  }
  motionQuery = null
  schemeObserver?.disconnect()
  schemeObserver = null
  gpuTierObserver?.disconnect()
  gpuTierObserver = null
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
  intersectionObserver?.disconnect()
  intersectionObserver = null
})

watch(activeVideoSrc, () => {
  videoReady.value = false
  videoFailed.value = false
})

watch(videoRef, (el) => {
  observeVideo(el)
  if (el && el.readyState >= 2) {
    videoReady.value = true
    syncPlayback()
  }
})

watch(showVideo, (allowed) => {
  if (allowed) {
    if (!videoLoadArmed.value) {
      scheduleVideoArm()
    }
  } else {
    cancelVideoArm()
  }
  syncPlayback()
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
      :data-akari-light-rig="(effectivePattern || resolvedVariant.type === 'aurora') && !isTextless && effectiveLayout !== 'full-bleed' ? '' : undefined"
    >
      <span
        v-if="resolvedVariant.type === 'aurora' && !isTextless && effectiveLayout !== 'full-bleed'"
        class="akari-page-hero__halo"
      data-akari-halo-shell
        aria-hidden="true"
      >
        <span
          class="akari-page-hero__halo-spot"
          data-akari-light-halo
          :data-akari-halo-opacity="props.embedded ? '0.85' : '1'"
          :data-akari-halo-inset="props.embedded ? '10' : '14'"
        ></span>
      </span>
      <span
        v-if="resolvedVariant.type === 'aurora' && !isTextless && effectiveLayout !== 'full-bleed'"
        class="akari-page-hero__rim"
        aria-hidden="true"
      >
        <span
          class="akari-page-hero__rim-spot"
          data-akari-light-rim
          data-akari-rim-opacity="1"
        ></span>
      </span>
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
          <span class="akari-page-hero__light" data-akari-light-sheen-layer aria-hidden="true">
            <span
              class="akari-page-hero__glow"
              data-akari-light-sheen
              data-akari-sheen-scale="4.125"
            ></span>
            <span
              v-if="effectivePattern"
              class="akari-page-hero__focus"
              data-akari-light-focus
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
      :data-akari-lit="resolvedVariant.type === 'aurora' ? 'custom' : undefined"
      :data-akari-light-rig="resolvedVariant.type === 'aurora' ? '' : undefined"
      data-akari-media="managed"
      :data-fit="hero.fit"
      :data-state="loaded ? 'loaded' : 'loading'"
      :style="hero.background ? { '--_background': hero.background } : undefined"
    >
      <template v-if="resolvedVariant.type === 'aurora'">
        <span class="akari-page-hero__rim" aria-hidden="true">
          <span
            class="akari-page-hero__rim-spot"
            data-akari-light-rim
            data-akari-rim-opacity="0.8"
          ></span>
        </span>
        <span class="akari-page-hero__light" data-akari-light-sheen-layer aria-hidden="true">
          <span
            class="akari-page-hero__glow"
            data-akari-light-sheen
            data-akari-sheen-scale="4.125"
          ></span>
        </span>
      </template>

      <slot
        name="media"
        :hero="hero"
        :src="src"
        :dark-src="darkSrc"
        :video-src="activeVideoSrc"
        :video-ready="videoReady"
        :loaded="loaded"
      >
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
          v-else-if="src"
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

        <video
          v-if="showVideo"
          ref="videoRef"
          :key="activeVideoSrc"
          class="akari-page-hero__image akari-page-hero__video"
          :class="{ 'is-ready': videoReady }"
          :src="videoLoadArmed ? activeVideoSrc : undefined"
          :poster="videoPoster"
          autoplay
          loop
          muted
          playsinline
          :preload="videoLoadArmed ? 'auto' : 'none'"
          aria-hidden="true"
          tabindex="-1"
          @loadeddata="onVideoReady"
          @canplay="onVideoReady"
          @error="onVideoError"
        />

        <Transition name="akari-media-fade">
          <span
            v-if="mounted && !loaded && (src || darkSrc)"
            class="akari-page-hero__loading"
            :style="overlayStyle"
            aria-hidden="true"
          >
            <m3e-loading-indicator></m3e-loading-indicator>
          </span>
        </Transition>
      </slot>

      <span
        v-if="effectiveLayout === 'full-bleed' && !isTextless && effectiveScrim !== 'none'"
        class="akari-page-hero__scrim"
        aria-hidden="true"
      ></span>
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

/* Exact 8-gradient concentric SDF outward halo (zero mask-composite, zero filter: blur). */
.akari-page-hero__halo {
  --_hr: calc(var(--_radius) - var(--_inset));
  --_hz: -2;
}

.akari-page-hero[data-embedded='true'][data-type='aurora']
  .akari-page-hero__text
  > .akari-page-hero__halo {
  --_hs: 10px;
}

.akari-page-hero__halo-spot {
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
  position: absolute;
  top: 0;
  left: 0;
  width: 104px;
  height: 104px;
  pointer-events: none;
  opacity: 0;
  transform-origin: 50% 50%;
  transform: translate3d(
      calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) + var(--_hs, 14px) - 52px),
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) + var(--_hs, 14px) - 52px),
      0
    )
    scale(calc(var(--akari-light-sx, 1) * 2.8), calc(var(--akari-light-sy, 1) * 2.8));
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-shift) 31%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 27.5%, transparent) 22%,
    color-mix(in oklab, var(--_lit-spark) 16%, transparent) 50%,
    color-mix(in oklab, var(--akari-energy-base) 5.5%, transparent) 76%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__halo-spot {
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-shift) 35%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 31%, transparent) 22%,
    color-mix(in oklab, var(--_lit-spark) 18%, transparent) 50%,
    color-mix(in oklab, var(--akari-energy-base) 6%, transparent) 76%,
    transparent 100%
  );
}

.akari-page-hero[data-type='aurora']
  .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__halo {
  visibility: visible;
}

.akari-page-hero[data-type='aurora']
  .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__halo
  > .akari-page-hero__halo-spot {
  will-change: transform, opacity;
}

/* Zero-mask 1.5px rim layer occluded behind opaque text-plate / inset cover media. */
.akari-page-hero__rim {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
  opacity: 1;
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__text > .akari-page-hero__rim {
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 74%, transparent) 0%,
    color-mix(in oklab, #ffffff 20%, transparent) 42%,
    color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent) 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__text
  > .akari-page-hero__rim {
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 16%, transparent) 0%,
    color-mix(in oklab, #ffffff 7%, var(--akari-energy-shift) 3%) 48%,
    color-mix(in oklab, #000000 10%, transparent) 100%
  );
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media > .akari-page-hero__rim {
  background: linear-gradient(
    175deg var(--akari-in-oklab),
    color-mix(in oklab, #ffffff 52%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 12%, transparent) 48%,
    color-mix(in oklab, var(--md-sys-color-shadow, #000) 12%, transparent) 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media
  > .akari-page-hero__rim {
  background: linear-gradient(
    175deg var(--akari-in-oklab),
    color-mix(in oklab, #ffffff 22%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 16%, transparent) 48%,
    color-mix(in oklab, #000000 26%, transparent) 100%
  );
}

.akari-page-hero__rim-spot {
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
  position: absolute;
  top: 0;
  left: 0;
  width: 104px;
  height: 104px;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  transform-origin: 50% 50%;
  transform: translate3d(
      calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - 52px),
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - 52px),
      0
    )
    scale(calc(var(--akari-light-sx, 1) * 3), calc(var(--akari-light-sy, 1) * 3));
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-bevel-hi) 38%, transparent) 0%,
    color-mix(in oklab, var(--_lit-bevel-shoulder) 34%, transparent) 22%,
    color-mix(in oklab, var(--_lit-shift) 24%, transparent) 48%,
    color-mix(in oklab, var(--_lit-spark) 10%, transparent) 74%,
    transparent 100%
  );
}

.akari-page-hero[data-type='aurora']
  .akari-page-hero__text
  > .akari-page-hero__rim
  > .akari-page-hero__rim-spot {
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-bevel-hi) 48%, transparent) 0%,
    color-mix(in oklab, var(--_lit-bevel-shoulder) 40%, transparent) 22%,
    color-mix(in oklab, var(--_lit-shift) 26%, transparent) 48%,
    color-mix(in oklab, var(--_lit-spark) 11%, transparent) 74%,
    transparent 100%
  );
}

/* Light-mode luminous edge calibration (uses energy.css tokens with safe fallbacks). */
:root:not(.dark):not([data-theme='dark']):not([scheme='dark'])
  .akari-page-hero[data-type='aurora']:not([data-scheme='dark'])
  .akari-page-hero__halo-spot[data-akari-light-halo] {
  --_lit-bleed-light: color-mix(
    in oklab,
    #ffffff 40%,
    var(--akari-light-bleed, var(--akari-energy-shift))
  );
  --_lit-halo-core: color-mix(
    in oklab,
    var(--akari-light-halo-core, color-mix(in oklab, #ffffff 44%, var(--akari-energy-shift))),
    var(--_lit-bleed-light) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-halo-tail: color-mix(
    in oklab,
    var(--akari-light-halo-tail, color-mix(in oklab, #ffffff 50%, var(--akari-energy-spark))),
    var(--_lit-bleed-light) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-halo-core) 24%, transparent) 0%,
    color-mix(in oklab, var(--_lit-halo-core) 18%, transparent) 24%,
    color-mix(in oklab, var(--_lit-halo-tail) 10%, transparent) 52%,
    color-mix(in oklab, var(--_lit-halo-tail) 3%, transparent) 78%,
    transparent 100%
  );
}

:root:not(.dark):not([data-theme='dark']):not([scheme='dark'])
  .akari-page-hero[data-type='aurora']:not([data-scheme='dark'])
  .akari-page-hero__rim-spot[data-akari-light-rim] {
  --_lit-bleed-light: color-mix(
    in oklab,
    #ffffff 34%,
    var(--akari-light-bleed, var(--akari-energy-shift))
  );
  --_lit-rim-vivid: color-mix(
    in oklab,
    var(--akari-light-rim-vivid, color-mix(in oklab, #ffffff 30%, var(--akari-energy-shift))),
    var(--_lit-bleed-light) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-rim-core: color-mix(
    in oklab,
    #ffffff 42%,
    var(--_lit-rim-vivid)
  );
  --_lit-rim-tail: color-mix(
    in oklab,
    var(--akari-light-rim-tail, color-mix(in oklab, #ffffff 36%, var(--akari-energy-spark))),
    var(--_lit-bleed-light) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-rim-core) 76%, transparent) 0%,
    color-mix(in oklab, var(--_lit-rim-vivid) 66%, transparent) 24%,
    color-mix(in oklab, var(--_lit-rim-tail) 38%, transparent) 52%,
    color-mix(in oklab, var(--_lit-rim-tail) 12%, transparent) 78%,
    transparent 100%
  );
}

:root:not(.dark):not([data-theme='dark']):not([scheme='dark'])
  .akari-page-hero[data-type='aurora']:not([data-scheme='dark'])
  .akari-page-hero__text
  > .akari-page-hero__rim
  > .akari-page-hero__rim-spot[data-akari-light-rim] {
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-rim-core) 82%, transparent) 0%,
    color-mix(in oklab, var(--_lit-rim-vivid) 72%, transparent) 24%,
    color-mix(in oklab, var(--_lit-rim-tail) 42%, transparent) 52%,
    color-mix(in oklab, var(--_lit-rim-tail) 14%, transparent) 78%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__text
  > .akari-page-hero__rim
  > .akari-page-hero__rim-spot {
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-bevel-hi) 54%, transparent) 0%,
    color-mix(in oklab, var(--_lit-bevel-shoulder) 44%, transparent) 22%,
    color-mix(in oklab, var(--_lit-shift) 28%, transparent) 48%,
    color-mix(in oklab, var(--_lit-spark) 12%, transparent) 74%,
    transparent 100%
  );
}

.akari-page-hero[data-type='aurora']
  :is(.akari-page-hero__text, .akari-page-hero__media)[data-akari-lit-active]
  > .akari-page-hero__rim
  > .akari-page-hero__rim-spot {
  visibility: visible;
  will-change: transform, opacity;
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
    ) padding-box;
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
    ) padding-box;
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
  background-color: transparent;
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
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media:hover {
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
  .akari-page-hero__media:hover {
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
  .akari-page-hero__media:hover,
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

/* Inset media contents by 1.5px so the zero-mask `__rim` paints cleanly around all 4 sides. */
.akari-page-hero[data-type='aurora'] .akari-page-hero__media::before {
  content: '';
  position: absolute;
  inset: 1.5px;
  z-index: 0;
  border-radius: calc(var(--_radius) - var(--_inset) - 1.5px);
  background-color: var(
    --_background,
    var(
      --akari-ui-hero-media-color,
      var(--md-sys-color-primary-container, #eaddff)
    )
  );
  pointer-events: none;
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media > .akari-page-hero__image {
  inset: 1.5px;
  z-index: 1;
  width: calc(100% - 3px);
  height: calc(100% - 3px);
  border-radius: calc(var(--_radius) - var(--_inset) - 1.5px);
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media > .akari-page-hero__pattern,
.akari-page-hero[data-type='aurora'] .akari-page-hero__media > .akari-page-hero__scrim {
  inset: 1.5px;
  z-index: 1;
  border-radius: calc(var(--_radius) - var(--_inset) - 1.5px);
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media > .akari-page-hero__light,
.akari-page-hero[data-type='aurora'] .akari-page-hero__media > .akari-page-hero__loading {
  inset: 1.5px;
  z-index: 2;
  border-radius: calc(var(--_radius) - var(--_inset) - 1.5px);
  overflow: hidden;
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media .akari-page-hero__glow {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 4.2%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 3.5%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 2.1%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 0.8%, transparent) 80%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media
  .akari-page-hero__glow {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 5.8%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 4.8%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 2.8%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.1%, transparent) 80%,
    transparent 100%
  );
}

[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__halo,
[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__rim,
[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__light,
[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__halo-spot,
[data-akari-vt-capturing] .akari-page-hero[data-type='aurora'] .akari-page-hero__rim-spot {
  visibility: hidden;
  opacity: 0;
  will-change: auto;
}

:root[data-akari-light-settling='flight']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__halo,
:root[data-akari-light-settling='flight']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__rim,
:root[data-akari-light-settling='hold']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__halo,
:root[data-akari-light-settling='hold']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__rim {
  opacity: 0;
  transition: none;
}

:root[data-akari-light-settling='fade']
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__rim {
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

.akari-page-hero__pattern {
  --_reach: radial-gradient(circle at 100% 0%, #000, transparent 75%);
  background-image: var(--akari-pattern-bg, var(--akari-pattern-tile));
  background-size: var(--akari-pattern-size);
  background-repeat: repeat;
  mask-image: var(--_reach);
  mask-size: 100% 100%;
  mask-repeat: no-repeat;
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
  width: 160px;
  height: 160px;
  border-radius: 50%;
  transform-origin: 50% 50%;
  transform: translate3d(
      calc(var(--akari-light-x, 0px) - 80px),
      calc(var(--akari-light-y, 0px) - 80px),
      0
    )
    scale(4.125);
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
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: var(--akari-pattern-spot, 0.28);
  background-image: var(--akari-pattern-bg, var(--akari-pattern-tile));
  background-size: var(--akari-pattern-size);
  background-repeat: repeat;
  mask-image: radial-gradient(
    circle closest-side,
    #000 0%,
    rgb(0 0 0 / 0.78) 28%,
    rgb(0 0 0 / 0.38) 58%,
    rgb(0 0 0 / 0.12) 82%,
    transparent 100%
  );
  mask-size: 400px 400px;
  mask-repeat: no-repeat;
  mask-position:
    calc(var(--akari-light-x, -999px) - 200px)
    calc(var(--akari-light-y, -999px) - 200px);
}

:root[data-akari-hover]
  :is(.akari-page-hero__text, .akari-page-hero__media):hover
  .akari-page-hero__light {
  opacity: 1;
}

:root[data-akari-hover]
  :is(.akari-page-hero__text, .akari-page-hero__media)[data-akari-lit-hover]
  .akari-page-hero__light {
  transition: none;
  will-change: opacity;
}

:root[data-akari-hover]
  :is(.akari-page-hero__text, .akari-page-hero__media)[data-akari-lit-hover]
  .akari-page-hero__glow {
  will-change: transform;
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
  z-index: 2;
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
  --_hero-scrim-light: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #eaddff) 24%,
    #ffffff
  );
  --_hero-scrim-forced-light: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #eaddff) 24%,
    #ffffff
  );
  --_hero-veil-bottom: 84%;
  --_hero-veil-low: 72%;
  --_hero-veil-mid: 44%;
  --_hero-veil-high: 14%;
  --_hero-veil-focal: 34%;
  --_hero-veil-focal-mid: 14%;
  --_hero-veil-center-core: 82%;
  --_hero-veil-center-mid: 60%;
  --_hero-veil-center-edge: 22%;
  --_scrim-focal-x: 14%;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(var(--akari-hero-height, clamp(300px, 38cqi, 460px)), auto);
  grid-auto-rows: auto;
  gap: 0;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media) {
  --_hero-scrim-forced-light: color-mix(
    in oklab,
    var(--md-sys-color-primary-fixed, #eaddff) 24%,
    #ffffff
  );
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-align='end']:not(.akari-page-hero--no-media) {
  --_scrim-focal-x: 86%;
}

:is([dir='rtl'] .akari-page-hero, .akari-page-hero[dir='rtl'])[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media) {
  --_scrim-focal-x: 86%;
}

:is([dir='rtl'] .akari-page-hero, .akari-page-hero[dir='rtl'])[data-hero-layout='full-bleed'][data-hero-align='end']:not(.akari-page-hero--no-media) {
  --_scrim-focal-x: 14%;
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media {
  grid-area: 1 / 1;
  z-index: 1;
  min-height: 100%;
  border-radius: calc(var(--_radius) - var(--_inset));
}

/* Ease hover box-shadow across all aurora hero layouts while deferring to VT settling. */
:root:not([data-akari-vt-capturing]):not([data-akari-light-settling])
  .akari-page-hero[data-type='aurora']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media {
  transition: box-shadow var(--md-sys-motion-duration-medium-1, 250ms)
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1));
}

:root:not([data-akari-vt-capturing])
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media):not([data-embedded='true']):hover
  > .akari-page-hero__media {
  box-shadow:
    0 18px 40px -10px color-mix(in oklab, var(--akari-energy-base) calc(34% * var(--akari-light-settle-gain, 1)), transparent),
    0 0 38px -6px color-mix(in oklab, var(--akari-energy-shift) calc(28% * var(--akari-light-settle-gain, 1)), transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark):not([data-akari-vt-capturing])
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media):not([data-embedded='true']):hover
  > .akari-page-hero__media {
  box-shadow:
    0 20px 46px -10px color-mix(in oklab, var(--akari-energy-base) calc(50% * var(--akari-light-settle-gain, 1)), transparent),
    0 0 46px -6px color-mix(in oklab, var(--akari-energy-shift) calc(40% * var(--akari-light-settle-gain, 1)), transparent);
}

:root[data-akari-hover]:not([data-akari-vt-capturing]):not([data-akari-light-settling='flight']):not([data-akari-light-settling='hold'])
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media):hover
  > .akari-page-hero__media
  > .akari-page-hero__light {
  opacity: 1;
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
  > :is(.akari-page-hero__halo, .akari-page-hero__rim) {
  display: none;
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
  > .akari-page-hero__text-plate,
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
  background: none;
}

/* Readability scrim lives inside media so it morphs with the cover anchor. */
.akari-page-hero__scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  pointer-events: none;
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim {
  border: 0;
  box-shadow: none;
  background-color: transparent;
  background-image:
    radial-gradient(
      ellipse 78% 64% at var(--_scrim-focal-x, 14%) 92%,
      color-mix(in oklab, var(--_hero-scrim-light) var(--_hero-veil-focal, 34%), transparent) 0%,
      color-mix(in oklab, var(--_hero-scrim-light) var(--_hero-veil-focal-mid, 14%), transparent) 54%,
      transparent 100%
    ),
    linear-gradient(
      to top,
      color-mix(in oklab, var(--_hero-scrim-light) var(--_hero-veil-bottom, 84%), transparent) 0%,
      color-mix(in oklab, var(--_hero-scrim-light) var(--_hero-veil-low, 72%), transparent) 24%,
      color-mix(in oklab, var(--_hero-scrim-light) var(--_hero-veil-mid, 44%), transparent) 44%,
      color-mix(in oklab, var(--_hero-scrim-light) var(--_hero-veil-high, 14%), transparent) 62%,
      transparent 76%
    );
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__date {
  color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #1d1b20) 92%,
    var(--md-sys-color-on-surface-variant, #49454f)
  );
  text-shadow: 0 1px 8px color-mix(in oklab, #ffffff 45%, transparent);
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title {
  text-shadow: 0 1px 12px color-mix(in oklab, #ffffff 55%, transparent);
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline {
  color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #1d1b20) 92%,
    var(--md-sys-color-on-surface-variant, #49454f)
  );
  text-shadow: 0 1px 8px color-mix(in oklab, #ffffff 45%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim {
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
  text-shadow: none;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title {
  color: #f8f6fc;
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
  > .akari-page-hero__media
  > .akari-page-hero__scrim {
  background-image: radial-gradient(
    ellipse 80% 72% at 50% 50%,
    color-mix(in oklab, var(--_hero-scrim-light) var(--_hero-veil-center-core, 82%), transparent) 0%,
    color-mix(in oklab, var(--_hero-scrim-light) var(--_hero-veil-center-mid, 60%), transparent) 38%,
    color-mix(in oklab, var(--_hero-scrim-light) var(--_hero-veil-center-edge, 22%), transparent) 66%,
    transparent 86%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim {
  background-image: radial-gradient(
    ellipse 78% 72% at 50% 50%,
    color-mix(in oklab, #0c0a12 74%, var(--akari-energy-base, #000) 8%) 0%,
    color-mix(in oklab, #0c0a12 38%, transparent) 58%,
    transparent 100%
  );
}

/* Forced scrim="dark" */
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim {
  background-image: linear-gradient(
    to top,
    color-mix(in oklab, #0c0a12 84%, var(--akari-energy-base, #000) 8%) 0%,
    color-mix(in oklab, #0c0a12 54%, transparent) 42%,
    color-mix(in oklab, #0c0a12 14%, transparent) 78%,
    transparent 100%
  );
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim {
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
  text-shadow: none;
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title {
  color: #f8f6fc;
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
  > .akari-page-hero__media
  > .akari-page-hero__scrim,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim {
  background-image:
    radial-gradient(
      ellipse 78% 64% at var(--_scrim-focal-x, 14%) 92%,
      color-mix(in oklab, var(--_hero-scrim-forced-light) var(--_hero-veil-focal, 34%), transparent) 0%,
      color-mix(in oklab, var(--_hero-scrim-forced-light) var(--_hero-veil-focal-mid, 14%), transparent) 54%,
      transparent 100%
    ),
    linear-gradient(
      to top,
      color-mix(in oklab, var(--_hero-scrim-forced-light) var(--_hero-veil-bottom, 84%), transparent) 0%,
      color-mix(in oklab, var(--_hero-scrim-forced-light) var(--_hero-veil-low, 72%), transparent) 24%,
      color-mix(in oklab, var(--_hero-scrim-forced-light) var(--_hero-veil-mid, 44%), transparent) 44%,
      color-mix(in oklab, var(--_hero-scrim-forced-light) var(--_hero-veil-high, 14%), transparent) 62%,
      transparent 76%
    );
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light'][data-hero-align='center']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim {
  background-image: radial-gradient(
    ellipse 80% 72% at 50% 50%,
    color-mix(in oklab, var(--_hero-scrim-forced-light) var(--_hero-veil-center-core, 82%), transparent) 0%,
    color-mix(in oklab, var(--_hero-scrim-forced-light) var(--_hero-veil-center-mid, 60%), transparent) 38%,
    color-mix(in oklab, var(--_hero-scrim-forced-light) var(--_hero-veil-center-edge, 22%), transparent) 66%,
    transparent 86%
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
  color: #242029;
  text-shadow: 0 1px 8px color-mix(in oklab, #ffffff 45%, transparent);
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__title {
  color: #1d1b20;
  text-shadow: 0 1px 12px color-mix(in oklab, #ffffff 55%, transparent);
}

.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='light']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-page-hero__tagline {
  color: color-mix(in oklab, #1d1b20 92%, transparent);
  text-shadow: 0 1px 8px color-mix(in oklab, #ffffff 45%, transparent);
}

/* Forced scrim="none" */
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='none']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='none']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__scrim {
  background: none;
  display: none;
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
.akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text::after,
.akari-page-hero[data-type='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text::before,
.akari-page-hero[data-type='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text::after,
:root[data-akari-style='clean-docs']
  .akari-page-hero[data-type='minimal']
  > .akari-page-hero__text::before,
:root[data-akari-style='clean-docs']
  .akari-page-hero[data-type='minimal']
  > .akari-page-hero__text::after,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]::before,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]::before,
:is([scheme='dark'], [data-theme='dark'], .dark)[data-akari-style='clean-docs']
  .akari-page-hero[data-type='minimal']
  > .akari-page-hero__text[data-akari-lit-active]::before {
  content: none;
}

.akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:root[data-akari-style='clean-docs']
  .akari-page-hero[data-type='minimal']
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
.akari-page-hero[data-type='aurora'][data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text[data-akari-lit-active]
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)[data-akari-style='clean-docs']
  .akari-page-hero[data-type='minimal']
  > .akari-page-hero__text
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
  > :is(.akari-page-hero__halo, .akari-page-hero__rim),
.akari-page-hero[data-type='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > :is(.akari-page-hero__halo, .akari-page-hero__rim),
:root[data-akari-style='clean-docs']
  .akari-page-hero[data-type='minimal']
  > .akari-page-hero__text
  > :is(.akari-page-hero__halo, .akari-page-hero__rim) {
  display: none;
}

.akari-page-hero[data-hero-layout='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate
  > :is(.akari-page-hero__pattern, .akari-page-hero__light, .akari-page-hero__backdrop),
.akari-page-hero[data-type='minimal']:not([data-has-backdrop='true'])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate
  > :is(.akari-page-hero__pattern, .akari-page-hero__light, .akari-page-hero__backdrop),
:root[data-akari-style='clean-docs']
  .akari-page-hero[data-type='minimal']
  > .akari-page-hero__text
  > .akari-page-hero__text-plate
  > :is(.akari-page-hero__pattern, .akari-page-hero__light, .akari-page-hero__backdrop) {
  display: none;
}

/* Clean Docs full-bleed geometry and no-media reset */
:root[data-akari-style='clean-docs']
  .akari-page-hero[data-hero-layout='full-bleed'] {
  --_radius: var(--md-sys-shape-corner-extra-large, 28px);
}

:root[data-akari-style='clean-docs']
  .akari-page-hero.akari-page-hero--no-media
  > .akari-page-hero__text {
  min-height: 0;
  padding: 0;
}

:root[data-akari-style='clean-docs']
  .akari-page-hero.akari-page-hero--no-media[data-embedded='true']
  > .akari-page-hero__text {
  padding: 24px 28px 8px;
}

:root[data-akari-style='clean-docs']
  .akari-page-hero.akari-page-hero--no-media
  > .akari-page-hero__text::before,
:root[data-akari-style='clean-docs']
  .akari-page-hero.akari-page-hero--no-media
  > .akari-page-hero__text::after {
  content: none;
}

:root[data-akari-style='clean-docs']
  .akari-page-hero.akari-page-hero--no-media
  > .akari-page-hero__text
  > .akari-page-hero__text-plate {
  border: 0;
  background: none;
  box-shadow: none;
}

:root[data-akari-style='clean-docs']
  .akari-page-hero.akari-page-hero--no-media
  > .akari-page-hero__text
  > .akari-page-hero__text-plate
  > :is(.akari-page-hero__pattern, .akari-page-hero__light, .akari-page-hero__backdrop) {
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
  > .akari-page-hero__text::before,
.akari-page-hero[data-hero-textless]:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > :is(.akari-page-hero__halo, .akari-page-hero__rim),
.akari-page-hero[data-hero-layout='image-only']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > :is(.akari-page-hero__halo, .akari-page-hero__rim) {
  content: none;
  display: none;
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

/* Preserve static 1.5px inner relief on aurora PageHero text plates and media
 * frames across VT capture and flight while keeping outer shadows, halos, and
 * dynamic pointer-tracking rim spots suppressed. */
:root[data-akari-vt-capturing]
  .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:root[data-akari-light-settling='flight']
  .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate {
  background:
    radial-gradient(
        ellipse 78% 72% at 12% 16%,
        color-mix(in oklab, var(--akari-energy-base) 4%, transparent) 0%,
        transparent 66%
      )
      padding-box,
    radial-gradient(
        ellipse 72% 68% at 88% 20%,
        color-mix(in oklab, var(--akari-energy-shift) 4.5%, transparent) 0%,
        transparent 64%
      )
      padding-box,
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
      )
      padding-box,
    linear-gradient(
        175deg,
        color-mix(in oklab, #ffffff 74%, transparent) 0%,
        color-mix(in oklab, #ffffff 20%, transparent) 42%,
        color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent) 100%
      )
      border-box;
}

:is([scheme='dark'], [data-theme='dark'], .dark)[data-akari-vt-capturing]
  .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate,
:is([scheme='dark'], [data-theme='dark'], .dark)[data-akari-light-settling='flight']
  .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
  > .akari-page-hero__text
  > .akari-page-hero__text-plate {
  background:
    radial-gradient(
        ellipse 78% 72% at 12% 16%,
        color-mix(in oklab, var(--akari-energy-base) 5.5%, transparent) 0%,
        transparent 66%
      )
      padding-box,
    radial-gradient(
        ellipse 72% 68% at 88% 20%,
        color-mix(in oklab, var(--akari-energy-shift) 6%, transparent) 0%,
        transparent 64%
      )
      padding-box,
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
      )
      padding-box,
    linear-gradient(
        175deg,
        color-mix(in oklab, #ffffff 16%, transparent) 0%,
        color-mix(in oklab, #ffffff 7%, var(--akari-energy-shift) 3%) 48%,
        color-mix(in oklab, #000000 10%, transparent) 100%
      )
      border-box;
}

:root[data-akari-light-settling='hold']
  .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
  > .akari-page-hero__text
  > .akari-page-hero__rim,
:root[data-akari-vt-capturing]
  .akari-page-hero[data-type='aurora']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__rim,
:root[data-akari-light-settling='flight']
  .akari-page-hero[data-type='aurora']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__rim,
:root[data-akari-light-settling='hold']
  .akari-page-hero[data-type='aurora']:not(.akari-page-hero--no-media)
  > .akari-page-hero__media
  > .akari-page-hero__rim {
  visibility: visible;
  opacity: 1;
}

:root[data-akari-vt-capturing]
  .akari-page-hero[data-type='aurora']
  > :is(.akari-page-hero__text, .akari-page-hero__media)
  > .akari-page-hero__rim
  > .akari-page-hero__rim-spot[data-akari-light-rim],
:root[data-akari-light-settling='flight']
  .akari-page-hero[data-type='aurora']
  > :is(.akari-page-hero__text, .akari-page-hero__media)
  > .akari-page-hero__rim
  > .akari-page-hero__rim-spot[data-akari-light-rim],
:root[data-akari-light-settling='hold']
  .akari-page-hero[data-type='aurora']
  > :is(.akari-page-hero__text, .akari-page-hero__media)
  > .akari-page-hero__rim
  > .akari-page-hero__rim-spot[data-akari-light-rim] {
  visibility: hidden;
  opacity: 0;
  will-change: auto;
}

@media (prefers-reduced-motion: reduce) {
  .akari-page-hero__pattern {
    animation: none;
  }

  .akari-page-hero__halo-spot,
  .akari-page-hero__rim-spot,
  .akari-page-hero__light,
  .akari-page-hero__glow {
    will-change: auto;
  }

  .akari-page-hero__light,
  .akari-page-hero[data-type='aurora'] .akari-page-hero__media,
  :root:not([data-akari-vt-capturing]):not([data-akari-light-settling])
    .akari-page-hero[data-type='aurora']:not(.akari-page-hero--no-media)
    > .akari-page-hero__media,
  .akari-page-hero[data-type='aurora'] .akari-page-hero__text-plate,
  :root[data-akari-light-settling='fade']
    .akari-page-hero[data-type='aurora']
    .akari-page-hero__media,
  :root[data-akari-light-settling='fade']
    .akari-page-hero[data-type='aurora']
    .akari-page-hero__text-plate,
  :root[data-akari-light-settling='fade']
    .akari-page-hero[data-type='aurora']
    .akari-page-hero__rim,
  :root[data-akari-light-settling='fade']
    :is(.akari-page-hero__text, .akari-page-hero__media):not([data-akari-lit-hover])
    .akari-page-hero__light {
    transition: none;
  }
}

html[data-akari-gpu-tier='bad'] .akari-page-hero[data-type='aurora'] .akari-page-hero__glow,
html[data-akari-gpu-tier='bad'] .akari-page-hero[data-type='aurora'] .akari-page-hero__rim-spot,
html[data-akari-gpu-tier='bad'] .akari-page-hero[data-type='aurora'] .akari-page-hero__halo {
  display: none;
  will-change: auto;
}

html[data-akari-gpu-tier='bad'] .akari-page-hero[data-type='aurora'] .akari-page-hero__text-plate,
html[data-akari-gpu-tier='bad'] .akari-page-hero[data-embedded='true'][data-type='aurora'] .akari-page-hero__text-plate,
html[data-akari-gpu-tier='bad'] .akari-page-hero[data-type='aurora'] .akari-page-hero__media,
html[data-akari-gpu-tier='bad'] .akari-page-hero[data-type='aurora'] .akari-page-hero__media:hover,
html[data-akari-gpu-tier='bad']:not([data-akari-vt-capturing])
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media):not([data-embedded='true']):hover
  > .akari-page-hero__media,
html[data-akari-gpu-tier='bad'] .akari-page-hero[data-embedded='true'][data-type='aurora'] .akari-page-hero__media {
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 78%, transparent),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-base, var(--md-sys-color-primary)) 14%, transparent),
    0 1px 2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent);
  transition: none;
}

html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__text-plate,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-embedded='true'][data-type='aurora']
  .akari-page-hero__text-plate,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-type='aurora']
  .akari-page-hero__media:hover,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark):not([data-akari-vt-capturing])
  .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media):not([data-embedded='true']):hover
  > .akari-page-hero__media,
html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-embedded='true'][data-type='aurora']
  .akari-page-hero__media {
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 16%, var(--akari-energy-shift, var(--md-sys-color-primary)) 8%),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary)) 20%, transparent),
    0 1px 2px color-mix(in oklab, #000000 32%, transparent);
  transition: none;
}

@media (forced-colors: active) {
  .akari-page-hero__pattern,
  .akari-page-hero__light {
    display: none;
  }

  .akari-page-hero__halo-spot,
  .akari-page-hero__rim-spot,
  .akari-page-hero__light,
  .akari-page-hero__glow {
    background: none;
    will-change: auto;
  }

  .akari-page-hero__loading {
    background-color: Canvas;
  }

  .akari-page-hero__loading m3e-loading-indicator {
    --m3e-loading-indicator-active-indicator-color: CanvasText;
    color: CanvasText;
  }

  .akari-page-hero[data-type='aurora'] .akari-page-hero__text::before,
  .akari-page-hero__halo,
  .akari-page-hero__rim,
  :root[data-akari-light-settling='hold']
    .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
    > .akari-page-hero__text
    > .akari-page-hero__rim,
  :root[data-akari-vt-capturing]
    .akari-page-hero[data-type='aurora']:not(.akari-page-hero--no-media)
    > .akari-page-hero__media
    > .akari-page-hero__rim,
  :root[data-akari-light-settling='flight']
    .akari-page-hero[data-type='aurora']:not(.akari-page-hero--no-media)
    > .akari-page-hero__media
    > .akari-page-hero__rim,
  :root[data-akari-light-settling='hold']
    .akari-page-hero[data-type='aurora']:not(.akari-page-hero--no-media)
    > .akari-page-hero__media
    > .akari-page-hero__rim {
    display: none;
  }

  .akari-page-hero[data-type='aurora'] .akari-page-hero__text-plate,
  :root[data-akari-vt-capturing]
    .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
    > .akari-page-hero__text
    > .akari-page-hero__text-plate,
  :root[data-akari-light-settling='flight']
    .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
    > .akari-page-hero__text
    > .akari-page-hero__text-plate,
  :is([scheme='dark'], [data-theme='dark'], .dark)[data-akari-vt-capturing]
    .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
    > .akari-page-hero__text
    > .akari-page-hero__text-plate,
  :is([scheme='dark'], [data-theme='dark'], .dark)[data-akari-light-settling='flight']
    .akari-page-hero[data-type='aurora']:not([data-hero-layout='full-bleed']):not([data-hero-layout='minimal']):not([data-hero-layout='image-only']):not([data-hero-textless])
    > .akari-page-hero__text
    > .akari-page-hero__text-plate {
    border-color: CanvasText;
    background: Canvas;
    box-shadow: none;
  }

  .akari-page-hero[data-type='aurora'] .akari-page-hero__media,
  :root:not([data-akari-vt-capturing])
    .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media):not([data-embedded='true']):hover
    > .akari-page-hero__media,
  :is([scheme='dark'], [data-theme='dark'], .dark):not([data-akari-vt-capturing])
    .akari-page-hero[data-type='aurora'][data-hero-layout='full-bleed']:not(.akari-page-hero--no-media):not([data-embedded='true']):hover
    > .akari-page-hero__media {
    box-shadow: none;
    transition: none;
  }

  .akari-page-hero[data-type='aurora'] .akari-page-hero__media::before,
  .akari-page-hero[data-type='aurora'] .akari-page-hero__media::after {
    display: none;
  }

  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__media
    > .akari-page-hero__scrim,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__media
    > .akari-page-hero__scrim {
    background: none;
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
    .akari-page-hero__date,
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    .akari-page-hero__title,
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    .akari-page-hero__tagline,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    .akari-page-hero__date,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    .akari-page-hero__title,
  :is([scheme='dark'], [data-theme='dark'], .dark)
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

/* Slotted #media elements do not receive PageHero's scoped data-v attribute,
 * so keep absolute overlay, fit, scheme visibility, and video rules unscoped. */
.akari-page-hero__media > .akari-page-hero__image,
.akari-page-hero__media > .akari-page-hero__video {
  position: absolute;
  inset: 0;
  display: block;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.akari-page-hero__media[data-fit='contain'] > .akari-page-hero__image,
.akari-page-hero__media[data-fit='contain'] > .akari-page-hero__video {
  padding: clamp(16px, 3cqi, 40px);
  object-fit: contain;
}

.akari-page-hero[data-type='aurora'] .akari-page-hero__media > .akari-page-hero__video {
  inset: 1.5px;
  z-index: 1;
  width: calc(100% - 3px);
  height: calc(100% - 3px);
  border-radius: calc(var(--_radius) - var(--_inset) - 1.5px);
}

.akari-page-hero[data-scheme='dark'] .akari-page-hero__media > .akari-page-hero__image--light,
.akari-page-hero[data-scheme='light'] .akari-page-hero__media > .akari-page-hero__image--dark {
  display: none;
}

.akari-page-hero__video {
  z-index: 1;
  opacity: 0;
  transform: translateZ(0);
  backface-visibility: hidden;
  pointer-events: none;
  transition: opacity var(--md-sys-motion-duration-short-4, 200ms)
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1));
}

.akari-page-hero__video.is-ready {
  opacity: 1;
}

/* Slotted ArticleHeader metadata/chips overlaid on full-bleed heroes. */
.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  > .akari-article-header__hero-categories {
  position: relative;
  z-index: 1;
  max-inline-size: min(64ch, 100%);
  pointer-events: auto;
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  :is(.akari-article-header__meta, .akari-article-header__updated) {
  color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #1d1b20) 90%,
    var(--md-sys-color-on-surface-variant, #49454f)
  );
  text-shadow: 0 1px 8px color-mix(in oklab, #ffffff 45%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  :is(.akari-article-header__meta, .akari-article-header__updated),
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  :is(.akari-article-header__meta, .akari-article-header__updated),
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  :is(.akari-article-header__meta, .akari-article-header__updated) {
  color: color-mix(in oklab, #ffffff 88%, transparent);
  text-shadow: 0 1px 8px color-mix(in oklab, #000000 50%, transparent);
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-article-header__chip {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-surface, #fef7ff) 90%,
    transparent
  );
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-article-header__chip:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-surface, #fef7ff) 96%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-article-header__chip,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-article-header__chip,
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-article-header__chip {
  background-color: color-mix(in oklab, #000000 66%, transparent);
  color: #ffffff;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-article-header__chip:hover,
.akari-page-hero[data-hero-layout='full-bleed'][data-scheme='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-article-header__chip:hover,
.akari-page-hero[data-hero-layout='full-bleed'][data-hero-scrim='dark']:not(.akari-page-hero--no-media)
  > .akari-page-hero__text
  .akari-article-header__chip:hover {
  background-color: color-mix(in oklab, #000000 76%, transparent);
}

html[data-akari-gpu-tier='bad'] .akari-page-hero__video {
  display: none;
}

@media (prefers-reduced-motion: reduce) {
  .akari-page-hero__video {
    display: none;
  }
}

@media (forced-colors: active) {
  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    :is(.akari-article-header__meta, .akari-article-header__updated),
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    :is(.akari-article-header__meta, .akari-article-header__updated) {
    text-shadow: none;
  }

  .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    .akari-article-header__chip,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-page-hero[data-hero-layout='full-bleed']:not(.akari-page-hero--no-media)
    > .akari-page-hero__text
    .akari-article-header__chip {
    border: 1px solid ButtonText;
    background-color: Canvas;
    color: ButtonText;
    backdrop-filter: none;
    text-shadow: none;
  }
}
</style>
