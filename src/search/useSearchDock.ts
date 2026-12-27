import {
  getCurrentInstance,
  inject,
  nextTick,
  onMounted,
  onUnmounted,
  provide,
  readonly,
  ref,
  watch,
} from 'vue'
import { useUiContext, useUiVariant } from '../core'
import { prefersReducedMotion, readFlightMotion } from '../motion'
import {
  normalizeSearchDockAnchor,
  searchDockHasRoom,
  SEARCH_DOCK_ANCHOR_ATTR,
  SEARCH_DOCK_ANCHORED_ATTR,
  SEARCH_DOCK_VARIANTS,
  supportsSearchDockAnchor,
} from './dock'
import { AKARI_SEARCH_DOCK_KEY } from './symbols'
import type {
  AkariSearchApi,
  AkariSearchDockAlign,
  AkariSearchDockAnchorOptions,
  AkariSearchDockApi,
  AkariSearchDockVariant,
  ResolvedAkariSearchDockAnchorOptions,
  SearchDockProviderOptions,
} from './types'

interface SearchDockRect {
  left: number
  top: number
  width: number
  height: number
}

interface AnchorRecord {
  options: ResolvedAkariSearchDockAnchorOptions
  order: number
}

interface ResolvedAnchor {
  element: HTMLElement
  options: ResolvedAkariSearchDockAnchorOptions
  rect: SearchDockRect
}

function rectOf(element: HTMLElement | null): SearchDockRect | null {
  if (!element) return null
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  }
}

function sameRect(a: SearchDockRect, b: SearchDockRect): boolean {
  return (
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  )
}

/**
 * Parks the search trigger over the page wherever a `<SearchDock>` tag is
 * rendered, flying between tags on navigation and home when no tag has room.
 */
export function provideSearchDock(
  search: AkariSearchApi,
  options: SearchDockProviderOptions = {},
): AkariSearchDockApi {
  const uiContext = useUiContext()
  const homePreset = getCurrentInstance()
    ? useUiVariant(
        'SearchDock',
        {} as { variant?: AkariSearchDockVariant },
        { variant: 'bar' as AkariSearchDockVariant },
        { variant: SEARCH_DOCK_VARIANTS },
      )
    : null
  const routePath = options.routePath ?? (() => uiContext.value.pagePath)
  const onBeforeNavigate =
    options.onBeforeNavigate ?? uiContext.value.onBeforeNavigate
  const obstacleSelectors = options.obstacleSelectors ?? []
  const homeContainerSelector = options.homeContainerSelector
  const motionHostSelector = options.motionHostSelector ?? 'm3e-theme'
  const getPageSelector = (): string =>
    options.pageSelector ?? (uiContext.value.contentSelector || 'main')

  const active = ref(false)
  const variant = ref<AkariSearchDockVariant>(homePreset?.value.variant ?? 'bar')
  const align = ref<AkariSearchDockAlign>('start')
  const placeholder = ref<string | null>(null)
  const immersive = ref(false)
  const showShortcut = ref(true)
  const background = ref<string | null>(null)
  const borderColor = ref<string | null>(null)
  const shadow = ref(true)
  const elevation = ref<number | null>(null)
  const leaving = ref(false)

  const anchors = new Map<HTMLElement, AnchorRecord>()
  const anchorObserver =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => schedule(false))

  let roomObserver: IntersectionObserver | null = null
  let roomSizeObserver: ResizeObserver | null = null
  let observedRoomElement: HTMLElement | null = null
  let lastAnchorInset = ''
  let roomResizeFrame = 0
  let homeVariantObserver: MutationObserver | null = null
  let observedHomeElement: HTMLElement | null = null

  let dockElement: HTMLElement | null = null
  const canAnchor = supportsSearchDockAnchor()
  let mounted = false
  let navigated = false
  let lastPath = routePath()
  let currentElement: HTMLElement | null = null
  let currentRect: SearchDockRect | null = null
  let anchorOrder = 0
  let frame = 0
  let scheduleTimer = 0
  let pendingAnimate = false
  let flightFrame = 0
  let flightTimer = 0
  let flightFrom: SearchDockRect | null = null
  let flightStarted = 0
  let flightTargetRect: SearchDockRect | null = null
  let flightEase: ((t: number) => number) | null = null
  let flightDuration = 500
  let flightDone: (() => void) | null = null
  let activationPending = false
  let activationToken = 0
  let initialPlacement = true
  let leaveTimer = 0
  let navigationTimer = 0
  let settleFrame = 0
  let surfaceToken = 0
  let roomLost = false
  let fadeTimer = 0
  let slotInstantFrame = 0
  let homeBox = { width: 0, height: 0, marginEnd: 0 }

  function homeElement(): HTMLElement | null {
    return search.getTrigger('home')
  }

  function syncHomeVariantObserver(): void {
    if (typeof MutationObserver === 'undefined') return
    const element = homeElement()
    if (element === observedHomeElement) return
    homeVariantObserver?.disconnect()
    observedHomeElement = element
    if (!element) return
    if (!homeVariantObserver) {
      homeVariantObserver = new MutationObserver(() => {
        if (!active.value && !leaving.value) {
          variant.value = resolveHomeVariant()
        }
      })
    }
    homeVariantObserver.observe(element, {
      attributes: true,
      attributeFilter: ['data-preset-variant'],
    })
    if (!active.value && !leaving.value) {
      variant.value = resolveHomeVariant()
    }
  }

  function resolveHomeVariant(): AkariSearchDockVariant {
    const raw = homeElement()?.getAttribute('data-preset-variant')
    if (raw && (SEARCH_DOCK_VARIANTS as readonly string[]).includes(raw)) {
      return raw as AkariSearchDockVariant
    }
    return homePreset?.value.variant ?? 'bar'
  }

  function measureHomeRestingBox(
    element: HTMLElement,
  ): { width: number; height: number; marginEnd: number; fromProbe: boolean } | null {
    if (
      element.parentElement &&
      typeof element.cloneNode === 'function' &&
      typeof document !== 'undefined'
    ) {
      const probe = element.cloneNode(true) as HTMLElement
      probe.removeAttribute('id')
      probe.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'))
      for (const node of Array.from(probe.querySelectorAll('*'))) {
        if (!node.tagName.includes('-') || !probe.contains(node)) continue
        const stub = document.createElement('span')
        stub.style.cssText = 'display:inline-block;flex:none;width:20px;height:20px;'
        node.replaceWith(stub)
      }
      probe.removeAttribute('data-dock-slot-away')
      probe.removeAttribute('data-dock-hidden')
      probe.setAttribute('data-dock-slot-instant', '')
      probe.setAttribute('aria-hidden', 'true')
      Object.assign(probe.style, {
        position: 'fixed',
        top: '-9999px',
        left: '-9999px',
        visibility: 'hidden',
        pointerEvents: 'none',
        transition: 'none',
      })
      element.parentElement.appendChild(probe)
      try {
        const probeRect = probe.getBoundingClientRect()
        if (probeRect.width > 0 && probeRect.height > 0) {
          const style = getComputedStyle(probe)
          const isRtl = style.direction === 'rtl'
          const marginEnd =
            Number.parseFloat(isRtl ? style.marginLeft : style.marginRight) || 0
          return {
            width: probeRect.width,
            height: probeRect.height,
            marginEnd,
            fromProbe: true,
          }
        }
      } finally {
        probe.remove()
      }
    }

    if (element.hasAttribute('data-dock-slot-away')) return null
    const rect = element.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    const style = getComputedStyle(element)
    const isRtl = style.direction === 'rtl'
    const marginEnd =
      Number.parseFloat(isRtl ? style.marginLeft : style.marginRight) || 0
    return {
      width: rect.width,
      height: rect.height,
      marginEnd,
      fromProbe: false,
    }
  }

  function measureHomeBox(force = false): void {
    const element = homeElement()
    if (!element) return
    const measured = measureHomeRestingBox(element)
    if (!measured) return
    if (!measured.fromProbe && !force && homeBox.width > 0 && (active.value || leaving.value)) {
      return
    }
    homeBox = {
      width: measured.width,
      height: measured.height,
      marginEnd: measured.marginEnd,
    }
  }

  function homeTargetRect(): SearchDockRect | null {
    const element = homeElement()
    if (!element) return null
    const rect = element.getBoundingClientRect()
    const width = homeBox.width || rect.width
    const height = homeBox.height || rect.height
    if (width <= 0 || height <= 0) return null

    const style = getComputedStyle(element)
    const isRtl = style.direction === 'rtl'
    const slotAlign = options.homeSlotAlign ?? 'end'
    const currentMarginEnd =
      Number.parseFloat(isRtl ? style.marginLeft : style.marginRight) || 0
    const marginDelta = currentMarginEnd - homeBox.marginEnd

    let left: number
    if (slotAlign === 'end') {
      left = isRtl
        ? rect.left - marginDelta
        : rect.right + marginDelta - width
    } else if (homeContainerSelector) {
      const container = element.closest<HTMLElement>(homeContainerSelector)
      if (container) {
        const box = container.getBoundingClientRect()
        left = isRtl ? box.right - width : box.left
      } else {
        left = isRtl ? rect.right - width : rect.left
      }
    } else {
      left = isRtl ? rect.right - width : rect.left
    }

    return { left, top: rect.top, width, height }
  }

  function hideHome(hidden: boolean): void {
    homeElement()?.toggleAttribute('data-dock-hidden', hidden)
  }

  function setHomeSlot(open: boolean, instant = false): void {
    const element = homeElement()
    if (!element) return
    if (slotInstantFrame) {
      cancelAnimationFrame(slotInstantFrame)
      slotInstantFrame = 0
    }
    if (!open && !leaving.value && !element.hasAttribute('data-dock-slot-away')) {
      measureHomeBox()
    }
    if (instant) {
      element.setAttribute('data-dock-slot-instant', '')
    } else {
      element.removeAttribute('data-dock-slot-instant')
    }
    element.toggleAttribute('data-dock-slot-away', !open)
    if (instant) {
      void element.offsetWidth
      if (typeof requestAnimationFrame === 'function') {
        slotInstantFrame = requestAnimationFrame(() => {
          slotInstantFrame = 0
          element.removeAttribute('data-dock-slot-instant')
        })
      }
    }
  }

  function applyOptions(opts: ResolvedAkariSearchDockAnchorOptions): void {
    variant.value = opts.variant
    align.value = opts.align
    placeholder.value = opts.placeholder ?? null
    immersive.value = opts.immersive
    showShortcut.value = opts.showShortcut
    background.value = opts.background ?? null
    borderColor.value = opts.borderColor ?? null
    shadow.value = opts.shadow
    elevation.value = opts.elevation ?? null
  }

  function anchorHasRoom(rect: SearchDockRect): boolean {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return false
    }
    const viewportWidth =
      window.visualViewport?.width ?? document.documentElement.clientWidth
    const viewportHeight =
      window.visualViewport?.height ?? window.innerHeight
    const page = document.querySelector<HTMLElement>(getPageSelector())
    const pageRect = page?.getBoundingClientRect() ?? null
    const obstacles = obstacleSelectors
      .flatMap((selector) =>
        Array.from(document.querySelectorAll<HTMLElement>(selector)),
      )
      .filter((element) => {
        const style = getComputedStyle(element)
        return (
          style.visibility !== 'hidden' &&
          style.display !== 'none' &&
          element.getClientRects().length > 0
        )
      })
      .map((element) => {
        const box = element.getBoundingClientRect()
        return {
          left: box.left,
          top: box.top,
          right: box.right,
          bottom: box.bottom,
        }
      })

    return searchDockHasRoom(
      rect,
      { width: viewportWidth, height: viewportHeight },
      pageRect
        ? {
            left: pageRect.left,
            top: pageRect.top,
            right: pageRect.right,
            bottom: pageRect.bottom,
          }
        : null,
      obstacles,
    )
  }

  function currentAnchor(): ResolvedAnchor | null {
    let best: ResolvedAnchor | null = null

    for (const [element, record] of anchors) {
      if (!element.isConnected) continue
      const rect = rectOf(element)
      if (!rect || !anchorHasRoom(rect)) continue

      if (
        !best ||
        record.options.priority > best.options.priority ||
        (record.options.priority === best.options.priority &&
          record.order < anchors.get(best.element)!.order)
      ) {
        best = { element, options: record.options, rect }
      }
    }

    return best
  }

  function writeRect(element: HTMLElement, rect: SearchDockRect): void {
    const viewportWidth =
      window.visualViewport?.width ?? document.documentElement.clientWidth
    const viewportHeight =
      window.visualViewport?.height ?? window.innerHeight
    const width = Math.min(rect.width, Math.max(40, viewportWidth - 16))
    const height = Math.min(rect.height, Math.max(40, viewportHeight - 16))

    element.style.left = `${rect.left}px`
    element.style.top = `${rect.top}px`
    element.style.width = `${width}px`
    element.style.height = `${height}px`
    currentRect = { left: rect.left, top: rect.top, width, height }
  }

  function isAnchored(): boolean {
    return dockElement?.hasAttribute(SEARCH_DOCK_ANCHORED_ATTR) === true
  }

  function dropAnchorNames(): void {
    for (const element of anchors.keys()) {
      element.removeAttribute(SEARCH_DOCK_ANCHOR_ATTR)
    }
  }

  function canPinTo(element: HTMLElement): boolean {
    for (let node: HTMLElement | null = element; node; node = node.parentElement) {
      const position = getComputedStyle(node).position
      if (position === 'sticky' || position === 'fixed') return false
      if (node === document.body) break
    }
    return true
  }

  function attachAnchor(element: HTMLElement | null): boolean {
    const dock = dockElement
    if (!canAnchor || !dock || !element || !element.isConnected) return false

    const rect = rectOf(element)
    if (!rect || !canPinTo(element)) return false

    dropAnchorNames()
    element.setAttribute(SEARCH_DOCK_ANCHOR_ATTR, '')
    for (const property of ['left', 'top', 'width', 'height']) {
      dock.style.removeProperty(property)
    }
    dock.setAttribute(SEARCH_DOCK_ANCHORED_ATTR, '')
    currentRect = rect
    watchAnchorRoom(element)
    return true
  }

  function anchorRoomInset(): string {
    let covered = 0
    for (const selector of obstacleSelectors) {
      for (const node of document.querySelectorAll<HTMLElement>(selector)) {
        const style = getComputedStyle(node)
        if (style.position !== 'sticky' && style.position !== 'fixed') continue
        if (style.visibility === 'hidden' || style.display === 'none') continue
        const rect = node.getBoundingClientRect()
        if (rect.height <= 0) continue
        covered = Math.max(covered, rect.bottom)
      }
    }
    return `-${Math.round(covered)}px 0px 0px 0px`
  }

  function syncAnchorRoomObserver(element: HTMLElement): void {
    if (typeof IntersectionObserver !== 'function') return
    const inset = anchorRoomInset()
    if (
      roomObserver &&
      inset === lastAnchorInset &&
      observedRoomElement === element
    ) {
      return
    }
    roomObserver?.disconnect()
    lastAnchorInset = inset
    observedRoomElement = element
    roomObserver = new IntersectionObserver(onAnchorRoomChange, {
      rootMargin: inset,
      threshold: 0,
    })
    roomObserver.observe(element)
  }

  function watchAnchorRoom(element: HTMLElement): void {
    syncAnchorRoomObserver(element)

    if (typeof ResizeObserver !== 'function') return
    if (!roomSizeObserver) {
      roomSizeObserver = new ResizeObserver(() => {
        if (roomResizeFrame) return
        const run = (): void => {
          roomResizeFrame = 0
          if (isAnchored() && currentElement) {
            syncAnchorRoomObserver(currentElement)
          }
          schedule(true)
        }
        if (typeof requestAnimationFrame === 'function') {
          roomResizeFrame = requestAnimationFrame(run)
        } else {
          run()
        }
      })
    }
    roomSizeObserver.disconnect()
    for (const selector of obstacleSelectors) {
      for (const node of document.querySelectorAll(selector)) {
        roomSizeObserver.observe(node)
      }
    }
  }

  function unwatchAnchorRoom(): void {
    roomObserver?.disconnect()
    roomObserver = null
    roomSizeObserver?.disconnect()
    observedRoomElement = null
    lastAnchorInset = ''
    if (roomResizeFrame) {
      cancelAnimationFrame(roomResizeFrame)
      roomResizeFrame = 0
    }
  }

  function onAnchorRoomChange(entries: IntersectionObserverEntry[]): void {
    if (!isAnchored()) return
    const entry = entries[entries.length - 1]
    if (!entry || entry.target !== currentElement) return
    schedule(entry.isIntersecting)
  }

  function detachAnchor(): void {
    const dock = dockElement
    if (!canAnchor) return
    unwatchAnchorRoom()

    if (dock?.hasAttribute(SEARCH_DOCK_ANCHORED_ATTR)) {
      const anchorAlive = currentElement?.isConnected === true
      const rect = anchorAlive ? (rectOf(dock) ?? currentRect) : currentRect
      dock.removeAttribute(SEARCH_DOCK_ANCHORED_ATTR)
      if (rect) writeRect(dock, rect)
    }

    currentElement?.removeAttribute(SEARCH_DOCK_ANCHOR_ATTR)
  }

  function flightTarget(): SearchDockRect | null {
    if (leaving.value) return homeTargetRect() ?? flightTargetRect

    if (!currentElement) return flightTargetRect

    const rect = rectOf(currentElement)
    if (!rect || !anchorHasRoom(rect)) return null
    return rect
  }

  function stopFlightClock(): void {
    if (flightFrame) {
      cancelAnimationFrame(flightFrame)
      flightFrame = 0
    }
    if (flightTimer) {
      window.clearTimeout(flightTimer)
      flightTimer = 0
    }
  }

  function scheduleFlightStep(): void {
    flightFrame = requestAnimationFrame(stepFlight)
    flightTimer = window.setTimeout(() => stepFlight(performance.now()), 24)
  }

  function cancelFlight(): void {
    stopFlightClock()
    dockElement?.removeAttribute('data-flying')
    flightFrom = null
    flightTargetRect = null
    flightEase = null
    flightDone = null
  }

  function finishFlight(): void {
    stopFlightClock()
    dockElement?.removeAttribute('data-flying')
    dockElement?.removeAttribute('data-morphing')
    const done = flightDone
    flightDone = null
    flightFrom = null
    flightTargetRect = null
    flightEase = null
    if (active.value && !leaving.value) attachAnchor(currentElement)
    done?.()
  }

  function stepFlight(now: number): void {
    stopFlightClock()
    const element = dockElement
    if (!element || !flightFrom || !flightEase) return

    const target = flightTarget()
    if (!target) {
      const wasLeaving = leaving.value
      if (wasLeaving) {
        const home = homeTargetRect() ?? flightTargetRect
        if (home) writeRect(element, home)
        finishFlight()
        return
      }
      cancelFlight()
      if (!search.isOpen.value) deactivate(true)
      return
    }

    const elapsed = now - flightStarted
    if (elapsed >= flightDuration) {
      writeRect(element, target)
      finishFlight()
      return
    }

    const progress = flightEase(elapsed / flightDuration)
    writeRect(element, {
      left: flightFrom.left + (target.left - flightFrom.left) * progress,
      top: flightFrom.top + (target.top - flightFrom.top) * progress,
      width: flightFrom.width + (target.width - flightFrom.width) * progress,
      height: flightFrom.height + (target.height - flightFrom.height) * progress,
    })
    scheduleFlightStep()
  }

  function startFlight(
    rect: SearchDockRect,
    done?: () => void,
    fast = false,
  ): void {
    const element = dockElement
    if (!element) return

    cancelFlight()
    detachAnchor()

    const from = rectOf(element) ?? { ...rect }
    if (sameRect(from, rect)) {
      writeRect(element, rect)
      element.removeAttribute('data-morphing')
      done?.()
      return
    }

    flightFrom = { ...from }
    flightStarted = performance.now()
    flightTargetRect = { ...rect }
    const motion = readFlightMotion({
      fast,
      hostSelector: motionHostSelector,
    })
    flightEase = motion.ease
    flightDuration = motion.duration
    flightDone = done ?? null
    element.setAttribute('data-flying', '')
    scheduleFlightStep()
  }

  function applyRect(
    rect: SearchDockRect,
    animate: boolean,
    done?: () => void,
    fast = false,
  ): void {
    const element = dockElement
    if (!element) return

    if (animate) {
      startFlight(rect, done, fast)
      return
    }

    cancelFlight()
    element.removeAttribute(SEARCH_DOCK_ANCHORED_ATTR)
    writeRect(element, rect)
    element.removeAttribute('data-morphing')
    void element.offsetWidth
    done?.()
  }

  function settleAnchor(element: HTMLElement): void {
    if (isAnchored()) return
    if (settleFrame) cancelAnimationFrame(settleFrame)
    const started = performance.now()

    const tick = () => {
      settleFrame = 0
      if (!active.value || leaving.value || currentElement !== element) return
      if (isAnchored()) return

      if (!flightFrame) {
        const rect = rectOf(element)
        if (rect && (!currentRect || !sameRect(rect, currentRect))) {
          applyRect(rect, false)
        }
      }

      if (performance.now() - started < 1200) {
        settleFrame = requestAnimationFrame(tick)
      }
    }

    settleFrame = requestAnimationFrame(tick)
  }

  async function activate(
    anchor: ResolvedAnchor,
    animate: boolean,
  ): Promise<void> {
    const element = dockElement
    if (!element) return

    const token = ++activationToken
    activationPending = true

    try {
      const wasActive = active.value
      if (!wasActive) {
        measureHomeBox()
      }
      active.value = true
      leaving.value = false
      roomLost = false
      const fly = animate && !prefersReducedMotion()
      if (fly) element.setAttribute('data-morphing', '')
      else element.removeAttribute('data-morphing')
      applyOptions(anchor.options)
      currentElement = anchor.element
      search.setActiveTrigger('dock')

      if (!fly) {
        const parked = attachAnchor(anchor.element)
        if (!parked) applyRect(anchor.rect, false)
        await nextTick()
        if (!active.value || currentElement !== anchor.element) return
        hideHome(true)
        setHomeSlot(false, true)
        if (!parked) {
          attachAnchor(anchor.element)
          settleAnchor(anchor.element)
        }
        return
      }

      if (wasActive) {
        hideHome(true)
        setHomeSlot(false)
        const target = rectOf(anchor.element) ?? anchor.rect
        if (!anchorHasRoom(target)) {
          deactivate(true)
          return
        }
        applyRect(target, true, undefined, true)
        settleAnchor(anchor.element)
        return
      }

      const from = rectOf(homeElement()) ?? anchor.rect
      applyRect(from, false)
      await nextTick()
      if (!active.value || currentElement !== anchor.element) return
      hideHome(true)
      setHomeSlot(false)
      if (!active.value || currentElement !== anchor.element) return

      const target = rectOf(anchor.element) ?? anchor.rect
      if (!anchorHasRoom(target)) {
        deactivate(true)
        return
      }

      applyRect(target, true, undefined, true)
      settleAnchor(anchor.element)
    } finally {
      if (token === activationToken) {
        activationPending = false
        schedule(false)
      }
    }
  }

  function moveTo(rect: SearchDockRect, animate: boolean): void {
    if (animate && !prefersReducedMotion()) {
      applyRect(rect, true)
      return
    }

    if (
      canAnchor &&
      active.value &&
      !leaving.value &&
      currentElement &&
      attachAnchor(currentElement)
    ) {
      currentRect = rect
      return
    }

    applyRect(rect, false)
  }

  function cancelLeave(): void {
    if (leaveTimer) {
      window.clearTimeout(leaveTimer)
      leaveTimer = 0
    }
    if (fadeTimer) {
      window.clearTimeout(fadeTimer)
      fadeTimer = 0
    }
    cancelFlight()
    leaving.value = false
    dockElement?.removeAttribute('data-leaving')
    dockElement?.removeAttribute('data-fading')
    dockElement?.removeAttribute('data-morphing')
    dockElement?.removeAttribute('inert')
  }

  function beginLeaveFade(): void {
    const element = dockElement
    if (!element || !leaving.value) return

    setHomeSlot(true, true)
    element.setAttribute('data-fading', '')
    hideHome(false)
    search.setActiveTrigger('home')
    fadeTimer = window.setTimeout(() => finishLeave(), 120)
  }

  function finishLeave(instantSlot = false): void {
    if (settleFrame) {
      cancelAnimationFrame(settleFrame)
      settleFrame = 0
    }
    if (leaveTimer) {
      window.clearTimeout(leaveTimer)
      leaveTimer = 0
    }
    if (fadeTimer) {
      window.clearTimeout(fadeTimer)
      fadeTimer = 0
    }
    cancelFlight()
    unwatchAnchorRoom()
    active.value = false
    leaving.value = false
    currentElement?.removeAttribute(SEARCH_DOCK_ANCHOR_ATTR)
    dockElement?.removeAttribute(SEARCH_DOCK_ANCHORED_ATTR)
    currentElement = null
    currentRect = null
    dockElement?.removeAttribute('data-leaving')
    dockElement?.removeAttribute('data-fading')
    dockElement?.removeAttribute('data-morphing')
    setHomeSlot(true, instantSlot)
    hideHome(false)
    variant.value = resolveHomeVariant()
    search.setActiveTrigger('home')
  }

  function deactivate(animate: boolean): void {
    const element = dockElement
    if (leaving.value) {
      if (flightFrame || flightTimer || fadeTimer) return
      finishLeave()
      return
    }
    detachAnchor()
    setHomeSlot(true)
    measureHomeBox(false)
    const target = homeTargetRect()
    const fly =
      animate && !leaving.value && !!target && !prefersReducedMotion()

    if (!element || !fly || !target) {
      finishLeave()
      return
    }

    leaving.value = true
    element.setAttribute('data-leaving', '')
    element.setAttribute('data-morphing', '')
    const homeVariant = resolveHomeVariant()
    variant.value =
      variant.value === 'luminous' || homeVariant === 'luminous'
        ? 'luminous'
        : homeVariant
    align.value = 'start'
    placeholder.value = null
    immersive.value = false
    showShortcut.value = true
    background.value = null
    borderColor.value = null
    shadow.value = true
    elevation.value = null
    applyRect(target, true, beginLeaveFade)

    if (leaveTimer) window.clearTimeout(leaveTimer)
    leaveTimer = window.setTimeout(
      () => {
        leaveTimer = 0
        if (!leaving.value) return
        if (dockElement?.hasAttribute('data-fading')) return
        const home = homeTargetRect()
        if (home && dockElement) writeRect(dockElement, home)
        beginLeaveFade()
      },
      Math.max(flightDuration, 480) + 420,
    )
  }

  function sync(animate: boolean): void {
    if (!mounted || activationPending || search.isOpen.value) return
    syncHomeVariantObserver()

    if (currentElement && !currentElement.isConnected) {
      currentElement = null
      currentRect = null
      detachAnchor()
    }

    const anchor = currentAnchor()

    if (!anchor) {
      if (anchors.size > 0) roomLost = true
      if (active.value && !leaving.value) deactivate(true)
      else if (!active.value) {
        setHomeSlot(true)
        hideHome(false)
      }
      return
    }

    if (!active.value) {
      void activate(anchor, animate || roomLost)
      return
    }

    if (leaving.value) {
      cancelLeave()
      currentElement = anchor.element
      search.setActiveTrigger('dock')
      hideHome(true)
      setHomeSlot(false)
      void activate(anchor, true)
      return
    }

    const sameElement = currentElement === anchor.element
    const changed =
      !sameElement ||
      variant.value !== anchor.options.variant ||
      align.value !== anchor.options.align ||
      placeholder.value !== (anchor.options.placeholder ?? null) ||
      immersive.value !== anchor.options.immersive ||
      showShortcut.value !== anchor.options.showShortcut ||
      background.value !== (anchor.options.background ?? null) ||
      borderColor.value !== (anchor.options.borderColor ?? null) ||
      shadow.value !== anchor.options.shadow ||
      elevation.value !== (anchor.options.elevation ?? null)

    currentElement = anchor.element
    if (changed && animate && !prefersReducedMotion()) {
      dockElement?.setAttribute('data-morphing', '')
    }
    if (changed && !animate) {
      dockElement?.removeAttribute('data-morphing')
    }
    applyOptions(anchor.options)

    if (isAnchored() && sameElement) {
      currentRect = anchor.rect
      return
    }

    if (changed) {
      moveTo(anchor.rect, animate)
      return
    }

    if (flightFrame) return
    if (!currentRect || !sameRect(currentRect, anchor.rect)) {
      moveTo(anchor.rect, animate)
    }
  }

  function flushSchedule(): void {
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    if (scheduleTimer) {
      window.clearTimeout(scheduleTimer)
      scheduleTimer = 0
    }
    const next = pendingAnimate
    pendingAnimate = false
    sync(next)
  }

  function schedule(animate: boolean): void {
    if (!mounted) return
    pendingAnimate = pendingAnimate || animate
    if (frame || scheduleTimer) return

    frame = requestAnimationFrame(flushSchedule)
    scheduleTimer = window.setTimeout(flushSchedule, 24)
  }

  function onScroll(): void {
    if (search.isOpen.value) return
    if (!active.value && !leaving.value && anchors.size === 0) return

    if (leaving.value) {
      if (flightFrame || currentAnchor()) schedule(true)
      return
    }

    if (flightFrame) return
    if (isAnchored()) return

    if (active.value) {
      sync(false)
      return
    }
    schedule(false)
  }

  function onResize(): void {
    measureHomeBox(false)
    if (leaving.value && dockElement?.hasAttribute('data-fading')) {
      finishLeave()
      return
    }
    if (!active.value && anchors.size === 0) return
    schedule(false)
  }

  function registerAnchor(
    element: HTMLElement,
    anchorOptions?: AkariSearchDockAnchorOptions,
  ): () => void {
    anchorOrder += 1
    anchors.set(element, {
      options: normalizeSearchDockAnchor(anchorOptions),
      order: anchorOrder,
    })
    anchorObserver?.observe(element)
    if (leaving.value) sync(navigated || !initialPlacement)
    else schedule(navigated || !initialPlacement)

    return () => {
      if (currentElement === element) detachAnchor()
      element.removeAttribute(SEARCH_DOCK_ANCHOR_ATTR)
      anchors.delete(element)
      anchorObserver?.unobserve(element)
      if (currentElement === element) currentElement = null
      schedule(navigated || !initialPlacement)
    }
  }

  function updateAnchor(
    element: HTMLElement,
    anchorOptions?: AkariSearchDockAnchorOptions,
  ): void {
    const record = anchors.get(element)
    if (!record) return

    record.options = normalizeSearchDockAnchor(anchorOptions)
    schedule(active.value)
  }

  const api: AkariSearchDockApi = {
    active: readonly(active),
    variant: readonly(variant),
    align: readonly(align),
    placeholder: readonly(placeholder),
    immersive: readonly(immersive),
    showShortcut: readonly(showShortcut),
    background: readonly(background),
    borderColor: readonly(borderColor),
    shadow: readonly(shadow),
    elevation: readonly(elevation),
    leaving: readonly(leaving),
    setDockElement(element: HTMLElement | null): void {
      dockElement = element
      if (element && active.value) {
        const pinned =
          canAnchor && currentElement && !leaving.value
            ? attachAnchor(currentElement)
            : false
        if (!pinned && currentRect) applyRect(currentRect, false)
      }
      if (element) schedule(false)
    },
    registerAnchor,
    updateAnchor,
  }

  let stopBeforeNavigate: (() => void) | undefined
  let stopContentUpdated: (() => void) | undefined

  if (getCurrentInstance()) {
    onMounted(() => {
      mounted = true

      syncHomeVariantObserver()
      measureHomeBox()
      sync(false)
      initialPlacement = false
      void document.fonts?.ready.then(() => {
        if (!navigated) schedule(false)
      })

      document.addEventListener('scroll', onScroll, {
        capture: true,
        passive: true,
      })
      window.addEventListener('resize', onResize, { passive: true })
      window.visualViewport?.addEventListener('scroll', onScroll)
      window.visualViewport?.addEventListener('resize', onResize)
    })

    watch(
      routePath,
      (path) => {
        if (!mounted) return
        navigated = true
        surfaceToken += 1
        if (path !== lastPath) {
          lastPath = path
          if (active.value && !leaving.value && !search.isOpen.value) {
            deactivate(true)
          }
          if (navigationTimer) window.clearTimeout(navigationTimer)
          navigationTimer = window.setTimeout(() => {
            navigationTimer = 0
            schedule(true)
          }, 1200)
        }
        schedule(true)
      },
      { flush: 'sync' },
    )

    watch(
      () => search.isOpen.value,
      (open) => {
        if (open) {
          if (leaving.value) finishLeave(true)
        } else {
          schedule(true)
        }
      },
      { flush: 'sync' },
    )

    if (homePreset) {
      watch(
        () => homePreset.value.variant,
        (next) => {
          if (!active.value && !leaving.value) {
            variant.value = next ?? resolveHomeVariant()
          }
        },
        { flush: 'post' },
      )
    }

    stopBeforeNavigate = onBeforeNavigate(() => {
      if (active.value && !leaving.value && !search.isOpen.value) {
        deactivate(true)
      }
    })

    if (options.onContentUpdated) {
      const cleanup = options.onContentUpdated(() => {
        if (!mounted) return
        if (!navigated) {
          schedule(false)
          return
        }

        const token = ++surfaceToken
        void nextTick().then(() => {
          if (!mounted || token !== surfaceToken) return
          if (navigationTimer) {
            window.clearTimeout(navigationTimer)
            navigationTimer = 0
          }
          sync(true)
        })
      })
      if (typeof cleanup === 'function') {
        stopContentUpdated = cleanup
      }
    }

    onUnmounted(() => {
      mounted = false
      anchors.clear()
      anchorObserver?.disconnect()
      unwatchAnchorRoom()
      roomSizeObserver?.disconnect()
      roomSizeObserver = null
      homeVariantObserver?.disconnect()
      homeVariantObserver = null
      observedHomeElement = null
      if (frame) cancelAnimationFrame(frame)
      if (scheduleTimer) window.clearTimeout(scheduleTimer)
      if (settleFrame) cancelAnimationFrame(settleFrame)
      if (slotInstantFrame) cancelAnimationFrame(slotInstantFrame)
      stopFlightClock()
      cancelFlight()
      if (leaveTimer) window.clearTimeout(leaveTimer)
      if (fadeTimer) window.clearTimeout(fadeTimer)
      if (navigationTimer) window.clearTimeout(navigationTimer)
      stopBeforeNavigate?.()
      stopContentUpdated?.()
      if (typeof document !== 'undefined') {
        document.removeEventListener('scroll', onScroll, { capture: true })
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', onResize)
        window.visualViewport?.removeEventListener('scroll', onScroll)
        window.visualViewport?.removeEventListener('resize', onResize)
      }
      setHomeSlot(true)
      hideHome(false)
      search.setActiveTrigger('home')
    })

    provide(AKARI_SEARCH_DOCK_KEY, api)
  }

  return api
}

export function useOptionalSearchDock(): AkariSearchDockApi | null {
  return getCurrentInstance() ? inject(AKARI_SEARCH_DOCK_KEY, null) : null
}

export function useSearchDock(): AkariSearchDockApi {
  const api = useOptionalSearchDock()
  if (!api) {
    throw new Error(
      '[akari-ui-components] useSearchDock() must be called inside a component with provideSearchDock().',
    )
  }
  return api
}
