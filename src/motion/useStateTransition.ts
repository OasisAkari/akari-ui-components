import { nextTick } from 'vue'
import { resolveMotionCurve, type MotionCurve, type ResolvedMotionCurve } from './curves'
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
  targets?: () => StateTransitionTarget[]
  focusTarget?: () => HTMLElement | null
  scope?: HTMLElement | null
  registry?: SharedAnchorRegistry
  host?: Element | null
}

export interface StateTransitionResult {
  driverUsed: 'flip' | 'view-transition' | 'none'
  interrupted: boolean
}

export interface StateTransitionDefaults {
  driver?: StateTransitionDriver
  curve?: MotionCurve
  effectsCurve?: MotionCurve
  registry?: SharedAnchorRegistry
  host?: Element | null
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
  backgroundColor: string
  borderColor: string
  fontSizePx: number
}

interface FlipSnapshot {
  element: HTMLElement
  slot: string
  kind: SharedAnchorKind
  rect: DOMRect
  opacity: number
  metrics: VisualMetrics
}

interface ActiveVtCleanup {
  transition: ViewTransitionLike
  restoreNames: Array<{ el: HTMLElement; prevName: string; prevClass: string; prevRole: string | null }>
  styleEl: HTMLStyleElement | null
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

function readVisualMetrics(element: HTMLElement): VisualMetrics {
  if (typeof getComputedStyle !== 'function') {
    return {
      borderRadius: '0px',
      borderRadiusPx: 0,
      backgroundColor: '',
      borderColor: '',
      fontSizePx: 0,
    }
  }
  const cs = getComputedStyle(element)
  const rawRadius = cs.borderTopLeftRadius || cs.borderRadius || '0px'
  const borderRadiusPx = Number.parseFloat(rawRadius)
  const fontSizePx = Number.parseFloat(cs.fontSize || '0')
  return {
    borderRadius: rawRadius || '0px',
    borderRadiusPx: Number.isFinite(borderRadiusPx) ? borderRadiusPx : 0,
    backgroundColor: cs.backgroundColor || '',
    borderColor: cs.borderTopColor || cs.borderColor || '',
    fontSizePx: Number.isFinite(fontSizePx) ? fontSizePx : 0,
  }
}

function collectPendingSettles(scope?: HTMLElement | null): Array<Promise<unknown>> {
  if (typeof document === 'undefined') return []
  const root = scope ?? document.body
  if (!root) return []
  const pending: Array<Promise<unknown>> = []

  const all = root.querySelectorAll('*')
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i]
    if (!el) continue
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

  return pending
}

async function settlePending(pending: Array<Promise<unknown>>, scope?: HTMLElement | null): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, 40)
  })
  try {
    await Promise.race([Promise.allSettled(pending), timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
  const root = scope ?? (typeof document !== 'undefined' ? document.body : null)
  if (root) void root.offsetHeight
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

function captureTargets(
  options: RunStateTransitionOptions,
  registry: SharedAnchorRegistry,
): FlipSnapshot[] {
  const seen = new Set<HTMLElement>()
  const snapshots: FlipSnapshot[] = []

  const add = (element: HTMLElement, slot: string, kind: SharedAnchorKind) => {
    if (seen.has(element)) return
    seen.add(element)
    snapshots.push({
      element,
      slot,
      kind,
      rect: element.getBoundingClientRect(),
      opacity: parseOpacity(element),
      metrics: readVisualMetrics(element),
    })
  }

  if (options.targets) {
    for (const target of options.targets()) {
      add(target.element, target.slot, target.kind ?? 'box')
    }
  }
  if (options.sharedId) {
    for (const entry of registry.getById(options.sharedId)) {
      add(entry.element, entry.slot, entry.kind)
    }
  }

  return snapshots
}

export function useStateTransition(defaults: StateTransitionDefaults = {}) {
  const defaultRegistry = defaults.registry ?? useSharedAnchorRegistry()
  let activeVt: ActiveVtCleanup | null = null
  const activeAnimations = new Set<Animation>()

  const cleanupVt = (state: ActiveVtCleanup | null) => {
    if (!state) return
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
    }
    state.restoreNames.length = 0
    state.styleEl?.remove()
    state.styleEl = null
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-akari-vt-capturing')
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
      cleanupVt(previous)
    }

    if (spatial.durationMs <= 0 || curveInput === 'none' || prefersReducedMotion()) {
      if (cancelActiveAnimations()) interrupted = true
      await options.mutate()
      await nextTick()
      options.focusTarget?.()?.focus({ preventScroll: true })
      return { driverUsed: 'none', interrupted }
    }

    const startVt = getStartViewTransition(options.scope)
    const shouldUseVt =
      requestedDriver === 'view-transition'
        ? startVt !== null
        : requestedDriver === 'auto' && Boolean(options.sharedId) && startVt !== null

    const blendDurationMs = Math.max(effects.durationMs, Math.round(spatial.durationMs * 0.88))

    if (shouldUseVt && startVt && typeof document !== 'undefined') {
      if (cancelActiveAnimations()) interrupted = true

      document.documentElement.setAttribute('data-akari-vt-capturing', '')

      const restoreNames: ActiveVtCleanup['restoreNames'] = []
      const slotMeta = new Map<
        string,
        {
          kind: SharedAnchorKind
          fromMetrics?: VisualMetrics
          toMetrics?: VisualMetrics
        }
      >()

      const assignNames = (
        entries: ReturnType<SharedAnchorRegistry['getById']>,
        phase: 'from' | 'to',
      ) => {
        const localUsed = new Set<string>()
        for (const entry of entries) {
          let name = sanitizeVtName(entry.slot)
          let suffix = 1
          while (localUsed.has(name)) {
            suffix += 1
            name = `${sanitizeVtName(entry.slot)}-${suffix}`
          }
          localUsed.add(name)

          const metrics = readVisualMetrics(entry.element)
          const existing = slotMeta.get(name) ?? { kind: entry.kind }
          existing.kind = entry.kind
          if (phase === 'from') {
            existing.fromMetrics = metrics
          } else {
            existing.toMetrics = metrics
          }
          slotMeta.set(name, existing)

          restoreNames.push({
            el: entry.element,
            prevName: entry.element.style.viewTransitionName,
            prevClass: entry.element.style.getPropertyValue('view-transition-class'),
            prevRole: entry.element.getAttribute('data-akari-vt-role'),
          })
          entry.element.style.viewTransitionName = name
          if (entry.kind === 'media') {
            entry.element.style.setProperty('view-transition-class', 'akari-vt-media')
          } else if (entry.kind === 'box') {
            entry.element.style.setProperty('view-transition-class', 'akari-vt-box')
          }
        }
      }

      if (options.sharedId) {
        assignNames(registry.getById(options.sharedId), 'from')
      }

      let styleEl: HTMLStyleElement | null = null
      const injectVtStyle = () => {
        styleEl?.remove()
        if (!document.head) return
        const enterDelayMs = Math.round(spatial.durationMs * 0.14)
        const enterMs = Math.max(120, Math.round(spatial.durationMs * 0.56))
        const exitMs = Math.max(80, Math.round(spatial.durationMs * 0.24))
        const fadeOutMs = Math.max(80, Math.round(spatial.durationMs * 0.24))
        const fadeInMs = Math.max(130, Math.round(spatial.durationMs * 0.56))
        const fadeInDelayMs = Math.round(spatial.durationMs * 0.18)
        const textOutMs = Math.max(75, Math.round(spatial.durationMs * 0.24))
        const textInDelayMs = Math.round(spatial.durationMs * 0.1)
        const textInMs = Math.max(120, Math.round(spatial.durationMs * 0.48))

        const rules: string[] = [
          `@keyframes akari-vt-fade-out { from { opacity: 1; } to { opacity: 0; } }`,
          `@keyframes akari-vt-fade-in { from { opacity: 0; } to { opacity: 1; } }`,
          `@keyframes akari-vt-enter-up { from { opacity: 0; transform: translate3d(0, 8px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }`,
          `::view-transition-old(root), ::view-transition-new(root) { animation-duration: ${blendDurationMs}ms; animation-timing-function: ${effects.cssEasing}; }`,
        ]

        for (const [name, meta] of slotMeta) {
          const isEnteringOnly = !meta.fromMetrics && Boolean(meta.toMetrics)
          const isExitingOnly = Boolean(meta.fromMetrics) && !meta.toMetrics

          if (isEnteringOnly) {
            rules.push(
              `::view-transition-group(${name}) { animation-duration: ${spatial.durationMs}ms; animation-timing-function: ${spatial.cssEasing}; }`,
            )
            rules.push(
              `::view-transition-new(${name}):only-child { mix-blend-mode: normal; animation: akari-vt-enter-up ${enterMs}ms cubic-bezier(0.05, 0.7, 0.1, 1) ${enterDelayMs}ms both; }`,
            )
            continue
          }

          if (isExitingOnly) {
            rules.push(
              `::view-transition-group(${name}) { animation-duration: ${spatial.durationMs}ms; animation-timing-function: ${spatial.cssEasing}; }`,
            )
            rules.push(
              `::view-transition-old(${name}):only-child { mix-blend-mode: normal; animation: akari-vt-fade-out ${exitMs}ms cubic-bezier(0.4, 0, 1, 1) both; }`,
            )
            continue
          }

          if (meta.kind === 'content') {
            rules.push(
              `::view-transition-group(${name}) { animation-duration: ${spatial.durationMs}ms; animation-timing-function: ${spatial.cssEasing}; overflow: clip; }`,
            )
            rules.push(
              `::view-transition-old(${name}) { mix-blend-mode: normal; block-size: auto; animation: akari-vt-fade-out ${fadeOutMs}ms cubic-bezier(0.4, 0, 1, 1) both; }`,
            )
            rules.push(
              `::view-transition-new(${name}) { mix-blend-mode: normal; block-size: auto; animation: akari-vt-fade-in ${fadeInMs}ms cubic-bezier(0, 0, 0.2, 1) ${fadeInDelayMs}ms both; }`,
            )
            continue
          }

          rules.push(
            `::view-transition-group(${name}) { animation-duration: ${spatial.durationMs}ms; animation-timing-function: ${spatial.cssEasing}; }`,
          )

          if (meta.kind === 'box' || meta.kind === 'media') {
            const fromRadius = meta.fromMetrics?.borderRadius || meta.toMetrics?.borderRadius || '0px'
            const toRadius = meta.toMetrics?.borderRadius || meta.fromMetrics?.borderRadius || '0px'
            rules.push(
              `@keyframes akari-vt-radius-${name} { from { border-radius: ${fromRadius}; } to { border-radius: ${toRadius}; } }`,
            )
            rules.push(
              `::view-transition-image-pair(${name}) { overflow: clip; border-radius: ${toRadius}; animation: akari-vt-radius-${name} ${spatial.durationMs}ms ${spatial.cssEasing} both; }`,
            )
            rules.push(
              `::view-transition-old(${name}), ::view-transition-new(${name}) { inline-size: 100%; block-size: 100%; animation-duration: ${blendDurationMs}ms; animation-timing-function: ${effects.cssEasing}; }`,
            )
          } else {
            rules.push(
              `::view-transition-old(${name}) { mix-blend-mode: normal; block-size: auto; animation: akari-vt-fade-out ${textOutMs}ms cubic-bezier(0.4, 0, 1, 1) both; }`,
            )
            rules.push(
              `::view-transition-new(${name}) { mix-blend-mode: normal; block-size: auto; animation: akari-vt-fade-in ${textInMs}ms cubic-bezier(0, 0, 0.2, 1) ${textInDelayMs}ms both; }`,
            )
          }
        }
        styleEl = document.createElement('style')
        styleEl.setAttribute('data-akari-state-vt', '')
        styleEl.textContent = rules.join('\n')
        document.head.appendChild(styleEl)
      }

      injectVtStyle()

      const clearCapturing = () => {
        document.documentElement.removeAttribute('data-akari-vt-capturing')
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
        const pendingSettles = collectPendingSettles(options.scope)
        if (pendingSettles.length > 0) {
          await settlePending(pendingSettles, options.scope)
        } else {
          const root = options.scope ?? document.body
          if (root) void root.offsetHeight
        }
        if (options.sharedId) {
          assignNames(registry.getById(options.sharedId), 'to')
          injectVtStyle()
        }
      })

      const cleanupState: ActiveVtCleanup = {
        transition,
        restoreNames,
        styleEl,
      }
      activeVt = cleanupState

      transition.ready?.then(clearCapturing, clearCapturing)
      transition.ready?.catch(() => {})
      const finishedPromise = Promise.resolve(transition.finished)
        .catch(() => {})
        .finally(() => {
          if (activeVt === cleanupState) activeVt = null
          cleanupState.styleEl = styleEl
          cleanupVt(cleanupState)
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
    const firstSnapshots = captureTargets(options, registry)
    if (cancelActiveAnimations()) interrupted = true

    const firstBySlot = new Map<string, FlipSnapshot>()
    for (const snap of firstSnapshots) {
      if (!firstBySlot.has(snap.slot)) firstBySlot.set(snap.slot, snap)
    }

    await options.mutate()
    await nextTick()
    const pendingFlipSettles = collectPendingSettles(options.scope)
    if (pendingFlipSettles.length > 0) {
      await settlePending(pendingFlipSettles, options.scope)
    }

    const lastSnapshots = captureTargets(options, registry)
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-akari-vt-capturing')
    }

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
        anim.finished.then(done, done)
      }
    }

    for (const last of lastSnapshots) {
      const first = firstBySlot.get(last.slot)

      if (!first || last.kind === 'content') {
        const fadeInMs = Math.max(130, Math.round(spatial.durationMs * 0.56))
        const fadeInDelayMs = Math.round(spatial.durationMs * 0.18)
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
        const hasRadiusChange =
          Math.abs(first.metrics.borderRadiusPx - last.metrics.borderRadiusPx) > 0.5

        if (hasMove || hasScale || hasRadiusChange) {
          const prevOrigin = last.element.style.transformOrigin
          last.element.style.transformOrigin = 'top left'
          const fromKeyframe: Keyframe = {
            transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`,
          }
          const toKeyframe: Keyframe = {
            transform: 'translate3d(0, 0, 0) scale(1, 1)',
          }
          if (sx > 0 && sy > 0 && (first.metrics.borderRadiusPx > 0 || last.metrics.borderRadiusPx > 0)) {
            const rx = (first.metrics.borderRadiusPx / sx).toFixed(2)
            const ry = (first.metrics.borderRadiusPx / sy).toFixed(2)
            fromKeyframe.borderRadius = `${rx}px / ${ry}px`
            toKeyframe.borderRadius = `${last.metrics.borderRadiusPx}px`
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

    options.focusTarget?.()?.focus({ preventScroll: true })
    return { driverUsed: 'flip', interrupted }
  }

  return { run }
}
