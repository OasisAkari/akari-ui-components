<script lang="ts">
export type PixelPreviewType = 'studio' | 'stage-only'

export interface PixelPreviewProps {
  initialClip?: string
  initialSize?: number
  autoStart?: boolean
  runtimeUrl?: string
  workerUrl?: string
  pyodideUrl?: string
  captions?: Record<string, string>
  faces?: Record<string, string>
  eventLabels?: Record<string, string>
  oneShotClips?: readonly string[]
  type?: PixelPreviewType
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import '@m3e/web/button'
import '@m3e/web/button-group'
import '@m3e/web/callout'
import '@m3e/web/card'
import '@m3e/web/checkbox'
import '@m3e/web/chips'
import '@m3e/web/divider'
import '@m3e/web/form-field'
import '@m3e/web/heading'
import '@m3e/web/icon'
import '@m3e/web/icon-button'
import '@m3e/web/loading-indicator'
import '@m3e/web/option'
import '@m3e/web/segmented-button'
import '@m3e/web/select'
import '@m3e/web/slider'
import '@m3e/web/switch'
import '@m3e/web/tooltip'
import '@m3e/icons/outlined/animation'
import '@m3e/icons/outlined/check'
import '@m3e/icons/outlined/download'
import '@m3e/icons/outlined/error'
import '@m3e/icons/outlined/grid_on'
import '@m3e/icons/outlined/info'
import '@m3e/icons/outlined/pause'
import '@m3e/icons/outlined/play_arrow'
import '@m3e/icons/outlined/refresh'
import '@m3e/icons/outlined/replay'
import '@m3e/icons/outlined/shuffle'
import '@m3e/icons/outlined/skip_next'
import '@m3e/icons/outlined/skip_previous'

import { useComponentI18n, useUiContext, useUiVariant } from '../core'
import { PIXEL_PREVIEW_LOCALES, type PixelPreviewMessages } from './i18n'
import {
  DIRECTIONS,
  PRESET_SIZES,
  TRIO_SIZES,
  createPyodideWorkerClient,
  groundRow,
  releaseClipBitmap,
  resolvePixelCaptions,
  resolvePixelEventLabels,
  resolvePixelFaces,
  resolvePixelOneShotClips,
  resolvePixelPreviewConfig,
  standingHeight,
  summarizeError,
  usePixelPreviewConfig,
  type PixelCatalog,
  type PixelChoice,
  type PixelFrame,
  type PixelMarker,
  type PixelPreviewConfig,
  type PixelSample,
  type PixelWorkerClient,
} from './pixelPreview'

interface ValueElement extends HTMLElement {
  value?: string | readonly string[] | null
}

interface CheckedElement extends HTMLElement {
  checked?: boolean
}

interface SelectedElement extends HTMLElement {
  selected?: boolean
  value?: string
}

interface SliderThumbLike extends HTMLElement {
  value?: number | null
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5] as const
const PIXEL_STEP_OPTIONS = [1, 5] as const
const ZOOM_VALUES = [0, 1, 2, 4, 6] as const

const DIRECTION_MESSAGE_KEYS = [
  'dirFront',
  'dirFrontRight',
  'dirRight',
  'dirBackRight',
  'dirBack',
  'dirBackLeft',
  'dirLeft',
  'dirFrontLeft',
] as const

const EVENT_MESSAGE_KEYS: Record<string, keyof PixelPreviewMessages & string> = {
  contact: 'eventContact',
  takeoff: 'eventTakeoff',
  apex: 'eventApex',
  land: 'eventLand',
  recovered: 'eventRecovered',
}

const props = withDefaults(defineProps<PixelPreviewProps>(), {
  initialClip: 'read',
  initialSize: 50,
  autoStart: true,
})

const resolvedVariant = useUiVariant(
  'PixelPreview',
  props as Record<string, unknown> & { type?: PixelPreviewType },
  { type: 'studio' },
  { type: ['studio', 'stage-only'] },
)
const isStageOnly = computed(() => resolvedVariant.value.type === 'stage-only')

const uiContext = useUiContext()
const { locale, t } = useComponentI18n('pixelPreview', PIXEL_PREVIEW_LOCALES)

const uid = useId()
const sizeInputId = `${uid}-size`
const clipSelectId = `${uid}-clip`
const faceSelectId = `${uid}-face`
const seedInputId = `${uid}-seed`
const prevBtnId = `${uid}-prev`
const playBtnId = `${uid}-play`
const nextBtnId = `${uid}-next`

const injectedConfig = usePixelPreviewConfig()

const pixelConfig = computed<PixelPreviewConfig | null>(() =>
  resolvePixelPreviewConfig(
    {
      runtimeUrl: props.runtimeUrl,
      workerUrl: props.workerUrl,
      pyodideUrl: props.pyodideUrl,
      captions: props.captions,
      faces: props.faces,
      eventLabels: props.eventLabels,
      oneShotClips: props.oneShotClips,
    },
    injectedConfig.value,
  ),
)

const effectiveCaptions = computed<Record<string, string>>(() =>
  resolvePixelCaptions(locale.value, injectedConfig.value?.captions, props.captions),
)

const effectiveFaces = computed<Record<string, string>>(() =>
  resolvePixelFaces(locale.value, injectedConfig.value?.faces, props.faces),
)

const effectiveEventLabels = computed<Record<string, string>>(() =>
  resolvePixelEventLabels(locale.value, injectedConfig.value?.eventLabels, props.eventLabels),
)

const effectiveOneShotClips = computed<Set<string>>(() =>
  resolvePixelOneShotClips(injectedConfig.value?.oneShotClips, props.oneShotClips),
)

const zoomOptions = computed(() =>
  ZOOM_VALUES.map((value) => ({
    value,
    label: value === 0 ? t('zoomFit') : `${value}×`,
  })),
)

function directionLabel(index: number): string {
  const key = DIRECTION_MESSAGE_KEYS[index] ?? 'dirFront'
  return t(key)
}

function eventLabel(kind: string): string {
  const custom =
    props.eventLabels?.[kind] ?? injectedConfig.value?.eventLabels?.[kind]
  if (custom) return custom
  const key = EVENT_MESSAGE_KEYS[kind]
  if (key) return t(key)
  return effectiveEventLabels.value[kind] ?? ''
}

const rootEl = ref<HTMLElement | null>(null)
const stageEl = ref<HTMLElement | null>(null)
const heroCanvas = ref<HTMLCanvasElement | null>(null)
const actualCanvas = ref<HTMLCanvasElement | null>(null)
const inverseCanvas = ref<HTMLCanvasElement | null>(null)
const trioCanvas = ref<HTMLCanvasElement | null>(null)
const clipSelectEl = ref<ValueElement | null>(null)
const faceSelectEl = ref<ValueElement | null>(null)
const sizeGroupEl = ref<HTMLElement | null>(null)
const zoomGroupEl = ref<HTMLElement | null>(null)
const markerChipSetEl = ref<HTMLElement | null>(null)
const sliderThumbEl = ref<HTMLElement | null>(null)
const angleCanvases: (HTMLCanvasElement | null)[] = Array(DIRECTIONS.length).fill(null)

function setAngleCanvas(element: unknown, index: number): void {
  angleCanvases[index] = element instanceof HTMLCanvasElement ? element : null
}

const clampedInitialSize = Math.min(100, Math.max(25, Math.round(props.initialSize)))

const offline = ref(false)
const started = ref(false)
const booted = ref(false)
const ready = ref(false)
const busyLoading = ref(false)
const loadingText = ref(t('loadingRuntime'))
const errorMessage = ref('')
const connectionState = ref<'idle' | 'booting' | 'live' | 'error'>('idle')
const connectionLabel = ref(t('statusIdle'))

const motion = ref(true)
const playing = ref(true)
const size = ref(clampedInitialSize)
const sizeInput = ref(String(clampedInitialSize))
const angle = ref(0)
const clipName = ref(props.initialClip)
const faceName = ref('auto')
const seed = ref(7)
const seedInput = ref('7')
const autoNext = ref(true)
const showGround = ref(false)
const zoom = ref(0)
const inverseStage = ref(false)
const speed = ref(1)
const pixelStep = ref(1)

const clipOptions = ref<Array<{ value: string; label: string }>>([])
const faceOptions = ref<Array<{ value: string; label: string }>>([])
const markers = ref<PixelMarker[]>([])
const currentMarker = ref(-1)

const stageTitle = ref(effectiveCaptions.value[props.initialClip] || props.initialClip)
const infoText = ref('')
const clockText = ref('')
const noteText = ref(t('cacheHint'))
const counterText = ref('')
const progressText = ref('')

const sliderMin = ref(0)
const sliderMax = ref(100)
const sliderStep = ref(40)
const sliderValue = ref(0)
const exportingFormat = ref<'' | 'apng' | 'webp' | 'gif' | 'png'>('')

const faceLocked = computed(
  () =>
    clipName.value === 'random' ||
    clipName.value in effectiveFaces.value ||
    ['expressions', 'interrupt'].includes(clipName.value),
)

const controlsDisabled = computed(() => !booted.value || offline.value || !pixelConfig.value)

const actualSizeLabel = computed(() => `${size.value} × ${size.value} px`)

const renderedClipOptions = computed(() =>
  clipOptions.value.length > 0
    ? clipOptions.value
    : [{ value: clipName.value, label: effectiveCaptions.value[clipName.value] || clipName.value }],
)

interface ActiveRenderState {
  choice: PixelChoice
  controller: AbortController
  revision: number
  pending: boolean
  clip: PixelFrame | null
}

let client: PixelWorkerClient | null = null
let catalog: PixelCatalog | null = null
let activeState: ActiveRenderState | null = null
const strips = new Map<number, ImageBitmap>()

let stepMs = 40
let timelineMs = 0
let lastTimestamp = 0
let stageSkipped = false
let disposed = false
let reduceMotion = false
let isScrubbing = false
let rafId = 0
let resizeRafId = 0
let stripTimer: ReturnType<typeof setTimeout> | null = null
let loadingTimer: ReturnType<typeof setTimeout> | null = null
let reduceMotionQuery: MediaQueryList | null = null
let visibilityObserver: IntersectionObserver | null = null
let bootObserver: IntersectionObserver | null = null
let resizeObserver: ResizeObserver | null = null

function formatSizeLabel(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return ''
  return `${Math.round(value)}px`
}

function formatScrubberLabel(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return ''
  if (!motion.value) return formatSizeLabel(value)
  const seconds = (value / 1000).toFixed(2).replace(/\.?0+$/, '')
  return `${seconds || '0'}s`
}

function resolveGuideColor(): string {
  if (typeof window === 'undefined') return 'currentColor'
  const host = rootEl.value ?? document.documentElement
  const token = inverseStage.value ? '--md-sys-color-inverse-primary' : '--md-sys-color-primary'
  const resolved = getComputedStyle(host).getPropertyValue(token).trim()
  return (
    resolved ||
    getComputedStyle(host).getPropertyValue('--md-sys-color-primary').trim() ||
    'currentColor'
  )
}

function syncSelectValues(): void {
  if (clipSelectEl.value) {
    clipSelectEl.value.value = clipName.value
  }
  if (faceSelectEl.value) {
    faceSelectEl.value.value = faceName.value
  }
}

function syncButtonGroupSelection(container: HTMLElement | null, activeValue: string): void {
  if (!container) return
  container.querySelectorAll<SelectedElement>('m3e-button').forEach((button) => {
    button.selected = button.value === activeValue
  })
}

function syncMarkerChips(container: HTMLElement | null): void {
  if (!container) return
  const active = String(currentMarker.value)
  container.querySelectorAll<SelectedElement>('m3e-filter-chip').forEach((chip) => {
    chip.selected = chip.value === active
  })
}

watch(faceLocked, (locked) => {
  if (locked && faceName.value !== 'auto') {
    faceName.value = 'auto'
  }
})

watch([clipName, faceName], () => {
  void nextTick(syncSelectValues)
})

watch(size, (next) => {
  void nextTick(() => syncButtonGroupSelection(sizeGroupEl.value, String(next)))
})

watch(zoom, (next) => {
  void nextTick(() => syncButtonGroupSelection(zoomGroupEl.value, String(next)))
})

watch(currentMarker, () => {
  void nextTick(() => syncMarkerChips(markerChipSetEl.value))
})

watch(inverseStage, () => {
  if (showGround.value) paint()
})

watch(
  [() => uiContext.value.lang, effectiveCaptions, effectiveFaces],
  () => {
    if (connectionState.value === 'idle') connectionLabel.value = t('statusIdle')
    else if (connectionState.value === 'live') connectionLabel.value = t('statusLive')
    else if (connectionState.value === 'error') {
      connectionLabel.value = offline.value ? t('statusFileRestricted') : t('statusError')
    }
    if (!started.value) {
      loadingText.value = t('loadingRuntime')
      noteText.value = t('cacheHint')
    }
    if (!motion.value) {
      stageTitle.value = directionLabel(angle.value)
    } else if (clipName.value !== 'random') {
      stageTitle.value = effectiveCaptions.value[clipName.value] || clipName.value
    }
    if (catalog) {
      clipOptions.value = Object.entries(effectiveCaptions.value)
        .filter(([key]) => catalog?.clips.includes(key))
        .map(([value, label]) => ({ value, label }))
      faceOptions.value = catalog.faces.map((name) => ({
        value: name,
        label: effectiveFaces.value[name] || name,
      }))
    }
  },
)

function resolveAssetUrl(path: string): string {
  const resolved = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(path)
    ? path
    : uiContext.value.resolveUrl(path)
  return new URL(resolved, window.location.href).href
}

function resolvePyodideUrl(config: PixelPreviewConfig): string {
  const fromQuery = new URLSearchParams(window.location.search).get('pyodide')?.trim() || ''
  return fromQuery || (config.pyodideUrl || '').trim()
}

function frameTime(): number {
  return Math.floor(timelineMs / stepMs) * stepMs
}

function currentChoice(): PixelChoice {
  return {
    name: clipName.value,
    face: faceLocked.value ? 'auto' : faceName.value,
    seed: seed.value,
  }
}

function setPlayingState(value: boolean): void {
  playing.value = value
  lastTimestamp = 0
}

function stillSample(targetSize: number, index: number): PixelSample | null {
  const sheet = strips.get(targetSize)
  if (!sheet) return null
  return {
    rect: [targetSize * index, 0, targetSize, targetSize],
    sprite: [sheet, targetSize * index, 0, targetSize, targetSize],
    offset: [0, 0],
    ground: groundRow(targetSize),
  }
}

function sampleFor(targetSize: number): PixelSample | null {
  if (!motion.value) return stillSample(targetSize, angle.value)
  return activeState?.clip?.samples[targetSize] ?? null
}

function drawFrame(
  canvas: HTMLCanvasElement | null,
  frame: PixelSample | null,
  bodyHeight: number,
  width: number,
  height: number,
  baseline: number,
  margin: number,
  drawGuide = true,
): void {
  if (!canvas || !frame?.sprite) return
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return
  context.imageSmoothingEnabled = false
  context.clearRect(0, 0, width, height)
  const currentSize = size.value
  const scale = bodyHeight / standingHeight(currentSize)
  const edge = Math.round(currentSize * scale)
  const aboveGround = Math.round((frame.ground + 1) * scale)
  const travel = frame.travel_x ?? 0
  const space = Math.max(0, (width - edge) / 2 - margin)
  const start = Math.round(
    (width - edge) / 2 +
      Math.max(-space, Math.min(space, travel * scale)) +
      (frame.offset[0] - travel) * scale,
  )
  const top = baseline - aboveGround + Math.round(frame.offset[1] * scale)
  const [image, sourceX, sourceY] = frame.sprite
  context.drawImage(
    image,
    sourceX,
    sourceY,
    currentSize,
    frame.ground + 1,
    start,
    top,
    edge,
    aboveGround,
  )
  if (drawGuide && showGround.value) {
    context.fillStyle = resolveGuideColor()
    context.fillRect(0, baseline, width, 1)
  }
}

function drawStrip(): void {
  const currentSize = size.value
  if (!strips.has(currentSize)) return
  for (let index = 0; index < DIRECTIONS.length; index++) {
    drawFrame(angleCanvases[index] ?? null, stillSample(currentSize, index), 95, 100, 100, 98, 0, false)
  }
}

async function loadStrip(targetSize: number): Promise<void> {
  if (!client || strips.has(targetSize)) return
  const bitmap = await client.getAngles(targetSize)
  if (disposed || strips.has(targetSize)) {
    bitmap.close()
    return
  }
  strips.set(targetSize, bitmap)
}

function scheduleStripUpdate(redrawStage = false): void {
  if (stripTimer) {
    clearTimeout(stripTimer)
    stripTimer = null
  }
  const targetSize = size.value
  if (strips.has(targetSize)) {
    drawStrip()
    if (redrawStage && !motion.value) display(targetSize)
    return
  }
  stripTimer = setTimeout(
    async () => {
      try {
        await loadStrip(targetSize)
        if (!disposed && size.value === targetSize) {
          drawStrip()
          if (redrawStage && !motion.value) display(targetSize)
        }
      } catch (error) {
        if (!disposed && size.value === targetSize) {
          showError(error)
        }
      }
    },
    redrawStage ? 40 : 80,
  )
}

function display(moment: number): void {
  const currentSize = size.value
  const frame = sampleFor(currentSize)
  const clip = activeState?.clip
  const stage = stageEl.value
  if (!frame || !stage) return

  const availableWidth = Math.max(220, stage.clientWidth - 24)
  const availableHeight = Math.max(220, stage.clientHeight - 24)
  const nativeHeight = standingHeight(currentSize)
  const fixedZoom = zoom.value
  const target = fixedZoom
    ? nativeHeight * fixedZoom
    : Math.max(nativeHeight, Math.floor(Math.min(availableWidth * 0.7, availableHeight / 1.2)))
  const edge = Math.round((currentSize * target) / nativeHeight)
  const margin =
    motion.value && ['random', 'swing'].includes(activeState?.choice.name || '')
      ? Math.round(currentSize * 0.1)
      : 0
  const room = Math.ceil((margin * target) / nativeHeight)
  const width = Math.max(availableWidth, edge + 2 * room)
  const height = Math.max(availableHeight, Math.ceil(edge * 1.12) + 2)
  const baseline = Math.round((height + (fixedZoom ? edge : target) * 1.12) / 2) - 1

  drawFrame(heroCanvas.value, frame, target, width, height, baseline, room)

  const jump = Math.round(currentSize * 0.12)
  drawFrame(
    actualCanvas.value,
    frame,
    nativeHeight,
    currentSize + 2 * margin,
    currentSize + jump + 2,
    frame.ground + 1 + jump,
    margin,
  )
  drawFrame(
    inverseCanvas.value,
    frame,
    nativeHeight,
    currentSize + 2 * margin,
    currentSize + jump + 2,
    frame.ground + 1 + jump,
    margin,
  )

  const trioContext = trioCanvas.value?.getContext('2d')
  if (trioContext) {
    trioContext.imageSmoothingEnabled = false
    trioContext.clearRect(0, 0, 266, 128)
    TRIO_SIZES.forEach((trioSize, index) => {
      const other = sampleFor(trioSize)
      if (!other?.sprite) return
      const across = other.offset[0] - (other.travel_x ?? 0)
      const [image, sx, sy, sw, sh] = other.sprite
      const offsets = [12, 62, 146]
      trioContext.drawImage(
        image,
        sx,
        sy,
        sw,
        sh,
        (offsets[index] ?? 12) + across,
        115 - other.ground + other.offset[1],
        trioSize,
        trioSize,
      )
    })
  }

  infoText.value = `${currentSize} × ${currentSize} px  /  ${Number((edge / currentSize).toFixed(2))}×`
  if (!isScrubbing) {
    sliderValue.value = motion.value ? moment : currentSize
    clockText.value =
      motion.value && clip
        ? `${moment} / ${clip.duration_ms} ms`
        : `${currentSize} × ${currentSize} px`
  }

  if (!motion.value) {
    const label = directionLabel(angle.value)
    stageTitle.value = label
    noteText.value = `${label} · ${currentSize % 2 ? t('midlineOdd') : t('midlineEven')}`
    counterText.value = t('midlineCounter', { value: (currentSize - 1) / 2 })
    return
  }

  if (!clip || !activeState) return
  const cues = clip.events
    .filter((item) => item.time_ms <= moment && item.time_ms > moment - 180)
    .map((item) => eventLabel(item.kind))
    .filter(Boolean)
  const choice = activeState.choice
  let name = effectiveCaptions.value[choice.name] || choice.name
  let expression = effectiveFaces.value[choice.face] || ''
  if (choice.name === 'expressions' && catalog) {
    const faceKey = catalog.faces[Math.floor(moment / 1200)]
    expression = faceKey ? effectiveFaces.value[faceKey] || '' : ''
  }
  if (choice.name === 'random' && clip.markers?.length) {
    let markerIndex = 0
    for (let index = clip.markers.length - 1; index >= 0; index--) {
      const marker = clip.markers[index]
      if (marker && marker[0] <= moment) {
        markerIndex = index
        break
      }
    }
    const activeMarker = clip.markers[markerIndex]
    if (activeMarker) {
      const [, action, markerFace] = activeMarker
      name = effectiveCaptions.value[action] || action
      expression = effectiveFaces.value[markerFace] || markerFace
      stageTitle.value = name
      if (currentMarker.value !== markerIndex) {
        currentMarker.value = markerIndex
        const faceCount = catalog?.faces.length || 1
        progressText.value = t('sequenceProgress', {
          set: (seed.value % faceCount) + 1,
          totalSets: faceCount,
          segment: markerIndex + 1,
          totalSegments: clip.markers.length,
        })
      }
    }
  } else {
    stageTitle.value = name
  }
  noteText.value = [name, expression, ...cues].filter(Boolean).join(' · ')
  counterText.value = t('liveCounter', { fps: Math.round(1000 / stepMs) })
}

async function requestFrame(state: ActiveRenderState): Promise<void> {
  if (!client || state.pending) return
  state.pending = true
  const revision = state.revision
  try {
    const frame = await client.getFrame(
      size.value,
      state.choice,
      frameTime(),
      state.controller.signal,
    )
    if (disposed || state !== activeState) {
      releaseClipBitmap(frame)
      return
    }
    state.pending = false
    const matchesCurrent =
      revision === state.revision && (playing.value || frame.time_ms === frameTime())
    if (frame.size === size.value && (matchesCurrent || isScrubbing)) {
      const previous = state.clip
      state.clip = frame
      display(frame.time_ms)
      if (previous && previous !== frame) releaseClipBitmap(previous)
    } else {
      releaseClipBitmap(frame)
    }
    if (frame.size !== size.value || frame.time_ms !== frameTime() || revision !== state.revision) {
      paint()
    }
  } catch (error) {
    if (disposed || state !== activeState || (error instanceof Error && error.name === 'AbortError'))
      return
    state.pending = false
    showError(error)
  }
}

function paint(): void {
  if (!ready.value || !activeState) return
  const moment = frameTime()
  if (
    motion.value &&
    (!activeState.clip || activeState.clip.time_ms !== moment || activeState.clip.size !== size.value)
  ) {
    void requestFrame(activeState)
    return
  }
  display(moment)
}

function showError(error: unknown): void {
  ready.value = false
  busyLoading.value = false
  errorMessage.value = summarizeError(error, t('errorLoadFallback'))
  connectionState.value = 'error'
  connectionLabel.value = t('statusError')
  noteText.value = t('errorRetryHint')
}

async function refresh(): Promise<void> {
  if (!client || disposed) return
  ready.value = false
  if (activeState) {
    activeState.controller.abort()
    releaseClipBitmap(activeState.clip)
  }
  if (stripTimer) {
    clearTimeout(stripTimer)
    stripTimer = null
  }
  if (loadingTimer) {
    clearTimeout(loadingTimer)
    loadingTimer = null
  }

  const state: ActiveRenderState = {
    choice: currentChoice(),
    controller: new AbortController(),
    revision: 0,
    pending: false,
    clip: null,
  }
  activeState = state
  errorMessage.value = ''
  busyLoading.value = false
  loadingText.value = t('loadingFrame')
  noteText.value = t('generating')
  counterText.value = ''
  markers.value = []
  currentMarker.value = -1
  progressText.value = ''
  if (!motion.value) {
    stageTitle.value = directionLabel(angle.value)
  } else if (clipName.value !== 'random') {
    stageTitle.value = effectiveCaptions.value[clipName.value] || clipName.value
  }

  loadingTimer = setTimeout(() => {
    if (activeState === state && !disposed) {
      busyLoading.value = true
    }
  }, 160)

  try {
    if (motion.value) {
      state.clip = await client.getFrame(
        size.value,
        state.choice,
        frameTime(),
        state.controller.signal,
      )
    } else {
      await Promise.all([...new Set([size.value, ...TRIO_SIZES])].map(loadStrip))
    }
    if (disposed || activeState !== state) {
      releaseClipBitmap(state.clip)
      return
    }
    const clip = state.clip
    if (motion.value && clip) {
      sliderMin.value = 0
      sliderMax.value = Math.max(0, clip.duration_ms - stepMs)
      sliderStep.value = stepMs
      timelineMs %= clip.duration_ms
      markers.value = clip.markers ? [...clip.markers] : []
    } else {
      sliderMin.value = 25
      sliderMax.value = 100
      sliderStep.value = 1
      markers.value = []
    }
    scheduleStripUpdate()
    ready.value = true
    lastTimestamp = 0
    paint()
    void nextTick(() => {
      sliderThumbEl.value?.dispatchEvent(new Event('value-change', { bubbles: true }))
    })
  } catch (error) {
    if (disposed || activeState !== state || (error instanceof Error && error.name === 'AbortError'))
      return
    showError(error)
  } finally {
    if (loadingTimer) {
      clearTimeout(loadingTimer)
      loadingTimer = null
    }
    if (activeState === state && !disposed) {
      busyLoading.value = false
    }
  }
}

function readStringValue(event: Event): string | undefined {
  const value = (event.currentTarget as ValueElement | null)?.value
  return typeof value === 'string' ? value : undefined
}

function setMode(nextMotion: boolean): void {
  if (controlsDisabled.value) return
  motion.value = nextMotion
  timelineMs = 0
  setPlayingState(nextMotion && !reduceMotion)
  void refresh()
}

function onModeChange(event: Event): void {
  const value = readStringValue(event)
  if (value === 'motion') setMode(true)
  else if (value === 'still') setMode(false)
}

function changeSize(nextSize: number, deferStillLoad = false): void {
  if (!Number.isInteger(nextSize) || nextSize < 25 || nextSize > 100) {
    sizeInput.value = String(size.value)
    return
  }
  sizeInput.value = String(nextSize)
  if (size.value === nextSize) return
  size.value = nextSize
  if (!ready.value) {
    void refresh()
    return
  }
  if (!motion.value) {
    clockText.value = `${nextSize} × ${nextSize} px`
    sliderValue.value = nextSize
    if (deferStillLoad) {
      scheduleStripUpdate(true)
      return
    }
    if (strips.has(nextSize)) {
      drawStrip()
      display(nextSize)
      return
    }
    scheduleStripUpdate(true)
    return
  }
  scheduleStripUpdate()
  paint()
}

function onPresetSizeChange(event: Event): void {
  if (controlsDisabled.value) return
  const target = event.target as SelectedElement | null
  const next = Number(target?.value)
  if (Number.isInteger(next)) {
    changeSize(next)
  }
  queueMicrotask(() => syncButtonGroupSelection(sizeGroupEl.value, String(size.value)))
}

function onSizeInput(event: Event): void {
  const input = event.target as HTMLInputElement
  sizeInput.value = input.value
  if (input.value && input.validity.valid && input.valueAsNumber !== size.value) {
    changeSize(input.valueAsNumber)
  }
}

function onSizeBlur(): void {
  sizeInput.value = String(size.value)
}

function onSizeSliderInput(event: Event): void {
  if (controlsDisabled.value) return
  const raw = (event.currentTarget as SliderThumbLike | null)?.value
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return
  const nextSize = Math.min(100, Math.max(25, Math.round(raw)))
  changeSize(nextSize, true)
}

function onZoomChange(event: Event): void {
  if (controlsDisabled.value) return
  const target = event.target as SelectedElement | null
  const next = Number(target?.value)
  if (Number.isInteger(next) && ZOOM_VALUES.some((value) => value === next)) {
    zoom.value = next
    paint()
  }
  queueMicrotask(() => syncButtonGroupSelection(zoomGroupEl.value, String(zoom.value)))
}

function onInverseStageChange(event: Event): void {
  inverseStage.value = Boolean((event.currentTarget as CheckedElement | null)?.checked)
}

function onShowGroundChange(event: Event): void {
  showGround.value = Boolean((event.currentTarget as CheckedElement | null)?.checked)
  paint()
}

function onAutoNextChange(event: Event): void {
  autoNext.value = Boolean((event.currentTarget as CheckedElement | null)?.checked)
}

function onSpeedChange(event: Event): void {
  const parsed = Number(readStringValue(event))
  if (Number.isFinite(parsed) && parsed > 0) {
    speed.value = parsed
  }
}

function onPixelStepChange(event: Event): void {
  const parsed = Number(readStringValue(event))
  if (parsed === 1 || parsed === 5) {
    pixelStep.value = parsed
  }
}

function seek(moment: number): void {
  if (!ready.value || !activeState) return
  timelineMs = moment
  lastTimestamp = 0
  activeState.revision++
  paint()
}

function advance(delta: number): void {
  if (!ready.value || !activeState) return
  setPlayingState(false)
  if (!motion.value) {
    changeSize(size.value + delta * pixelStep.value)
    return
  }
  const clip = activeState.clip
  if (!clip) return
  const duration = clip.duration_ms
  const target = frameTime() + stepMs * delta
  const nextMoment = effectiveOneShotClips.value.has(activeState.choice.name)
    ? Math.max(0, Math.min(target, duration - stepMs))
    : (target + duration) % duration
  seek(nextMoment)
}

function togglePlayback(): void {
  if (
    !playing.value &&
    ready.value &&
    motion.value &&
    activeState?.clip &&
    effectiveOneShotClips.value.has(activeState.choice.name) &&
    frameTime() === activeState.clip.duration_ms - stepMs
  ) {
    seek(0)
  }
  setPlayingState(!playing.value)
}

function onPlayToggle(event: Event): void {
  if (controlsDisabled.value || !ready.value) return
  togglePlayback()
  const button = event.currentTarget as SelectedElement | null
  void nextTick(() => {
    if (button) button.selected = playing.value
  })
}

function rollSeed(): number {
  const count = catalog?.faces.length || 1
  return Math.floor(Math.random() * Math.floor(2 ** 32 / count)) * count
}

function nextSeed(): number {
  const count = catalog?.faces.length || 1
  return (seed.value + 1) % count && seed.value < 4294967295 ? seed.value + 1 : rollSeed()
}

function shuffleWith(nextValue: number): void {
  clipName.value = 'random'
  faceName.value = 'auto'
  seed.value = nextValue
  seedInput.value = String(nextValue)
  timelineMs = 0
  setPlayingState(true)
  void refresh()
}

function onClipOrFaceChange(): void {
  if (clipName.value === 'random') {
    shuffleWith(rollSeed())
    return
  }
  timelineMs = 0
  setPlayingState(!reduceMotion)
  void refresh()
}

function onClipSelectChange(event: Event): void {
  const value = readStringValue(event)
  if (!value || value === clipName.value) return
  clipName.value = value
  onClipOrFaceChange()
}

function onFaceSelectChange(event: Event): void {
  const value = readStringValue(event)
  if (!value || value === faceName.value) return
  faceName.value = value
  onClipOrFaceChange()
}

function onSeedCommit(event: Event): void {
  const input = event.target as HTMLInputElement
  if (input.value && input.validity.valid && input.valueAsNumber !== seed.value) {
    shuffleWith(input.valueAsNumber)
  } else {
    seedInput.value = String(seed.value)
  }
}

function endScrubbing(): void {
  if (!isScrubbing) return
  isScrubbing = false
  if (ready.value) paint()
}

function onScrubberPointerDown(): void {
  if (controlsDisabled.value) return
  isScrubbing = true
  if (motion.value && playing.value) {
    setPlayingState(false)
  }
}

function onScrubberInput(event: Event): void {
  if (controlsDisabled.value) return
  const raw = (event.currentTarget as SliderThumbLike | null)?.value
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return
  if (!motion.value) {
    const nextSize = Math.min(100, Math.max(25, Math.round(raw)))
    sliderValue.value = nextSize
    clockText.value = `${nextSize} × ${nextSize} px`
    changeSize(nextSize, true)
    return
  }
  setPlayingState(false)
  sliderValue.value = raw
  const duration = activeState?.clip?.duration_ms
  if (typeof duration === 'number') {
    clockText.value = `${raw} / ${duration} ms`
  }
  seek(raw)
}

function onMarkerChipChange(event: Event): void {
  const chipSet = event.currentTarget as HTMLElement | null
  const raw = readStringValue(event)
  const index = raw !== undefined && raw !== '' ? Number(raw) : currentMarker.value
  const target = Number.isInteger(index) ? markers.value[index] : undefined
  if (target) {
    setPlayingState(true)
    seek(target[0])
  }
  void nextTick(() => syncMarkerChips(chipSet))
}

function selectAngle(index: number): void {
  if (controlsDisabled.value) return
  angle.value = index
  setMode(false)
}

function replaySequence(): void {
  if (!ready.value) return
  setPlayingState(true)
  seek(0)
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function handleExport(format: 'apng' | 'webp' | 'gif' | 'png'): Promise<void> {
  if (!client || exportingFormat.value || !ready.value) return
  exportingFormat.value = format
  try {
    const choice = currentChoice()
    const isRandom = choice.name === 'random'
    let path: string
    let filename: string
    let direction = ''
    if (format === 'png') {
      path = '/api/angles.png'
      direction = DIRECTIONS[angle.value] ?? 'front'
      filename = `pixel_${direction}_${size.value}.png`
    } else {
      path = `/api/animation.${format}`
      filename = `pixel_${choice.name}_${size.value}${isRandom ? `_${choice.seed}` : ''}.${format}`
    }
    const blob = await client.exportFile(path, size.value, choice, direction)
    if (!disposed) {
      triggerBlobDownload(blob, filename)
    }
  } catch (error) {
    if (!disposed) showError(error)
  } finally {
    exportingFormat.value = ''
  }
}

const INTERACTIVE_CONTROL_SELECTOR =
  'input, select, textarea, button, m3e-slider, m3e-slider-thumb, m3e-select, m3e-option, m3e-button, m3e-icon-button, m3e-switch, m3e-checkbox, m3e-button-segment, m3e-filter-chip, m3e-card'

function onKeyDown(event: KeyboardEvent): void {
  if (controlsDisabled.value) return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest(INTERACTIVE_CONTROL_SELECTOR)) return
  if (event.code === 'Space' && motion.value) {
    event.preventDefault()
    togglePlayback()
  } else if (event.code === 'ArrowLeft') {
    event.preventDefault()
    advance(-1)
  } else if (event.code === 'ArrowRight') {
    event.preventDefault()
    advance(1)
  }
}

function tick(now: number): void {
  if (disposed) return
  if (
    ready.value &&
    motion.value &&
    playing.value &&
    !isScrubbing &&
    lastTimestamp &&
    !document.hidden &&
    !stageSkipped
  ) {
    const clip = activeState?.clip
    if (clip && activeState) {
      const before = Math.floor(timelineMs / stepMs)
      const duration = clip.duration_ms
      timelineMs += (now - lastTimestamp) * speed.value
      if (timelineMs >= duration && effectiveOneShotClips.value.has(activeState.choice.name)) {
        setPlayingState(false)
        seek(Math.max(0, duration - stepMs))
      } else if (timelineMs >= duration && clipName.value === 'random' && autoNext.value) {
        shuffleWith(nextSeed())
      } else {
        timelineMs %= duration
        if (Math.floor(timelineMs / stepMs) !== before) {
          paint()
        }
      }
    }
  }
  lastTimestamp = now
  rafId = requestAnimationFrame(tick)
}

async function bootRuntime(): Promise<void> {
  if (started.value || disposed) return
  const config = pixelConfig.value
  if (!config) return
  if (window.location.protocol === 'file:') {
    offline.value = true
    connectionState.value = 'error'
    connectionLabel.value = t('statusFileRestricted')
    return
  }

  started.value = true
  errorMessage.value = ''
  busyLoading.value = true
  connectionState.value = 'booting'
  connectionLabel.value = t('statusBooting')
  loadingText.value = t('loadingRuntime')
  noteText.value = t('cacheHint')

  const stageLabel = (stage: string): string => {
    if (stage === 'runtime') return t('statusStageRuntime')
    if (stage === 'pillow') return t('statusStagePillow')
    if (stage === 'bundle') return t('statusStageBundle')
    if (stage === 'ready') return t('statusStageReady')
    return t('statusBooting')
  }

  try {
    const created = await createPyodideWorkerClient(
      resolveAssetUrl(config.workerUrl),
      resolveAssetUrl(config.runtimeUrl),
      resolvePyodideUrl(config),
      (stage, text) => {
        if (disposed) return
        loadingText.value = text
        connectionState.value = 'booting'
        connectionLabel.value = stageLabel(stage)
      },
    )
    if (disposed) {
      created.terminate()
      return
    }
    client = created
    catalog = created.catalog
    stepMs = catalog.step_ms
    clipOptions.value = Object.entries(effectiveCaptions.value)
      .filter(([key]) => catalog?.clips.includes(key))
      .map(([value, label]) => ({ value, label }))
    faceOptions.value = catalog.faces.map((name) => ({
      value: name,
      label: effectiveFaces.value[name] || name,
    }))
    const firstClip = clipOptions.value[0]
    if (!catalog.clips.includes(clipName.value) && firstClip) {
      clipName.value = firstClip.value
    }
    booted.value = true
    connectionState.value = 'live'
    connectionLabel.value = t('statusLive')
    await nextTick()
    syncSelectValues()
    if (!rafId) {
      rafId = requestAnimationFrame(tick)
    }
    await refresh()
  } catch (error) {
    if (disposed) return
    started.value = false
    showError(error)
  }
}

function retry(): void {
  if (!client) {
    started.value = false
    void bootRuntime()
    return
  }
  void refresh()
}

function handleReduceMotionChange(event: MediaQueryListEvent): void {
  reduceMotion = event.matches
  if (reduceMotion) {
    setPlayingState(false)
  }
}

function handleVisibilityChange(): void {
  lastTimestamp = 0
}

onMounted(() => {
  if (typeof window === 'undefined') return
  if (window.location.protocol === 'file:') {
    offline.value = true
    connectionState.value = 'error'
    connectionLabel.value = t('statusFileRestricted')
    return
  }

  reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduceMotion = reduceMotionQuery.matches
  if (reduceMotion) {
    playing.value = false
  }
  reduceMotionQuery.addEventListener('change', handleReduceMotionChange)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('pointerup', endScrubbing)
  window.addEventListener('pointercancel', endScrubbing)

  if ('ResizeObserver' in window && stageEl.value) {
    resizeObserver = new ResizeObserver(() => {
      if (resizeRafId) return
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0
        if (!disposed) paint()
      })
    })
    resizeObserver.observe(stageEl.value)
  }

  if ('IntersectionObserver' in window && stageEl.value) {
    visibilityObserver = new IntersectionObserver((entries) => {
      stageSkipped = !entries[0]?.isIntersecting
      lastTimestamp = 0
    })
    visibilityObserver.observe(stageEl.value)
  }

  if (!pixelConfig.value) return

  if (props.autoStart) {
    if ('IntersectionObserver' in window && rootEl.value) {
      bootObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            bootObserver?.disconnect()
            bootObserver = null
            void bootRuntime()
          }
        },
        { rootMargin: '200px 0px' },
      )
      bootObserver.observe(rootEl.value)
    } else {
      void bootRuntime()
    }
  }
})

onBeforeUnmount(() => {
  disposed = true
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (resizeRafId) {
    cancelAnimationFrame(resizeRafId)
    resizeRafId = 0
  }
  if (stripTimer) clearTimeout(stripTimer)
  if (loadingTimer) clearTimeout(loadingTimer)
  reduceMotionQuery?.removeEventListener('change', handleReduceMotionChange)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('pointerup', endScrubbing)
  window.removeEventListener('pointercancel', endScrubbing)
  resizeObserver?.disconnect()
  visibilityObserver?.disconnect()
  bootObserver?.disconnect()
  if (activeState) {
    activeState.controller.abort()
    releaseClipBitmap(activeState.clip)
    activeState = null
  }
  for (const bitmap of strips.values()) {
    bitmap.close()
  }
  strips.clear()
  client?.terminate()
  client = null
})
</script>

<template>
  <section
    ref="rootEl"
    class="akari-pixel-preview"
    :class="`akari-pixel-preview--${resolvedVariant.type}`"
    data-akari-block="flow"
    :data-type="resolvedVariant.type"
    tabindex="0"
    :aria-label="t('ariaRegion')"
    @keydown="onKeyDown"
  >
    <m3e-callout v-if="!pixelConfig" variant="secondary" shape="rounded">
      <m3e-icon slot="icon" name="info"></m3e-icon>
      <span slot="label">{{ t('missingConfigTitle') }}</span>
      {{ t('missingConfigBody') }}
    </m3e-callout>

    <m3e-callout v-else-if="offline" variant="error" shape="rounded">
      <m3e-icon slot="icon" name="error"></m3e-icon>
      <span slot="label">{{ t('fileProtocolTitle') }}</span>
      {{ t('fileProtocolBody') }}
    </m3e-callout>

    <template v-else>
      <m3e-card
        v-if="!isStageOnly"
        variant="filled"
        class="akari-pixel-preview__card akari-pixel-preview__surface-low"
      >
        <div slot="content" class="akari-pixel-preview__toolbar">
          <div class="akari-pixel-preview__toolbar-group">
            <m3e-segmented-button :aria-label="t('modeLabel')" @change="onModeChange">
              <m3e-button-segment
                value="motion"
                :checked.prop="motion"
                :disabled.attr="controlsDisabled ? '' : null"
              >
                <m3e-icon slot="icon" name="animation"></m3e-icon>{{ t('modeMotion') }}
              </m3e-button-segment>
              <m3e-button-segment
                value="still"
                :checked.prop="!motion"
                :disabled.attr="controlsDisabled ? '' : null"
              >
                <m3e-icon slot="icon" name="grid_on"></m3e-icon>{{ t('modeStill') }}
              </m3e-button-segment>
            </m3e-segmented-button>

            <div class="akari-pixel-preview__size-cluster">
              <m3e-button-group
                ref="sizeGroupEl"
                variant="connected"
                size="extra-small"
                :aria-label="t('sizePresetsLabel')"
                @change="onPresetSizeChange"
              >
                <m3e-button
                  v-for="preset in PRESET_SIZES"
                  :key="preset"
                  variant="tonal"
                  shape="square"
                  size="extra-small"
                  toggle
                  :value="String(preset)"
                  :selected.prop="size === preset"
                  :disabled.attr="controlsDisabled ? '' : null"
                >
                  {{ preset }}
                </m3e-button>
              </m3e-button-group>

              <m3e-form-field
                class="akari-pixel-preview__compact-field akari-pixel-preview__size-field"
                variant="outlined"
                hide-subscript="always"
                float-label="always"
              >
                <label slot="label" :for="sizeInputId">{{ t('sizeLabel') }}</label>
                <input
                  :id="sizeInputId"
                  type="number"
                  inputmode="numeric"
                  min="25"
                  max="100"
                  step="1"
                  :value="sizeInput"
                  :disabled="controlsDisabled"
                  @input="onSizeInput"
                  @blur="onSizeBlur"
                />
                <span slot="suffix-text">px</span>
              </m3e-form-field>

              <div class="akari-pixel-preview__size-slider-wrap">
                <span class="akari-pixel-preview__size-bound" aria-hidden="true">25</span>
                <m3e-slider
                  class="akari-pixel-preview__size-slider"
                  size="extra-small"
                  labelled
                  min="25"
                  max="100"
                  step="1"
                  :disabled.attr="controlsDisabled ? '' : null"
                  :displayWith.prop="formatSizeLabel"
                >
                  <m3e-slider-thumb
                    :value.prop="size"
                    :disabled.attr="controlsDisabled ? '' : null"
                    :aria-label="t('sizeSliderLabel')"
                    @input="onSizeSliderInput"
                    @change="onSizeSliderInput"
                  ></m3e-slider-thumb>
                </m3e-slider>
                <span class="akari-pixel-preview__size-bound" aria-hidden="true">100</span>
              </div>
            </div>
          </div>

          <div class="akari-pixel-preview__toolbar-status">
            <m3e-chip
              variant="elevated"
              class="akari-pixel-preview__status-chip"
              :class="`akari-pixel-preview__status-chip--${connectionState}`"
            >
              <m3e-loading-indicator
                v-if="connectionState === 'booting'"
                slot="icon"
                class="akari-pixel-preview__status-spinner"
                aria-hidden="true"
              ></m3e-loading-indicator>
              <m3e-icon
                v-else-if="connectionState === 'live'"
                slot="icon"
                name="check"
                aria-hidden="true"
              ></m3e-icon>
              <m3e-icon
                v-else-if="connectionState === 'error'"
                slot="icon"
                name="error"
                aria-hidden="true"
              ></m3e-icon>
              <m3e-icon v-else slot="icon" name="info" aria-hidden="true"></m3e-icon>
              {{ connectionLabel }}
            </m3e-chip>

            <m3e-button
              v-if="!autoStart && !started && !booted"
              variant="filled"
              size="small"
              @click="bootRuntime"
            >
              <m3e-icon slot="icon" name="play_arrow"></m3e-icon>
              {{ t('startPreview') }}
            </m3e-button>
          </div>
        </div>
      </m3e-card>

      <m3e-card variant="filled" class="akari-pixel-preview__card akari-pixel-preview__stage-card">
        <div slot="content" class="akari-pixel-preview__stage-layout">
          <div class="akari-pixel-preview__stage-head">
            <div class="akari-pixel-preview__stage-title">
              <m3e-heading
                m3e-toc-ignore
                variant="title"
                size="large"
                class="akari-pixel-preview__heading"
              >
                {{ stageTitle }}
              </m3e-heading>
              <span v-if="infoText" class="akari-pixel-preview__mono">{{ infoText }}</span>
            </div>

            <div v-if="!isStageOnly" class="akari-pixel-preview__stage-actions">
              <m3e-button-group
                ref="zoomGroupEl"
                variant="connected"
                size="extra-small"
                :aria-label="t('zoomLabel')"
                @change="onZoomChange"
              >
                <m3e-button
                  v-for="option in zoomOptions"
                  :key="option.value"
                  variant="tonal"
                  shape="square"
                  size="extra-small"
                  toggle
                  :value="String(option.value)"
                  :selected.prop="zoom === option.value"
                  :disabled.attr="controlsDisabled ? '' : null"
                >
                  {{ option.label }}
                </m3e-button>
              </m3e-button-group>

              <label class="akari-pixel-preview__switch-label">
                <span>{{ t('inverseStage') }}</span>
                <m3e-switch
                  icons="selected"
                  :checked.prop="inverseStage"
                  :disabled.attr="controlsDisabled ? '' : null"
                  @change="onInverseStageChange"
                ></m3e-switch>
              </label>
            </div>

            <div v-else class="akari-pixel-preview__stage-actions">
              <m3e-button
                v-if="!autoStart && !started && !booted"
                variant="filled"
                size="small"
                @click="bootRuntime"
              >
                <m3e-icon slot="icon" name="play_arrow"></m3e-icon>
                {{ t('startPreview') }}
              </m3e-button>
              <m3e-icon-button
                v-else-if="motion"
                variant="tonal"
                size="small"
                toggle
                :selected.prop="playing"
                :aria-label="playing ? t('pause') : t('play')"
                :disabled.attr="controlsDisabled || !ready ? '' : null"
                @change="onPlayToggle"
              >
                <m3e-icon name="play_arrow"></m3e-icon>
                <m3e-icon slot="selected" name="pause"></m3e-icon>
              </m3e-icon-button>
            </div>
          </div>

          <div
            ref="stageEl"
            class="akari-pixel-preview__stage"
            :class="{ 'akari-pixel-preview__stage--inverse': inverseStage }"
            data-akari-media="managed"
          >
            <canvas ref="heroCanvas" class="akari-pixel-preview__canvas"></canvas>

            <div v-if="busyLoading" class="akari-pixel-preview__overlay" aria-live="polite">
              <m3e-loading-indicator
                variant="contained"
                class="akari-pixel-preview__loader"
              ></m3e-loading-indicator>
              <span class="akari-pixel-preview__overlay-text">{{ loadingText }}</span>
            </div>

            <div v-if="errorMessage" class="akari-pixel-preview__error-layer" role="alert">
              <m3e-callout
                variant="error"
                shape="rounded"
                class="akari-pixel-preview__error-callout"
              >
                <m3e-icon slot="icon" name="error"></m3e-icon>
                <span slot="label">{{ t('errorTitle') }}</span>
                <div class="akari-pixel-preview__error-body">
                  <span>{{ errorMessage }}</span>
                  <m3e-button variant="filled" size="small" @click="retry">
                    <m3e-icon slot="icon" name="refresh"></m3e-icon>
                    {{ t('retry') }}
                  </m3e-button>
                </div>
              </m3e-callout>
            </div>
          </div>

          <div v-if="!isStageOnly" class="akari-pixel-preview__playback">
            <div class="akari-pixel-preview__scrubber-row">
              <m3e-button-group
                variant="standard"
                size="small"
                :aria-label="t('playbackControlsLabel')"
              >
                <m3e-icon-button
                  :id="prevBtnId"
                  variant="tonal"
                  size="small"
                  :aria-label="motion ? t('prevFrame') : t('shrinkSize')"
                  :disabled.attr="controlsDisabled || !ready ? '' : null"
                  @click="advance(-1)"
                >
                  <m3e-icon name="skip_previous"></m3e-icon>
                </m3e-icon-button>
                <m3e-tooltip :for="prevBtnId">
                  {{ motion ? t('prevFrame') : t('shrinkSize') }}
                </m3e-tooltip>

                <m3e-icon-button
                  v-if="motion"
                  :id="playBtnId"
                  variant="filled"
                  size="small"
                  toggle
                  :selected.prop="playing"
                  :aria-label="playing ? t('pause') : t('play')"
                  :disabled.attr="controlsDisabled || !ready ? '' : null"
                  @change="onPlayToggle"
                >
                  <m3e-icon name="play_arrow"></m3e-icon>
                  <m3e-icon slot="selected" name="pause"></m3e-icon>
                </m3e-icon-button>
                <m3e-tooltip v-if="motion" :for="playBtnId">
                  {{ playing ? t('pause') : t('play') }}
                </m3e-tooltip>

                <m3e-icon-button
                  :id="nextBtnId"
                  variant="tonal"
                  size="small"
                  :aria-label="motion ? t('nextFrame') : t('growSize')"
                  :disabled.attr="controlsDisabled || !ready ? '' : null"
                  @click="advance(1)"
                >
                  <m3e-icon name="skip_next"></m3e-icon>
                </m3e-icon-button>
                <m3e-tooltip :for="nextBtnId">
                  {{ motion ? t('nextFrame') : t('growSize') }}
                </m3e-tooltip>
              </m3e-button-group>

              <m3e-slider
                class="akari-pixel-preview__slider"
                size="small"
                labelled
                :min.prop="sliderMin"
                :max.prop="sliderMax"
                :step.prop="sliderStep"
                :disabled.attr="controlsDisabled ? '' : null"
                :displayWith.prop="formatScrubberLabel"
                @pointerdown="onScrubberPointerDown"
              >
                <m3e-slider-thumb
                  ref="sliderThumbEl"
                  :value.prop="sliderValue"
                  :disabled.attr="controlsDisabled ? '' : null"
                  :aria-label="motion ? t('timelineLabel') : t('pixelSizeLabel')"
                  @input="onScrubberInput"
                  @change="onScrubberInput"
                ></m3e-slider-thumb>
              </m3e-slider>

              <span class="akari-pixel-preview__clock">{{ clockText }}</span>
            </div>

            <div class="akari-pixel-preview__meta-row">
              <span class="akari-pixel-preview__note">{{ noteText }}</span>
              <span v-if="counterText" class="akari-pixel-preview__mono">{{ counterText }}</span>
            </div>
          </div>
        </div>
      </m3e-card>

      <template v-if="!isStageOnly">
        <m3e-card variant="filled" class="akari-pixel-preview__card akari-pixel-preview__surface-low">
          <div slot="content" class="akari-pixel-preview__controls">
            <template v-if="motion">
              <div class="akari-pixel-preview__control-row">
                <m3e-form-field
                  class="akari-pixel-preview__compact-field akari-pixel-preview__select-field"
                  variant="outlined"
                  hide-subscript="always"
                  float-label="always"
                >
                  <label slot="label" :for="clipSelectId">{{ t('clipLabel') }}</label>
                  <m3e-select
                    :id="clipSelectId"
                    ref="clipSelectEl"
                    :value.prop="clipName"
                    :disabled.attr="controlsDisabled ? '' : null"
                    @change="onClipSelectChange"
                  >
                    <m3e-option
                      v-for="item in renderedClipOptions"
                      :key="item.value"
                      :value="item.value"
                      :selected.prop="clipName === item.value"
                    >
                      {{ item.label }}
                    </m3e-option>
                  </m3e-select>
                </m3e-form-field>

                <m3e-form-field
                  class="akari-pixel-preview__compact-field akari-pixel-preview__select-field"
                  variant="outlined"
                  hide-subscript="always"
                  float-label="always"
                >
                  <label slot="label" :for="faceSelectId">{{ t('faceLabel') }}</label>
                  <m3e-select
                    :id="faceSelectId"
                    ref="faceSelectEl"
                    :value.prop="faceName"
                    :disabled.attr="controlsDisabled || faceLocked ? '' : null"
                    @change="onFaceSelectChange"
                  >
                    <m3e-option value="auto" :selected.prop="faceName === 'auto'">
                      {{ t('faceDefault') }}
                    </m3e-option>
                    <m3e-option
                      v-for="item in faceOptions"
                      :key="item.value"
                      :value="item.value"
                      :selected.prop="faceName === item.value"
                    >
                      {{ item.label }}
                    </m3e-option>
                  </m3e-select>
                </m3e-form-field>

                <div class="akari-pixel-preview__random-cluster">
                  <m3e-button
                    variant="tonal"
                    size="small"
                    :disabled.attr="controlsDisabled ? '' : null"
                    @click="shuffleWith(rollSeed())"
                  >
                    <m3e-icon slot="icon" name="shuffle"></m3e-icon>
                    {{ t('randomAction') }}
                  </m3e-button>

                  <m3e-button
                    v-if="clipName === 'random'"
                    variant="outlined"
                    size="small"
                    :disabled.attr="controlsDisabled ? '' : null"
                    @click="shuffleWith(nextSeed())"
                  >
                    <m3e-icon slot="icon" name="skip_next"></m3e-icon>
                    {{ t('nextSeed') }}
                  </m3e-button>

                  <m3e-form-field
                    v-if="clipName === 'random'"
                    class="akari-pixel-preview__compact-field akari-pixel-preview__seed-field"
                    variant="outlined"
                    hide-subscript="always"
                    float-label="always"
                  >
                    <label slot="label" :for="seedInputId">{{ t('seedLabel') }}</label>
                    <input
                      :id="seedInputId"
                      type="number"
                      inputmode="numeric"
                      min="0"
                      max="4294967295"
                      step="1"
                      :value="seedInput"
                      :disabled="controlsDisabled"
                      @change="onSeedCommit"
                    />
                  </m3e-form-field>

                  <label v-if="clipName === 'random'" class="akari-pixel-preview__check-label">
                    <m3e-checkbox
                      :checked.prop="autoNext"
                      :disabled.attr="controlsDisabled ? '' : null"
                      @change="onAutoNextChange"
                    ></m3e-checkbox>
                    <span>{{ t('autoNext') }}</span>
                  </label>
                </div>
              </div>

              <div class="akari-pixel-preview__control-row akari-pixel-preview__control-row--secondary">
                <div class="akari-pixel-preview__inline-setting">
                  <span class="akari-pixel-preview__field-caption">{{ t('speedLabel') }}</span>
                  <m3e-segmented-button :aria-label="t('playbackSpeedLabel')" @change="onSpeedChange">
                    <m3e-button-segment
                      v-for="item in SPEED_OPTIONS"
                      :key="item"
                      :value="String(item)"
                      :checked.prop="speed === item"
                      :disabled.attr="controlsDisabled ? '' : null"
                    >
                      {{ item }}×
                    </m3e-button-segment>
                  </m3e-segmented-button>
                </div>

                <label class="akari-pixel-preview__check-label">
                  <m3e-checkbox
                    :checked.prop="showGround"
                    :disabled.attr="controlsDisabled ? '' : null"
                    @change="onShowGroundChange"
                  ></m3e-checkbox>
                  <span>{{ t('groundGuide') }}</span>
                </label>

                <div class="akari-pixel-preview__export-cluster">
                  <m3e-button
                    variant="tonal"
                    size="small"
                    :disabled.attr="controlsDisabled || !ready || Boolean(exportingFormat) ? '' : null"
                    @click="handleExport('apng')"
                  >
                    <m3e-icon slot="icon" name="download"></m3e-icon>
                    {{ exportingFormat === 'apng' ? t('exporting') : t('downloadApng') }}
                  </m3e-button>
                  <m3e-button
                    variant="tonal"
                    size="small"
                    :disabled.attr="controlsDisabled || !ready || Boolean(exportingFormat) ? '' : null"
                    @click="handleExport('webp')"
                  >
                    <m3e-icon slot="icon" name="download"></m3e-icon>
                    {{ exportingFormat === 'webp' ? t('exporting') : t('downloadWebp') }}
                  </m3e-button>
                  <m3e-button
                    variant="outlined"
                    size="small"
                    :disabled.attr="controlsDisabled || !ready || Boolean(exportingFormat) ? '' : null"
                    @click="handleExport('gif')"
                  >
                    <m3e-icon slot="icon" name="download"></m3e-icon>
                    {{ exportingFormat === 'gif' ? t('exporting') : t('downloadGif') }}
                  </m3e-button>
                </div>
              </div>
            </template>

            <div v-else class="akari-pixel-preview__control-row akari-pixel-preview__control-row--secondary">
              <div class="akari-pixel-preview__inline-setting">
                <span class="akari-pixel-preview__field-caption">{{ t('stepLabel') }}</span>
                <m3e-segmented-button :aria-label="t('sizeStepLabel')" @change="onPixelStepChange">
                  <m3e-button-segment
                    v-for="item in PIXEL_STEP_OPTIONS"
                    :key="item"
                    :value="String(item)"
                    :checked.prop="pixelStep === item"
                    :disabled.attr="controlsDisabled ? '' : null"
                  >
                    {{ item }} px
                  </m3e-button-segment>
                </m3e-segmented-button>
              </div>

              <label class="akari-pixel-preview__check-label">
                <m3e-checkbox
                  :checked.prop="showGround"
                  :disabled.attr="controlsDisabled ? '' : null"
                  @change="onShowGroundChange"
                ></m3e-checkbox>
                <span>{{ t('groundGuide') }}</span>
              </label>

              <div class="akari-pixel-preview__export-cluster">
                <m3e-button
                  variant="tonal"
                  size="small"
                  :disabled.attr="controlsDisabled || !ready || Boolean(exportingFormat) ? '' : null"
                  @click="handleExport('png')"
                >
                  <m3e-icon slot="icon" name="download"></m3e-icon>
                  {{ exportingFormat === 'png' ? t('exporting') : t('downloadPng') }}
                </m3e-button>
              </div>
            </div>

            <template v-if="motion && markers.length > 0">
              <m3e-divider></m3e-divider>
              <div class="akari-pixel-preview__sequence">
                <div class="akari-pixel-preview__sequence-head">
                  <span class="akari-pixel-preview__mono">{{ progressText }}</span>
                  <m3e-button
                    variant="text"
                    size="extra-small"
                    :disabled.attr="controlsDisabled || !ready ? '' : null"
                    @click="replaySequence"
                  >
                    <m3e-icon slot="icon" name="replay"></m3e-icon>
                    {{ t('replayFromStart') }}
                  </m3e-button>
                </div>

                <m3e-filter-chip-set
                  ref="markerChipSetEl"
                  class="akari-pixel-preview__marker-chips"
                  :aria-label="t('sequenceMarkersLabel')"
                  @change="onMarkerChipChange"
                >
                  <m3e-filter-chip
                    v-for="(item, index) in markers"
                    :key="`${index}-${item[0]}`"
                    :value="String(index)"
                    :selected.prop="currentMarker === index"
                    :disabled.attr="controlsDisabled || !ready ? '' : null"
                  >
                    {{ String(index + 1).padStart(2, '0') }} {{ effectiveCaptions[item[1]] || item[1] }}
                  </m3e-filter-chip>
                </m3e-filter-chip-set>
              </div>
            </template>
          </div>
        </m3e-card>

        <div class="akari-pixel-preview__compare-grid">
          <m3e-card variant="filled" class="akari-pixel-preview__card akari-pixel-preview__surface-low">
            <div slot="content" class="akari-pixel-preview__section">
              <div class="akari-pixel-preview__card-head">
                <m3e-heading
                  m3e-toc-ignore
                  variant="title"
                  size="medium"
                  class="akari-pixel-preview__heading"
                >
                  {{ t('actualCompareTitle') }}
                </m3e-heading>
                <span class="akari-pixel-preview__mono">{{ actualSizeLabel }}</span>
              </div>
              <div class="akari-pixel-preview__pair">
                <div
                  class="akari-pixel-preview__swatch akari-pixel-preview__swatch--surface"
                  data-akari-media="managed"
                >
                  <canvas ref="actualCanvas" class="akari-pixel-preview__canvas"></canvas>
                  <span class="akari-pixel-preview__swatch-tag">{{ t('defaultBgTag') }}</span>
                </div>
                <div
                  class="akari-pixel-preview__swatch akari-pixel-preview__swatch--inverse"
                  data-akari-media="managed"
                >
                  <canvas ref="inverseCanvas" class="akari-pixel-preview__canvas"></canvas>
                  <span class="akari-pixel-preview__swatch-tag">{{ t('inverseBgTag') }}</span>
                </div>
              </div>
            </div>
          </m3e-card>

          <m3e-card variant="filled" class="akari-pixel-preview__card akari-pixel-preview__surface-low">
            <div slot="content" class="akari-pixel-preview__section">
              <div class="akari-pixel-preview__card-head">
                <m3e-heading
                  m3e-toc-ignore
                  variant="title"
                  size="medium"
                  class="akari-pixel-preview__heading"
                >
                  {{ t('trioCompareTitle') }}
                </m3e-heading>
                <span class="akari-pixel-preview__mono">25 / 50 / 100 px</span>
              </div>
              <div
                class="akari-pixel-preview__trio-wrap"
                :class="{ 'akari-pixel-preview__trio-wrap--inverse': inverseStage }"
                data-akari-media="managed"
              >
                <canvas
                  ref="trioCanvas"
                  width="266"
                  height="128"
                  class="akari-pixel-preview__canvas"
                ></canvas>
              </div>
            </div>
          </m3e-card>
        </div>

        <m3e-card variant="filled" class="akari-pixel-preview__card akari-pixel-preview__surface-low">
          <div slot="content" class="akari-pixel-preview__section">
            <div class="akari-pixel-preview__card-head">
              <m3e-heading
                m3e-toc-ignore
                variant="title"
                size="medium"
                class="akari-pixel-preview__heading"
              >
                {{ t('anglesOverviewTitle') }}
              </m3e-heading>
              <span class="akari-pixel-preview__hint">{{ t('anglesOverviewHint') }}</span>
            </div>

            <div class="akari-pixel-preview__angles-grid">
              <m3e-card
                v-for="(direction, index) in DIRECTIONS"
                :key="direction"
                variant="filled"
                actionable
                class="akari-pixel-preview__angle-card"
                :class="{ 'akari-pixel-preview__angle-card--active': !motion && angle === index }"
                :disabled.attr="controlsDisabled ? '' : null"
                :aria-label="t('switchToAngle', { direction: directionLabel(index) })"
                @click="selectAngle(index)"
              >
                <div class="akari-pixel-preview__angle-body">
                  <div
                    class="akari-pixel-preview__angle-stage"
                    :class="{ 'akari-pixel-preview__angle-stage--inverse': inverseStage }"
                    data-akari-media="managed"
                  >
                    <canvas
                      :ref="(el) => setAngleCanvas(el, index)"
                      width="100"
                      height="100"
                      class="akari-pixel-preview__canvas akari-pixel-preview__angle-canvas"
                    ></canvas>
                  </div>
                  <span class="akari-pixel-preview__angle-label">{{ directionLabel(index) }}</span>
                </div>
              </m3e-card>
            </div>
          </div>
        </m3e-card>
      </template>
    </template>
  </section>
</template>

<style scoped>
.akari-pixel-preview {
  --_gap: var(--akari-ui-gap, 16px);
  --_radius: var(--akari-ui-radius, var(--md-sys-shape-corner-extra-large, 28px));
  --_elevation-1: var(--akari-ui-elevation-1, var(--md-sys-elevation-level1, 0 1px 2px rgba(0, 0, 0, 0.14)));

  --_on-surface: var(--md-sys-color-on-surface, #1d1b20);
  --_on-surface-variant: var(--md-sys-color-on-surface-variant, #49454f);
  --_surface-low: var(--md-sys-color-surface-container-low, #f7f2fa);
  --_surface: var(--md-sys-color-surface-container, #f3edf7);
  --_surface-high: var(--md-sys-color-surface-container-high, #ece6f0);
  --_surface-highest: var(--md-sys-color-surface-container-highest, #e6e0e9);
  --_inverse-surface: var(--md-sys-color-inverse-surface, #322f35);
  --_inverse-on-surface: var(--md-sys-color-inverse-on-surface, #f5eff7);
  --_primary: var(--md-sys-color-primary, #6750a4);
  --_primary-container: var(--md-sys-color-primary-container, #eaddff);
  --_on-primary-container: var(--md-sys-color-on-primary-container, #21005d);
  --_secondary-container: var(--md-sys-color-secondary-container, #e8def8);
  --_on-secondary-container: var(--md-sys-color-on-secondary-container, #1d192b);
  --_error-container: var(--md-sys-color-error-container, #f9dedc);
  --_on-error-container: var(--md-sys-color-on-error-container, #410e0b);

  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--_gap);
  min-inline-size: 0;
  max-inline-size: 100%;
  margin-block: var(--_gap) 24px;
  color: var(--_on-surface);
  container-type: inline-size;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-pixel-preview {
  --_on-surface: var(--md-sys-color-on-surface, #e6e0e9);
  --_on-surface-variant: var(--md-sys-color-on-surface-variant, #cac4d0);
  --_surface-low: var(--md-sys-color-surface-container-low, #1d1b20);
  --_surface: var(--md-sys-color-surface-container, #211f26);
  --_surface-high: var(--md-sys-color-surface-container-high, #2b2930);
  --_surface-highest: var(--md-sys-color-surface-container-highest, #36343b);
  --_inverse-surface: var(--md-sys-color-inverse-surface, #e6e0e9);
  --_inverse-on-surface: var(--md-sys-color-inverse-on-surface, #322f35);
  --_primary: var(--md-sys-color-primary, #d0bcff);
  --_primary-container: var(--md-sys-color-primary-container, #4f378b);
  --_on-primary-container: var(--md-sys-color-on-primary-container, #eaddff);
  --_secondary-container: var(--md-sys-color-secondary-container, #4a4458);
  --_on-secondary-container: var(--md-sys-color-on-secondary-container, #e8def8);
  --_error-container: var(--md-sys-color-error-container, #8c1d18);
  --_on-error-container: var(--md-sys-color-on-error-container, #f9dedc);
}

.akari-pixel-preview:focus {
  outline: none;
}

.akari-pixel-preview__card {
  min-inline-size: 0;
  max-inline-size: 100%;
  --m3e-card-shape: var(--_radius);
  --m3e-card-padding: 20px;
}

.akari-pixel-preview--stage-only .akari-pixel-preview__card {
  --m3e-card-padding: 16px;
}

.akari-pixel-preview__surface-low {
  --m3e-filled-card-container-color: var(--_surface-low);
}

.akari-pixel-preview__stage-card {
  --m3e-filled-card-container-color: var(--_surface);
}

.akari-pixel-preview__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px var(--_gap);
}

.akari-pixel-preview__toolbar-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px var(--_gap);
}

.akari-pixel-preview__size-cluster {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.akari-pixel-preview__size-slider-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-inline-size: 0;
}

.akari-pixel-preview__size-bound {
  color: var(--_on-surface-variant);
  font-family: ui-monospace, 'SFMono-Regular', 'SF Mono', Menlo, Consolas, monospace;
  font-size: var(--md-sys-typescale-label-small-font-size, 0.6875rem);
  line-height: var(--md-sys-typescale-label-small-line-height, 1rem);
  font-variant-numeric: tabular-nums;
  user-select: none;
}

.akari-pixel-preview__size-slider {
  --m3e-slider-min-width: 140px;
  --m3e-slider-label-width: 56px;
  inline-size: clamp(148px, 18cqi, 220px);
}

.akari-pixel-preview__toolbar-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-inline-start: auto;
}

.akari-pixel-preview__status-chip {
  --m3e-chip-container-shape: var(--md-sys-shape-corner-full, 9999px);
  --m3e-elevated-chip-elevation: var(--md-sys-elevation-level0, none);
  --m3e-elevated-chip-hover-elevation: var(--md-sys-elevation-level0, none);
  --m3e-elevated-chip-container-color: var(--_surface-high);
  --m3e-chip-label-text-color: var(--_on-surface-variant);
  --m3e-chip-icon-color: var(--_on-surface-variant);
}

.akari-pixel-preview__status-chip--live {
  --m3e-elevated-chip-container-color: var(--_primary-container);
  --m3e-chip-label-text-color: var(--_on-primary-container);
  --m3e-chip-icon-color: var(--_on-primary-container);
}

.akari-pixel-preview__status-chip--booting {
  --m3e-elevated-chip-container-color: var(--_secondary-container);
  --m3e-chip-label-text-color: var(--_on-secondary-container);
  --m3e-chip-icon-color: var(--_on-secondary-container);
}

.akari-pixel-preview__status-chip--error {
  --m3e-elevated-chip-container-color: var(--_error-container);
  --m3e-chip-label-text-color: var(--_on-error-container);
  --m3e-chip-icon-color: var(--_on-error-container);
}

.akari-pixel-preview__status-spinner {
  --m3e-loading-indicator-container-size: 18px;
}

.akari-pixel-preview__compact-field {
  --md-sys-density-scale: -2;
  --m3e-form-field-font-size: var(--md-sys-typescale-body-medium-font-size, 0.875rem);
  --m3e-form-field-line-height: var(--md-sys-typescale-body-medium-line-height, 1.25rem);
  --m3e-outlined-form-field-container-shape: var(--md-sys-shape-corner-medium, 12px);
}

.akari-pixel-preview__size-field {
  --m3e-form-field-width: 112px;
}

.akari-pixel-preview__select-field {
  --m3e-form-field-width: clamp(180px, 24cqi, 240px);
}

.akari-pixel-preview__seed-field {
  --m3e-form-field-width: 148px;
}

.akari-pixel-preview__stage-layout,
.akari-pixel-preview__section {
  display: grid;
  gap: var(--_gap);
  inline-size: 100%;
}

.akari-pixel-preview__stage-head,
.akari-pixel-preview__card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px var(--_gap);
  inline-size: 100%;
}

.akari-pixel-preview__stage-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
}

.akari-pixel-preview__heading {
  margin: 0;
}

.akari-pixel-preview__stage-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px var(--_gap);
}

.akari-pixel-preview__switch-label,
.akari-pixel-preview__check-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--_on-surface-variant);
  font-size: var(--md-sys-typescale-label-large-font-size, 0.875rem);
  font-weight: var(--md-sys-typescale-label-large-font-weight, 500);
  line-height: var(--md-sys-typescale-label-large-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-label-large-tracking, 0.00625rem);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
}

.akari-pixel-preview__stage {
  --_checker-cell: color-mix(in srgb, var(--_on-surface) 5%, transparent);
  position: relative;
  display: grid;
  place-items: center;
  min-inline-size: 0;
  max-inline-size: 100%;
  min-block-size: clamp(280px, 42cqi, 420px);
  padding: 12px;
  overflow: auto;
  border-radius: var(--md-sys-shape-corner-large-increased, 20px);
  background-color: var(--_surface-highest);
  background-image:
    linear-gradient(45deg, var(--_checker-cell) 25%, transparent 25%),
    linear-gradient(-45deg, var(--_checker-cell) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, var(--_checker-cell) 75%),
    linear-gradient(-45deg, transparent 75%, var(--_checker-cell) 75%);
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0;
  transition: background-color var(--md-sys-motion-duration-short-4, 200ms)
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1));
}

.akari-pixel-preview--stage-only .akari-pixel-preview__stage {
  min-block-size: clamp(220px, 32cqi, 320px);
}

.akari-pixel-preview__stage--inverse {
  --_checker-cell: color-mix(in srgb, var(--_inverse-on-surface) 7%, transparent);
  background-color: var(--_inverse-surface);
}

.akari-pixel-preview__canvas {
  display: block;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}

.akari-pixel-preview__overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 20px;
  border-radius: inherit;
  background: color-mix(
    in srgb,
    color-mix(in srgb, var(--_primary) 10%, var(--_surface)) 82%,
    transparent
  );
  backdrop-filter: blur(8px);
  text-align: center;
}

.akari-pixel-preview__loader {
  --m3e-loading-indicator-container-size: 48px;
}

.akari-pixel-preview__overlay-text {
  padding: 6px 14px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: var(--_surface-low);
  color: var(--_on-surface);
  box-shadow: var(--_elevation-1);
  font-size: var(--md-sys-typescale-label-large-font-size, 0.875rem);
  font-weight: var(--md-sys-typescale-label-large-font-weight, 500);
  line-height: var(--md-sys-typescale-label-large-line-height, 1.25rem);
}

.akari-pixel-preview__error-layer {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 20px;
  border-radius: inherit;
  background: color-mix(
    in srgb,
    color-mix(in srgb, var(--_primary) 8%, var(--_surface)) 86%,
    transparent
  );
  backdrop-filter: blur(8px);
}

.akari-pixel-preview__stage--inverse .akari-pixel-preview__overlay,
.akari-pixel-preview__stage--inverse .akari-pixel-preview__error-layer {
  background: color-mix(in srgb, var(--_inverse-surface) 78%, transparent);
}

.akari-pixel-preview__error-callout {
  max-inline-size: min(460px, 100%);
}

.akari-pixel-preview__error-body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.akari-pixel-preview__playback {
  display: grid;
  gap: 8px;
  inline-size: 100%;
}

.akari-pixel-preview__scrubber-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
}

.akari-pixel-preview__slider {
  --m3e-slider-min-width: 120px;
  --m3e-slider-label-width: 56px;
  inline-size: 100%;
}

.akari-pixel-preview__clock,
.akari-pixel-preview__mono {
  color: var(--_on-surface-variant);
  font-family:
    ui-monospace, 'SFMono-Regular', 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace;
  font-size: var(--md-sys-typescale-label-medium-font-size, 0.75rem);
  line-height: var(--md-sys-typescale-label-medium-line-height, 1rem);
  letter-spacing: var(--md-sys-typescale-label-medium-tracking, 0.03125rem);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.akari-pixel-preview__meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px var(--_gap);
}

.akari-pixel-preview__note,
.akari-pixel-preview__hint {
  color: var(--_on-surface-variant);
  font-size: var(--md-sys-typescale-body-small-font-size, 0.75rem);
  line-height: var(--md-sys-typescale-body-small-line-height, 1rem);
  letter-spacing: var(--md-sys-typescale-body-small-tracking, 0.025rem);
}

.akari-pixel-preview__controls {
  display: grid;
  gap: var(--_gap);
}

.akari-pixel-preview__control-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px var(--_gap);
}

.akari-pixel-preview__control-row--secondary {
  justify-content: space-between;
}

.akari-pixel-preview__random-cluster,
.akari-pixel-preview__inline-setting,
.akari-pixel-preview__export-cluster {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.akari-pixel-preview__export-cluster {
  margin-inline-start: auto;
}

.akari-pixel-preview__field-caption {
  color: var(--_on-surface-variant);
  font-size: var(--md-sys-typescale-label-large-font-size, 0.875rem);
  font-weight: var(--md-sys-typescale-label-large-font-weight, 500);
  line-height: var(--md-sys-typescale-label-large-line-height, 1.25rem);
  white-space: nowrap;
}

.akari-pixel-preview__sequence {
  display: grid;
  gap: 10px;
}

.akari-pixel-preview__sequence-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.akari-pixel-preview__marker-chips {
  max-block-size: 168px;
  overflow-y: auto;
  padding-block: 2px;
}

.akari-pixel-preview__compare-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--_gap);
}

.akari-pixel-preview__pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.akari-pixel-preview__swatch {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-block-size: 144px;
  padding: 12px;
  border-radius: var(--md-sys-shape-corner-large, 16px);
}

.akari-pixel-preview__swatch--surface {
  background: var(--_surface-highest);
  color: var(--_on-surface-variant);
}

.akari-pixel-preview__swatch--inverse {
  background: var(--_inverse-surface);
  color: var(--_inverse-on-surface);
}

.akari-pixel-preview__swatch-tag {
  font-size: var(--md-sys-typescale-label-small-font-size, 0.6875rem);
  font-weight: var(--md-sys-typescale-label-small-font-weight, 500);
  line-height: var(--md-sys-typescale-label-small-line-height, 1rem);
  letter-spacing: var(--md-sys-typescale-label-small-tracking, 0.03125rem);
}

.akari-pixel-preview__trio-wrap {
  display: grid;
  place-items: center;
  min-block-size: 144px;
  padding: 12px;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background: var(--_surface-highest);
  overflow-x: auto;
  transition: background-color var(--md-sys-motion-duration-short-4, 200ms)
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1));
}

.akari-pixel-preview__trio-wrap--inverse {
  background: var(--_inverse-surface);
}

.akari-pixel-preview__angles-grid {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 12px;
}

.akari-pixel-preview__angle-card {
  --m3e-card-shape: var(--md-sys-shape-corner-large, 16px);
  --m3e-filled-card-container-color: var(--_surface);
}

.akari-pixel-preview__angle-card--active {
  --m3e-filled-card-container-color: var(--_secondary-container);
}

.akari-pixel-preview__angle-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 10px;
}

.akari-pixel-preview__angle-stage {
  display: grid;
  place-items: center;
  inline-size: 100%;
  aspect-ratio: 1;
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  background: var(--_surface-highest);
  transition: background-color var(--md-sys-motion-duration-short-4, 200ms)
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1));
}

.akari-pixel-preview__angle-stage--inverse {
  background: var(--_inverse-surface);
}

.akari-pixel-preview__angle-canvas {
  inline-size: 84px;
  block-size: 84px;
}

.akari-pixel-preview__angle-label {
  color: var(--_on-surface);
  font-size: var(--md-sys-typescale-label-medium-font-size, 0.75rem);
  font-weight: var(--md-sys-typescale-label-medium-font-weight, 500);
  line-height: var(--md-sys-typescale-label-medium-line-height, 1rem);
  letter-spacing: var(--md-sys-typescale-label-medium-tracking, 0.03125rem);
}

.akari-pixel-preview__angle-card--active .akari-pixel-preview__angle-label {
  color: var(--_on-secondary-container);
}

@container (max-width: 860px) {
  .akari-pixel-preview__angles-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@container (max-width: 720px) {
  .akari-pixel-preview__size-slider-wrap {
    flex: 1 1 200px;
  }

  .akari-pixel-preview__size-slider {
    flex: 1 1 auto;
    inline-size: auto;
  }

  .akari-pixel-preview__compare-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .akari-pixel-preview__scrubber-row {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .akari-pixel-preview__clock {
    grid-column: 1 / -1;
    justify-self: end;
  }

  .akari-pixel-preview__select-field {
    --m3e-form-field-width: 100%;
    flex: 1 1 180px;
  }

  .akari-pixel-preview__toolbar-status,
  .akari-pixel-preview__export-cluster {
    margin-inline-start: 0;
  }
}

@container (max-width: 440px) {
  .akari-pixel-preview__angles-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-pixel-preview__stage,
  .akari-pixel-preview__trio-wrap,
  .akari-pixel-preview__angle-stage {
    transition: none;
  }
}
</style>
