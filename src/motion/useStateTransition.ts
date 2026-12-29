import { getCurrentScope, nextTick, onScopeDispose } from 'vue'
import { resolveMotionCurve, type MotionCurve, type ResolvedMotionCurve } from './curves'
import {
  DEFAULT_LIGHT_SETTLE_FADE_MS,
  DEFAULT_LIGHT_SETTLE_HOLD_MS,
  VT_CAPTURING_ATTRIBUTE,
  beginLightFlight,
  clearLightSettle,
  scheduleLightSettle,
  type LightSettleOptions,
} from './lightSettle'
import { prefersReducedMotion } from './reveal'
import {
  useSharedAnchorRegistry,
  type SharedAnchorKind,
  type SharedAnchorRegistry,
} from './useSharedAnchor'

export type StateTransitionDriver = 'auto' | 'flip' | 'view-transition'

export interface StateTransitionTarget {
  element: HTMLElement
  slot: string
  kind?: SharedAnchorKind
}

export interface RunStateTransitionOptions {
  mutate: () => void | Promise<void>
  driver?: StateTransitionDriver
  curve?: MotionCurve
  effectsCurve?: MotionCurve
  sharedId?: string
  sharedIds?: readonly string[]
  includeSlots?: readonly string[]
  targets?: () => StateTransitionTarget[]
  focusTarget?: () => HTMLElement | null
  scope?: HTMLElement | null
  registry?: SharedAnchorRegistry
  host?: Element | null
  lightSettle?: boolean | LightSettleOptions
}

export interface StateTransitionResult {
  driverUsed: 'flip' | 'view-transition' | 'none'
  interrupted: boolean
}

export interface StateTransitionDefaults {
  driver?: StateTransitionDriver
  curve?: MotionCurve
  effectsCurve?: MotionCurve
  includeSlots?: readonly string[]
  registry?: SharedAnchorRegistry
  host?: Element | null
  lightSettle?: boolean | LightSettleOptions
}

interface ViewTransitionLike {
  ready?: Promise<unknown>
  updateCallbackDone?: Promise<unknown>
  finished?: Promise<unknown>
  skipTransition?: () => void
}

type StartViewTransitionFn = (callback: () => void | Promise<void>) => ViewTransitionLike

interface VisualMetrics {
  borderRadius: string
  borderRadiusPx: number
  cornersPx: readonly [number, number, number, number]
  backgroundColor: string
  borderColor: string
  fontSizePx: number
}

interface CarrierPair {
  fromRect: DOMRect
  toRect: DOMRect
}

interface SlotMetaEntry {
  groupId: string
  slot: string
  kind: SharedAnchorKind
  fromMetrics?: VisualMetrics
  toMetrics?: VisualMetrics
  fromRect?: DOMRect
  toRect?: DOMRect
}

function resolveVtZIndex(slot: string, kind: SharedAnchorKind): number {
  if (kind === 'box') {
    return slot.trim().toLowerCase() === 'surface' ? 10 : 20
  }
  if (kind === 'media') return 25
  if (kind === 'content') return 40
  return 50
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, max === min ? min : value))
}

function formatFourCornersPx(corners: readonly [number, number, number, number]): string {
  return `${corners[0]}px ${corners[1]}px ${corners[2]}px ${corners[3]}px`
}

function formatBorderRadiusFromCorners(corners: readonly [number, number, number, number]): string {
  const [tl, tr, br, bl] = corners
  if (tl === tr && tr === br && br === bl) return `${tl}px`
  return `${tl}px ${tr}px ${br}px ${bl}px`
}

function isRectUsable(rect: DOMRect | undefined): rect is DOMRect {
  return Boolean(rect && rect.width > 0 && rect.height > 0)
}

function unionRects(rects: DOMRect[]): DOMRect {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const r of rects) {
    if (r.left < left) left = r.left
    if (r.top < top) top = r.top
    if (r.right > right) right = r.right
    if (r.bottom > bottom) bottom = r.bottom
  }
  const width = Math.max(0, right - left)
  const height = Math.max(0, bottom - top)
  return {
    x: left,
    y: top,
    left,
    top,
    right,
    bottom,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect
}

function resolveCarrierPair(
  entries: Iterable<{ kind: SharedAnchorKind; fromRect?: DOMRect; toRect?: DOMRect }>,
): CarrierPair | null {
  const paired: Array<{ kind: SharedAnchorKind; fromRect: DOMRect; toRect: DOMRect }> = []
  for (const entry of entries) {
    if (isRectUsable(entry.fromRect) && isRectUsable(entry.toRect)) {
      paired.push({
        kind: entry.kind,
        fromRect: entry.fromRect,
        toRect: entry.toRect,
      })
    }
  }
  if (paired.length === 0) return null
  const preferredBox = paired.find((item) => item.kind === 'box')
  if (preferredBox) {
    return { fromRect: preferredBox.fromRect, toRect: preferredBox.toRect }
  }
  return {
    fromRect: unionRects(paired.map((p) => p.fromRect)),
    toRect: unionRects(paired.map((p) => p.toRect)),
  }
}

function mapRectIntoCarrier(
  rect: DOMRect,
  sourceCarrier: DOMRect,
  targetCarrier: DOMRect,
): { dx: number; dy: number; scale: number } {
  const u = clamp((rect.left - sourceCarrier.left) / sourceCarrier.width, 0, 1)
  const v = clamp((rect.top - sourceCarrier.top) / sourceCarrier.height, 0, 1)
  const mappedX = targetCarrier.left + u * targetCarrier.width
  const mappedY = targetCarrier.top + v * targetCarrier.height
  return {
    dx: mappedX - rect.left,
    dy: mappedY - rect.top,
    scale: clamp(targetCarrier.width / sourceCarrier.width, 0.32, 2.5),
  }
}

function resolveCarrierForGroup(
  entries: Iterable<{ groupId: string; kind: SharedAnchorKind; fromRect?: DOMRect; toRect?: DOMRect }>,
  groupId: string,
): CarrierPair | null {
  const all = Array.from(entries)
  const scoped = all.filter((entry) => entry.groupId === groupId)
  return resolveCarrierPair(scoped) ?? resolveCarrierPair(all)
}

interface FlipSnapshot {
  element: HTMLElement
  groupId: string
  slot: string
  key: string
  kind: SharedAnchorKind
  rect: DOMRect
  opacity: number
  metrics: VisualMetrics
}

interface ActiveVtCleanup {
  transition: ViewTransitionLike
  restoreNames: Array<{ el: HTMLElement; prevName: string; prevClass: string; prevRole: string | null }>
  styleEl: HTMLStyleElement | null
  cleaned?: boolean
}

function resolveLightSettleOptions(
  input?: boolean | LightSettleOptions,
): Required<LightSettleOptions> | null {
  if (input === false) return null
  if (input && typeof input === 'object') {
    return {
      holdMs: input.holdMs ?? DEFAULT_LIGHT_SETTLE_HOLD_MS,
      fadeMs: input.fadeMs ?? DEFAULT_LIGHT_SETTLE_FADE_MS,
    }
  }
  return {
    holdMs: DEFAULT_LIGHT_SETTLE_HOLD_MS,
    fadeMs: DEFAULT_LIGHT_SETTLE_FADE_MS,
  }
}

function sanitizeVtName(slot: string): string {
  const clean = slot
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `akari-vt-${clean || 'anchor'}`
}

function parseOpacity(element: HTMLElement): number {
  if (typeof getComputedStyle !== 'function') return 1
  const value = Number.parseFloat(getComputedStyle(element).opacity)
  return Number.isFinite(value) ? value : 1
}

function parseCornerPx(raw: string): number {
  const value = Number.parseFloat(raw)
  return Number.isFinite(value) && value >= 0 ? value : 0
}

function readVisualMetrics(element: HTMLElement): VisualMetrics {
  if (typeof getComputedStyle !== 'function') {
    return {
      borderRadius: '0px',
      borderRadiusPx: 0,
      cornersPx: [0, 0, 0, 0],
      backgroundColor: '',
      borderColor: '',
      fontSizePx: 0,
    }
  }
  const cs = getComputedStyle(element)
  const fallbackCorner = parseCornerPx(cs.borderTopLeftRadius || cs.borderRadius || '0px')
  const cornersPx: readonly [number, number, number, number] = [
    cs.borderTopLeftRadius ? parseCornerPx(cs.borderTopLeftRadius) : fallbackCorner,
    cs.borderTopRightRadius ? parseCornerPx(cs.borderTopRightRadius) : fallbackCorner,
    cs.borderBottomRightRadius ? parseCornerPx(cs.borderBottomRightRadius) : fallbackCorner,
    cs.borderBottomLeftRadius ? parseCornerPx(cs.borderBottomLeftRadius) : fallbackCorner,
  ]
  const fontSizePx = Number.parseFloat(cs.fontSize || '0')
  return {
    borderRadius: formatBorderRadiusFromCorners(cornersPx),
    borderRadiusPx: cornersPx[0],
    cornersPx,
    backgroundColor: cs.backgroundColor || '',
    borderColor: cs.borderTopColor || cs.borderColor || '',
    fontSizePx: Number.isFinite(fontSizePx) ? fontSizePx : 0,
  }
}

function findCommonAncestorRoot(elements: readonly HTMLElement[]): HTMLElement[] | undefined {
  const connected = elements.filter((el) => el.isConnected)
  if (connected.length === 0) return undefined
  if (connected.length === 1) {
    const parent = connected[0]!.parentElement
    return [parent && parent !== document.body ? parent : connected[0]!]
  }
  let ancestor: HTMLElement | null = connected[0]!.parentElement
  while (ancestor && ancestor !== document.body) {
    if (connected.every((el) => ancestor!.contains(el))) {
      return [ancestor]
    }
    ancestor = ancestor.parentElement
  }
  return Array.from(new Set(connected.map((el) => el.parentElement ?? el)))
}

function collectPendingSettles(
  scope?: HTMLElement | null,
  roots?: readonly HTMLElement[],
  anchorElements?: readonly HTMLElement[],
): Array<Promise<unknown>> {
  if (typeof document === 'undefined') return []
  const scanRoots =
    roots && roots.length > 0 ? roots : scope ? [scope] : document.body ? [document.body] : []
  if (scanRoots.length === 0) return []
  const pending: Array<Promise<unknown>> = []
  const seen = new Set<Element>()

  const inspect = (el: Element): void => {
    if (seen.has(el)) return
    seen.add(el)
    if (el.tagName.includes('-')) {
      const updateComplete = (el as { updateComplete?: Promise<unknown> }).updateComplete
      if (updateComplete && typeof updateComplete.then === 'function') {
        pending.push(updateComplete)
      }
    } else if (el.tagName === 'IMG') {
      const img = el as HTMLImageElement
      if (!img.complete && typeof img.decode === 'function') {
        pending.push(img.decode().catch(() => {}))
      }
    }
  }

  if (anchorElements && anchorElements.length > 0) {
    const rootSet = new Set<Element>(scanRoots)
    const anchorSet = new Set<Element>(anchorElements)
    const anchorAncestors = new Set<Element>()

    for (const anchor of anchorElements) {
      if (!anchor.isConnected) continue
      let current: Element | null = anchor
      while (current && !anchorAncestors.has(current)) {
        anchorAncestors.add(current)
        if (rootSet.has(current)) break
        current = current.parentElement
      }
    }

    const walkPruned = (node: Element): void => {
      inspect(node)
      if (anchorSet.has(node)) {
        const descendants = node.querySelectorAll('*')
        for (let i = 0; i < descendants.length; i += 1) {
          const desc = descendants[i]
          if (desc) inspect(desc)
        }
        return
      }
      if (!anchorAncestors.has(node)) return
      const children = node.children
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i]
        if (!child) continue
        if (anchorAncestors.has(child) || child.tagName.includes('-')) {
          walkPruned(child)
        }
      }
    }

    for (let r = 0; r < scanRoots.length; r += 1) {
      const root = scanRoots[r]
      if (root) walkPruned(root)
    }

    return pending
  }

  for (let r = 0; r < scanRoots.length; r += 1) {
    const root = scanRoots[r]
    if (!root) continue
    inspect(root)
    const all = root.querySelectorAll('*')
    for (let i = 0; i < all.length; i += 1) {
      const el = all[i]
      if (el) inspect(el)
    }
  }

  return pending
}

async function settlePending(
  pending: Array<Promise<unknown>>,
  scope?: HTMLElement | null,
  flushLayout = true,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, 16)
  })
  try {
    await Promise.race([Promise.allSettled(pending), timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
  if (flushLayout) {
    const root = scope ?? (typeof document !== 'undefined' ? document.body : null)
    if (root) void root.offsetHeight
  }
}

function getStartViewTransition(scope?: HTMLElement | null): StartViewTransitionFn | null {
  if (scope) {
    const scoped = (scope as HTMLElement & { startViewTransition?: StartViewTransitionFn })
      .startViewTransition
    if (typeof scoped === 'function') return scoped.bind(scope)
  }
  if (typeof document === 'undefined') return null
  const docStart = (document as Document & { startViewTransition?: StartViewTransitionFn })
    .startViewTransition
  return typeof docStart === 'function' ? docStart.bind(document) : null
}

function ensureNonOvershooting(curve: ResolvedMotionCurve): ResolvedMotionCurve {
  if (!curve.overshoots) return curve
  return {
    ...curve,
    cssEasing: 'cubic-bezier(0.34, 0.8, 0.34, 1)',
    fallbackEasing: 'cubic-bezier(0.34, 0.8, 0.34, 1)',
    overshoots: false,
  }
}

/**
 * Calls `element.animate(...)` defensively: returns `null` if WAAPI is absent
 * and retries with `fallbackEasing` when a browser rejects `linear(...)`.
 */
export function safeAnimate(
  element: HTMLElement,
  keyframes: Keyframe[] | PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions,
  fallbackEasing?: string,
): Animation | null {
  if (typeof element.animate !== 'function') return null
  try {
    return element.animate(keyframes, options)
  } catch {
    if (
      fallbackEasing &&
      typeof options.easing === 'string' &&
      options.easing.includes('linear(')
    ) {
      try {
        return element.animate(keyframes, { ...options, easing: fallbackEasing })
      } catch {
        return null
      }
    }
    return null
  }
}

function resolveSharedIds(options: RunStateTransitionOptions): string[] {
  if (options.sharedIds && options.sharedIds.length > 0) {
    return Array.from(new Set(options.sharedIds.filter(Boolean)))
  }
  return options.sharedId ? [options.sharedId] : []
}

function resolveAllowedSlots(
  options: RunStateTransitionOptions,
  defaults: StateTransitionDefaults,
): Set<string> | null {
  const list = options.includeSlots ?? defaults.includeSlots
  if (!list || list.length === 0) return null
  return new Set(list)
}

function captureTargets(
  options: RunStateTransitionOptions,
  registry: SharedAnchorRegistry,
  sharedIds: readonly string[],
  allowedSlots: ReadonlySet<string> | null,
): FlipSnapshot[] {
  const seen = new Set<HTMLElement>()
  const snapshots: FlipSnapshot[] = []
  const multi = sharedIds.length > 1

  const add = (element: HTMLElement, groupId: string, slot: string, key: string, kind: SharedAnchorKind) => {
    if (seen.has(element)) return
    seen.add(element)
    snapshots.push({
      element,
      groupId,
      slot,
      key,
      kind,
      rect: element.getBoundingClientRect(),
      opacity: parseOpacity(element),
      metrics: readVisualMetrics(element),
    })
  }

  if (options.targets) {
    for (const target of options.targets()) {
      if (allowedSlots && !allowedSlots.has(target.slot)) continue
      add(target.element, '__targets__', target.slot, target.slot, target.kind ?? 'box')
    }
  }
  for (let groupIdx = 0; groupIdx < sharedIds.length; groupIdx += 1) {
    const id = sharedIds[groupIdx]!
    for (const entry of registry.getById(id)) {
      if (allowedSlots && !allowedSlots.has(entry.slot)) continue
      const key = multi ? `g${groupIdx}:${entry.slot}` : entry.slot
      add(entry.element, id, entry.slot, key, entry.kind)
    }
  }

  return snapshots
}

export function useStateTransition(defaults: StateTransitionDefaults = {}) {
  const defaultRegistry = defaults.registry ?? useSharedAnchorRegistry()
  let activeVt: ActiveVtCleanup | null = null
  const activeAnimations = new Set<Animation>()
  const settleOwner = Symbol('akari-light-settle')
  let flipRunSeq = 0

  if (getCurrentScope()) {
    onScopeDispose(() => {
      flipRunSeq += 1
      clearLightSettle(settleOwner)
    })
  }

  const cleanupVt = (
    state: ActiveVtCleanup | null,
    opts?: { settle?: boolean; settleOptions?: Required<LightSettleOptions> | null },
  ) => {
    if (!state || state.cleaned) return
    state.cleaned = true
    for (const item of state.restoreNames) {
      if (item.prevName) {
        item.el.style.viewTransitionName = item.prevName
      } else {
        item.el.style.removeProperty('view-transition-name')
      }
      if (item.prevClass) {
        item.el.style.setProperty('view-transition-class', item.prevClass)
      } else {
        item.el.style.removeProperty('view-transition-class')
      }
      if (item.prevRole !== null) {
        item.el.setAttribute('data-akari-vt-role', item.prevRole)
      } else {
        item.el.removeAttribute('data-akari-vt-role')
      }
      item.el.removeAttribute('data-akari-vt-target')
    }
    state.restoreNames.length = 0
    state.styleEl?.remove()
    state.styleEl = null
    if (opts?.settle && opts.settleOptions) {
      scheduleLightSettle(settleOwner, opts.settleOptions)
    }
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute(VT_CAPTURING_ATTRIBUTE)
    }
  }

  const cancelActiveAnimations = (): boolean => {
    if (activeAnimations.size === 0) return false
    for (const animation of activeAnimations) {
      try {
        animation.cancel()
      } catch {
        // Ignore already-finished animations.
      }
    }
    activeAnimations.clear()
    return true
  }

  const run = async (options: RunStateTransitionOptions): Promise<StateTransitionResult> => {
    flipRunSeq += 1
    const settleOptions = resolveLightSettleOptions(
      options.lightSettle !== undefined ? options.lightSettle : defaults.lightSettle,
    )
    clearLightSettle()

    const registry = options.registry ?? defaultRegistry
    const requestedDriver = options.driver ?? defaults.driver ?? 'auto'
    const curveInput = options.curve ?? defaults.curve ?? 'theme'
    const effectsInput = options.effectsCurve ?? defaults.effectsCurve ?? 'm3-effects'
    const host = options.host ?? defaults.host

    const spatial = resolveMotionCurve(curveInput, { host, respectReducedMotion: true })
    const effects = ensureNonOvershooting(
      resolveMotionCurve(effectsInput, { host, defaultChannel: 'effects', respectReducedMotion: true }),
    )

    let interrupted = false
    if (activeVt) {
      interrupted = true
      const previous = activeVt
      activeVt = null
      try {
        previous.transition.skipTransition?.()
      } catch {
        // Ignore skipTransition errors on finished transitions.
      }
      cleanupVt(previous, { settle: false })
    }

    if (spatial.durationMs <= 0 || curveInput === 'none' || prefersReducedMotion()) {
      if (cancelActiveAnimations()) interrupted = true
      await options.mutate()
      await nextTick()
      options.focusTarget?.()?.focus({ preventScroll: true })
      return { driverUsed: 'none', interrupted }
    }

    const sharedIds = resolveSharedIds(options)
    const allowedSlots = resolveAllowedSlots(options, defaults)
    const isMulti = sharedIds.length > 1
    const startVt = getStartViewTransition(options.scope)
    const shouldUseVt =
      requestedDriver === 'view-transition'
        ? startVt !== null
        : requestedDriver === 'auto' && sharedIds.length > 0 && startVt !== null

    const blendDurationMs = Math.max(effects.durationMs, Math.round(spatial.durationMs * 0.88))

    if (shouldUseVt && startVt && typeof document !== 'undefined') {
      if (cancelActiveAnimations()) interrupted = true

      document.documentElement.setAttribute('data-akari-vt-capturing', '')

      const restoreNames: ActiveVtCleanup['restoreNames'] = []
      const slotMeta = new Map<string, SlotMetaEntry>()

      const assignAllNames = (phase: 'from' | 'to') => {
        const staged: Array<{
          groupId: string
          entry: ReturnType<SharedAnchorRegistry['getById']>[number]
          name: string
        }> = []

        for (let groupIdx = 0; groupIdx < sharedIds.length; groupIdx += 1) {
          const groupId = sharedIds[groupIdx]!
          const prefix = isMulti ? `g${groupIdx}` : ''
          const entries = registry.getById(groupId)
          const localUsed = new Set<string>()
          for (const entry of entries) {
            if (allowedSlots && !allowedSlots.has(entry.slot)) continue
            const baseName = sanitizeVtName(prefix ? `${prefix}-${entry.slot}` : entry.slot)
            let name = baseName
            let suffix = 1
            while (localUsed.has(name)) {
              suffix += 1
              name = `${baseName}-${suffix}`
            }
            localUsed.add(name)
            staged.push({ groupId, entry, name })
          }
        }

        // Read all visual metrics & bounding boxes in one contiguous pass.
        const measured = staged.map(({ groupId, entry, name }) => ({
          groupId,
          entry,
          name,
          metrics: readVisualMetrics(entry.element),
          rect: entry.element.getBoundingClientRect(),
        }))

        // Write all VT attributes & styles in one contiguous pass.
        for (const { groupId, entry, name, metrics, rect } of measured) {
          const existing = slotMeta.get(name) ?? { groupId, slot: entry.slot, kind: entry.kind }
          existing.groupId = groupId
          existing.slot = entry.slot
          existing.kind = entry.kind
          if (phase === 'from') {
            existing.fromMetrics = metrics
            existing.fromRect = rect
          } else {
            existing.toMetrics = metrics
            existing.toRect = rect
          }
          slotMeta.set(name, existing)

          restoreNames.push({
            el: entry.element,
            prevName: entry.element.style.viewTransitionName,
            prevClass: entry.element.style.getPropertyValue('view-transition-class'),
            prevRole: entry.element.getAttribute('data-akari-vt-role'),
          })
          entry.element.setAttribute('data-akari-vt-target', '')
          entry.element.style.viewTransitionName = name
          if (entry.kind === 'media') {
            entry.element.style.setProperty('view-transition-class', 'akari-vt-media')
          } else if (entry.kind === 'box') {
            entry.element.style.setProperty('view-transition-class', 'akari-vt-box')
          }
        }
      }

      assignAllNames('from')

      let styleEl: HTMLStyleElement | null = null
      let cleanupState: ActiveVtCleanup | null = null
      const injectVtStyle = () => {
        styleEl?.remove()
        if (!document.head) return
        const enterDelayMs = Math.round(spatial.durationMs * 0.14)
        const enterMs = Math.max(120, Math.round(spatial.durationMs * 0.56))
        const exitMs = Math.max(80, Math.round(spatial.durationMs * 0.24))
        const fadeOutMs = Math.max(110, Math.round(spatial.durationMs * 0.4))
        const fadeInMs = Math.max(150, Math.round(spatial.durationMs * 0.56))
        const textOutMs = Math.max(110, Math.round(spatial.durationMs * 0.42))
        const textInMs = Math.max(140, Math.round(spatial.durationMs * 0.52))

        const rules: string[] = [
          `@keyframes akari-vt-fade-out { from { opacity: 1; } to { opacity: 0; } }`,
          `@keyframes akari-vt-fade-in { from { opacity: 0; } to { opacity: 1; } }`,
          `@keyframes akari-vt-enter-up { from { opacity: 0; transform: translate3d(0, 8px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }`,
          `::view-transition-old(root), ::view-transition-new(root) { animation-duration: ${blendDurationMs}ms; animation-timing-function: ${effects.cssEasing}; }`,
        ]

        const carrierCache = new Map<string, CarrierPair | null>()
        const getCarrier = (groupId: string) => {
          if (!carrierCache.has(groupId)) {
            carrierCache.set(groupId, resolveCarrierForGroup(slotMeta.values(), groupId))
          }
          return carrierCache.get(groupId) ?? null
        }

        for (const [name, meta] of slotMeta) {
          const zIndex = resolveVtZIndex(meta.slot, meta.kind)
          const isEnteringOnly = !meta.fromMetrics && Boolean(meta.toMetrics)
          const isExitingOnly = Boolean(meta.fromMetrics) && !meta.toMetrics

          if (isEnteringOnly) {
            const carrier = getCarrier(meta.groupId)
            rules.push(
              `::view-transition-group(${name}) { z-index: ${zIndex}; animation-duration: ${spatial.durationMs}ms; animation-timing-function: ${spatial.cssEasing}; }`,
            )
            if (carrier && meta.toRect && (meta.toRect.width > 0 || meta.toRect.height > 0)) {
              const mapped = mapRectIntoCarrier(meta.toRect, carrier.toRect, carrier.fromRect)
              rules.push(
                `@keyframes akari-vt-travel-in-${name} { from { transform: translate3d(${mapped.dx.toFixed(2)}px, ${mapped.dy.toFixed(2)}px, 0) scale(${mapped.scale.toFixed(4)}); } to { transform: translate3d(0, 0, 0) scale(1); } }`,
              )
              rules.push(
                `::view-transition-image-pair(${name}) { transform-origin: top left; animation: akari-vt-travel-in-${name} ${spatial.durationMs}ms ${spatial.cssEasing} both; }`,
              )
              rules.push(
                `::view-transition-new(${name}):only-child { mix-blend-mode: normal; animation: akari-vt-fade-in ${enterMs}ms cubic-bezier(0, 0, 0.2, 1) ${enterDelayMs}ms both; }`,
              )
            } else {
              rules.push(
                `::view-transition-new(${name}):only-child { mix-blend-mode: normal; animation: akari-vt-enter-up ${enterMs}ms cubic-bezier(0.05, 0.7, 0.1, 1) ${enterDelayMs}ms both; }`,
              )
            }
            continue
          }

          if (isExitingOnly) {
            const carrier = getCarrier(meta.groupId)
            rules.push(
              `::view-transition-group(${name}) { z-index: ${zIndex}; animation-duration: ${spatial.durationMs}ms; animation-timing-function: ${spatial.cssEasing}; }`,
            )
            if (carrier && meta.fromRect && (meta.fromRect.width > 0 || meta.fromRect.height > 0)) {
              const mapped = mapRectIntoCarrier(meta.fromRect, carrier.fromRect, carrier.toRect)
              rules.push(
                `@keyframes akari-vt-travel-out-${name} { from { transform: translate3d(0, 0, 0) scale(1); } to { transform: translate3d(${mapped.dx.toFixed(2)}px, ${mapped.dy.toFixed(2)}px, 0) scale(${mapped.scale.toFixed(4)}); } }`,
              )
              rules.push(
                `::view-transition-image-pair(${name}) { transform-origin: top left; animation: akari-vt-travel-out-${name} ${spatial.durationMs}ms ${spatial.cssEasing} both; }`,
              )
            }
            rules.push(
              `::view-transition-old(${name}):only-child { mix-blend-mode: normal; animation: akari-vt-fade-out ${exitMs}ms cubic-bezier(0.4, 0, 1, 1) both; }`,
            )
            continue
          }

          if (meta.kind === 'content') {
            rules.push(
              `::view-transition-group(${name}) { z-index: ${zIndex}; animation-duration: ${spatial.durationMs}ms; animation-timing-function: ${spatial.cssEasing}; overflow: clip; }`,
            )
            rules.push(
              `::view-transition-old(${name}) { mix-blend-mode: normal; block-size: auto; animation: akari-vt-fade-out ${fadeOutMs}ms cubic-bezier(0.3, 0, 0.8, 1) both; }`,
            )
            rules.push(
              `::view-transition-new(${name}) { mix-blend-mode: normal; block-size: auto; animation: akari-vt-fade-in ${fadeInMs}ms cubic-bezier(0.2, 0, 0, 1) both; }`,
            )
            continue
          }

          rules.push(
            `::view-transition-group(${name}) { z-index: ${zIndex}; animation-duration: ${spatial.durationMs}ms; animation-timing-function: ${spatial.cssEasing}; }`,
          )

          if (meta.kind === 'box' || meta.kind === 'media') {
            const fromCorners = meta.fromMetrics?.cornersPx ?? meta.toMetrics?.cornersPx ?? [0, 0, 0, 0]
            const toCorners = meta.toMetrics?.cornersPx ?? meta.fromMetrics?.cornersPx ?? [0, 0, 0, 0]
            const fromRadius = formatBorderRadiusFromCorners(fromCorners)
            const toRadius = formatBorderRadiusFromCorners(toCorners)
            const maxCornerDelta = Math.max(
              Math.abs(fromCorners[0] - toCorners[0]),
              Math.abs(fromCorners[1] - toCorners[1]),
              Math.abs(fromCorners[2] - toCorners[2]),
              Math.abs(fromCorners[3] - toCorners[3]),
            )
            if (maxCornerDelta > 12) {
              rules.push(
                `@keyframes akari-vt-radius-${name} { from { border-radius: ${fromRadius}; } to { border-radius: ${toRadius}; } }`,
              )
              rules.push(
                `::view-transition-image-pair(${name}) { overflow: clip; border-radius: ${toRadius}; animation: akari-vt-radius-${name} ${spatial.durationMs}ms ${spatial.cssEasing} both; }`,
              )
            } else {
              rules.push(
                `::view-transition-image-pair(${name}) { overflow: clip; border-radius: ${toRadius}; }`,
              )
            }
            rules.push(
              `::view-transition-old(${name}), ::view-transition-new(${name}) { inline-size: 100%; block-size: 100%; ${meta.kind === 'media' ? 'object-fit: cover; ' : ''}border-radius: inherit; animation-duration: ${blendDurationMs}ms; animation-timing-function: ${effects.cssEasing}; }`,
            )
          } else {
            rules.push(
              `::view-transition-old(${name}) { mix-blend-mode: normal; block-size: auto; animation: akari-vt-fade-out ${textOutMs}ms cubic-bezier(0.3, 0, 0.8, 1) both; }`,
            )
            rules.push(
              `::view-transition-new(${name}) { mix-blend-mode: normal; block-size: auto; animation: akari-vt-fade-in ${textInMs}ms cubic-bezier(0.2, 0, 0, 1) both; }`,
            )
          }
        }
        styleEl = document.createElement('style')
        styleEl.setAttribute('data-akari-state-vt', '')
        styleEl.textContent = rules.join('\n')
        document.head.appendChild(styleEl)
        if (cleanupState) cleanupState.styleEl = styleEl
      }

      const transition = startVt(async () => {
        // Clear outgoing names before DOM swaps so entering duplicates never collide.
        for (const item of restoreNames) {
          if (item.prevName) {
            item.el.style.viewTransitionName = item.prevName
          } else {
            item.el.style.removeProperty('view-transition-name')
          }
        }
        await options.mutate()
        await nextTick()
        const incomingEntries =
          sharedIds.length > 0
            ? sharedIds.flatMap((id) =>
                registry
                  .getById(id)
                  .filter((entry) => !allowedSlots || allowedSlots.has(entry.slot)),
              )
            : []
        const activeElements = incomingEntries.map((entry) => entry.element)
        const activeRoots =
          !options.scope && activeElements.length > 0
            ? findCommonAncestorRoot(activeElements)
            : undefined
        const pendingSettles = collectPendingSettles(
          options.scope,
          activeRoots,
          incomingEntries.filter((entry) => entry.kind !== 'content').map((entry) => entry.element),
        )
        if (pendingSettles.length > 0) {
          await settlePending(pendingSettles, options.scope, false)
        }
        if (sharedIds.length > 0) {
          assignAllNames('to')
        }
        injectVtStyle()
      })

      cleanupState = {
        transition,
        restoreNames,
        styleEl,
      }
      activeVt = cleanupState

      transition.ready?.catch(() => {})
      const finishedPromise = Promise.resolve(transition.finished)
        .catch(() => {})
        .finally(() => {
          const wasActive = activeVt === cleanupState
          if (wasActive) activeVt = null
          cleanupState.styleEl = styleEl
          cleanupVt(cleanupState, {
            settle: wasActive && Boolean(settleOptions),
            settleOptions,
          })
        })

      await Promise.resolve(transition.updateCallbackDone).catch(() => {})
      options.focusTarget?.()?.focus({ preventScroll: true })
      await finishedPromise

      return { driverUsed: 'view-transition', interrupted }
    }

    // FLIP driver: read live mid-flight rects before cancelling prior animations.
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-akari-vt-capturing', '')
    }
    const firstSnapshots = captureTargets(options, registry, sharedIds, allowedSlots)
    for (const snap of firstSnapshots) {
      snap.element.setAttribute('data-akari-vt-target', '')
    }
    if (cancelActiveAnimations()) interrupted = true

    const firstByKey = new Map<string, FlipSnapshot>()
    for (const snap of firstSnapshots) {
      if (!firstByKey.has(snap.key)) firstByKey.set(snap.key, snap)
    }

    await options.mutate()
    await nextTick()
    const flipEntries =
      sharedIds.length > 0
        ? sharedIds.flatMap((id) =>
            registry
              .getById(id)
              .filter((entry) => !allowedSlots || allowedSlots.has(entry.slot)),
          )
        : []
    const flipRoots =
      !options.scope && flipEntries.length > 0
        ? findCommonAncestorRoot(flipEntries.map((entry) => entry.element))
        : undefined
    const pendingFlipSettles = collectPendingSettles(
      options.scope,
      flipRoots,
      flipEntries.filter((entry) => entry.kind !== 'content').map((entry) => entry.element),
    )
    if (pendingFlipSettles.length > 0) {
      await settlePending(pendingFlipSettles, options.scope, false)
    }

    const lastSnapshots = captureTargets(options, registry, sharedIds, allowedSlots)
    for (const snap of firstSnapshots) {
      snap.element.removeAttribute('data-akari-vt-target')
    }
    for (const snap of lastSnapshots) {
      snap.element.removeAttribute('data-akari-vt-target')
    }
    if (settleOptions) {
      beginLightFlight(settleOwner)
    }
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute(VT_CAPTURING_ATTRIBUTE)
    }

    const runAnimationDone: Array<Promise<void>> = []
    const trackAnimation = (anim: Animation | null, onDone?: () => void) => {
      if (!anim) {
        onDone?.()
        return
      }
      activeAnimations.add(anim)
      const done = () => {
        activeAnimations.delete(anim)
        onDone?.()
      }
      if (anim.finished && typeof anim.finished.then === 'function') {
        runAnimationDone.push(
          new Promise<void>((resolve) => {
            anim.finished.then(
              () => {
                done()
                resolve()
              },
              () => {
                done()
                resolve()
              },
            )
          }),
        )
      }
    }

    const flipCarrierEntries = lastSnapshots.map((last) => ({
      groupId: last.groupId,
      kind: last.kind,
      fromRect: firstByKey.get(last.key)?.rect,
      toRect: last.rect,
    }))
    const flipCarrierCache = new Map<string, CarrierPair | null>()
    const getFlipCarrier = (groupId: string) => {
      if (!flipCarrierCache.has(groupId)) {
        flipCarrierCache.set(groupId, resolveCarrierForGroup(flipCarrierEntries, groupId))
      }
      return flipCarrierCache.get(groupId) ?? null
    }

    for (const last of lastSnapshots) {
      const first = firstByKey.get(last.key)

      if (!first || last.kind === 'content') {
        const fadeInMs = Math.max(130, Math.round(spatial.durationMs * 0.56))
        const fadeInDelayMs = first ? 0 : Math.round(spatial.durationMs * 0.12)
        const flipCarrier = getFlipCarrier(last.groupId)

        if (!first && flipCarrier && (last.rect.width > 0 || last.rect.height > 0)) {
          const mapped = mapRectIntoCarrier(last.rect, flipCarrier.toRect, flipCarrier.fromRect)
          const prevOrigin = last.element.style.transformOrigin
          last.element.style.transformOrigin = 'top left'
          const spatialAnim = safeAnimate(
            last.element,
            [
              {
                transform: `translate3d(${mapped.dx.toFixed(2)}px, ${mapped.dy.toFixed(2)}px, 0) scale(${mapped.scale.toFixed(4)})`,
              },
              { transform: 'translate3d(0, 0, 0) scale(1)' },
            ],
            {
              duration: spatial.durationMs,
              easing: spatial.cssEasing,
            },
            spatial.fallbackEasing,
          )
          trackAnimation(spatialAnim, () => {
            last.element.style.transformOrigin = prevOrigin
          })

          const fadeAnim = safeAnimate(
            last.element,
            [{ opacity: 0 }, { opacity: last.opacity }],
            {
              duration: fadeInMs,
              delay: fadeInDelayMs,
              easing: effects.cssEasing,
              fill: 'both',
            },
            effects.fallbackEasing,
          )
          trackAnimation(fadeAnim, () => {
            try {
              fadeAnim?.cancel()
            } catch {
              // Ignore finished animation cleanup errors.
            }
          })
          continue
        }

        if (first && last.kind === 'content') {
          const dx = first.rect.left - last.rect.left
          const dy = first.rect.top - last.rect.top
          const hasMove = Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5
          if (hasMove) {
            const spatialAnim = safeAnimate(
              last.element,
              [
                { transform: `translate3d(${dx}px, ${dy}px, 0)` },
                { transform: 'translate3d(0, 0, 0)' },
              ],
              {
                duration: spatial.durationMs,
                easing: spatial.cssEasing,
              },
              spatial.fallbackEasing,
            )
            trackAnimation(spatialAnim)

            const fadeAnim = safeAnimate(
              last.element,
              [{ opacity: 0 }, { opacity: last.opacity }],
              {
                duration: fadeInMs,
                delay: fadeInDelayMs,
                easing: effects.cssEasing,
                fill: 'both',
              },
              effects.fallbackEasing,
            )
            trackAnimation(fadeAnim, () => {
              try {
                fadeAnim?.cancel()
              } catch {
                // Ignore finished animation cleanup errors.
              }
            })
            continue
          }
        }

        const contentAnim = safeAnimate(
          last.element,
          [
            { opacity: 0, transform: 'translate3d(0, 8px, 0)' },
            { opacity: last.opacity, transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: fadeInMs,
            delay: fadeInDelayMs,
            easing: effects.cssEasing,
            fill: 'both',
          },
          effects.fallbackEasing,
        )
        trackAnimation(contentAnim, () => {
          try {
            contentAnim?.cancel()
          } catch {
            // Ignore finished animation cleanup errors.
          }
        })
        continue
      }

      const dx = first.rect.left - last.rect.left
      const dy = first.rect.top - last.rect.top
      const hasMove = Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5

      if (last.kind === 'text') {
        const fontRatio =
          first.metrics.fontSizePx > 0 && last.metrics.fontSizePx > 0
            ? first.metrics.fontSizePx / last.metrics.fontSizePx
            : 1
        const hasFontScale = Math.abs(fontRatio - 1) > 0.02

        if (hasMove || hasFontScale) {
          const prevOrigin = last.element.style.transformOrigin
          if (hasFontScale) last.element.style.transformOrigin = 'top left'
          const fromTransform = hasFontScale
            ? `translate3d(${dx}px, ${dy}px, 0) scale(${fontRatio.toFixed(4)})`
            : `translate3d(${dx}px, ${dy}px, 0)`
          const toTransform = hasFontScale
            ? 'translate3d(0, 0, 0) scale(1)'
            : 'translate3d(0, 0, 0)'
          const anim = safeAnimate(
            last.element,
            [{ transform: fromTransform }, { transform: toTransform }],
            {
              duration: spatial.durationMs,
              easing: spatial.cssEasing,
            },
            spatial.fallbackEasing,
          )
          trackAnimation(anim, () => {
            if (hasFontScale) last.element.style.transformOrigin = prevOrigin
          })
        }
      } else {
        const sx = last.rect.width > 0 ? first.rect.width / last.rect.width : 1
        const sy = last.rect.height > 0 ? first.rect.height / last.rect.height : 1
        const hasScale = Math.abs(sx - 1) > 0.005 || Math.abs(sy - 1) > 0.005
        const hasRadiusChange = first.metrics.cornersPx.some(
          (r, idx) => Math.abs(r - last.metrics.cornersPx[idx]!) > 0.5,
        )
        const hasAnyRadius =
          first.metrics.cornersPx.some((r) => r > 0) ||
          last.metrics.cornersPx.some((r) => r > 0)

        if (hasMove || hasScale || hasRadiusChange) {
          const prevOrigin = last.element.style.transformOrigin
          last.element.style.transformOrigin = 'top left'
          const fromKeyframe: Keyframe = {
            transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`,
          }
          const toKeyframe: Keyframe = {
            transform: 'translate3d(0, 0, 0) scale(1, 1)',
          }
          if (sx > 0 && sy > 0 && hasAnyRadius) {
            const firstUniform = first.metrics.cornersPx.every(
              (r) => r === first.metrics.cornersPx[0],
            )
            const lastUniform = last.metrics.cornersPx.every(
              (r) => r === last.metrics.cornersPx[0],
            )
            if (firstUniform && lastUniform) {
              const rx = (first.metrics.cornersPx[0] / sx).toFixed(2)
              const ry = (first.metrics.cornersPx[0] / sy).toFixed(2)
              fromKeyframe.borderRadius = `${rx}px / ${ry}px`
              toKeyframe.borderRadius = `${last.metrics.cornersPx[0]}px`
            } else {
              const rx = first.metrics.cornersPx.map((r) => `${(r / sx).toFixed(2)}px`).join(' ')
              const ry = first.metrics.cornersPx.map((r) => `${(r / sy).toFixed(2)}px`).join(' ')
              fromKeyframe.borderRadius = `${rx} / ${ry}`
              toKeyframe.borderRadius = formatFourCornersPx(last.metrics.cornersPx)
            }
          }
          const anim = safeAnimate(
            last.element,
            [fromKeyframe, toKeyframe],
            {
              duration: spatial.durationMs,
              easing: spatial.cssEasing,
            },
            spatial.fallbackEasing,
          )
          trackAnimation(anim, () => {
            last.element.style.transformOrigin = prevOrigin
          })
        }

        if (last.kind === 'box') {
          const colorKfFrom: Keyframe = {}
          const colorKfTo: Keyframe = {}
          let hasColorChange = false
          if (
            first.metrics.backgroundColor &&
            last.metrics.backgroundColor &&
            first.metrics.backgroundColor !== last.metrics.backgroundColor
          ) {
            colorKfFrom.backgroundColor = first.metrics.backgroundColor
            colorKfTo.backgroundColor = last.metrics.backgroundColor
            hasColorChange = true
          }
          if (
            first.metrics.borderColor &&
            last.metrics.borderColor &&
            first.metrics.borderColor !== last.metrics.borderColor
          ) {
            colorKfFrom.borderColor = first.metrics.borderColor
            colorKfTo.borderColor = last.metrics.borderColor
            hasColorChange = true
          }
          if (hasColorChange) {
            const colorAnim = safeAnimate(
              last.element,
              [colorKfFrom, colorKfTo],
              {
                duration: blendDurationMs,
                easing: effects.cssEasing,
              },
              effects.fallbackEasing,
            )
            trackAnimation(colorAnim)
          }
        }
      }

      if (Math.abs(first.opacity - last.opacity) > 0.01) {
        const opacityAnim = safeAnimate(
          last.element,
          [{ opacity: first.opacity }, { opacity: last.opacity }],
          {
            duration: blendDurationMs,
            easing: effects.cssEasing,
          },
          effects.fallbackEasing,
        )
        trackAnimation(opacityAnim)
      }
    }

    if (settleOptions) {
      const mySeq = flipRunSeq
      if (runAnimationDone.length === 0) {
        scheduleLightSettle(settleOwner, settleOptions)
      } else {
        void Promise.all(runAnimationDone).then(() => {
          if (flipRunSeq === mySeq) {
            scheduleLightSettle(settleOwner, settleOptions)
          }
        })
      }
    }

    options.focusTarget?.()?.focus({ preventScroll: true })
    return { driverUsed: 'flip', interrupted }
  }

  return { run }
}
