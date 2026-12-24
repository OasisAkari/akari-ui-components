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

interface FlipSnapshot {
  element: HTMLElement
  slot: string
  kind: SharedAnchorKind
  rect: DOMRect
  opacity: number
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
      options.focusTarget?.()?.focus()
      return { driverUsed: 'none', interrupted }
    }

    const startVt = getStartViewTransition(options.scope)
    const shouldUseVt =
      requestedDriver === 'view-transition'
        ? startVt !== null
        : requestedDriver === 'auto' && Boolean(options.sharedId) && startVt !== null

    if (shouldUseVt && startVt && typeof document !== 'undefined') {
      if (cancelActiveAnimations()) interrupted = true

      const restoreNames: ActiveVtCleanup['restoreNames'] = []
      const usedNames = new Set<string>()
      const assignNames = (entries: ReturnType<SharedAnchorRegistry['getById']>) => {
        const localUsed = new Set<string>()
        for (const entry of entries) {
          let name = sanitizeVtName(entry.slot)
          let suffix = 1
          while (localUsed.has(name)) {
            suffix += 1
            name = `${sanitizeVtName(entry.slot)}-${suffix}`
          }
          localUsed.add(name)
          usedNames.add(name)

          restoreNames.push({
            el: entry.element,
            prevName: entry.element.style.viewTransitionName,
            prevClass: entry.element.style.getPropertyValue('view-transition-class'),
            prevRole: entry.element.getAttribute('data-akari-vt-role'),
          })
          entry.element.style.viewTransitionName = name
          if (entry.kind === 'media') {
            entry.element.style.setProperty('view-transition-class', 'akari-vt-media')
          } else if (entry.kind === 'text') {
            entry.element.setAttribute('data-akari-vt-role', 'text')
          }
        }
      }

      if (options.sharedId) {
        assignNames(registry.getById(options.sharedId))
      }

      let styleEl: HTMLStyleElement | null = null
      const injectVtStyle = () => {
        styleEl?.remove()
        if (!usedNames.size || !document.head) return
        const rules: string[] = []
        for (const name of usedNames) {
          rules.push(
            `::view-transition-group(${name}) { animation-duration: ${spatial.durationMs}ms; animation-timing-function: ${spatial.cssEasing}; }`,
          )
          rules.push(
            `::view-transition-old(${name}), ::view-transition-new(${name}) { animation-duration: ${effects.durationMs}ms; animation-timing-function: ${effects.cssEasing}; }`,
          )
        }
        styleEl = document.createElement('style')
        styleEl.setAttribute('data-akari-state-vt', '')
        styleEl.textContent = rules.join('\n')
        document.head.appendChild(styleEl)
      }

      injectVtStyle()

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
        if (options.sharedId) {
          assignNames(registry.getById(options.sharedId))
          injectVtStyle()
        }
      })

      const cleanupState: ActiveVtCleanup = {
        transition,
        restoreNames,
        styleEl,
      }
      activeVt = cleanupState

      transition.ready?.catch(() => {})
      const finishedPromise = Promise.resolve(transition.finished)
        .catch(() => {})
        .finally(() => {
          if (activeVt === cleanupState) activeVt = null
          cleanupState.styleEl = styleEl
          cleanupVt(cleanupState)
        })

      await Promise.resolve(transition.updateCallbackDone).catch(() => {})
      options.focusTarget?.()?.focus()
      await finishedPromise

      return { driverUsed: 'view-transition', interrupted }
    }

    // FLIP driver: read live mid-flight rects before cancelling prior animations.
    const firstSnapshots = captureTargets(options, registry)
    if (cancelActiveAnimations()) interrupted = true

    const firstBySlot = new Map<string, FlipSnapshot>()
    for (const snap of firstSnapshots) {
      if (!firstBySlot.has(snap.slot)) firstBySlot.set(snap.slot, snap)
    }

    await options.mutate()
    await nextTick()

    const lastSnapshots = captureTargets(options, registry)

    for (const last of lastSnapshots) {
      const first = firstBySlot.get(last.slot)
      if (!first) continue

      const dx = first.rect.left - last.rect.left
      const dy = first.rect.top - last.rect.top
      const hasMove = Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5

      if (last.kind === 'text') {
        if (hasMove) {
          const anim = safeAnimate(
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
          if (anim) {
            activeAnimations.add(anim)
            anim.finished?.then(
              () => activeAnimations.delete(anim),
              () => activeAnimations.delete(anim),
            )
          }
        }
      } else {
        const sx = last.rect.width > 0 ? first.rect.width / last.rect.width : 1
        const sy = last.rect.height > 0 ? first.rect.height / last.rect.height : 1
        const hasScale = Math.abs(sx - 1) > 0.005 || Math.abs(sy - 1) > 0.005

        if (hasMove || hasScale) {
          const prevOrigin = last.element.style.transformOrigin
          last.element.style.transformOrigin = 'top left'
          const anim = safeAnimate(
            last.element,
            [
              { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})` },
              { transform: 'translate3d(0, 0, 0) scale(1, 1)' },
            ],
            {
              duration: spatial.durationMs,
              easing: spatial.cssEasing,
            },
            spatial.fallbackEasing,
          )
          if (anim) {
            activeAnimations.add(anim)
            anim.finished?.then(
              () => {
                activeAnimations.delete(anim)
                last.element.style.transformOrigin = prevOrigin
              },
              () => {
                activeAnimations.delete(anim)
                last.element.style.transformOrigin = prevOrigin
              },
            )
          } else {
            last.element.style.transformOrigin = prevOrigin
          }
        }
      }

      if (Math.abs(first.opacity - last.opacity) > 0.01 || first.element !== last.element) {
        const opacityAnim = safeAnimate(
          last.element,
          [{ opacity: first.opacity }, { opacity: last.opacity }],
          {
            duration: effects.durationMs,
            easing: effects.cssEasing,
          },
          effects.fallbackEasing,
        )
        if (opacityAnim) {
          activeAnimations.add(opacityAnim)
          opacityAnim.finished?.then(
            () => activeAnimations.delete(opacityAnim),
            () => activeAnimations.delete(opacityAnim),
          )
        }
      }
    }

    options.focusTarget?.()?.focus()
    return { driverUsed: 'flip', interrupted }
  }

  return { run }
}
