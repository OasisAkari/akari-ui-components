import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  toValue,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue'
import { AKARI_PIXEL_PREVIEW_CONFIG_KEY } from '../core'

export interface PixelPreviewConfig {
  runtimeUrl: string
  workerUrl: string
  pyodideUrl?: string
}

export interface PixelCatalog {
  step_ms: number
  clips: string[]
  faces: string[]
}

export interface PixelEventCue {
  time_ms: number
  kind: string
}

export interface PixelSample {
  rect: [number, number, number, number]
  offset: [number, number]
  ground: number
  travel_x?: number
  sprite?: [CanvasImageSource, number, number, number, number]
}

export type PixelMarker = [number, string, string]

export interface PixelFrame {
  size: number
  time_ms: number
  duration_ms: number
  width: number
  height: number
  events: PixelEventCue[]
  markers?: PixelMarker[]
  samples: Record<number, PixelSample>
  _bitmap?: ImageBitmap | null
}

export interface PixelChoice {
  name: string
  face: string
  seed: number
}

export interface PixelWorkerClient {
  catalog: PixelCatalog
  getFrame(
    targetSize: number,
    choice: PixelChoice,
    moment: number,
    signal?: AbortSignal,
  ): Promise<PixelFrame>
  getAngles(targetSize: number): Promise<ImageBitmap>
  exportFile(
    path: string,
    targetSize: number,
    choice: PixelChoice,
    direction?: string,
  ): Promise<Blob>
  terminate(): void
}

function normalizeConfig(
  input: PixelPreviewConfig | null | undefined,
): PixelPreviewConfig | null {
  if (!input || typeof input !== 'object') return null
  const runtimeUrl = typeof input.runtimeUrl === 'string' ? input.runtimeUrl.trim() : ''
  const workerUrl = typeof input.workerUrl === 'string' ? input.workerUrl.trim() : ''
  if (!runtimeUrl || !workerUrl) return null
  const pyodideUrl =
    typeof input.pyodideUrl === 'string' && input.pyodideUrl.trim()
      ? input.pyodideUrl.trim()
      : undefined
  return pyodideUrl ? { runtimeUrl, workerUrl, pyodideUrl } : { runtimeUrl, workerUrl }
}

export function providePixelPreviewConfig(
  config: PixelPreviewConfig | MaybeRefOrGetter<PixelPreviewConfig>,
): ComputedRef<PixelPreviewConfig | null> {
  const resolved = computed<PixelPreviewConfig | null>(() => normalizeConfig(toValue(config)))
  provide(AKARI_PIXEL_PREVIEW_CONFIG_KEY, resolved)
  return resolved
}

export function usePixelPreviewConfig(): ComputedRef<PixelPreviewConfig | null> {
  const raw = getCurrentInstance() ? inject(AKARI_PIXEL_PREVIEW_CONFIG_KEY, null) : null
  return computed<PixelPreviewConfig | null>(() => {
    if (!raw) return null
    if (typeof raw === 'object' && raw !== null && 'value' in raw) {
      return normalizeConfig((raw as { value: PixelPreviewConfig | null }).value)
    }
    return normalizeConfig(raw as PixelPreviewConfig)
  })
}

export function resolvePixelPreviewConfig(
  props: Partial<PixelPreviewConfig>,
  injected: PixelPreviewConfig | null | undefined,
): PixelPreviewConfig | null {
  const runtimeUrl = props.runtimeUrl?.trim() || injected?.runtimeUrl?.trim() || ''
  const workerUrl = props.workerUrl?.trim() || injected?.workerUrl?.trim() || ''
  if (!runtimeUrl || !workerUrl) return null
  const pyodideUrl = props.pyodideUrl?.trim() || injected?.pyodideUrl?.trim() || undefined
  return pyodideUrl ? { runtimeUrl, workerUrl, pyodideUrl } : { runtimeUrl, workerUrl }
}

export const DIRECTIONS = [
  'front',
  'front_right',
  'right',
  'back_right',
  'back',
  'back_left',
  'left',
  'front_left',
] as const

export const DIRECTION_LABELS = [
  'Front',
  'Front-right',
  'Right',
  'Back-right',
  'Back',
  'Back-left',
  'Left',
  'Front-left',
] as const

export const FACES: Record<string, string> = {
  smile: 'Smile',
  happy: 'Happy',
  laugh: 'Laugh',
  surprise: 'Surprise',
  shy: 'Shy',
  puzzled: 'Puzzled',
  sad: 'Sad',
  angry: 'Angry',
  sleepy: 'Sleepy',
  wink: 'Wink',
  question: 'Question',
  cry: 'Cry',
  love: 'Love',
  sparkle: 'Sparkle',
  dizzy: 'Dizzy',
  think: 'Think',
  eureka: 'Eureka',
  glitch: 'Glitch',
  revive: 'Revive',
  proud: 'Proud',
  flustered: 'Flustered',
  bloom: 'Bloom',
  panic: 'Panic',
  hum: 'Hum',
  sneeze: 'Sneeze',
  soul_out: 'Soul out',
  yawn: 'Yawn',
  hmph: 'Hmph',
  whistle: 'Whistle',
  giggle: 'Giggle',
  touched: 'Touched',
  wave: 'Wave',
  clap: 'Clap',
  determined: 'Determined',
  eager: 'Eager',
  munch: 'Munch',
  brainstorm: 'Brainstorm',
  preen: 'Preen',
  stare: 'Stare',
  melt: 'Melt',
  twirl: 'Twirl',
  curtsy: 'Curtsy',
  knock_glass: 'Knock glass',
  heart_toss: 'Heart toss',
  paper_doll: 'Paper doll',
  puff_cheeks: 'Puff cheeks',
  loading_doll: 'Loading',
}

export const CAPTIONS: Record<string, string> = {
  water: 'Watering flowers',
  mirror_in: 'Mirror in',
  mirror_out: 'Mirror out',
  swing: 'Swing',
  summon: 'Summon',
  sip_tea: 'Sip tea',
  cheer: 'Cheer',
  reminisce: 'Reminisce',
  book_portal_in: 'Book portal in',
  petal_drop_in: 'Petal drop in',
  clockwork_in: 'Clockwork in',
  parasol_rain: 'Parasol rain',
  bag_rummage: 'Bag rummage',
  butterfly_play: 'Butterfly play',
  windup_reboot: 'Windup reboot',
  paper_plane: 'Paper plane',
  book_avalanche: 'Book avalanche',
  mirror_prank: 'Mirror prank',
  fishing_portal: 'Fishing portal',
  snack_summon: 'Snack summon',
  magnifier_hunt: 'Magnifier hunt',
  music_box: 'Music box',
  starlight_lantern: 'Starlight lantern',
  flower_crown: 'Flower crown',
  dandelion_wish: 'Dandelion wish',
  ghost_sheet: 'Ghost sheet',
  bubble_float_in: 'Bubble float in',
  book_portal_out: 'Book portal out',
  puddle_melt_out: 'Puddle melt out',
  read: 'Read',
  peek: 'Peek',
  angry: 'Angry',
  sleepy: 'Sleepy',
  question: 'Question',
  cry: 'Cry',
  love: 'Love',
  sparkle: 'Sparkle',
  dizzy: 'Dizzy',
  think: 'Think',
  eureka: 'Eureka',
  glitch: 'Glitch',
  revive: 'Revive',
  proud: 'Proud',
  flustered: 'Flustered',
  bloom: 'Bloom',
  panic: 'Panic',
  hum: 'Hum',
  sneeze: 'Sneeze',
  soul_out: 'Soul out',
  yawn: 'Yawn',
  hmph: 'Hmph',
  whistle: 'Whistle',
  giggle: 'Giggle',
  touched: 'Touched',
  wave: 'Wave',
  clap: 'Clap',
  determined: 'Determined',
  eager: 'Eager',
  munch: 'Munch',
  brainstorm: 'Brainstorm',
  preen: 'Preen',
  stare: 'Stare',
  melt: 'Melt',
  twirl: 'Twirl',
  curtsy: 'Curtsy',
  knock_glass: 'Knock glass',
  heart_toss: 'Heart toss',
  paper_doll: 'Paper doll',
  puff_cheeks: 'Puff cheeks',
  loading_doll: 'Loading',
  walk_jump: 'Walk & jump',
  breathe_blink: 'Breathe & blink',
  turn: '8-way turn',
  reverse: 'Start & reverse',
  jump: 'Jump',
  double_jump: 'Double jump',
  redirect: 'Air redirect',
  expressions: 'All expressions',
  interrupt: 'Interrupt',
  walk_right: 'Walk right',
  walk_left: 'Walk left',
  back: 'Turn back',
  idle: 'Idle',
  blink: 'Blink',
  smile: 'Smile',
  random: 'Random',
}

export const EVENT_LABELS: Record<string, string> = {
  contact: 'Foot contact',
  takeoff: 'Takeoff',
  apex: 'Apex',
  land: 'Land',
  recovered: 'Recovered',
}

export const ONE_SHOT_CLIPS = new Set([
  'mirror_in',
  'mirror_out',
  'book_portal_in',
  'petal_drop_in',
  'clockwork_in',
  'parasol_rain',
  'bubble_float_in',
  'book_portal_out',
  'puddle_melt_out',
])

export const TRIO_SIZES = [25, 50, 100] as const
export const PRESET_SIZES = [25, 32, 50, 100] as const

export function groundRow(size: number): number {
  return Math.round(size <= 50 ? size - 1 : 49 + (size - 50) * 0.98)
}

export function standingHeight(size: number): number {
  return groundRow(size) + 1 - Math.round((size - 25) / 25)
}

export function summarizeError(
  error: unknown,
  fallback = 'Unable to load preview. Check your network connection or mirror configuration.',
): string {
  const raw = error instanceof Error && error.message ? error.message.trim() : ''
  if (!raw) return fallback
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const summary = lines[lines.length - 1] || raw
  return summary.length > 160 ? `${summary.slice(0, 157)}…` : summary
}

export function releaseClipBitmap(clip: PixelFrame | null | undefined): void {
  if (clip && clip._bitmap) {
    clip._bitmap.close()
    clip._bitmap = null
  }
}

async function bitmapFromRgba(
  rgba: Uint8Array,
  width: number,
  height: number,
): Promise<ImageBitmap> {
  const clamped = new Uint8ClampedArray(rgba.byteLength)
  clamped.set(rgba)
  return createImageBitmap(new ImageData(clamped, width, height))
}

interface WorkerPendingEntry {
  resolve: (value: unknown) => void
  reject: (reason?: unknown) => void
}

export async function createPyodideWorkerClient(
  workerUrl: string,
  runtimeUrl: string,
  pyodideUrl: string,
  onStatus: (stage: string, text: string) => void,
): Promise<PixelWorkerClient> {
  const worker = new Worker(workerUrl, { type: 'module' })
  const pending = new Map<number, WorkerPendingEntry>()
  let nextId = 1
  let terminated = false

  function failAll(error: Error): void {
    for (const entry of pending.values()) entry.reject(error)
    pending.clear()
  }

  worker.onmessage = (event: MessageEvent) => {
    const message = event.data as {
      type?: string
      stage?: string
      text?: string
      id?: number
      ok?: boolean
      result?: unknown
      error?: string
    }
    if (message.type === 'status') {
      onStatus(message.stage || '', message.text || '')
      return
    }
    if (message.type === 'response' && typeof message.id === 'number') {
      const entry = pending.get(message.id)
      if (!entry) return
      pending.delete(message.id)
      if (message.ok) entry.resolve(message.result)
      else entry.reject(new Error(message.error || 'Browser render failed.'))
    }
  }

  worker.onerror = (event: ErrorEvent) => {
    failAll(new Error(event.message || 'Pyodide Worker failed to start.'))
  }

  function call<T>(
    action: string,
    payload: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<T> {
    if (terminated) {
      return Promise.reject(new Error('Pyodide Worker has been terminated.'))
    }
    if (signal?.aborted) {
      return Promise.reject(signal.reason || new DOMException('Aborted', 'AbortError'))
    }
    const id = nextId++
    return new Promise<T>((resolve, reject) => {
      let onAbort: (() => void) | null = null
      if (signal) {
        onAbort = () => {
          if (pending.delete(id)) {
            reject(signal.reason || new DOMException('Aborted', 'AbortError'))
          }
        }
        signal.addEventListener('abort', onAbort, { once: true })
      }
      pending.set(id, {
        resolve: (value) => {
          if (signal && onAbort) signal.removeEventListener('abort', onAbort)
          resolve(value as T)
        },
        reject: (error) => {
          if (signal && onAbort) signal.removeEventListener('abort', onAbort)
          reject(error)
        },
      })
      worker.postMessage({ id, action, payload })
    })
  }

  let catalog: PixelCatalog
  try {
    catalog = await call<PixelCatalog>('init', { pyodideUrl, runtimeUrl })
  } catch (error) {
    terminated = true
    worker.terminate()
    failAll(error instanceof Error ? error : new Error(String(error)))
    throw error
  }

  return {
    catalog,
    async getFrame(targetSize, choice, moment, signal) {
      const { meta, rgba } = await call<{ meta: PixelFrame; rgba: Uint8Array }>(
        'frame',
        {
          size: targetSize,
          clip: choice.name,
          face: choice.face,
          seed: choice.seed,
          time_ms: moment,
        },
        signal,
      )
      const bitmap = await bitmapFromRgba(rgba, meta.width, meta.height)
      if (signal?.aborted) {
        bitmap.close()
        throw signal.reason || new DOMException('Aborted', 'AbortError')
      }
      for (const sample of Object.values(meta.samples)) {
        sample.sprite = [bitmap, ...sample.rect]
      }
      meta._bitmap = bitmap
      return meta
    },
    async getAngles(targetSize) {
      const { width, height, rgba } = await call<{
        width: number
        height: number
        rgba: Uint8Array
      }>('angles', { size: targetSize })
      return bitmapFromRgba(rgba, width, height)
    },
    async exportFile(path, targetSize, choice, direction = '') {
      const { mime, bytes } = await call<{ mime: string; bytes: Uint8Array }>('export', {
        path,
        size: targetSize,
        clip: choice.name,
        face: choice.face,
        seed: choice.seed,
        direction,
      })
      const copy = new Uint8Array(bytes.byteLength)
      copy.set(bytes)
      return new Blob([copy.buffer], { type: mime })
    },
    terminate() {
      if (terminated) return
      terminated = true
      worker.terminate()
      failAll(new Error('Pyodide Worker has been terminated.'))
    },
  }
}
