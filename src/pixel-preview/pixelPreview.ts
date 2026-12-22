import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  toValue,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue'

export interface PixelPreviewConfig {
  runtimeUrl: string
  workerUrl: string
  pyodideUrl?: string
  captions?: Record<string, string>
  faces?: Record<string, string>
  eventLabels?: Record<string, string>
  oneShotClips?: readonly string[]
}

export const AKARI_PIXEL_PREVIEW_CONFIG_KEY: InjectionKey<ComputedRef<PixelPreviewConfig | null>> =
  Symbol.for('akari:pixel-preview-config')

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

function mergeRecord(
  base?: Record<string, string>,
  override?: Record<string, string>,
): Record<string, string> | undefined {
  if (!base && !override) return undefined
  return { ...(base ?? {}), ...(override ?? {}) }
}

function normalizeConfig(
  input: PixelPreviewConfig | null | undefined,
): PixelPreviewConfig | null {
  if (!input || typeof input !== 'object') return null
  const runtimeUrl = typeof input.runtimeUrl === 'string' ? input.runtimeUrl.trim() : ''
  const workerUrl = typeof input.workerUrl === 'string' ? input.workerUrl.trim() : ''
  if (!runtimeUrl || !workerUrl) return null
  const config: PixelPreviewConfig = { runtimeUrl, workerUrl }
  if (typeof input.pyodideUrl === 'string' && input.pyodideUrl.trim()) {
    config.pyodideUrl = input.pyodideUrl.trim()
  }
  if (input.captions) config.captions = { ...input.captions }
  if (input.faces) config.faces = { ...input.faces }
  if (input.eventLabels) config.eventLabels = { ...input.eventLabels }
  if (input.oneShotClips) config.oneShotClips = [...input.oneShotClips]
  return config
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
    return normalizeConfig(raw.value)
  })
}

export function resolvePixelPreviewConfig(
  props: Partial<PixelPreviewConfig>,
  injected: PixelPreviewConfig | null | undefined,
): PixelPreviewConfig | null {
  const runtimeUrl = props.runtimeUrl?.trim() || injected?.runtimeUrl?.trim() || ''
  const workerUrl = props.workerUrl?.trim() || injected?.workerUrl?.trim() || ''
  if (!runtimeUrl || !workerUrl) return null
  const config: PixelPreviewConfig = { runtimeUrl, workerUrl }
  const pyodideUrl = props.pyodideUrl?.trim() || injected?.pyodideUrl?.trim() || undefined
  if (pyodideUrl) config.pyodideUrl = pyodideUrl
  const captions = mergeRecord(injected?.captions, props.captions)
  if (captions) config.captions = captions
  const faces = mergeRecord(injected?.faces, props.faces)
  if (faces) config.faces = faces
  const eventLabels = mergeRecord(injected?.eventLabels, props.eventLabels)
  if (eventLabels) config.eventLabels = eventLabels
  if (props.oneShotClips !== undefined) config.oneShotClips = [...props.oneShotClips]
  else if (injected?.oneShotClips !== undefined) config.oneShotClips = [...injected.oneShotClips]
  return config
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

export const DIRECTION_LABELS_ZH = [
  '正面',
  '右前',
  '右侧',
  '右后',
  '背面',
  '左后',
  '左侧',
  '左前',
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

export const FACES_ZH: Record<string, string> = {
  smile: '微笑',
  happy: '开心',
  laugh: '大笑',
  surprise: '惊讶',
  shy: '害羞',
  puzzled: '疑惑',
  sad: '委屈',
  angry: '生气',
  sleepy: '困倦',
  wink: '单眼眨眼',
  question: '疑问',
  cry: '哭哭',
  love: '心动',
  sparkle: '星星眼',
  dizzy: '晕乎乎',
  think: '知识检索',
  eureka: '魔书灵感',
  glitch: '人偶故障',
  revive: '修复重启',
  proud: '猫嘴小得意',
  flustered: '羞窘冒烟',
  bloom: '花瓣绽放',
  panic: '笨拙慌张',
  hum: '哼歌律动',
  sneeze: '打喷嚏',
  soul_out: '灵魂出窍',
  yawn: '大懒腰哈欠',
  hmph: '傲娇哼一声',
  whistle: '吹口哨目移',
  giggle: '掩嘴偷笑',
  touched: '泪光感动',
  wave: '挥手打招呼',
  clap: '元气鼓掌',
  determined: '燃起干劲',
  eager: '兴奋搓手手',
  munch: '偷吃小点心',
  brainstorm: '头脑风暴演算',
  preen: '整理蝴蝶结',
  stare: '贴屏盯——',
  melt: '融化成水',
  twirl: '原地转圈圈',
  curtsy: '提裙行礼',
  knock_glass: '哈气敲屏幕',
  heart_toss: '魔法飞吻',
  paper_doll: '变薄纸片人',
  puff_cheeks: '鼓腮小河豚',
  loading_doll: '发条加载中',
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

export const CAPTIONS_ZH: Record<string, string> = {
  water: '给花浇水',
  mirror_in: '进入魔镜',
  mirror_out: '跃出魔镜',
  swing: '紫藤秋千',
  summon: '魔书传送',
  sip_tea: '茶馆品茶',
  cheer: '花瓣应援',
  reminisce: '记忆沙漏',
  book_portal_in: '魔书传送降临',
  petal_drop_in: '花瓣化形登场',
  clockwork_in: '发条齿轮显现',
  parasol_rain: '洋伞花雨荡入',
  bag_rummage: '翻找菱形小包',
  butterfly_play: '鼻尖停蝴蝶',
  windup_reboot: '发条上弦重启',
  paper_plane: '魔书折纸飞机',
  book_avalanche: '魔书叠叠乐',
  mirror_prank: '魔镜恶作剧',
  fishing_portal: '虚空垂钓',
  snack_summon: '召唤布丁塔',
  magnifier_hunt: '侦探放大镜',
  music_box: '八音盒人偶',
  starlight_lantern: '星愿折纸灯',
  flower_crown: '花环停彩蝶',
  dandelion_wish: '蒲公英许愿',
  ghost_sheet: '白布小幽灵',
  bubble_float_in: '泡泡飘落入场',
  book_portal_out: '跃入魔书退场',
  puddle_melt_out: '水珠消散退场',
  read: '翻书',
  peek: '墙后探头',
  angry: '生气',
  sleepy: '困倦',
  question: '疑问',
  cry: '哭哭',
  love: '心动',
  sparkle: '星星眼',
  dizzy: '晕乎乎',
  think: '知识检索',
  eureka: '魔书灵感',
  glitch: '人偶故障',
  revive: '修复重启',
  proud: '猫嘴小得意',
  flustered: '羞窘冒烟',
  bloom: '花瓣绽放',
  panic: '笨拙慌张',
  hum: '哼歌律动',
  sneeze: '打喷嚏',
  soul_out: '灵魂出窍',
  yawn: '大懒腰哈欠',
  hmph: '傲娇哼一声',
  whistle: '吹口哨目移',
  giggle: '掩嘴偷笑',
  touched: '泪光感动',
  wave: '挥手打招呼',
  clap: '元气鼓掌',
  determined: '燃起干劲',
  eager: '兴奋搓手手',
  munch: '偷吃小点心',
  brainstorm: '头脑风暴演算',
  preen: '整理蝴蝶结',
  stare: '贴屏盯——',
  melt: '融化成水',
  twirl: '原地转圈圈',
  curtsy: '提裙行礼',
  knock_glass: '哈气敲屏幕',
  heart_toss: '魔法飞吻',
  paper_doll: '变薄纸片人',
  puff_cheeks: '鼓腮小河豚',
  loading_doll: '发条加载中',
  walk_jump: '右走接跳',
  breathe_blink: '呼吸与眨眼',
  turn: '八向转身',
  reverse: '起步与反向',
  jump: '正面蹦跳',
  double_jump: '连续蹦跳',
  redirect: '空中改向',
  expressions: '全部表情',
  interrupt: '表情中断',
  walk_right: '向右走',
  walk_left: '向左走',
  back: '转背与回正',
  idle: '呼吸',
  blink: '眨眼',
  smile: '微笑',
  random: '随机动作',
}

export const EVENT_LABELS: Record<string, string> = {
  contact: 'Foot contact',
  takeoff: 'Takeoff',
  apex: 'Apex',
  land: 'Land',
  recovered: 'Recovered',
}

export const EVENT_LABELS_ZH: Record<string, string> = {
  contact: '脚落地',
  takeoff: '起跳',
  apex: '最高点',
  land: '双脚着地',
  recovered: '站稳',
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

export function resolvePixelCaptions(
  locale: string,
  configOverride?: Record<string, string>,
  propOverride?: Record<string, string>,
): Record<string, string> {
  const base = locale === 'zh' ? CAPTIONS_ZH : CAPTIONS
  return { ...base, ...(configOverride ?? {}), ...(propOverride ?? {}) }
}

export function resolvePixelFaces(
  locale: string,
  configOverride?: Record<string, string>,
  propOverride?: Record<string, string>,
): Record<string, string> {
  const base = locale === 'zh' ? FACES_ZH : FACES
  return { ...base, ...(configOverride ?? {}), ...(propOverride ?? {}) }
}

export function resolvePixelEventLabels(
  locale: string,
  configOverride?: Record<string, string>,
  propOverride?: Record<string, string>,
): Record<string, string> {
  const base = locale === 'zh' ? EVENT_LABELS_ZH : EVENT_LABELS
  return { ...base, ...(configOverride ?? {}), ...(propOverride ?? {}) }
}

export function resolvePixelOneShotClips(
  configOverride?: readonly string[],
  propOverride?: readonly string[],
): Set<string> {
  if (propOverride !== undefined) return new Set(propOverride)
  if (configOverride !== undefined) return new Set(configOverride)
  return new Set(ONE_SHOT_CLIPS)
}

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
