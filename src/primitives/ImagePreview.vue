<script lang="ts">
import type { AkariMediaMeta } from '../core'

export type ImagePreviewType = 'tinted' | 'neutral' | 'luminous'

export type ImagePreviewProps = {
  /** The picture the preview opens. Optional when wrapping a slotted `<img>`. */
  src?: string
  /** Optional original/un-hashed source path for resolveMediaMeta lookup. */
  metaSrc?: string
  /** Description of the picture; empty for decoration. */
  alt?: string
  /** Name of the button that opens the preview. */
  label?: string
  /** Controlled visibility; `null` keeps the built-in trigger. */
  open?: boolean | null
  /** Element a controlled preview flies out of and back into. */
  origin?: HTMLElement | null
  /** Optional dimensions and dominant color overriding `resolveMediaMeta`. */
  meta?: AkariMediaMeta | null
  /** Optional teleport target selector overriding `uiContext.teleportTarget`. */
  teleportTo?: string
  /** Loading placeholder variant (4-tier resolved). */
  type?: ImagePreviewType
}

const IMAGE_PREVIEW_TYPES = ['tinted', 'neutral', 'luminous'] as const
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/web/icon-button'
import '@m3e/web/loading-indicator'
import '@m3e/icons/outlined/zoom_in'
import '@m3e/icons/outlined/zoom_out'
import '@m3e/icons/outlined/rotate_left'
import '@m3e/icons/outlined/rotate_right'
import '@m3e/icons/outlined/restart_alt'
import '@m3e/icons/outlined/close'

import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, watch } from 'vue'
import {
  acquireScrollLock,
  useComponentI18n,
  useUiContext,
  useUiVariant,
  type AkariMediaMeta as MediaMeta,
} from '../core'
import { IMAGE_PREVIEW_LOCALES } from './i18n'
import {
  IMAGE_PREVIEW_ZOOM_STEP,
  isImageTransformed,
  previewChrome,
  rotateImage,
  rotationFitScale,
  sampleMediaAuraDataUrl,
  sampleMediaElementColor,
  scaleLabel,
  uprightRotation,
  unwindRotation,
  wheelImageScale,
  zoomImageScale,
} from './imagePreview'

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const props = withDefaults(defineProps<ImagePreviewProps>(), {
  src: '',
  metaSrc: '',
  alt: '',
  label: '',
  open: null,
  origin: null,
  meta: undefined,
  teleportTo: undefined,
})
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const uiContext = useUiContext()
const variant = useUiVariant(
  'ImagePreview',
  props,
  { type: 'tinted' },
  { type: IMAGE_PREVIEW_TYPES },
)
const resolvedType = computed<ImagePreviewType>(() => variant.value.type)
const { t } = useComponentI18n('imagePreview', IMAGE_PREVIEW_LOCALES)

const mounted = ref(false)
const visible = ref(false)
const triggerEl = ref<HTMLButtonElement | null>(null)
const scale = ref(1)
const rotation = ref(0)
const offset = ref({ x: 0, y: 0 })
const imageSize = ref({ width: 0, height: 0 })
// A picture that only declares a viewBox has an intrinsic ratio but no
// intrinsic width, so it lays out at zero inside a flex box. Once it reports
// that, its width comes from the ratio against both budgets: the viewport
// width, and the height left for the picture.
const fluidWidth = ref<string | null>(null)
const ready = ref(false)
const leaving = ref(false)
// The thumbnail and the enlarged picture load independently: each gets its
// own indicator rather than leaving an empty frame on screen.
const thumbLoaded = ref(false)
const thumbZeroBox = ref(false)
const pictureLoaded = ref(false)
const slottedSrc = ref('')
const slottedMetaSrc = ref('')
const slottedAlt = ref('')
const sampledThumbColor = ref<string | null>(null)
const sampledAuraUrl = ref<string | null>(null)
const auraPreblurred = ref(false)

const effectiveSrc = computed(() => props.src || slottedSrc.value)
const effectiveAlt = computed(() => props.alt || slottedAlt.value)
const effectiveMetaKey = computed(
  () => props.metaSrc || slottedMetaSrc.value || props.src || slottedSrc.value,
)

const imageMeta = computed<MediaMeta | null>(() => {
  if (props.meta !== undefined) {
    return props.meta
  }
  return effectiveMetaKey.value ? uiContext.value.resolveMediaMeta(effectiveMetaKey.value) : null
})

const useTint = computed(() => resolvedType.value === 'tinted' || resolvedType.value === 'luminous')

function cssUrl(src: string): string {
  const escaped = src
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"')
    .replaceAll('\n', '\\A ')
    .replaceAll('\r', '')
  return `url("${escaped}")`
}

const auraStyle = computed<Record<string, string> | undefined>(() =>
  resolvedType.value === 'luminous' && (sampledAuraUrl.value || effectiveSrc.value)
    ? { backgroundImage: cssUrl(sampledAuraUrl.value || effectiveSrc.value) }
    : undefined,
)

const modalAuraStyle = computed<Record<string, string> | undefined>(() =>
  resolvedType.value === 'luminous' && effectiveSrc.value
    ? { backgroundImage: cssUrl(effectiveSrc.value) }
    : undefined,
)

const effectiveMediaColor = computed(() =>
  useTint.value ? (imageMeta.value?.color || sampledThumbColor.value || '') : '',
)

const rootStyle = computed<Record<string, string> | undefined>(() =>
  resolvedType.value === 'luminous' && effectiveMediaColor.value
    ? { '--akari-energy-source': effectiveMediaColor.value }
    : undefined,
)

const thumbState = computed(() =>
  thumbLoaded.value || !mounted.value ? 'loaded' : 'loading',
)

// Before the thumbnail arrives the button has no height of its own. Give it
// the picture's ratio so the loading indicator covers the picture's box.
const thumbStyle = computed<Record<string, string> | undefined>(() => {
  const meta = imageMeta.value
  if (thumbLoaded.value) {
    if (thumbZeroBox.value && meta?.width && meta.height) {
      return {
        inlineSize: `min(100%, ${meta.width}px)`,
        aspectRatio: `${meta.width} / ${meta.height}`,
      }
    }
    return undefined
  }
  const style: Record<string, string> = {}
  if (useTint.value && meta?.color) {
    style['--akari-media-color'] = meta.color
  }
  if (meta?.width && meta.height) {
    style.aspectRatio = `${meta.width} / ${meta.height}`
  }
  return Object.keys(style).length ? style : undefined
})

// The modal's frame takes the same ratio while the full picture loads, so
// the scrim and the loading indicator match the size of the incoming picture.
const frameStyle = computed<Record<string, string> | undefined>(() => {
  if (pictureLoaded.value) return undefined
  const meta = imageMeta.value
  if (!meta) return undefined
  const style: Record<string, string> = {}
  if (useTint.value && meta.color) {
    style['--akari-media-color'] = meta.color
  }
  if (meta.width && meta.height) {
    const ratio = meta.width / meta.height
    style.aspectRatio = `${meta.width} / ${meta.height}`
    style.inlineSize = `min(94vw, 1600px, calc((100dvh - var(--_preview-room, 124px)) * ${ratio.toFixed(4)}), ${meta.width}px)`
  }
  return Object.keys(style).length ? style : undefined
})

const overlayStyle = computed<Record<string, string>>(() => ({
  opacity: '0',
  ...(useTint.value && imageMeta.value?.color
    ? { '--akari-media-color': imageMeta.value.color }
    : {}),
  ...(resolvedType.value === 'luminous' && effectiveMediaColor.value
    ? { '--akari-energy-source': effectiveMediaColor.value }
    : {}),
}))

const teleportTarget = computed<string>(() => props.teleportTo || uiContext.value.teleportTarget || 'body')

const SCRIM_IN: KeyframeAnimationOptions = {
  duration: 350,
  easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
  fill: 'forwards',
}
const SCRIM_OUT: KeyframeAnimationOptions = {
  duration: 300,
  easing: 'linear',
  fill: 'forwards',
}
const SCRIM_QUICK: KeyframeAnimationOptions = {
  duration: 160,
  easing: 'linear',
  fill: 'forwards',
}

const dialog = ref<HTMLElement | null>(null)
const frame = ref<HTMLElement | null>(null)
const picture = ref<HTMLImageElement | null>(null)

let morph: Animation | null = null
let scrim: Animation | null = null
let closing = false
let lastTrigger: HTMLElement | null = null
let releaseScrollLock: (() => void) | null = null
let thumbElement: HTMLImageElement | null = null
let thumbSource: string | null = null
let drag: {
  pointerId: number
  x: number
  y: number
  ox: number
  oy: number
  moved: boolean
} | null = null
let suppressStageClick = false

const triggerLabel = computed(() => props.label || t('open'))

const dialogLabel = computed(() =>
  effectiveAlt.value ? t('preview', { alt: effectiveAlt.value }) : t('previewNoAlt'),
)

const rotationFit = computed(() => {
  if (typeof window === 'undefined') {
    return 1
  }
  const element = picture.value
  const size =
    element && element.offsetWidth > 0
      ? { width: element.offsetWidth, height: element.offsetHeight }
      : imageSize.value
  return rotationFitScale(
    rotation.value,
    size,
    { width: window.innerWidth, height: window.innerHeight },
    previewChrome(window.innerWidth),
  )
})

// Panning, turning and zooming are one chain on the picture itself, so a turn
// always pivots on the picture's own centre and a drag never orbits it.
const imageTransform = computed(
  () =>
    `translate3d(${offset.value.x}px, ${offset.value.y}px, 0) rotate(${rotation.value}deg) scale(${scale.value * rotationFit.value})`,
)

const imageStyle = computed(() => ({
  transform: imageTransform.value,
  ...(fluidWidth.value ? { inlineSize: fluidWidth.value } : {}),
}))

function resetView(): void {
  scale.value = 1
  rotation.value = uprightRotation(rotation.value)
  offset.value = { x: 0, y: 0 }
}

function zoom(delta: number): void {
  scale.value = zoomImageScale(scale.value, delta)
}

function rotate(delta: number): void {
  rotation.value = rotateImage(rotation.value, delta)
}

function onWheel(event: WheelEvent): void {
  scale.value = wheelImageScale(scale.value, event.deltaY)
}

/** A drag is direct manipulation: easing it would make the picture lag the pointer. */
function holdTransition(hold: boolean): void {
  if (picture.value) {
    picture.value.style.transition = hold ? 'none' : ''
  }
}

function onPointerDown(event: PointerEvent): void {
  if (event.button !== 0) {
    return
  }
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  holdTransition(true)
  drag = {
    pointerId: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    ox: offset.value.x,
    oy: offset.value.y,
    moved: false,
  }
}

function onPointerMove(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.pointerId) {
    return
  }
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) > 3) {
    drag.moved = true
  }
  offset.value = { x: drag.ox + dx, y: drag.oy + dy }
}

function onPointerUp(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.pointerId) {
    return
  }
  suppressStageClick = drag.moved
  const target = event.currentTarget as HTMLElement
  if (target.hasPointerCapture(event.pointerId)) {
    target.releasePointerCapture(event.pointerId)
  }
  holdTransition(false)
  drag = null
}

function onStageClick(): void {
  // A click on the backdrop closes the viewer, but not before the picture is
  // there: an impatient click would otherwise close it unseen.
  if (!pictureLoaded.value) {
    return
  }
  if (suppressStageClick) {
    suppressStageClick = false
    return
  }
  void close()
}

const SCROLL_KEYS = new Set([
  ' ',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
])

function onKeydown(event: KeyboardEvent): void {
  if (!visible.value) {
    return
  }
  if (SCROLL_KEYS.has(event.key)) {
    event.preventDefault()
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    void close()
  } else if (event.key === '+' || event.key === '=') {
    event.preventDefault()
    zoom(IMAGE_PREVIEW_ZOOM_STEP)
  } else if (event.key === '-' || event.key === '_') {
    event.preventDefault()
    zoom(-IMAGE_PREVIEW_ZOOM_STEP)
  } else if (event.key === '0') {
    event.preventDefault()
    resetView()
  } else if (event.key.toLowerCase() === 'r') {
    event.preventDefault()
    rotate(event.shiftKey ? -90 : 90)
  }
}

/** Waits for the picture to have a box, so the overlay is measured once. */
async function settleLayout(): Promise<void> {
  const image = picture.value
  if (image && !image.complete) {
    await new Promise<void>((resolve) => {
      const done = (): void => {
        image.removeEventListener('load', done)
        image.removeEventListener('error', done)
        window.clearTimeout(timer)
        resolve()
      }
      const timer = window.setTimeout(done, 1200)
      image.addEventListener('load', done)
      image.addEventListener('error', done)
    })
  }
  await nextTick()
  await new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve())
  })
}

/** Frames until the picture has a box; a fresh <img> is 0×0 for a frame or two. */
async function waitForBox(element: HTMLElement | null): Promise<boolean> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (element && element.getBoundingClientRect().width > 0) {
      return true
    }
    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => resolve())
    })
  }
  return false
}

function syncSlottedImage(image: HTMLImageElement | null): void {
  if (!image) {
    slottedSrc.value = ''
    slottedMetaSrc.value = ''
    slottedAlt.value = ''
    return
  }
  slottedSrc.value = image.currentSrc || image.getAttribute('src') || image.src || ''
  slottedMetaSrc.value = image.getAttribute('data-akari-image-src') || ''
  slottedAlt.value = image.getAttribute('alt') || ''
}

function checkThumbBox(image: HTMLImageElement | null): void {
  if (
    image &&
    image.complete &&
    typeof window !== 'undefined' &&
    triggerEl.value?.parentElement &&
    triggerEl.value.parentElement.getBoundingClientRect().width > 0 &&
    image.getBoundingClientRect().width === 0
  ) {
    thumbZeroBox.value = true
    return
  }
  thumbZeroBox.value = false
}

let cachedCanvasFilterSupport: boolean | null = null

function supportsCanvasFilter(): boolean {
  if (cachedCanvasFilterSupport !== null) return cachedCanvasFilterSupport
  if (typeof document === 'undefined') {
    cachedCanvasFilterSupport = false
    return false
  }
  try {
    const ctx = document.createElement('canvas').getContext('2d')
    cachedCanvasFilterSupport = Boolean(ctx && 'filter' in ctx)
  } catch {
    cachedCanvasFilterSupport = false
  }
  return cachedCanvasFilterSupport
}

function sampleThumbColor(image: HTMLImageElement | null): void {
  if (!image || !image.complete) {
    if (!image || imageMeta.value?.color) sampledThumbColor.value = null
    if (!image) {
      sampledAuraUrl.value = null
      auraPreblurred.value = false
    }
    return
  }
  if (imageMeta.value?.color) {
    sampledThumbColor.value = null
  } else {
    sampledThumbColor.value = sampleMediaElementColor(image)
  }
  if (resolvedType.value === 'luminous') {
    const url = sampleMediaAuraDataUrl(image, 48)
    sampledAuraUrl.value = url
    auraPreblurred.value = Boolean(url && supportsCanvasFilter())
  } else {
    sampledAuraUrl.value = null
    auraPreblurred.value = false
  }
}

function onThumbSettled(): void {
  syncSlottedImage(thumbElement)
  thumbLoaded.value = true
  checkThumbBox(thumbElement)
  sampleThumbColor(thumbElement)
}

/**
 * Watches the picture inside the trigger, whether the component drew the
 * default <img> or the caller put its own in the slot. The built-in trigger
 * is disabled until that picture has arrived.
 */
function settleThumb(): void {
  if (props.open !== null) {
    if (thumbElement) {
      thumbElement.removeEventListener('load', onThumbSettled)
      thumbElement.removeEventListener('error', onThumbSettled)
      thumbElement = null
      thumbSource = null
    }
    return
  }

  const image = triggerEl.value?.querySelector('img') ?? null
  syncSlottedImage(image)
  const source = image
    ? `${image.getAttribute('src') ?? ''}|${image.getAttribute('srcset') ?? ''}`
    : null

  if (image !== thumbElement || source !== thumbSource) {
    if (thumbElement) {
      thumbElement.removeEventListener('load', onThumbSettled)
      thumbElement.removeEventListener('error', onThumbSettled)
    }
    thumbElement = image
    thumbSource = source
    sampledThumbColor.value = null
    sampledAuraUrl.value = null
    auraPreblurred.value = false
    if (image) {
      image.addEventListener('load', onThumbSettled)
      image.addEventListener('error', onThumbSettled)
    }
    thumbLoaded.value = !image || image.complete
    checkThumbBox(image)
    sampleThumbColor(image)
    return
  }

  if (!image || image.complete) {
    thumbLoaded.value = true
    checkThumbBox(image)
    sampleThumbColor(image)
  }
}

/** The scrim is part of the morph: it deepens and clears on the same beat. */
function fadeScrim(from: number, to: number, options: KeyframeAnimationOptions): Animation | null {
  const element = dialog.value
  if (!element || typeof element.animate !== 'function') {
    return null
  }
  scrim?.cancel()
  scrim = element.animate([{ opacity: from }, { opacity: to }], options)
  scrim.finished?.catch(() => undefined)
  return scrim
}

function measurePicture(image: HTMLImageElement): void {
  const { naturalWidth, naturalHeight } = image
  imageSize.value = { width: naturalWidth, height: naturalHeight }
  const ratio = naturalWidth && naturalHeight ? naturalWidth / naturalHeight : 1.4
  const width = naturalWidth > 0 ? `${naturalWidth}px` : '94vw'
  fluidWidth.value = `min(94vw, 1600px, ${width}, calc((100dvh - var(--_preview-room, 124px)) * ${ratio.toFixed(4)}))`
}

function onImageLoad(event: Event): void {
  pictureLoaded.value = true
  measurePicture(event.currentTarget as HTMLImageElement)
}

function onImageError(): void {
  // A broken picture should not leave the viewer blocked behind a spinner.
  pictureLoaded.value = true
}

async function animateOpen(trigger: HTMLElement | null): Promise<void> {
  const element = frame.value
  const reduced = prefersReducedMotion()
  if (!element || !trigger || reduced || typeof element.animate !== 'function') {
    ready.value = true
    return
  }
  const target = trigger.getBoundingClientRect()
  const current = element.getBoundingClientRect()
  ready.value = true
  if (!target.width || !target.height || !current.width || !current.height) {
    return
  }
  const translateX = target.left + target.width / 2 - (current.left + current.width / 2)
  const translateY = target.top + target.height / 2 - (current.top + current.height / 2)
  morph = element.animate(
    [
      {
        transform: `translate(${translateX}px, ${translateY}px) scale(${target.width / current.width}, ${target.height / current.height})`,
        opacity: 0.35,
      },
      { transform: 'translate(0, 0) scale(1, 1)', opacity: 1 },
    ],
    {
      duration: 350,
      easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
    },
  )
  await morph.finished.catch(() => undefined)
}

async function openFrom(trigger: HTMLElement | null): Promise<void> {
  if (props.open === null) {
    syncSlottedImage(trigger?.querySelector('img') ?? thumbElement)
  }
  if (!mounted.value || visible.value || !effectiveSrc.value) {
    return
  }
  if (props.open === null && !thumbLoaded.value) {
    return
  }
  lastTrigger = trigger
  resetView()
  fluidWidth.value = null
  ready.value = false
  pictureLoaded.value = false
  visible.value = true
  await nextTick()
  // Let the scrim and the loading indicator in at once on slow networks.
  fadeScrim(0, 1, prefersReducedMotion() ? SCRIM_QUICK : SCRIM_IN)
  const image = picture.value
  if (image?.complete) {
    pictureLoaded.value = true
    measurePicture(image)
  }
  await settleLayout()
  await waitForBox(frame.value)
  await animateOpen(lastTrigger)
}

function onTriggerClick(event: MouseEvent): void {
  void openFrom(event.currentTarget instanceof HTMLElement ? event.currentTarget : null)
}

async function close(): Promise<void> {
  if (!visible.value || closing) {
    return
  }
  const element = frame.value
  const trigger = lastTrigger
  const transformed = isImageTransformed({
    scale: scale.value,
    rotation: rotation.value,
    x: offset.value.x,
    y: offset.value.y,
  })
  if (!element || !trigger || prefersReducedMotion() || typeof element.animate !== 'function') {
    await fadeScrim(1, 0, SCRIM_QUICK)?.finished.catch(() => undefined)
    visible.value = false
    return
  }

  closing = true
  leaving.value = true
  if (morph && morph.playState !== 'idle') {
    morph.finish()
  }

  const current = element.getBoundingClientRect()
  const target = trigger.getBoundingClientRect()
  if (!current.width || !current.height || !target.width || !target.height) {
    closing = false
    leaving.value = false
    await fadeScrim(1, 0, SCRIM_QUICK)?.finished.catch(() => undefined)
    visible.value = false
    return
  }

  const scrimFade = fadeScrim(1, 0, SCRIM_OUT)
  const inner: Promise<unknown>[] = []
  if (transformed && picture.value && typeof picture.value.animate === 'function') {
    const motion: KeyframeAnimationOptions = {
      duration: 300,
      easing: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
      fill: 'forwards',
    }
    inner.push(
      picture.value
        .animate(
          [
            {
              transform:
                typeof window !== 'undefined'
                  ? getComputedStyle(picture.value).transform
                  : imageTransform.value,
            },
            {
              transform: `translate3d(0, 0, 0) rotate(${unwindRotation(rotation.value)}deg) scale(1)`,
            },
          ],
          motion,
        )
        .finished.catch(() => undefined),
    )
  }

  const animation = element.animate(
    [
      { transform: 'translate(0, 0) scale(1, 1)', opacity: 1 },
      {
        transform: `translate(${target.left + target.width / 2 - (current.left + current.width / 2)}px, ${target.top + target.height / 2 - (current.top + current.height / 2)}px) scale(${target.width / current.width}, ${target.height / current.height})`,
        opacity: 0.35,
      },
    ],
    {
      duration: 300,
      easing: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
      fill: 'forwards',
    },
  )
  await Promise.all([
    animation.finished.catch(() => undefined),
    scrimFade?.finished.catch(() => undefined) ?? Promise.resolve(),
    ...inner,
  ])
  closing = false
  ready.value = false
  leaving.value = false
  visible.value = false
}

// Controlled preview: lets a caller open the viewer from external content.
watch(
  () => props.open,
  (value) => {
    if (value === null) {
      return
    }
    if (value) {
      void openFrom(props.origin ?? null)
    } else {
      void close()
    }
  },
)

watch(visible, async (value, previous) => {
  if (props.open !== null) {
    emit('update:open', value)
  }
  if (value) {
    if (!releaseScrollLock) {
      releaseScrollLock = acquireScrollLock()
    }
    await nextTick()
    dialog.value?.focus({ preventScroll: true })
  } else if (previous) {
    releaseScrollLock?.()
    releaseScrollLock = null
    await nextTick()
    lastTrigger?.focus({ preventScroll: true })
  }
})

// A new picture starts loading again, thumbnail and enlargement alike.
watch(
  () => props.src,
  () => {
    thumbLoaded.value = false
    thumbZeroBox.value = false
    pictureLoaded.value = false
    fluidWidth.value = null
    sampledThumbColor.value = null
    sampledAuraUrl.value = null
    auraPreblurred.value = false
    void nextTick(settleThumb)
  },
)

watch(effectiveSrc, () => {
  pictureLoaded.value = false
  fluidWidth.value = null
})

onMounted(() => {
  mounted.value = true
  settleThumb()
  document.addEventListener('keydown', onKeydown)
  if (props.open === true) {
    void openFrom(props.origin ?? null)
  }
})

onUpdated(settleThumb)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  thumbElement?.removeEventListener('load', onThumbSettled)
  thumbElement?.removeEventListener('error', onThumbSettled)
  releaseScrollLock?.()
  releaseScrollLock = null
})
</script>

<template>
  <span
    class="akari-image-preview"
    data-akari-media="managed"
    :data-controlled="props.open !== null ? '' : undefined"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    :style="rootStyle"
  >
    <button
      v-if="props.open === null"
      ref="triggerEl"
      type="button"
      class="akari-image-preview__trigger"
      :aria-label="triggerLabel"
      :title="triggerLabel"
      :disabled="mounted && !thumbLoaded"
      :aria-busy="mounted && !thumbLoaded ? 'true' : undefined"
      :data-state="thumbState"
      :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
      :data-akari-light-rig="resolvedType === 'luminous' ? '' : undefined"
      :style="thumbStyle"
      @click="onTriggerClick"
    >
      <span
        v-if="resolvedType === 'luminous' && effectiveSrc"
        class="akari-image-preview__aura"
        :class="{ 'is-ready': thumbLoaded }"
        :data-aura-lowres="sampledAuraUrl ? '' : undefined"
        :data-aura-preblurred="auraPreblurred ? '' : undefined"
        :style="auraStyle"
        aria-hidden="true"
      ></span>
      <span
        v-if="resolvedType === 'luminous'"
        class="akari-image-preview__halo"
      data-akari-halo-shell
        aria-hidden="true"
      >
        <span
          class="akari-image-preview__halo-spot"
          data-akari-light-halo
          data-akari-halo-inset="14"
        ></span>
      </span>
      <slot>
        <img
          v-if="effectiveSrc"
          class="akari-image-preview__thumb"
          :src="effectiveSrc"
          :alt="effectiveAlt"
          loading="lazy"
          decoding="async"
        />
      </slot>
      <span
        v-if="resolvedType === 'luminous'"
        class="akari-image-preview__sheen"
        data-akari-light-sheen-layer
        aria-hidden="true"
      >
        <span
          class="akari-image-preview__sheen-spot"
          data-akari-light-sheen
          data-akari-sheen-scale="4"
        ></span>
      </span>
      <span
        v-if="resolvedType === 'luminous'"
        class="akari-image-preview__rim"
        aria-hidden="true"
      >
        <span
          class="akari-image-preview__rim-spot"
          data-akari-light-rim
          data-akari-rim-opacity="0.9"
        ></span>
      </span>
      <Transition name="akari-media-fade">
        <span
          v-if="mounted && !thumbLoaded"
          class="akari-image-preview__thumb-loading"
          aria-hidden="true"
        >
          <m3e-loading-indicator></m3e-loading-indicator>
        </span>
      </Transition>
      <span class="akari-image-preview__hint" aria-hidden="true">
        <m3e-icon name="zoom_in"></m3e-icon>
      </span>
    </button>

    <Teleport v-if="mounted" :to="teleportTarget">
      <div
        v-if="visible"
        ref="dialog"
        class="akari-image-preview__overlay"
        :data-type="resolvedType"
        :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
        :data-leaving="leaving || undefined"
        :data-state="pictureLoaded ? 'loaded' : 'loading'"
        :style="overlayStyle"
        role="dialog"
        aria-modal="true"
        :aria-label="dialogLabel"
        :aria-busy="pictureLoaded ? undefined : 'true'"
        tabindex="-1"
        @wheel.prevent
        @touchmove.prevent
      >
        <div class="akari-image-preview__stage" @click="onStageClick" @wheel.prevent="onWheel">
          <div
            ref="frame"
            class="akari-image-preview__frame"
            :class="{ 'akari-image-preview__frame--waiting': !ready }"
            :style="frameStyle"
          >
            <span
              v-if="resolvedType === 'luminous' && effectiveSrc"
              class="akari-image-preview__modal-aura"
              :class="{ 'is-ready': pictureLoaded && ready && !leaving }"
              :style="modalAuraStyle"
              aria-hidden="true"
            ></span>
            <img
              v-if="visible"
              ref="picture"
              class="akari-image-preview__image"
              :src="effectiveSrc"
              :alt="effectiveAlt"
              :style="imageStyle"
              draggable="false"
              @load="onImageLoad"
              @error="onImageError"
              @click.stop
              @dblclick="resetView"
              @pointerdown="onPointerDown"
              @pointermove="onPointerMove"
              @pointerup="onPointerUp"
              @pointercancel="onPointerUp"
            />
            <Transition name="akari-media-fade">
              <span
                v-if="!pictureLoaded"
                class="akari-image-preview__loading"
                aria-hidden="true"
              >
                <m3e-loading-indicator></m3e-loading-indicator>
              </span>
            </Transition>
          </div>
        </div>

        <div class="akari-image-preview__bar" @click.stop>
          <m3e-icon-button
            :aria-label="t('zoomOut')"
            :title="t('zoomOut')"
            @click="zoom(-IMAGE_PREVIEW_ZOOM_STEP)"
          >
            <m3e-icon name="zoom_out"></m3e-icon>
          </m3e-icon-button>
          <button
            type="button"
            class="akari-image-preview__scale"
            :aria-label="t('zoomStatus', { percentage: scaleLabel(scale) })"
            :title="t('resetView')"
            @click="resetView"
          >
            {{ scaleLabel(scale) }}
          </button>
          <m3e-icon-button
            :aria-label="t('zoomIn')"
            :title="t('zoomIn')"
            @click="zoom(IMAGE_PREVIEW_ZOOM_STEP)"
          >
            <m3e-icon name="zoom_in"></m3e-icon>
          </m3e-icon-button>
          <span class="akari-image-preview__divider" aria-hidden="true"></span>
          <m3e-icon-button
            :aria-label="t('rotateLeft')"
            :title="t('rotateLeft')"
            @click="rotate(-90)"
          >
            <m3e-icon name="rotate_left"></m3e-icon>
          </m3e-icon-button>
          <m3e-icon-button
            :aria-label="t('rotateRight')"
            :title="t('rotateRight')"
            @click="rotate(90)"
          >
            <m3e-icon name="rotate_right"></m3e-icon>
          </m3e-icon-button>
          <m3e-icon-button
            :aria-label="t('resetView')"
            :title="t('resetView')"
            @click="resetView"
          >
            <m3e-icon name="restart_alt"></m3e-icon>
          </m3e-icon-button>
        </div>

        <m3e-icon-button
          class="akari-image-preview__close"
          :aria-label="t('close')"
          :title="t('close')"
          @click="close"
        >
          <m3e-icon name="close"></m3e-icon>
        </m3e-icon-button>
      </div>
    </Teleport>
  </span>
</template>

<style scoped>
.akari-image-preview {
  display: inline-flex;
  max-inline-size: 100%;
}

.akari-image-preview[data-controlled] {
  display: none;
}

.akari-image-preview__trigger {
  position: relative;
  display: inline-flex;
  max-inline-size: 100%;
  padding: 0;
  border: 0;
  border-radius: var(--akari-ui-image-radius, var(--md-sys-shape-corner-large, 16px));
  background: transparent;
  color: inherit;
  cursor: zoom-in;
  outline: 3px solid transparent;
  outline-offset: 0px;
  transition:
    box-shadow var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 320ms cubic-bezier(0.38, 1.21, 0.22, 1)),
    outline-color var(--md-sys-motion-duration-short-4, 180ms)
      var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)),
    outline-offset var(--md-sys-motion-spring-fast-spatial, 260ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

.akari-image-preview__trigger:focus-visible {
  outline: 3px solid var(--md-sys-color-primary, #6750a4);
  outline-offset: 2px;
}

.akari-image-preview__trigger:active {
  outline: 3px solid
    color-mix(in oklab, var(--md-sys-color-primary, #6750a4) 84%, transparent);
  outline-offset: 3px;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview__trigger:active {
  outline-color: color-mix(
    in oklab,
    var(--md-sys-color-primary, #d0bcff) 88%,
    transparent
  );
}

.akari-image-preview[data-type='luminous'] .akari-image-preview__trigger:active,
[data-akari-energy] .akari-image-preview__trigger:active {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 84%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger:active,
:is([scheme='dark'], [data-theme='dark'], .dark)
  [data-akari-energy]
  .akari-image-preview__trigger:active {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 88%,
    transparent
  );
}

.akari-image-preview__thumb,
.akari-image-preview__trigger :deep(img) {
  position: relative;
  z-index: 0;
  display: block;
  max-inline-size: 100%;
  block-size: auto;
  margin: 0;
  border-radius: inherit;
}

.akari-image-preview__trigger[style*='aspect-ratio'] .akari-image-preview__thumb {
  inline-size: 100%;
}

.akari-image-preview__trigger :deep(picture) {
  display: block;
  max-inline-size: 100%;
  border-radius: inherit;
}

/* A thumbnail without an intrinsic size yet is 0×0; give the loading indicator
   a box to sit in until the picture supplies its own. */
.akari-image-preview__trigger[data-state='loading'] {
  min-inline-size: 56px;
  min-block-size: 56px;
  cursor: progress;
}

.akari-image-preview__trigger:disabled {
  cursor: progress;
}

.akari-image-preview[data-type='luminous'] {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
}

.akari-image-preview[data-type='luminous'] .akari-image-preview__trigger {
  isolation: isolate;
  overflow: visible;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 42%, transparent),
    0 6px 18px -10px color-mix(in oklab, var(--akari-energy-base) 6%, transparent),
    0 2px 8px -6px color-mix(in oklab, var(--akari-energy-shift) 5%, transparent);
  transition:
    box-shadow var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 320ms cubic-bezier(0.38, 1.21, 0.22, 1)),
    outline-color var(--md-sys-motion-duration-short-4, 180ms)
      var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)),
    outline-offset var(--md-sys-motion-spring-fast-spatial, 260ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

.akari-image-preview[data-type='luminous'] .akari-image-preview__trigger:is(:hover, :focus-visible) {
  transform: none;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 52%, transparent),
    0 12px 26px -10px color-mix(in oklab, var(--akari-energy-shift) 14%, transparent),
    0 4px 12px -6px color-mix(in oklab, var(--akari-energy-spark) 12%, transparent);
}

.akari-image-preview[data-type='luminous'] .akari-image-preview__trigger:active {
  transform: scale(0.985);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 34%, transparent),
    0 4px 12px -8px color-mix(in oklab, var(--akari-energy-base) 6%, transparent),
    0 2px 6px -4px color-mix(in oklab, var(--akari-energy-shift) 5%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    0 6px 18px -10px color-mix(in oklab, var(--akari-energy-base) 6%, transparent),
    0 2px 8px -6px color-mix(in oklab, var(--akari-energy-shift) 5%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger:is(:hover, :focus-visible) {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 26%, transparent),
    0 12px 28px -10px color-mix(in oklab, var(--akari-energy-shift) 14%, transparent),
    0 4px 12px -6px color-mix(in oklab, var(--akari-energy-spark) 12%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger:active {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 14%, transparent),
    0 4px 12px -8px color-mix(in oklab, var(--akari-energy-base) 6%, transparent),
    0 2px 6px -4px color-mix(in oklab, var(--akari-energy-shift) 5%, transparent);
}

.akari-image-preview__thumb-loading {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  border-radius: inherit;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  pointer-events: none;
}

.akari-image-preview:is([data-type='tinted'], [data-type='luminous'])
  .akari-image-preview__thumb-loading {
  background: color-mix(
    in oklab,
    var(--akari-media-color, var(--akari-energy-base, var(--md-sys-color-primary, #6750a4))) 16%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
}

.akari-image-preview[data-type='luminous'] .akari-image-preview__thumb-loading {
  background:
    radial-gradient(
      ellipse 72% 68% at 10% 0%,
      color-mix(in oklab, var(--akari-energy-base) 16%, transparent) 0%,
      transparent 68%
    ),
    radial-gradient(
      ellipse 68% 66% at 92% 100%,
      color-mix(in oklab, var(--akari-energy-shift) 14%, transparent) 0%,
      transparent 68%
    ),
    color-mix(
      in oklab,
      var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 10%,
      var(--md-sys-color-surface-container-high, #ece6f0)
    );
}

.akari-image-preview__thumb-loading :deep(m3e-loading-indicator) {
  --m3e-loading-indicator-container-size: 32px;
}

.akari-image-preview:is([data-type='tinted'], [data-type='luminous'])
  .akari-image-preview__thumb-loading
  :deep(m3e-loading-indicator) {
  --m3e-loading-indicator-active-indicator-color: color-mix(
    in oklab,
    var(--akari-media-color, var(--akari-energy-base, var(--md-sys-color-primary, #6750a4))) 72%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
  color: color-mix(
    in oklab,
    var(--akari-media-color, var(--akari-energy-base, var(--md-sys-color-primary, #6750a4))) 72%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
}

/* GPU-composited multi-chromatic Ambilight image aura behind luminous thumbnail. */
.akari-image-preview__aura {
  position: absolute;
  inset: 8px;
  z-index: -3;
  border-radius: inherit;
  background-color: transparent;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  pointer-events: none;
  opacity: 0;
  filter: blur(15px) saturate(1.15);
  transform: translate3d(0, 4px, 0) scale(0.985);
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.akari-image-preview__aura.is-ready {
  opacity: calc(0.15 * var(--akari-light-settle-gain, 1));
}

.akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger:is(:hover, :focus-visible)
  .akari-image-preview__aura.is-ready {
  opacity: calc(0.28 * var(--akari-light-settle-gain, 1));
  transform: translate3d(0, 6px, 0) scale(1.005);
  will-change: opacity, transform;
}

.akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger:active
  .akari-image-preview__aura.is-ready {
  opacity: calc(0.11 * var(--akari-light-settle-gain, 1));
  transform: translate3d(0, 2px, 0) scale(0.98);
  will-change: opacity, transform;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-image-preview__aura {
  filter: blur(16px) saturate(1.18);
  transform: translate3d(0, 4px, 0) scale(0.985);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-image-preview__aura.is-ready {
  opacity: calc(0.20 * var(--akari-light-settle-gain, 1));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger:is(:hover, :focus-visible)
  .akari-image-preview__aura.is-ready {
  opacity: calc(0.36 * var(--akari-light-settle-gain, 1));
  transform: translate3d(0, 6px, 0) scale(1.01);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger:active
  .akari-image-preview__aura.is-ready {
  opacity: calc(0.15 * var(--akari-light-settle-gain, 1));
  transform: translate3d(0, 2px, 0) scale(0.98);
}

.akari-image-preview__aura[data-aura-lowres] {
  inset: -6px;
  filter: blur(4px) saturate(1.12);
}

.akari-image-preview__aura[data-aura-preblurred],
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview__aura[data-aura-preblurred] {
  inset: -6px;
  filter: none;
}

/* Exact 8-gradient concentric SDF outward halo (zero mask-composite, zero filter: blur). */
.akari-image-preview__halo {
  --_hr: var(--akari-ui-image-radius, var(--md-sys-shape-corner-large, 16px));
  --_hz: -2;
}

.akari-image-preview__halo-spot[data-akari-light-halo] {
  --_lit-bleed-light: color-mix(
    in oklab,
    #ffffff 40%,
    var(--akari-light-bleed, var(--akari-energy-shift))
  );
  --_lit-halo-core: color-mix(
    in oklab,
    var(--akari-light-halo-core),
    var(--_lit-bleed-light) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-halo-tail: color-mix(
    in oklab,
    var(--akari-light-halo-tail),
    var(--_lit-bleed-light) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  position: absolute;
  top: 0;
  left: 0;
  width: 104px;
  height: 104px;
  pointer-events: none;
  opacity: 0;
  transform-origin: 50% 50%;
  will-change: transform, opacity;
  transform: translate3d(
      calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) + 14px - 52px),
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) + 14px - 52px),
      0
    )
    scale(calc(var(--akari-light-sx, 1) * 2.8), calc(var(--akari-light-sy, 1) * 2.8));
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-halo-core) 16%, transparent) 0%,
    color-mix(in oklab, var(--_lit-halo-core) 12%, transparent) 24%,
    color-mix(in oklab, var(--_lit-halo-tail) 7%, transparent) 52%,
    color-mix(in oklab, var(--_lit-halo-tail) 2%, transparent) 78%,
    transparent 100%
  );
}

:root:not(:is(.dark, [data-theme='dark'], [scheme='dark']))[data-akari-energy]
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__halo-spot[data-akari-light-halo],
:root:not(:is(.dark, [data-theme='dark'], [scheme='dark']))
  [data-akari-energy]
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__halo-spot[data-akari-light-halo] {
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-halo-core) 16%, transparent) 0%,
    color-mix(in oklab, var(--_lit-halo-core) 12%, transparent) 24%,
    color-mix(in oklab, var(--_lit-halo-tail) 7%, transparent) 52%,
    color-mix(in oklab, var(--_lit-halo-tail) 2%, transparent) 78%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__halo-spot[data-akari-light-halo] {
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
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-shift) 26%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 21%, transparent) 22%,
    color-mix(in oklab, var(--_lit-spark) 13%, transparent) 50%,
    color-mix(in oklab, var(--akari-energy-base) 4.5%, transparent) 76%,
    transparent 100%
  );
}

.akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger[data-akari-lit-active]
  > .akari-image-preview__halo {
  visibility: visible;
}

.akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger:focus-visible:not([data-akari-lit-active])
  > .akari-image-preview__halo {
  visibility: visible;
}

.akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger:focus-visible:not([data-akari-lit-active])
  > .akari-image-preview__halo
  > .akari-image-preview__halo-spot {
  opacity: 0.55;
  transform: translate3d(calc(50% - 52px), -52px, 0) scale(1.7, 1.7);
}

/* Compositor-only cursor-following translucent surface sheen. */
.akari-image-preview__sheen {
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  will-change: opacity;
}

.akari-image-preview__sheen-spot {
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
  width: 160px;
  height: 160px;
  border-radius: 50%;
  pointer-events: none;
  transform-origin: 50% 50%;
  will-change: transform;
  transform: translate3d(
      calc(var(--akari-light-x, -999px) - 80px),
      calc(var(--akari-light-y, -999px) - 80px),
      0
    )
    scale(4);
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 5.2%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 4.2%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 2.4%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 0.9%, transparent) 80%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__sheen-spot {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 6.8%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 5.6%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 3.2%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.2%, transparent) 80%,
    transparent 100%
  );
}

.akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger[data-akari-lit-hover]
  > .akari-image-preview__sheen {
  visibility: visible;
}

/* Compositor-only 1.5px edge-snapped luminous rim sweep. */
.akari-image-preview__rim {
  position: absolute;
  inset: 0;
  z-index: 3;
  box-sizing: border-box;
  padding: 1.5px;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
  opacity: calc(var(--akari-light-opacity, 1) * 0.9);
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
}

.akari-image-preview__rim-spot {
  --_lit-bleed-light: color-mix(
    in oklab,
    #ffffff 34%,
    var(--akari-light-bleed, var(--akari-energy-shift))
  );
  --_lit-rim-vivid: color-mix(
    in oklab,
    var(--akari-light-rim-vivid),
    var(--_lit-bleed-light) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-rim-core: color-mix(
    in oklab,
    #ffffff 42%,
    var(--_lit-rim-vivid)
  );
  --_lit-rim-tail: color-mix(
    in oklab,
    var(--akari-light-rim-tail),
    var(--_lit-bleed-light) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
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
  will-change: transform, opacity;
  transform: translate3d(
      calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - 52px),
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - 52px),
      0
    )
    scale(calc(var(--akari-light-sx, 1) * 3), calc(var(--akari-light-sy, 1) * 3));
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-rim-core) 76%, transparent) 0%,
    color-mix(in oklab, var(--_lit-rim-vivid) 66%, transparent) 24%,
    color-mix(in oklab, var(--_lit-rim-tail) 38%, transparent) 52%,
    color-mix(in oklab, var(--_lit-rim-tail) 12%, transparent) 78%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__rim-spot {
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
    #ffffff var(--akari-energy-bevel-white, 26%),
    var(--_lit-shift)
  );
  --_lit-bevel-shoulder: color-mix(
    in oklab,
    #ffffff var(--akari-energy-bevel-shoulder-white, 14%),
    var(--_lit-shift)
  );
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-bevel-hi) 38%, transparent) 0%,
    color-mix(in oklab, var(--_lit-bevel-shoulder) 34%, transparent) 22%,
    color-mix(in oklab, var(--_lit-shift) 24%, transparent) 48%,
    color-mix(in oklab, var(--_lit-spark) 10%, transparent) 74%,
    transparent 100%
  );
}

.akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger[data-akari-lit-active]
  > .akari-image-preview__rim
  > .akari-image-preview__rim-spot {
  visibility: visible;
}

/* Static 1.5px optical 3D glass bevel. */
.akari-image-preview[data-type='luminous'] .akari-image-preview__trigger::after {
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
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 56%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 14%, transparent) 44%,
    color-mix(in oklab, var(--md-sys-color-shadow, #000) 14%, transparent) 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger::after {
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 22%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 18%, transparent) 44%,
    color-mix(in oklab, #000000 28%, transparent) 100%
  );
}

.akari-image-preview__hint {
  position: absolute;
  inset-block-end: 8px;
  inset-inline-end: 8px;
  z-index: 3;
  display: grid;
  place-items: center;
  inline-size: 32px;
  block-size: 32px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--md-sys-color-scrim, #000) 62%, transparent);
  color: var(--md-sys-color-inverse-on-surface, #f5eff7);
  opacity: 0;
  transform: scale(0.88);
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.akari-image-preview[data-type='luminous'] .akari-image-preview__hint {
  background: color-mix(
    in oklab,
    var(--md-sys-color-surface-container-high, #ece6f0) 76%,
    var(--akari-energy-base) 14%
  );
  color: var(--md-sys-color-on-surface, #1d1b20);
  backdrop-filter: blur(10px);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 62%, transparent),
    0 4px 14px -4px color-mix(in oklab, var(--akari-energy-shift) 24%, transparent),
    0 1px 3px 0 color-mix(in oklab, var(--md-sys-color-shadow, #000) 16%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__hint {
  background: color-mix(
    in oklab,
    var(--md-sys-color-surface-container-high, #2b2930) 72%,
    var(--akari-energy-base) 18%
  );
  color: var(--md-sys-color-on-surface, #e6e0e9);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 22%, transparent),
    0 4px 14px -4px color-mix(in oklab, var(--akari-energy-shift) 28%, transparent),
    0 1px 4px 0 color-mix(in oklab, #000000 42%, transparent);
}

.akari-image-preview__trigger:hover .akari-image-preview__hint,
.akari-image-preview__trigger:focus-visible .akari-image-preview__hint {
  opacity: 1;
  transform: scale(1);
}

.akari-image-preview__trigger[data-state='loading'] .akari-image-preview__hint {
  opacity: 0;
}

.akari-image-preview__overlay {
  position: fixed;
  inset: 0;
  z-index: var(--akari-ui-z-modal, 3000);
  display: grid;
  place-items: center;
  padding: 24px;
  background: color-mix(in oklab, var(--md-sys-color-scrim, #000) 76%, transparent);
  color: var(--md-sys-color-inverse-on-surface, #f5eff7);
  backdrop-filter: blur(8px);
}

.akari-image-preview__overlay[data-type='luminous'] {
  background:
    radial-gradient(
      ellipse 56% 52% at 50% 48%,
      color-mix(in oklab, var(--akari-energy-base) 14%, transparent) 0%,
      color-mix(in oklab, var(--akari-energy-shift) 8%, transparent) 44%,
      transparent 76%
    ),
    color-mix(in oklab, var(--md-sys-color-scrim, #000) 78%, transparent);
  backdrop-filter: blur(12px);
}

.akari-image-preview__overlay:focus {
  outline: none;
}

/* The room the bar and the stage's padding take. Measured against the
   viewport rather than the stage: percentage heights inside a centred grid
   item resolve against an indefinite box and collapse the picture to nothing. */
.akari-image-preview__stage {
  --_preview-room: 124px;

  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px 24px 100px;
  overflow: hidden;
  cursor: zoom-out;
  touch-action: none;
}

.akari-image-preview__overlay[data-state='loading'] .akari-image-preview__stage {
  cursor: progress;
}

.akari-image-preview__loading {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  overflow: hidden;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  pointer-events: none;
}

.akari-image-preview__overlay:is([data-type='tinted'], [data-type='luminous'])
  .akari-image-preview__loading {
  background: color-mix(
    in oklab,
    var(--akari-media-color, var(--akari-energy-base, var(--md-sys-color-primary, #6750a4))) 16%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
}

.akari-image-preview__overlay[data-type='luminous'] .akari-image-preview__loading {
  background:
    radial-gradient(
      ellipse 72% 68% at 10% 0%,
      color-mix(in oklab, var(--akari-energy-base) 16%, transparent) 0%,
      transparent 68%
    ),
    radial-gradient(
      ellipse 68% 66% at 92% 100%,
      color-mix(in oklab, var(--akari-energy-shift) 14%, transparent) 0%,
      transparent 68%
    ),
    color-mix(
      in oklab,
      var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 10%,
      var(--md-sys-color-surface-container-high, #ece6f0)
    );
}

.akari-image-preview__loading :deep(m3e-loading-indicator) {
  --m3e-loading-indicator-container-size: 48px;
}

.akari-image-preview__overlay:is([data-type='tinted'], [data-type='luminous'])
  .akari-image-preview__loading
  :deep(m3e-loading-indicator) {
  --m3e-loading-indicator-active-indicator-color: color-mix(
    in oklab,
    var(--akari-media-color, var(--akari-energy-base, var(--md-sys-color-primary, #6750a4))) 72%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
  color: color-mix(
    in oklab,
    var(--akari-media-color, var(--akari-energy-base, var(--md-sys-color-primary, #6750a4))) 72%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
}

.akari-image-preview__frame--waiting .akari-image-preview__image {
  opacity: 0;
}

.akari-image-preview__frame {
  position: relative;
  display: flex;
  isolation: isolate;
  max-inline-size: min(94vw, 1600px);
  max-block-size: calc(100dvh - var(--_preview-room));
  transform-origin: center;
  will-change: transform;
}

.akari-image-preview__modal-aura {
  position: absolute;
  inset: 6px;
  z-index: -1;
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  background-color: transparent;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  pointer-events: none;
  opacity: 0;
  filter: blur(42px) saturate(1.42);
  transform: scale(1.03);
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 260ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

.akari-image-preview__modal-aura.is-ready {
  opacity: 0.22;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-image-preview__modal-aura.is-ready {
  opacity: 0.30;
}

.akari-image-preview__overlay[data-state='loading'] .akari-image-preview__frame {
  justify-content: center;
  align-items: center;
}

.akari-image-preview__overlay[data-state='loading'] .akari-image-preview__image {
  inline-size: 100%;
  block-size: 100%;
}

.akari-image-preview__image {
  position: relative;
  z-index: 0;
  display: block;
  flex: 0 0 auto;
  transition:
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
  max-inline-size: min(94vw, 1600px);
  max-block-size: calc(100dvh - var(--_preview-room));
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  object-fit: contain;
  box-shadow: 0 12px 32px
    color-mix(in oklab, var(--md-sys-color-shadow, #000) 45%, transparent);
  user-select: none;
  cursor: grab;
  touch-action: none;
  will-change: transform;
}

.akari-image-preview__overlay[data-type='luminous'] .akari-image-preview__image {
  box-shadow:
    0 18px 46px -10px color-mix(in oklab, #000 54%, transparent),
    0 0 44px -12px color-mix(in oklab, var(--akari-energy-shift) 30%, transparent),
    0 0 0 1px color-mix(in oklab, #ffffff 18%, var(--akari-energy-shift) 14%);
}

.akari-image-preview__image:active {
  cursor: grabbing;
}

.akari-image-preview__bar {
  position: absolute;
  inset-block-end: 24px;
  inset-inline-start: 50%;
  z-index: 2;
  display: flex;
  gap: 2px;
  align-items: center;
  padding: 6px;
  border-radius: 999px;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  box-shadow:
    0 4px 10px 2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 24%, transparent),
    0 1px 3px 0 color-mix(in oklab, var(--md-sys-color-shadow, #000) 30%, transparent);
  transform: translateX(-50%);
}

.akari-image-preview__overlay[data-type='luminous'] .akari-image-preview__bar {
  background: color-mix(
    in oklab,
    var(--md-sys-color-surface-container-high, #ece6f0) 76%,
    var(--akari-energy-base) 10%
  );
  backdrop-filter: blur(16px);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 54%, transparent),
    0 10px 28px -8px color-mix(in oklab, #000 32%, transparent),
    0 0 22px -10px color-mix(in oklab, var(--akari-energy-shift) 24%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview__overlay[data-type='luminous']
  .akari-image-preview__bar {
  background: color-mix(
    in oklab,
    var(--md-sys-color-surface-container-high, #2b2930) 72%,
    var(--akari-energy-base) 14%
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 22%, transparent),
    0 10px 28px -8px color-mix(in oklab, #000 54%, transparent),
    0 0 24px -10px color-mix(in oklab, var(--akari-energy-shift) 26%, transparent);
}

.akari-image-preview__bar m3e-icon-button {
  color: inherit;
}

.akari-image-preview__scale {
  min-inline-size: 52px;
  padding: 0 6px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  line-height: 40px;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.akari-image-preview__scale:hover {
  background: color-mix(in oklab, currentColor 8%, transparent);
}

.akari-image-preview__scale:active {
  transform: scale(0.95);
}

.akari-image-preview__divider {
  inline-size: 1px;
  block-size: 24px;
  margin: 0 4px;
  background: var(--md-sys-color-outline-variant, #cac4d0);
}

.akari-image-preview__close {
  position: absolute;
  inset-block-start: 16px;
  inset-inline-end: 16px;
  z-index: 3;
  border-radius: 50%;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-image-preview__overlay[data-type='luminous'] .akari-image-preview__close {
  background: color-mix(
    in oklab,
    var(--md-sys-color-surface-container-high, #ece6f0) 76%,
    var(--akari-energy-base) 10%
  );
  backdrop-filter: blur(16px);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 54%, transparent),
    0 8px 22px -6px color-mix(in oklab, #000 28%, transparent),
    0 0 18px -8px color-mix(in oklab, var(--akari-energy-shift) 22%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-image-preview__overlay[data-type='luminous']
  .akari-image-preview__close {
  background: color-mix(
    in oklab,
    var(--md-sys-color-surface-container-high, #2b2930) 72%,
    var(--akari-energy-base) 14%
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 22%, transparent),
    0 8px 24px -6px color-mix(in oklab, #000 50%, transparent),
    0 0 20px -8px color-mix(in oklab, var(--akari-energy-shift) 24%, transparent);
}

[data-akari-vt-capturing] .akari-image-preview__halo,
[data-akari-vt-capturing] .akari-image-preview__rim,
[data-akari-vt-capturing] .akari-image-preview[data-type='luminous'] .akari-image-preview__trigger::after,
[data-akari-vt-capturing] .akari-image-preview[data-type='luminous'] .akari-image-preview__sheen,
[data-akari-vt-capturing] .akari-image-preview__aura,
[data-akari-vt-capturing] .akari-image-preview__modal-aura {
  display: none;
  opacity: 0;
}

:root[data-akari-light-settling='flight'] .akari-image-preview__halo,
:root[data-akari-light-settling='flight'] .akari-image-preview__rim,
:root[data-akari-light-settling='flight']
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger::after,
:root[data-akari-light-settling='flight']
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__sheen,
:root[data-akari-light-settling='flight'] .akari-image-preview__aura,
:root[data-akari-light-settling='flight'] .akari-image-preview__modal-aura,
:root[data-akari-light-settling='hold'] .akari-image-preview__halo,
:root[data-akari-light-settling='hold'] .akari-image-preview__rim,
:root[data-akari-light-settling='hold']
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger::after,
:root[data-akari-light-settling='hold']
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__sheen,
:root[data-akari-light-settling='hold'] .akari-image-preview__aura,
:root[data-akari-light-settling='hold'] .akari-image-preview__modal-aura {
  opacity: 0;
  transition: none;
}

:root[data-akari-light-settling='fade'] .akari-image-preview__aura {
  transition:
    opacity var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1),
    transform var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

:root[data-akari-light-settling='fade']
  .akari-image-preview[data-type='luminous']
  .akari-image-preview__trigger::after {
  transition: opacity var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

.akari-image-preview__overlay[data-leaving] .akari-image-preview__bar,
.akari-image-preview__overlay[data-leaving] .akari-image-preview__close {
  opacity: 0;
  transition: opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.akari-media-fade-enter-active,
.akari-media-fade-leave-active {
  transition: opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

.akari-media-fade-enter-from,
.akari-media-fade-leave-to {
  opacity: 0;
}

@media (max-width: 640px) {
  .akari-image-preview__bar {
    inset-block-end: 12px;
  }

  .akari-image-preview__stage {
    --_preview-room: 104px;

    padding: 16px 16px 88px;
  }
}

html[data-akari-gpu-tier='bad'] .akari-image-preview .akari-image-preview__trigger {
  transition: none;
  will-change: auto;
}

@media (prefers-reduced-motion: reduce) {
  .akari-image-preview__aura,
  .akari-image-preview__modal-aura,
  :root[data-akari-light-settling='fade'] .akari-image-preview__aura,
  :root[data-akari-light-settling='fade']
    .akari-image-preview[data-type='luminous']
    .akari-image-preview__trigger::after,
  .akari-image-preview__hint,
  .akari-image-preview__trigger,
  .akari-image-preview__image,
  .akari-image-preview__scale,
  .akari-image-preview__bar,
  .akari-image-preview__close,
  .akari-image-preview__overlay[data-leaving] .akari-image-preview__bar,
  .akari-image-preview__overlay[data-leaving] .akari-image-preview__close,
  .akari-media-fade-enter-active,
  .akari-media-fade-leave-active {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-image-preview__trigger:active {
    outline: 3px solid Highlight;
    outline-offset: 3px;
  }

  .akari-image-preview__halo,
  .akari-image-preview__rim,
  .akari-image-preview[data-type='luminous'] .akari-image-preview__trigger::after,
  .akari-image-preview[data-type='luminous'] .akari-image-preview__sheen,
  .akari-image-preview__aura,
  .akari-image-preview__modal-aura {
    display: none;
  }

  .akari-image-preview__thumb-loading,
  .akari-image-preview__loading {
    background: Canvas;
    forced-color-adjust: none;
  }

  .akari-image-preview__thumb-loading :deep(m3e-loading-indicator),
  .akari-image-preview__loading :deep(m3e-loading-indicator) {
    --m3e-loading-indicator-active-indicator-color: CanvasText;
    color: CanvasText;
  }
}
</style>
