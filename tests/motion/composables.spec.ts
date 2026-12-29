// @vitest-environment happy-dom
import { computed, createApp, createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_LIT_SELECTOR,
  DEFAULT_RIM_FADE_MS,
  DEFAULT_RIM_FAST_SPEED_PX_S,
  DEFAULT_RIM_SLOW_SPEED_PX_S,
  DEFAULT_SOFT_RADIUS_PX,
  LIGHT_SCOPE_ATTRIBUTE,
  LIGHT_SETTLE_ATTRIBUTE,
  LIGHT_SETTLE_FADE_MS_VAR,
  LIT_ACTIVE_ATTRIBUTE,
  LIT_HOVER_ATTRIBUTE,
  POINTER_HOVER_ATTRIBUTE,
  VT_CAPTURING_ATTRIBUTE,
  useContainerTransform,
  usePointerLight,
  useTabIndicator,
} from '../../src/motion'
import {
  M3E_ENERGY_LIT_SELECTOR,
  parseCssColorToOklab,
} from '../../src/motion/usePointerLight'

const cleanups: Array<() => void> = []

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.()
  document.documentElement.removeAttribute(POINTER_HOVER_ATTRIBUTE)
  document.documentElement.removeAttribute('data-custom-hover')
  document.documentElement.removeAttribute(VT_CAPTURING_ATTRIBUTE)
  document.documentElement.removeAttribute(LIGHT_SETTLE_ATTRIBUTE)
  document.documentElement.style.removeProperty(LIGHT_SETTLE_FADE_MS_VAR)
  vi.restoreAllMocks()
})

describe('useTabIndicator', () => {
  it('applies FLIP transform and uses non-overshoot easing when landing on edge tabs', async () => {
    const current = ref(1)
    const bar = ref<HTMLElement | null>(null)
    const indicatorEl = ref<HTMLElement | null>(null)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          useTabIndicator(bar, () => current.value, {
            indicatorSelector: '.ind',
            tabSelector: '.tab',
          })
          return () =>
            h('div', { ref: bar }, [
              h('div', { class: 'tab' }),
              h('div', { class: 'tab' }),
              h('div', { class: 'tab' }),
              h('div', { class: 'ind', ref: indicatorEl }),
            ])
        },
      }),
    )
    app.mount(host)
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    const ind = indicatorEl.value!
    let left = 100
    let width = 80
    ind.getBoundingClientRect = () =>
      ({ left, top: 0, width, height: 40, right: left + width, bottom: 40 }) as DOMRect

    // Move to middle-to-edge (index 0)
    current.value = 0
    await Promise.resolve()
    left = 0
    width = 100
    await nextTick()

    expect(ind.style.transitionTimingFunction).toContain('cubic-bezier')
    expect(ind.style.transform).toBe('')
    expect(ind.style.transition).toBe('')

    // Move to interior tab (index 1) -> clears inline timing function
    left = 120
    width = 60
    current.value = 1
    await Promise.resolve()
    left = 200
    width = 60
    await nextTick()
    expect(ind.style.transitionTimingFunction).toBe('')
  })
})

describe('usePointerLight', () => {
  it('is SSR-safe and exposes default constants', async () => {
    expect(POINTER_HOVER_ATTRIBUTE).toBe('data-akari-hover')
    expect(LIT_ACTIVE_ATTRIBUTE).toBe('data-akari-lit-active')
    expect(LIT_HOVER_ATTRIBUTE).toBe('data-akari-lit-hover')
    expect(DEFAULT_LIT_SELECTOR).toBe(`[data-akari-lit], ${M3E_ENERGY_LIT_SELECTOR}`)
    expect(DEFAULT_SOFT_RADIUS_PX).toBe(210)

    const App = defineComponent({
      setup() {
        const surface = ref<HTMLElement | null>(null)
        usePointerLight(surface)
        return () => h('div', { ref: surface })
      },
    })
    const html = await renderToString(createSSRApp(App))
    expect(html).toContain('<div')
  })

  it('writes batched --akari-light-x/y coordinates on rAF, toggles hover attr only for mouse/pen, and cleans up', async () => {
    const rafCallbacks: FrameRequestCallback[] = []
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })

    const surface = ref<HTMLElement | null>(null)
    const outer = ref<HTMLElement | null>(null)
    const inner = ref<HTMLElement | null>(null)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, {
            selector: '[data-custom-lit]',
            hoverAttribute: 'data-custom-hover',
            leaveDecayMs: 0,
            rimFadeMs: 0,
          })
          return () =>
            h('div', { ref: surface }, [
              h('div', { ref: outer, 'data-custom-lit': '' }, [
                h('div', { ref: inner, 'data-custom-lit': '' }),
              ]),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()

    const outerRectSpy = vi.fn(
      () => ({ left: 10, top: 20, width: 200, height: 100, right: 210, bottom: 120 }) as DOMRect,
    )
    const innerRectSpy = vi.fn(
      () => ({ left: 50, top: 60, width: 100, height: 40, right: 150, bottom: 100 }) as DOMRect,
    )
    outer.value!.getBoundingClientRect = outerRectSpy
    inner.value!.getBoundingClientRect = innerRectSpy

    // Touch input clears hover attribute and does not schedule rAF
    const makePointerEvent = (type: string, pointerType: string, x: number, y: number) => {
      const ev = new Event(type, { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: pointerType })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    window.dispatchEvent(makePointerEvent('pointermove', 'mouse', 0, 0))
    expect(document.documentElement.hasAttribute('data-custom-hover')).toBe(true)

    window.dispatchEvent(makePointerEvent('pointerdown', 'touch', 0, 0))
    expect(document.documentElement.hasAttribute('data-custom-hover')).toBe(false)

    inner.value!.dispatchEvent(makePointerEvent('pointermove', 'touch', 100, 90))
    expect(rafCallbacks.length).toBe(0)

    // Mouse/pen move near edge writes contour rim-glow coordinates in rAF
    inner.value!.dispatchEvent(makePointerEvent('pointermove', 'pen', 100, 90))
    expect(rafCallbacks.length).toBe(1)
    rafCallbacks.shift()!(16)

    expect(inner.value!.style.getPropertyValue('--akari-light-x')).toBe('50px')
    expect(inner.value!.style.getPropertyValue('--akari-light-y')).toBe('30px')
    expect(inner.value!.style.getPropertyValue('--akari-light-edge-x')).toBe('50px')
    expect(inner.value!.style.getPropertyValue('--akari-light-edge-y')).toBe('40px')
    expect(outer.value!.style.getPropertyValue('--akari-light-x')).toBe('90px')
    expect(outer.value!.style.getPropertyValue('--akari-light-y')).toBe('70px')
    expect(Number.parseInt(inner.value!.style.getPropertyValue('--akari-light-alpha'), 10)).toBeGreaterThan(0)
    expect(Number.parseInt(inner.value!.style.getPropertyValue('--akari-light-alpha'), 10)).toBeLessThanOrEqual(78)
    expect(Number.parseInt(outer.value!.style.getPropertyValue('--akari-light-alpha'), 10)).toBeGreaterThan(0)
    expect(Number.parseInt(outer.value!.style.getPropertyValue('--akari-light-alpha'), 10)).toBeLessThanOrEqual(78)
    expect(inner.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(outer.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(outerRectSpy).toHaveBeenCalledTimes(1)
    expect(innerRectSpy).toHaveBeenCalledTimes(1)

    // Subsequent frame outside outer left edge clamps edge coordinates and reuses cached rects
    surface.value!.dispatchEvent(makePointerEvent('pointermove', 'mouse', -10, 70))
    expect(rafCallbacks.length).toBe(1)
    rafCallbacks.shift()!(32)

    expect(outer.value!.style.getPropertyValue('--akari-light-x')).toBe('-20px')
    expect(outer.value!.style.getPropertyValue('--akari-light-y')).toBe('50px')
    expect(outer.value!.style.getPropertyValue('--akari-light-edge-x')).toBe('0px')
    expect(outer.value!.style.getPropertyValue('--akari-light-edge-y')).toBe('50px')
    expect(outer.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(outerRectSpy).toHaveBeenCalledTimes(1)
    expect(innerRectSpy).toHaveBeenCalledTimes(1)

    // Pauses scheduling while View Transition capturing is active
    document.documentElement.setAttribute('data-akari-vt-capturing', '')
    inner.value!.dispatchEvent(makePointerEvent('pointermove', 'mouse', 120, 80))
    expect(rafCallbacks.length).toBe(0)
    document.documentElement.removeAttribute('data-akari-vt-capturing')

    // Proximity outside outer resets cleanly on pointerleave
    surface.value!.dispatchEvent(new Event('pointerleave'))
    expect(inner.value!.style.getPropertyValue('--akari-light-alpha')).toBe('0%')
    expect(outer.value!.style.getPropertyValue('--akari-light-alpha')).toBe('0%')
    expect(inner.value!.style.getPropertyValue('--akari-light-opacity')).toBe('0')
    expect(inner.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(outer.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)

    // Pending rAF is cancelled and hover attribute removed on unmount
    inner.value!.dispatchEvent(makePointerEvent('pointermove', 'mouse', 120, 80))
    expect(rafCallbacks.length).toBe(1)

    app.unmount()
    host.remove()
    expect(cancelSpy).toHaveBeenCalled()
    expect(document.documentElement.hasAttribute('data-custom-hover')).toBe(false)
  })

  it('deactivates edge rim sweep in the deep interior of a large surface', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const big = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { rimFadeMs: 0 })
          return () =>
            h('div', { ref: surface }, [h('div', { ref: big, 'data-akari-lit': 'custom' })])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    big.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 600, height: 400, right: 600, bottom: 400 }) as DOMRect

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    // Brush top edge -> world-space soft glow stays 1 while rim sweep peaks
    big.value!.dispatchEvent(makeMove(300, 4))
    rafCallbacks.shift()!(16)
    expect(big.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(big.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(big.value!.style.getPropertyValue('--akari-light-soft')).toBe('1')
    expect(big.value!.style.getPropertyValue('--akari-light-edge-y')).toBe('0px')

    // Move to dead center -> rim sweep turns off cleanly while soft hover glow stays 1
    big.value!.dispatchEvent(makeMove(300, 200))
    rafCallbacks.shift()!(32)
    expect(big.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(big.value!.style.getPropertyValue('--akari-light-soft')).toBe('1')
    expect(big.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(big.value!.style.getPropertyValue('--akari-light-alpha')).toBe('0%')

    // Move 20px outside top edge -> soft glow remains 1 for cross-boundary continuity
    surface.value!.dispatchEvent(makeMove(300, -20))
    rafCallbacks.shift()!(48)
    expect(big.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(big.value!.style.getPropertyValue('--akari-light-soft')).toBe('1')
    expect(big.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)

    // Move 240px outside (> softRadiusPx) -> both channels turn off cleanly
    surface.value!.dispatchEvent(makeMove(300, -240))
    rafCallbacks.shift()!(64)
    expect(big.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(big.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(big.value!.style.getPropertyValue('--akari-light-soft')).toBe('0')

    // Re-enter and leave surface -> default smooth decay clears both channels once elapsed
    big.value!.dispatchEvent(makeMove(300, 4))
    rafCallbacks.shift()!(80)
    surface.value!.dispatchEvent(new Event('pointerleave'))
    expect(rafCallbacks.length).toBe(1)
    // Start frame (t = 0)
    rafCallbacks.shift()!(100)
    expect(big.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    // Mid-decay frame (t = 80 / 160 = 0.5 -> smoothstep = 0.5 -> factor = 0.5)
    rafCallbacks.shift()!(180)
    expect(big.value!.style.getPropertyValue('--akari-light-soft')).toBe('0.5')
    // Final frame (t >= 160ms)
    rafCallbacks.shift()!(270)
    expect(big.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(big.value!.style.getPropertyValue('--akari-light-soft')).toBe('0')
  })

  it('cancels leave decay immediately on pointermove and resets stale attrs when data-akari-lit is removed', async () => {
    const rafCallbacks: FrameRequestCallback[] = []
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })

    const surface = ref<HTMLElement | null>(null)
    const card = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { leaveDecayMs: 160 })
          return () =>
            h('div', { ref: surface }, [h('div', { ref: card, 'data-akari-lit': 'custom' })])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    card.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 }) as DOMRect

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    // Light the card near its top edge
    card.value!.dispatchEvent(makeMove(100, 4))
    rafCallbacks.shift()!(16)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)

    // Leave starts decay; returning mid-decay cancels it without clearing attributes
    surface.value!.dispatchEvent(new Event('pointerleave'))
    expect(rafCallbacks.length).toBe(1)
    card.value!.dispatchEvent(makeMove(100, 8))
    expect(cancelSpy).toHaveBeenCalled()
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    rafCallbacks.shift()!(32)
    rafCallbacks.length = 0

    // Seed bleed-mix to confirm rebuildTracked resets every intensity variable
    card.value!.style.setProperty('--akari-light-bleed-mix', '24%')

    // Removing data-akari-lit triggers MutationObserver -> rebuildTracked()
    card.value!.removeAttribute('data-akari-lit')
    await Promise.resolve()
    await nextTick()

    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(card.value!.style.getPropertyValue('--akari-light-alpha')).toBe('0%')
    expect(card.value!.style.getPropertyValue('--akari-light-opacity')).toBe('0')
    expect(card.value!.style.getPropertyValue('--akari-light-soft')).toBe('0')
    expect(card.value!.style.getPropertyValue('--akari-light-bleed-mix')).toBe('0%')
  })

  it('conserves total luminous flux when pointer sits between multiple adjacent cards', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const cards = [ref<HTMLElement | null>(null), ref<HTMLElement | null>(null), ref<HTMLElement | null>(null), ref<HTMLElement | null>(null)]
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface)
          return () =>
            h(
              'div',
              { ref: surface },
              cards.map((r) => h('div', { ref: r, 'data-akari-lit': 'custom' })),
            )
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    const boxes: DOMRect[] = [
      { left: 0, top: 0, width: 200, height: 150, right: 200, bottom: 150 } as DOMRect,
      { left: 216, top: 0, width: 200, height: 150, right: 416, bottom: 150 } as DOMRect,
      { left: 0, top: 166, width: 200, height: 150, right: 200, bottom: 316 } as DOMRect,
      { left: 216, top: 166, width: 200, height: 150, right: 416, bottom: 316 } as DOMRect,
    ]
    cards.forEach((r, i) => {
      const rect = boxes[i]!
      r.value!.getBoundingClientRect = () => rect
    })

    const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
    Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
    Object.defineProperty(ev, 'clientX', { value: 208 })
    Object.defineProperty(ev, 'clientY', { value: 158 })
    surface.value!.dispatchEvent(ev)
    rafCallbacks.shift()!(16)

    let sumOpacity = 0
    for (const r of cards) {
      expect(r.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
      const op = Number.parseFloat(r.value!.style.getPropertyValue('--akari-light-opacity'))
      expect(op).toBeLessThan(0.35)
      sumOpacity += op
    }
    expect(sumOpacity).toBeLessThanOrEqual(1.05)
  })

  it('prevents an ancestor lit container from stealing perimeter flux from active descendants', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const ancestor = ref<HTMLElement | null>(null)
    const child = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface)
          return () =>
            h(
              'div',
              { ref: surface },
              [
                h('article', { ref: ancestor, 'data-akari-lit': 'custom' }, [
                  h('div', { ref: child, 'data-akari-lit': 'custom' }),
                ]),
              ],
            )
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    ancestor.value!.getBoundingClientRect = () =>
      ({ left: 100, top: 100, width: 800, height: 600, right: 900, bottom: 700 }) as DOMRect
    child.value!.getBoundingClientRect = () =>
      ({ left: 110, top: 110, width: 400, height: 300, right: 510, bottom: 410 }) as DOMRect

    const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
    Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
    Object.defineProperty(ev, 'clientX', { value: 110 })
    Object.defineProperty(ev, 'clientY', { value: 260 })
    surface.value!.dispatchEvent(ev)
    const firstCb = rafQueue.values().next().value!
    rafQueue.clear()
    firstCb(16)

    const childOpacity = Number.parseFloat(
      child.value!.style.getPropertyValue('--akari-light-opacity'),
    )
    const ancestorOpacity = Number.parseFloat(
      ancestor.value!.style.getPropertyValue('--akari-light-opacity'),
    )
    expect(childOpacity).toBeGreaterThan(0.95)
    expect(ancestorOpacity).toBeGreaterThan(0.8)
  })

  it('scales rim spot axes and trigger reach proportionally on narrow strip containers', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const strip = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { rimFadeMs: 0 })
          return () =>
            h('div', { ref: surface }, [h('div', { ref: strip, 'data-akari-lit': 'custom' })])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    strip.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 840, height: 44, right: 840, bottom: 44 }) as DOMRect

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    // Top edge -> proportional elliptical axes (rx=136, ry=40) and full opacity
    strip.value!.dispatchEvent(makeMove(420, 0))
    rafCallbacks.shift()!(16)
    expect(strip.value!.style.getPropertyValue('--akari-light-rx')).toBe('136px')
    expect(strip.value!.style.getPropertyValue('--akari-light-ry')).toBe('40px')
    expect(strip.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(strip.value!.style.getPropertyValue('--akari-light-opacity')).toBe('1')

    // 18px inside and vertical midpoint -> stays smoothly active (no narrow-strip shutoff cliff)
    strip.value!.dispatchEvent(makeMove(420, 18))
    rafCallbacks.shift()!(32)
    expect(strip.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(Number.parseFloat(strip.value!.style.getPropertyValue('--akari-light-opacity'))).toBeGreaterThanOrEqual(0.75)

    strip.value!.dispatchEvent(makeMove(420, 22))
    rafCallbacks.shift()!(48)
    expect(strip.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(Number.parseFloat(strip.value!.style.getPropertyValue('--akari-light-opacity'))).toBeGreaterThanOrEqual(0.75)

    // 45px above top edge (> proportional outerReach 42px) -> rim sweep turns off
    surface.value!.dispatchEvent(makeMove(420, -45))
    rafCallbacks.shift()!(64)
    expect(strip.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
  })

  it('ramps rim sweep smoothly without sudden jumps near edges or across nested child borders', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const outer = ref<HTMLElement | null>(null)
    const inner = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { rimFadeMs: 0 })
          return () =>
            h('div', { ref: surface }, [
              h('div', { ref: outer, 'data-akari-lit': 'custom' }, [
                h('div', { ref: inner, 'data-akari-lit': 'custom' }),
              ]),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    // 1. Single-surface 8-stop approach & interior traverse
    outer.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 600, height: 320, right: 600, bottom: 320 }) as DOMRect
    inner.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 1000, width: 0, height: 0, right: 0, bottom: 1000 }) as DOMRect

    const ys = [-80, -60, -40, -24, -10, 0, 10, 24]
    const opacities: number[] = []
    ys.forEach((y, idx) => {
      const target = y >= 0 ? outer.value! : surface.value!
      target.dispatchEvent(makeMove(300, y))
      rafCallbacks.shift()!((idx + 1) * 16)
      opacities.push(Number.parseFloat(outer.value!.style.getPropertyValue('--akari-light-opacity')))
    })

    // Monotonic approach from -80 -> 0
    for (let i = 1; i <= 5; i += 1) {
      expect(opacities[i]!).toBeGreaterThanOrEqual(opacities[i - 1]!)
    }
    // Bounded step delta across adjacent stops (max analytical delta of (1-x^2)^2 over 20/88 is ~0.35)
    for (let i = 1; i < opacities.length; i += 1) {
      expect(Math.abs(opacities[i]! - opacities[i - 1]!)).toBeLessThanOrEqual(0.35)
    }
    // Flat Gaussian crest around border (-10 -> 0 -> +10)
    expect(Math.abs(opacities[5]! - opacities[4]!)).toBeLessThanOrEqual(0.035)
    expect(Math.abs(opacities[6]! - opacities[5]!)).toBeLessThanOrEqual(0.035)

    // 2. Crossing 1px over a nested child border produces no DOM-target step jump
    outer.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 600, height: 400, right: 600, bottom: 400 }) as DOMRect
    inner.value!.getBoundingClientRect = () =>
      ({ left: 40, top: 40, width: 520, height: 160, right: 560, bottom: 200 }) as DOMRect
    window.dispatchEvent(new Event('resize'))

    outer.value!.dispatchEvent(makeMove(300, 39.5))
    rafCallbacks.shift()!(200)
    const outerBefore = Number.parseFloat(outer.value!.style.getPropertyValue('--akari-light-opacity'))
    const innerBefore = Number.parseFloat(inner.value!.style.getPropertyValue('--akari-light-opacity'))

    inner.value!.dispatchEvent(makeMove(300, 40.5))
    rafCallbacks.shift()!(216)
    const outerAfter = Number.parseFloat(outer.value!.style.getPropertyValue('--akari-light-opacity'))
    const innerAfter = Number.parseFloat(inner.value!.style.getPropertyValue('--akari-light-opacity'))

    expect(innerBefore).toBeGreaterThan(0.2)
    expect(outerBefore).toBeGreaterThan(0.2)
    expect(Math.abs(outerAfter - outerBefore)).toBeLessThan(0.02)
    expect(Math.abs(innerAfter - innerBefore)).toBeLessThan(0.02)
  })

  it('parses CSS color formats into perceptual OKLab coordinates', () => {
    const hex = parseCssColorToOklab('#d0bcff')
    const rgb = parseCssColorToOklab('rgb(208, 188, 255)')
    const srgb = parseCssColorToOklab('color(srgb 0.8157 0.7373 1)')
    const oklab = parseCssColorToOklab('oklab(0.75 -0.1 0.05)')
    const oklch = parseCssColorToOklab('oklch(75% 0.12 180deg)')
    const withNone = parseCssColorToOklab('oklab(0.7 none 0.08)')
    const srgbNone = parseCssColorToOklab('color(srgb none 0.5 1)')

    expect(hex).not.toBeNull()
    expect(rgb).not.toBeNull()
    expect(srgb).not.toBeNull()
    expect(hex!.L).toBeCloseTo(rgb!.L, 3)
    expect(hex!.a).toBeCloseTo(rgb!.a, 3)
    expect(hex!.b).toBeCloseTo(rgb!.b, 3)
    expect(hex!.L).toBeCloseTo(srgb!.L, 3)
    expect(oklab).toEqual({ L: 0.75, a: -0.1, b: 0.05 })
    expect(oklch!.L).toBeCloseTo(0.75, 3)
    expect(oklch!.a).toBeCloseTo(-0.12, 3)
    expect(oklch!.b).toBeCloseTo(0, 3)
    expect(withNone).toEqual({ L: 0.7, a: 0, b: 0.08 })
    expect(srgbNone).not.toBeNull()
    expect(parseCssColorToOklab('')).toBeNull()
    expect(parseCssColorToOklab('not-a-color')).toBeNull()
  })

  it('blends distinct adjacent surface colors via OKLab and caches computed color reads', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const cardA = ref<HTMLElement | null>(null)
    const cardB = ref<HTMLElement | null>(null)
    const cardSame = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { rimFadeMs: 0 })
          return () =>
            h('div', { ref: surface }, [
              h('div', { ref: cardA, 'data-akari-lit': 'custom' }),
              h('div', { ref: cardB, 'data-akari-lit': 'custom' }),
              h('div', { ref: cardSame, 'data-akari-lit': 'custom' }),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    cardA.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 150, right: 200, bottom: 150 }) as DOMRect
    cardB.value!.getBoundingClientRect = () =>
      ({ left: 220, top: 0, width: 200, height: 150, right: 420, bottom: 150 }) as DOMRect
    cardSame.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 1000, width: 200, height: 150, right: 200, bottom: 1150 }) as DOMRect

    cardA.value!.style.setProperty('--akari-energy-source', '#d0bcff')
    cardB.value!.style.setProperty('--akari-energy-source', '#4fd8eb')

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    // Sit in the 20px gap between distinct-color Card A & Card B -> mutual ~48% bleed
    surface.value!.dispatchEvent(makeMove(210, 75))
    rafCallbacks.shift()!(16)

    const mixA = Number.parseInt(cardA.value!.style.getPropertyValue('--akari-light-bleed-mix'), 10)
    const mixB = Number.parseInt(cardB.value!.style.getPropertyValue('--akari-light-bleed-mix'), 10)
    expect(mixA).toBeGreaterThanOrEqual(40)
    expect(mixA).toBeLessThanOrEqual(54)
    expect(mixB).toBeGreaterThanOrEqual(40)
    expect(mixB).toBeLessThanOrEqual(54)
    expect(cardA.value!.style.getPropertyValue('--akari-light-bleed')).toMatch(/^oklab\(/)
    expect(cardB.value!.style.getPropertyValue('--akari-light-bleed')).toMatch(/^oklab\(/)
    expect(cardA.value!.style.getPropertyValue('--akari-light-bleed')).not.toBe(
      cardB.value!.style.getPropertyValue('--akari-light-bleed'),
    )

    // Move slowly far inside Card A (> 112px from Card B, <= 450 px/s) -> bleed resets cleanly to 0%
    cardA.value!.dispatchEvent(makeMove(40, 75))
    rafCallbacks.shift()!(500)
    expect(cardA.value!.style.getPropertyValue('--akari-light-bleed-mix')).toBe('0%')

    // Same-color neighbors perform zero bleed writes (separate mount to start with fresh color cache)
    const host2 = document.createElement('div')
    document.body.appendChild(host2)
    const surface2 = ref<HTMLElement | null>(null)
    const sameA = ref<HTMLElement | null>(null)
    const sameB = ref<HTMLElement | null>(null)
    const app2 = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface2)
          return () =>
            h('div', { ref: surface2 }, [
              h('div', { ref: sameA, 'data-akari-lit': 'custom' }),
              h('div', { ref: sameB, 'data-akari-lit': 'custom' }),
            ])
        },
      }),
    )
    app2.mount(host2)
    await nextTick()
    cleanups.push(() => {
      app2.unmount()
      host2.remove()
    })

    sameA.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 150, right: 200, bottom: 150 }) as DOMRect
    sameB.value!.getBoundingClientRect = () =>
      ({ left: 220, top: 0, width: 200, height: 150, right: 420, bottom: 150 }) as DOMRect

    const computedMock = vi.spyOn(window, 'getComputedStyle').mockImplementation(
      () =>
        ({
          getPropertyValue: (prop: string) => (prop === '--akari-energy-probe' ? '#d0bcff' : ''),
        }) as CSSStyleDeclaration,
    )

    surface2.value!.dispatchEvent(makeMove(209, 75))
    rafCallbacks.shift()!(48)
    const callsAfterFirst = computedMock.mock.calls.length
    expect(callsAfterFirst).toBe(2)
    expect(sameA.value!.style.getPropertyValue('--akari-light-bleed-mix')).toBe('')
    expect(sameB.value!.style.getPropertyValue('--akari-light-bleed-mix')).toBe('')

    // Subsequent frame reuses color cache (zero extra getComputedStyle calls)
    surface2.value!.dispatchEvent(makeMove(211, 75))
    rafCallbacks.shift()!(64)
    expect(computedMock.mock.calls.length).toBe(callsAfterFirst)
  })

  it('suppresses light during capturing/flight/hold and smoothly ramps back on fade for stationary, moving, and leaving pointers', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const card = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { leaveDecayMs: 0 })
          return () =>
            h('div', { ref: surface }, [h('div', { ref: card, 'data-akari-lit': 'custom' })])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    card.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 }) as DOMRect

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    const flushObservers = async () => {
      await Promise.resolve()
      await nextTick()
    }

    // 1. Light up card near top edge (stationary pointer at 100, 4).
    card.value!.dispatchEvent(makeMove(100, 4))
    rafCallbacks.shift()!(16)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    const fullOpacity = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))
    expect(fullOpacity).toBeGreaterThan(0.8)

    // 2. Enter flight -> immediately clears lit attributes and suppresses new moves.
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'flight')
    await flushObservers()
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(card.value!.style.getPropertyValue('--akari-light-opacity')).toBe('0')

    card.value!.dispatchEvent(makeMove(110, 6))
    expect(rafCallbacks.length).toBe(0)

    // 3. Enter hold -> remains suppressed.
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'hold')
    document.documentElement.style.setProperty(LIGHT_SETTLE_FADE_MS_VAR, '400ms')
    await flushObservers()
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)

    // 4. Enter fade -> primes coordinates at gain=0 without lighting yet, schedules ramp rAF.
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'fade')
    await flushObservers()
    expect(card.value!.style.getPropertyValue('--akari-light-x')).toBe('110px')
    expect(card.value!.style.getPropertyValue('--akari-light-y')).toBe('6px')
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(rafCallbacks.length).toBe(1)

    // Frame 1 (t = 0): initializes ramp start, gain still 0.
    rafCallbacks.shift()!(100)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)

    // Mid-fade frame (t = 100 / 400 = 0.25 -> cubic-out gain = 1 - 0.75^3 = 0.578125).
    rafCallbacks.shift()!(200)
    const midSoft = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-soft'))
    const midOpacity = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))
    const midAlpha = Number.parseInt(card.value!.style.getPropertyValue('--akari-light-alpha'), 10)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(midSoft).toBeGreaterThan(0)
    expect(midSoft).toBeLessThan(1)
    expect(midOpacity).toBeGreaterThan(0)
    expect(midOpacity).toBeLessThan(fullOpacity)
    expect(midAlpha).toBeGreaterThan(0)

    // Moving cursor mid-fade updates coordinates while keeping gain multiplied.
    card.value!.dispatchEvent(makeMove(140, 8))
    const moveCb = rafCallbacks.pop()!
    moveCb(216)
    expect(card.value!.style.getPropertyValue('--akari-light-x')).toBe('140px')
    expect(card.value!.style.getPropertyValue('--akari-light-y')).toBe('8px')
    expect(Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-soft'))).toBeCloseTo(
      midSoft,
      2,
    )

    // Final ramp frame (t = 1.0): settles cleanly at full intensity.
    rafCallbacks.shift()!(500)
    expect(card.value!.style.getPropertyValue('--akari-light-soft')).toBe('1')
    expect(Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))).toBeGreaterThan(
      midOpacity,
    )

    // 5. Leaving mid-morph prevents re-ignition when entering fade.
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'hold')
    await flushObservers()
    surface.value!.dispatchEvent(new Event('pointerleave'))
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'fade')
    await flushObservers()
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    let ts = 900
    for (let i = 0; i < 4 && rafCallbacks.length; i += 1) {
      rafCallbacks.shift()!(ts)
      ts += 400
    }
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
  })

  it('ignores synthetic VT pointerleave inside surface bounds while honoring genuine leaves', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const card = ref<HTMLElement | null>(null)
    const outside = document.createElement('div')
    const host = document.createElement('div')
    document.body.append(host, outside)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { leaveDecayMs: 0 })
          return () =>
            h('div', { ref: surface }, [h('div', { ref: card, 'data-akari-lit': 'custom' })])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
      outside.remove()
    })

    surface.value!.getBoundingClientRect = () =>
      ({ left: 10, top: 10, width: 400, height: 300, right: 410, bottom: 310 }) as DOMRect
    card.value!.getBoundingClientRect = () =>
      ({ left: 20, top: 20, width: 200, height: 100, right: 220, bottom: 120 }) as DOMRect

    const makeMove = (x: number, y: number, bubbles = true) => {
      const ev = new Event('pointermove', { bubbles }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }
    const makeLeave = (x: number, y: number, relatedTarget: EventTarget | null) => {
      const ev = new Event('pointerleave') as PointerEvent
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      Object.defineProperty(ev, 'relatedTarget', { value: relatedTarget })
      return ev
    }
    const flushObservers = async () => {
      await Promise.resolve()
      await nextTick()
    }
    const drainRamp = (startAt: number) => {
      let ts = startAt
      for (let i = 0; i < 4 && rafCallbacks.length; i += 1) {
        rafCallbacks.shift()!(ts)
        ts += 400
      }
    }

    // Seed stationary pointer while blocking propagation to window to confirm onMove sets lastHoverState = true.
    const stopBubble = (e: Event) => e.stopPropagation()
    host.addEventListener('pointermove', stopBubble)
    card.value!.dispatchEvent(makeMove(120, 24, true))
    host.removeEventListener('pointermove', stopBubble)
    if (rafCallbacks.length) rafCallbacks.shift()!(16)

    // 1. Synthetic VT leave with in-bounds coords & relatedTarget: null during capturing -> ignored.
    document.documentElement.setAttribute(VT_CAPTURING_ATTRIBUTE, '')
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'hold')
    document.documentElement.style.setProperty(LIGHT_SETTLE_FADE_MS_VAR, '300ms')
    await flushObservers()
    surface.value!.dispatchEvent(makeLeave(120, 24, null))
    // Synthetic leave with relatedTarget: documentElement and zeroed (0, 0) while capturing -> ignored.
    surface.value!.dispatchEvent(makeLeave(0, 0, document.documentElement))

    document.documentElement.removeAttribute(VT_CAPTURING_ATTRIBUTE)
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'fade')
    await flushObservers()
    drainRamp(100)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(card.value!.style.getPropertyValue('--akari-light-x')).toBe('100px')
    expect(card.value!.style.getPropertyValue('--akari-light-y')).toBe('4px')

    // 2. Genuine leave with coords outside surface prevents re-ignition.
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'hold')
    await flushObservers()
    surface.value!.dispatchEvent(makeLeave(600, 24, null))
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'fade')
    await flushObservers()
    drainRamp(900)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)

    // 3. Re-enter and fire genuine leave with relatedTarget pointing to an outside sibling.
    card.value!.dispatchEvent(makeMove(120, 24, true))
    if (rafCallbacks.length) rafCallbacks.shift()!(1500)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)

    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'hold')
    await flushObservers()
    surface.value!.dispatchEvent(makeLeave(120, 24, outside))
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'fade')
    await flushObservers()
    drainRamp(1900)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
  })

  it('velocity-gates rim fade-out trails on fast flicks while keeping slow tracking instantaneous', async () => {
    expect(DEFAULT_RIM_FADE_MS).toBe(240)
    expect(DEFAULT_RIM_SLOW_SPEED_PX_S).toBe(500)
    expect(DEFAULT_RIM_FAST_SPEED_PX_S).toBe(1200)

    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const card = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { leaveDecayMs: 0 })
          return () =>
            h('div', { ref: surface }, [h('div', { ref: card, 'data-akari-lit': 'custom' })])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    card.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 600, height: 400, right: 600, bottom: 400 }) as DOMRect

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    // 1. Slow movement into deep interior (<= 500 px/s) -> zero buffer, immediate clear.
    card.value!.dispatchEvent(makeMove(300, 4))
    rafCallbacks.shift()!(100)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(card.value!.style.getPropertyValue('--akari-light-rim-x')).toBe('300px')
    expect(card.value!.style.getPropertyValue('--akari-light-rim-y')).toBe('4px')

    // Move 196px over 1000ms (~196 px/s) -> instant off with zero trail rAFs.
    card.value!.dispatchEvent(makeMove(300, 200))
    rafCallbacks.shift()!(1100)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.style.getPropertyValue('--akari-light-opacity')).toBe('0')
    expect(rafCallbacks.length).toBe(0)

    // 2. Fast flick into deep interior (>= 1200 px/s) -> pinned rim-x/y + smooth exponential decay.
    // Approach slowly (dt = 400ms -> ~490 px/s <= 500) so resting edge starts at full steady intensity.
    card.value!.dispatchEvent(makeMove(300, 4))
    rafCallbacks.shift()!(1500)
    const startOpacity = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))
    expect(startOpacity).toBeGreaterThan(0.8)

    // Move 196px in 16ms (~12,250 px/s).
    card.value!.dispatchEvent(makeMove(300, 200))
    rafCallbacks.shift()!(1516)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(card.value!.style.getPropertyValue('--akari-light-x')).toBe('300px')
    expect(card.value!.style.getPropertyValue('--akari-light-y')).toBe('200px')
    expect(card.value!.style.getPropertyValue('--akari-light-rim-x')).toBe('300px')
    expect(card.value!.style.getPropertyValue('--akari-light-rim-y')).toBe('4px')
    expect(rafCallbacks.length).toBe(1)

    // Advance 64ms (~1 release tau of 63.16ms -> ~36% remaining).
    const firstDecayOpacity = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))
    expect(firstDecayOpacity).toBeLessThan(startOpacity)
    expect(firstDecayOpacity).toBeGreaterThan(startOpacity * 0.5)
    rafCallbacks.shift()!(1516 + 64)
    const midOpacity = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(midOpacity).toBeLessThan(firstDecayOpacity)
    expect(midOpacity).toBeGreaterThan(0.15)
    expect(card.value!.style.getPropertyValue('--akari-light-rim-y')).toBe('4px')
    expect(rafCallbacks.length).toBe(1)

    // Advance in 32ms steps until converged -> cleans up and schedules 0 more rAFs.
    let settleTs = 1516 + 64
    for (let i = 0; i < 16 && rafCallbacks.length; i += 1) {
      settleTs += 32
      rafCallbacks.shift()!(settleTs)
    }
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.style.getPropertyValue('--akari-light-opacity')).toBe('0')
    expect(rafCallbacks.length).toBe(0)

    // 3. Fast flick far outside (> 210px) clears data-akari-lit-hover without killing rim trail.
    card.value!.dispatchEvent(makeMove(300, 4))
    rafCallbacks.shift()!(2500)
    surface.value!.dispatchEvent(makeMove(300, -260))
    rafCallbacks.shift()!(2516)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(card.value!.style.getPropertyValue('--akari-light-soft')).toBe('0')
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(card.value!.style.getPropertyValue('--akari-light-x')).toBe('300px')
    expect(card.value!.style.getPropertyValue('--akari-light-y')).toBe('-260px')
    expect(card.value!.style.getPropertyValue('--akari-light-rim-x')).toBe('300px')
    expect(card.value!.style.getPropertyValue('--akari-light-rim-y')).toBe('4px')

    // 4. Mid-fade re-entry glides rim-x/y smoothly toward live pointer and blooms upward.
    const beforeReenterX = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-rim-x'))
    card.value!.dispatchEvent(makeMove(200, 2))
    rafCallbacks.shift()!(2532)
    const afterReenterX = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-rim-x'))
    expect(afterReenterX).toBeLessThan(beforeReenterX)
    expect(afterReenterX).toBeGreaterThan(200)
    // Drain stepRimTrails until settled at target (200, 2)
    let reenterTs = 2532
    for (let i = 0; i < 20 && rafCallbacks.length; i += 1) {
      reenterTs += 20
      rafCallbacks.shift()!(reenterTs)
    }
    expect(card.value!.style.getPropertyValue('--akari-light-rim-x')).toBe('200px')
    expect(card.value!.style.getPropertyValue('--akari-light-rim-y')).toBe('2px')
    expect(Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))).toBeGreaterThan(0.8)
    expect(rafCallbacks.length).toBe(0)

    // 5. Fast flick then pointerleave (leaveDecayMs: 0) cancels trail immediately.
    card.value!.dispatchEvent(makeMove(300, 200))
    rafCallbacks.shift()!(reenterTs + 16)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    surface.value!.dispatchEvent(new Event('pointerleave'))
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(card.value!.style.getPropertyValue('--akari-light-opacity')).toBe('0')
    rafCallbacks.length = 0

    // 6. Fast flick then VT flight suppression cancels trail immediately.
    card.value!.dispatchEvent(makeMove(300, 4))
    rafCallbacks.shift()!(reenterTs + 500)
    card.value!.dispatchEvent(makeMove(300, 200))
    rafCallbacks.shift()!(reenterTs + 516)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    document.documentElement.setAttribute(LIGHT_SETTLE_ATTRIBUTE, 'flight')
    await Promise.resolve()
    await nextTick()
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    document.documentElement.removeAttribute(LIGHT_SETTLE_ATTRIBUTE)
    rafCallbacks.length = 0

    // 7. prefers-reduced-motion: reduce bypasses trail buffer immediately.
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    card.value!.dispatchEvent(makeMove(300, 4))
    rafCallbacks.shift()!(reenterTs + 1000)
    card.value!.dispatchEvent(makeMove(300, 200))
    rafCallbacks.shift()!(reenterTs + 1016)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(rafCallbacks.length).toBe(0)
  })

  it('smoothly glides rim-x/y and opacity during fast parallel edge jiggle without freezing or teleporting', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const card = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { leaveDecayMs: 0 })
          return () =>
            h('div', { ref: surface }, [h('div', { ref: card, 'data-akari-lit': 'custom' })])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    card.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 600, height: 400, right: 600, bottom: 400 }) as DOMRect

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }
    const flushOne = (ts: number) => {
      const first = rafQueue.entries().next()
      if (!first.done) {
        rafQueue.delete(first.value[0])
        first.value[1](ts)
      }
    }

    // Rest at top edge first so opacity starts steady near 1.
    card.value!.dispatchEvent(makeMove(100, 2))
    flushOne(100)

    const opacities: number[] = []
    const sweepXs: number[] = []
    let ts = 100
    // Fast right sweep (x = 100 -> 260 in 5 steps of 16ms, y wobbling 2 <-> 10 -> > 2000 px/s).
    for (let i = 1; i <= 5; i += 1) {
      ts += 16
      const x = 100 + i * 32
      const y = i % 2 === 0 ? 2 : 10
      card.value!.dispatchEvent(makeMove(x, y))
      flushOne(ts)
      opacities.push(Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity')))
      sweepXs.push(Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-rim-x')))
    }
    // Reverse sweep back toward 100.
    for (let i = 1; i <= 5; i += 1) {
      ts += 16
      const x = 260 - i * 32
      const y = i % 2 === 0 ? 2 : 10
      card.value!.dispatchEvent(makeMove(x, y))
      flushOne(ts)
      opacities.push(Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity')))
    }

    for (let i = 1; i < opacities.length; i += 1) {
      expect(Math.abs(opacities[i]! - opacities[i - 1]!)).toBeLessThanOrEqual(0.15)
    }
    // During the right sweep, rim-x glides strictly forward without freezing or snapping straight to 260.
    for (let i = 1; i < sweepXs.length; i += 1) {
      expect(sweepXs[i]!).toBeGreaterThan(sweepXs[i - 1]!)
    }
    expect(sweepXs[sweepXs.length - 1]!).toBeLessThan(260)
  })

  it('damps fast perpendicular border oscillation and blooms smoothly via stepRimTrails', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const surface = ref<HTMLElement | null>(null)
    const card = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { leaveDecayMs: 0 })
          return () =>
            h('div', { ref: surface }, [h('div', { ref: card, 'data-akari-lit': 'custom' })])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    card.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 600, height: 400, right: 600, bottom: 400 }) as DOMRect

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }
    const flushOne = (ts: number) => {
      const first = rafQueue.entries().next()
      if (!first.done) {
        rafQueue.delete(first.value[0])
        first.value[1](ts)
      }
    }

    // Seed fast motion outside top edge.
    surface.value!.dispatchEvent(makeMove(300, -60))
    flushOne(100)

    const opacities: number[] = []
    let ts = 100
    // Oscillate y = -60 <-> y = 0 every 32ms (> 1800 px/s).
    for (let i = 0; i < 6; i += 1) {
      ts += 32
      const y = i % 2 === 0 ? 0 : -60
      const target = y >= 0 ? card.value! : surface.value!
      target.dispatchEvent(makeMove(300, y))
      flushOne(ts)
      opacities.push(Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity') || '0'))
    }

    for (let i = 1; i < opacities.length; i += 1) {
      expect(Math.abs(opacities[i]! - opacities[i - 1]!)).toBeLessThanOrEqual(0.3)
    }

    // Land directly on the border after a fast flick -> blooms smoothly via stepRimTrails and stops.
    ts += 16
    card.value!.dispatchEvent(makeMove(300, 0))
    flushOne(ts)
    const onLandOpacity = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))
    expect(onLandOpacity).toBeLessThan(0.9)
    expect(rafQueue.size).toBe(1)

    for (let i = 0; i < 30 && rafQueue.size > 0; i += 1) {
      ts += 16
      flushOne(ts)
    }
    expect(Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))).toBeCloseTo(1, 2)
    expect(rafQueue.size).toBe(0)
  })
})

describe('useContainerTransform', () => {
  it('restores triggerA and hides triggerB when active trigger switches between open() and close()', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList)

    let resolveCloseMorph!: () => void
    let callCount = 0
    vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(() => {
      callCount += 1
      // Close creates morph as the first animation after open finishes.
      if (callCount === 8) {
        return {
          finished: new Promise<void>((res) => {
            resolveCloseMorph = res
          }),
          cancel: vi.fn(),
        } as unknown as Animation
      }
      return { finished: Promise.resolve(), cancel: vi.fn() } as unknown as Animation
    })

    const rect = (left: number, top: number, width: number, height: number): DOMRect => ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect

    const dialogEl = document.createElement('dialog')
    Object.defineProperty(dialogEl, 'showModal', {
      configurable: true,
      value() {
        this.setAttribute('open', '')
      },
    })
    Object.defineProperty(dialogEl, 'close', {
      configurable: true,
      value() {
        this.removeAttribute('open')
      },
    })
    const panelEl = document.createElement('div')
    const contentEl = document.createElement('div')
    const scrimEl = document.createElement('div')
    const ghostHostEl = document.createElement('div')
    const anchorEl = document.createElement('div')
    const triggerA = document.createElement('button')
    const triggerB = document.createElement('button')

    panelEl.getBoundingClientRect = () => rect(200, 100, 600, 400)
    anchorEl.getBoundingClientRect = () => rect(220, 120, 560, 48)
    triggerA.getBoundingClientRect = () => rect(100, 20, 160, 40)
    triggerB.getBoundingClientRect = () => rect(900, 20, 160, 40)

    document.body.append(dialogEl, triggerA, triggerB)
    dialogEl.append(scrimEl, panelEl, ghostHostEl)
    panelEl.append(anchorEl, contentEl)
    cleanups.push(() => {
      dialogEl.remove()
      triggerA.remove()
      triggerB.remove()
    })

    const activeTrigger = ref<HTMLElement | null>(triggerA)
    let transform!: ReturnType<typeof useContainerTransform>

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          transform = useContainerTransform({
            dialog: ref(dialogEl),
            panel: ref(panelEl),
            content: ref(contentEl),
            scrim: ref(scrimEl),
            ghostHost: ref(ghostHostEl),
            anchor: ref(anchorEl),
            fadingParts: () => [contentEl],
            trigger: () => activeTrigger.value,
            motion: () => 'standard',
            focus: () => {},
            onClosed: () => {},
          })
          return () => h('div')
        },
      }),
    )
    app.mount(host)
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    await transform.open()
    expect(triggerA.style.visibility).toBe('hidden')
    expect(triggerB.style.visibility).toBe('')

    // Switch trigger before close(): triggerA must restore and triggerB must hide during close.
    activeTrigger.value = triggerB
    const closePromise = transform.close()
    expect(triggerA.style.visibility).toBe('')
    expect(triggerB.style.visibility).toBe('hidden')

    resolveCloseMorph()
    await closePromise
    expect(triggerA.style.visibility).toBe('')
    expect(triggerB.style.visibility).toBe('')
  })

  it('copies background-image, background-size, and background-position onto the morph ghost during open and close', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList)

    vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(() => ({
      finished: Promise.resolve(),
      cancel: vi.fn(),
    }) as unknown as Animation)

    const rect = (left: number, top: number, width: number, height: number): DOMRect => ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect

    const dialogEl = document.createElement('dialog')
    Object.defineProperty(dialogEl, 'showModal', {
      configurable: true,
      value() {
        this.setAttribute('open', '')
      },
    })
    Object.defineProperty(dialogEl, 'close', {
      configurable: true,
      value() {
        this.removeAttribute('open')
      },
    })
    const panelEl = document.createElement('div')
    const contentEl = document.createElement('div')
    const scrimEl = document.createElement('div')
    const ghostHostEl = document.createElement('div')
    const anchorEl = document.createElement('div')
    const triggerEl = document.createElement('button')

    triggerEl.style.backgroundImage = 'linear-gradient(135deg, rgb(100, 120, 240), rgb(180, 90, 200))'
    triggerEl.style.backgroundSize = '360px 360px'
    triggerEl.style.backgroundPosition = '12px 24px'

    panelEl.getBoundingClientRect = () => rect(200, 100, 600, 400)
    anchorEl.getBoundingClientRect = () => rect(220, 120, 560, 48)
    triggerEl.getBoundingClientRect = () => rect(100, 20, 160, 40)

    document.body.append(dialogEl, triggerEl)
    dialogEl.append(scrimEl, panelEl, ghostHostEl)
    panelEl.append(anchorEl, contentEl)
    cleanups.push(() => {
      dialogEl.remove()
      triggerEl.remove()
    })

    const observedGhostBg: Array<{ image: string; size: string; position: string }> = []
    const origAppend = ghostHostEl.appendChild.bind(ghostHostEl)
    ghostHostEl.appendChild = (<T extends Node>(node: T): T => {
      const el = node as unknown as HTMLElement
      observedGhostBg.push({
        image: el.style?.backgroundImage ?? '',
        size: el.style?.backgroundSize ?? '',
        position: el.style?.backgroundPosition ?? '',
      })
      return origAppend(node)
    }) as typeof ghostHostEl.appendChild

    let transform!: ReturnType<typeof useContainerTransform>
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          transform = useContainerTransform({
            dialog: ref(dialogEl),
            panel: ref(panelEl),
            content: ref(contentEl),
            scrim: ref(scrimEl),
            ghostHost: ref(ghostHostEl),
            anchor: ref(anchorEl),
            fadingParts: () => [contentEl],
            trigger: () => triggerEl,
            motion: () => 'standard',
            focus: () => {},
            onClosed: () => {},
          })
          return () => h('div')
        },
      }),
    )
    app.mount(host)
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    await transform.open()
    await transform.close()

    expect(observedGhostBg.length).toBeGreaterThanOrEqual(2)
    for (const snap of observedGhostBg) {
      expect(snap.image).toContain('linear-gradient')
      expect(snap.size).toBe('360px 360px')
      expect(snap.position).toBe('12px 24px')
    }
  })
})

describe('usePointerLight nested scopes', () => {
  it('isolates nested [data-akari-light-scope] containers from outer tracking and decays outer glow', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})

    const outerScope = ref<HTMLElement | null>(null)
    const outerCard = ref<HTMLElement | null>(null)
    const innerScope = ref<HTMLElement | null>(null)
    const innerCard = ref<HTMLElement | null>(null)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(outerScope, { leaveDecayMs: 0 })
          usePointerLight(innerScope, { leaveDecayMs: 0 })
          return () =>
            h('div', { ref: outerScope }, [
              h('div', { ref: outerCard, 'data-akari-lit': 'custom' }),
              h('dialog', { ref: innerScope, open: '' }, [
                h('div', { ref: innerCard, 'data-akari-lit': 'custom' }),
              ]),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    expect(outerScope.value!.hasAttribute(LIGHT_SCOPE_ATTRIBUTE)).toBe(true)
    expect(innerScope.value!.hasAttribute(LIGHT_SCOPE_ATTRIBUTE)).toBe(true)

    outerCard.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 }) as DOMRect
    innerCard.value!.getBoundingClientRect = () =>
      ({ left: 20, top: 20, width: 200, height: 100, right: 220, bottom: 120 }) as DOMRect

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    // Moving over the outer card lights only the outer card
    outerCard.value!.dispatchEvent(makeMove(100, 10))
    while (rafCallbacks.length) rafCallbacks.shift()!(16)
    expect(outerCard.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(innerCard.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)

    // Moving inside the nested scope lights innerCard and clears/decays outerCard (no double-tracking)
    innerCard.value!.dispatchEvent(makeMove(100, 28))
    while (rafCallbacks.length) rafCallbacks.shift()!(32)
    expect(innerCard.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(outerCard.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(outerCard.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)

    const outerEl = outerScope.value!
    const innerEl = innerScope.value!
    app.unmount()
    host.remove()
    expect(outerEl.hasAttribute(LIGHT_SCOPE_ATTRIBUTE)).toBe(false)
    expect(innerEl.hasAttribute(LIGHT_SCOPE_ATTRIBUTE)).toBe(false)
  })
})

describe('usePointerLight M3E energy auto-tracking', () => {
  it('auto-tracks M3E controls inside energy scopes, ignores disabled/off scopes, and clears stale state', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      set length(value: number) {
        if (value === 0) rafQueue.clear()
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
      pop(): FrameRequestCallback | undefined {
        const last = Array.from(rafQueue.entries()).pop()
        if (!last) return undefined
        rafQueue.delete(last[0])
        return last[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})

    const root = ref<HTMLElement | null>(null)
    const energyScope = ref<HTMLElement | null>(null)
    const btn = ref<HTMLElement | null>(null)
    const disabledBtn = ref<HTMLElement | null>(null)
    const card = ref<HTMLElement | null>(null)
    const seg = ref<HTMLElement | null>(null)
    const chip = ref<HTMLElement | null>(null)
    const plainBtn = ref<HTMLElement | null>(null)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(root, { leaveDecayMs: 0, rimFadeMs: 0 })
          return () =>
            h('div', { ref: root }, [
              h('div', { ref: energyScope, 'data-akari-energy-m3e': '' }, [
                h('m3e-button', { ref: btn, variant: 'tonal' }),
                h('m3e-button', { ref: disabledBtn, variant: 'tonal', disabled: '' }),
                h('m3e-card', { ref: card }),
                h('m3e-segmented-button', { ref: seg }),
                h('m3e-chip', { ref: chip }),
              ]),
              h('m3e-button', { ref: plainBtn, variant: 'tonal' }),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    const rect = (left: number, top: number, width: number, height: number): DOMRect =>
      ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect

    btn.value!.getBoundingClientRect = () => rect(0, 0, 120, 40)
    disabledBtn.value!.getBoundingClientRect = () => rect(140, 0, 120, 40)
    card.value!.getBoundingClientRect = () => rect(0, 60, 220, 120)
    seg.value!.getBoundingClientRect = () => rect(0, 200, 200, 40)
    chip.value!.getBoundingClientRect = () => rect(0, 260, 90, 32)
    plainBtn.value!.getBoundingClientRect = () => rect(0, 320, 120, 40)

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    // Tracked button inside energy scope lights up; disabled button and outside button do not
    btn.value!.dispatchEvent(makeMove(60, 20))
    while (rafCallbacks.length) rafCallbacks.shift()!(16)
    expect(btn.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(btn.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(disabledBtn.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(plainBtn.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)

    // Card, segmented-button, and chip are auto-tracked too
    card.value!.dispatchEvent(makeMove(40, 68))
    while (rafCallbacks.length) rafCallbacks.shift()!(32)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(seg.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)

    chip.value!.dispatchEvent(makeMove(30, 270))
    while (rafCallbacks.length) rafCallbacks.shift()!(48)
    expect(chip.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)

    // Disabling a tracked button clears its stale glow via MutationObserver
    btn.value!.dispatchEvent(makeMove(60, 20))
    while (rafCallbacks.length) rafCallbacks.shift()!(64)
    expect(btn.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    btn.value!.setAttribute('disabled', '')
    await Promise.resolve()
    await nextTick()
    expect(btn.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(btn.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(btn.value!.style.getPropertyValue('--akari-light-soft')).toBe('0')

    // Setting data-akari-energy-m3e='off' clears tracked controls immediately
    card.value!.dispatchEvent(makeMove(40, 68))
    while (rafCallbacks.length) rafCallbacks.shift()!(80)
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    energyScope.value!.setAttribute('data-akari-energy-m3e', 'off')
    await Promise.resolve()
    await nextTick()
    expect(card.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(card.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(false)
    expect(seg.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(chip.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
    expect(card.value!.style.getPropertyValue('--akari-light-soft')).toBe('0')
  })

  it('skips MutationObserver rebuilds for non-lit class/row mutations and accepts ComputedRef scopes', async () => {
    const root = ref<HTMLElement | null>(null)
    const energyScope = ref<HTMLElement | null>(null)
    const row = ref<HTMLElement | null>(null)
    const btn = ref<HTMLElement | null>(null)
    const enabled = ref(true)
    const scope = computed(() => (enabled.value ? root.value : null))

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(scope, { leaveDecayMs: 0 })
          return () =>
            h('div', { ref: root }, [
              h('div', { ref: energyScope, 'data-akari-energy-m3e': '' }, [
                h('m3e-button', { ref: btn, variant: 'tonal' }),
              ]),
              h('div', { ref: row, class: 'row' }),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    const rootEl = root.value!
    const qsaSpy = vi.spyOn(rootEl, 'querySelectorAll')

    // 1. Class toggles (e.g. .is-active hover / Transition classes) do NOT trigger rebuild
    row.value!.classList.add('is-active')
    row.value!.classList.remove('is-active')
    await Promise.resolve()
    await nextTick()
    expect(qsaSpy).not.toHaveBeenCalled()

    // 2. Adding/removing non-lit rows/list-actions/text nodes do NOT trigger rebuild
    const listAction = document.createElement('m3e-list-action')
    const plainDiv = document.createElement('div')
    plainDiv.className = 'row'
    plainDiv.appendChild(document.createTextNode('result row'))
    rootEl.append(listAction, plainDiv)
    await Promise.resolve()
    await nextTick()
    listAction.remove()
    plainDiv.remove()
    await Promise.resolve()
    await nextTick()
    expect(qsaSpy).not.toHaveBeenCalled()

    // 3. Adding/removing a [data-akari-lit] node DOES trigger rebuild
    const litNode = document.createElement('div')
    litNode.setAttribute('data-akari-lit', 'custom')
    rootEl.appendChild(litNode)
    await Promise.resolve()
    await nextTick()
    expect(qsaSpy).toHaveBeenCalledTimes(1)

    litNode.remove()
    await Promise.resolve()
    await nextTick()
    expect(qsaSpy).toHaveBeenCalledTimes(2)

    // 4. Toggling disabled and data-akari-energy-m3e DOES trigger rebuild
    btn.value!.setAttribute('disabled', '')
    await Promise.resolve()
    await nextTick()
    expect(qsaSpy).toHaveBeenCalledTimes(3)

    energyScope.value!.setAttribute('data-akari-energy-m3e', 'off')
    await Promise.resolve()
    await nextTick()
    expect(qsaSpy).toHaveBeenCalledTimes(4)

    // 5. ComputedRef scope detach cleans up light-scope attribute
    expect(rootEl.hasAttribute(LIGHT_SCOPE_ATTRIBUTE)).toBe(true)
    enabled.value = false
    await nextTick()
    expect(rootEl.hasAttribute(LIGHT_SCOPE_ATTRIBUTE)).toBe(false)
  })

  it('ignores unrelated class mutations for class selectors and unrelated root class toggles', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const root = ref<HTMLElement | null>(null)
    const table = ref<HTMLElement | null>(null)
    const other = ref<HTMLElement | null>(null)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(root, {
            selector: '[data-akari-lit], .akari-prose .akari-table',
            leaveDecayMs: 0,
            rimFadeMs: 0,
          })
          return () =>
            h('div', { ref: root }, [
              h('div', { class: 'akari-prose' }, [
                h('div', { ref: table, class: 'akari-table' }),
              ]),
              h('div', { ref: other, class: 'toc-item' }),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    const rootEl = root.value!
    const tableEl = table.value!
    const qsaSpy = vi.spyOn(rootEl, 'querySelectorAll')
    const csSpy = vi.spyOn(window, 'getComputedStyle')

    // Prime pointer & color cache on the tracked table
    tableEl.style.setProperty('--akari-energy-base', '#6750a4')
    const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
    Object.defineProperties(ev, {
      pointerType: { value: 'mouse' },
      clientX: { value: 20 },
      clientY: { value: 20 },
    })
    tableEl.getBoundingClientRect = () => new DOMRect(0, 0, 200, 100)
    tableEl.dispatchEvent(ev)
    while (rafCallbacks.length) rafCallbacks.shift()!(16)
    const csCountAfterFirst = csSpy.mock.calls.length
    expect(tableEl.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)

    // Unrelated class toggles inside scope do NOT trigger rebuildTracked
    other.value!.classList.add('is-active')
    other.value!.classList.remove('is-active')
    tableEl.classList.add('hovered')
    await Promise.resolve()
    await nextTick()
    expect(qsaSpy).not.toHaveBeenCalled()

    // Unrelated root class toggle (e.g. akari-scrolled) does NOT clear colorCache
    document.documentElement.classList.add('akari-scrolled')
    await Promise.resolve()
    await nextTick()
    tableEl.dispatchEvent(ev)
    while (rafCallbacks.length) rafCallbacks.shift()!(32)
    expect(csSpy.mock.calls.length).toBe(csCountAfterFirst)

    // Toggling root 'dark' class DOES invalidate colorCache
    document.documentElement.classList.add('dark')
    await Promise.resolve()
    await nextTick()
    tableEl.dispatchEvent(ev)
    while (rafCallbacks.length) rafCallbacks.shift()!(48)
    expect(csSpy.mock.calls.length).toBeGreaterThan(csCountAfterFirst)
    document.documentElement.classList.remove('dark', 'akari-scrolled')

    // Changing ancestor class '.akari-prose' DOES trigger rebuildTracked
    const prose = rootEl.querySelector('.akari-prose')!
    prose.classList.remove('akari-prose')
    await Promise.resolve()
    await nextTick()
    expect(qsaSpy).toHaveBeenCalledTimes(1)
    expect(tableEl.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(false)
  })

  it('culls off-screen tracked elements via IntersectionObserver while keeping pointer ancestors lit', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const rafCallbacks = {
      get length() {
        return rafQueue.size
      },
      shift(): FrameRequestCallback | undefined {
        const first = rafQueue.entries().next()
        if (first.done) return undefined
        rafQueue.delete(first.value[0])
        return first.value[1]
      },
    }
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const originalIO = globalThis.IntersectionObserver
    let ioCallback: IntersectionObserverCallback | null = null
    const observed = new Set<Element>()
    class MockIO {
      constructor(cb: IntersectionObserverCallback) {
        ioCallback = cb
      }
      observe(el: Element) {
        observed.add(el)
      }
      unobserve(el: Element) {
        observed.delete(el)
      }
      disconnect() {
        observed.clear()
      }
      takeRecords() {
        return []
      }
    }
    vi.stubGlobal('IntersectionObserver', MockIO)
    cleanups.push(() => {
      if (originalIO) vi.stubGlobal('IntersectionObserver', originalIO)
      else vi.unstubAllGlobals()
    })

    const root = ref<HTMLElement | null>(null)
    const onScreen = ref<HTMLElement | null>(null)
    const offScreen = ref<HTMLElement | null>(null)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(root, { leaveDecayMs: 0, rimFadeMs: 0 })
          return () =>
            h('div', { ref: root }, [
              h('div', { ref: onScreen, 'data-akari-lit': 'card' }),
              h('div', { ref: offScreen, 'data-akari-lit': 'card' }),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    const onSpy = vi.spyOn(onScreen.value!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 120, 80))
    const offSpy = vi.spyOn(offScreen.value!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 3000, 120, 80))

    expect(observed.has(onScreen.value!)).toBe(true)
    expect(observed.has(offScreen.value!)).toBe(true)

    ioCallback!(
      [
        { target: onScreen.value!, isIntersecting: true } as unknown as IntersectionObserverEntry,
        { target: offScreen.value!, isIntersecting: false } as unknown as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver,
    )

    const evOn = new Event('pointermove', { bubbles: true }) as PointerEvent
    Object.defineProperties(evOn, {
      pointerType: { value: 'mouse' },
      clientX: { value: 40 },
      clientY: { value: 40 },
    })
    onScreen.value!.dispatchEvent(evOn)
    while (rafCallbacks.length) rafCallbacks.shift()!(16)

    expect(onSpy).toHaveBeenCalled()
    expect(offSpy).not.toHaveBeenCalled()
    expect(onScreen.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)

    // Pointer directly on offScreen element (ancestor) still lights it up
    const evOff = new Event('pointermove', { bubbles: true }) as PointerEvent
    Object.defineProperties(evOff, {
      pointerType: { value: 'mouse' },
      clientX: { value: 40 },
      clientY: { value: 3040 },
    })
    offScreen.value!.dispatchEvent(evOff)
    while (rafCallbacks.length) rafCallbacks.shift()!(32)

    expect(offSpy).toHaveBeenCalled()
    expect(offScreen.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
  })

  it('emits --akari-light-sx/sy, rounds coords to 1px, skips unlit dead writes, and fast-paths soft-only controls', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const root = ref<HTMLElement | null>(null)
    const rimCard = ref<HTMLElement | null>(null)
    const softBlock = ref<HTMLElement | null>(null)
    const farCard = ref<HTMLElement | null>(null)
    const btn = ref<HTMLElement | null>(null)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(root, { leaveDecayMs: 0, rimFadeMs: 0 })
          return () =>
            h('div', { ref: root, 'data-akari-energy-m3e': '' }, [
              h('div', { ref: rimCard, 'data-akari-lit': 'custom' }),
              h('div', { ref: softBlock, 'data-akari-lit': 'custom', 'data-akari-lit-mode': 'soft' }),
              h('div', { ref: farCard, 'data-akari-lit': 'custom' }),
              h('m3e-button', { ref: btn, variant: 'tonal' }),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    const rect = (left: number, top: number, width: number, height: number): DOMRect =>
      ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect

    rimCard.value!.getBoundingClientRect = () => rect(0, 0, 200, 80)
    softBlock.value!.getBoundingClientRect = () => rect(210, 0, 180, 80)
    farCard.value!.getBoundingClientRect = () => rect(2000, 2000, 200, 120)
    btn.value!.getBoundingClientRect = () => rect(0, 90, 120, 40)

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperties(ev, {
        pointerType: { value: 'mouse' },
        clientX: { value: x },
        clientY: { value: y },
      })
      return ev
    }

    // Fractional pointer coordinate rounds to integer 1px; rim surface emits unitless sx/sy
    rimCard.value!.dispatchEvent(makeMove(100.4, 8.6))
    for (const [, cb] of Array.from(rafQueue)) {
      rafQueue.clear()
      cb(100)
    }
    expect(rimCard.value!.style.getPropertyValue('--akari-light-x')).toBe('100px')
    expect(rimCard.value!.style.getPropertyValue('--akari-light-y')).toBe('9px')
    expect(rimCard.value!.style.getPropertyValue('--akari-light-sx')).toBe('1')
    expect(Number.parseFloat(rimCard.value!.style.getPropertyValue('--akari-light-sy'))).toBeCloseTo(
      72 / 136,
      2,
    )

    // Unlit far card receives zero dead --akari-light-x/y writes
    expect(farCard.value!.style.getPropertyValue('--akari-light-x')).toBe('')
    expect(farCard.value!.style.getPropertyValue('--akari-light-y')).toBe('')

    // Soft-only prose block and m3e-button keep LIT_HOVER + LIT_ACTIVE but skip unused rim CSS vars
    softBlock.value!.dispatchEvent(makeMove(220, 20))
    for (const [, cb] of Array.from(rafQueue)) {
      rafQueue.clear()
      cb(120)
    }
    expect(softBlock.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(softBlock.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(softBlock.value!.style.getPropertyValue('--akari-light-soft')).toBe('1')
    expect(softBlock.value!.style.getPropertyValue('--akari-light-rim-x')).toBe('')
    expect(softBlock.value!.style.getPropertyValue('--akari-light-alpha')).toBe('')
    expect(softBlock.value!.style.getPropertyValue('--akari-light-opacity')).toBe('')

    // Steady-state micro-move inside <15ms window is throttled on soft-only elements
    const prevX = softBlock.value!.style.getPropertyValue('--akari-light-x')
    softBlock.value!.dispatchEvent(makeMove(228, 24))
    for (const [, cb] of Array.from(rafQueue)) {
      rafQueue.clear()
      cb(128)
    }
    expect(softBlock.value!.style.getPropertyValue('--akari-light-x')).toBe(prevX)

    // Once >=15ms elapses and movement >=2px, soft-only element updates cleanly
    softBlock.value!.dispatchEvent(makeMove(240, 24))
    for (const [, cb] of Array.from(rafQueue)) {
      rafQueue.clear()
      cb(140)
    }
    expect(softBlock.value!.style.getPropertyValue('--akari-light-x')).toBe('30px')

    // m3e-button also uses soft-only fast path while preserving LIT_ACTIVE_ATTRIBUTE
    btn.value!.dispatchEvent(makeMove(60, 110))
    for (const [, cb] of Array.from(rafQueue)) {
      rafQueue.clear()
      cb(160)
    }
    expect(btn.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(btn.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(btn.value!.style.getPropertyValue('--akari-light-rim-x')).toBe('')
    expect(btn.value!.style.getPropertyValue('--akari-light-alpha')).toBe('')
    expect(btn.value!.style.getPropertyValue('--akari-light-opacity')).toBe('')
  })

  it('drives [data-akari-light-rig] leaf transforms directly, caps decaying trails at 3, paces fast sweeps, and skips fast bleed writes', async () => {
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id)
    })

    const flushOne = (ts: number) => {
      const first = rafQueue.entries().next()
      if (!first.done) {
        rafQueue.delete(first.value[0])
        first.value[1](ts)
      }
    }

    const surface = ref<HTMLElement | null>(null)
    const rigEl = ref<HTMLElement | null>(null)
    const haloSpot = ref<HTMLElement | null>(null)
    const rimSpot = ref<HTMLElement | null>(null)
    const sheenLayer = ref<HTMLElement | null>(null)
    const sheenSpot = ref<HTMLElement | null>(null)
    const focusEl = ref<HTMLElement | null>(null)
    const cards: HTMLElement[] = []
    const host = document.createElement('div')
    document.body.appendChild(host)

    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface, { leaveDecayMs: 0, proximityPx: 20, softRadiusPx: 60 })
          return () =>
            h('div', { ref: surface, 'data-akari-pattern': 'dots' }, [
              h(
                'div',
                {
                  ref: rigEl,
                  'data-akari-lit': 'custom',
                  'data-akari-light-rig': '',
                  style: { '--akari-energy-source': '#ff0000' },
                },
                [
                  h('span', {
                    ref: haloSpot,
                    'data-akari-light-halo': '',
                    'data-akari-halo-inset': '14',
                  }),
                  h('span', { ref: rimSpot, 'data-akari-light-rim': '' }),
                  h(
                    'span',
                    {
                      ref: sheenLayer,
                      'data-akari-light-sheen-layer': '',
                      'data-akari-sheen-opacity': '0.8',
                    },
                    [
                      h('span', {
                        ref: sheenSpot,
                        'data-akari-light-sheen': '',
                        'data-akari-sheen-scale': '4',
                      }),
                      h('span', { ref: focusEl, 'data-akari-light-focus': '' }),
                    ],
                  ),
                ],
              ),
              ...Array.from({ length: 6 }, (_, i) =>
                h('div', {
                  ref: (el) => {
                    if (el instanceof HTMLElement) cards[i] = el
                  },
                  'data-akari-lit': 'custom',
                  style: { '--akari-energy-source': i % 2 === 0 ? '#0000ff' : '#00ff00' },
                }),
              ),
            ])
        },
      }),
    )
    app.mount(host)
    await nextTick()
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    rigEl.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 }) as DOMRect
    cards.forEach((c, i) => {
      const top = 160 + i * 260
      c.getBoundingClientRect = () =>
        ({ left: 0, top, width: 200, height: 60, right: 200, bottom: top + 60 }) as DOMRect
    })

    const makeMove = (x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      return ev
    }

    // 1. Direct-drive rig updates leaf transforms/opacities with zero --akari-light-* vars on container.
    rigEl.value!.dispatchEvent(makeMove(100, 4))
    flushOne(100)
    expect(rigEl.value!.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
    expect(rigEl.value!.hasAttribute(LIT_HOVER_ATTRIBUTE)).toBe(true)
    expect(haloSpot.value!.style.transform).toContain('translate3d(')
    expect(haloSpot.value!.style.transform).not.toContain('rotate(')
    expect(Number.parseFloat(haloSpot.value!.style.opacity)).toBeGreaterThan(0)
    expect(rimSpot.value!.style.transform).toContain('translate3d(')
    expect(rimSpot.value!.style.transform).toContain('scale(')
    expect(Number.parseFloat(rimSpot.value!.style.opacity)).toBeGreaterThan(0)
    expect(sheenSpot.value!.style.transform).toContain('scale(4)')
    expect(Number.parseFloat(sheenLayer.value!.style.opacity)).toBeCloseTo(0.8, 2)
    expect(focusEl.value!.style.maskPosition).toBe('-100px -196px')
    for (const prop of [
      '--akari-light-x',
      '--akari-light-y',
      '--akari-light-rim-x',
      '--akari-light-rim-y',
      '--akari-light-opacity',
      '--akari-light-soft',
    ]) {
      expect(rigEl.value!.style.getPropertyValue(prop)).toBe('')
    }

    // 2. Fast sweep pacing skips sub-14ms frames while executing >=14ms frames.
    const prevSheen = sheenSpot.value!.style.transform
    rigEl.value!.dispatchEvent(makeMove(190, 4))
    flushOne(108) // dt = 8ms -> first fast move establishes speed (> 450 px/s) and writes
    const afterFastSeed = sheenSpot.value!.style.transform
    expect(afterFastSeed).not.toBe(prevSheen)

    rigEl.value!.dispatchEvent(makeMove(120, 4))
    flushOne(114) // dt = 6ms (< 14ms) -> paced / skipped
    expect(sheenSpot.value!.style.transform).toBe(afterFastSeed)
    // Skip-bleed check: moving fast near card[0] must not write bleed onto card[0] or rig spots
    flushOne(124) // dt = 16ms >= 14ms from lastApplyAt=108 -> executes
    expect(sheenSpot.value!.style.transform).not.toBe(afterFastSeed)
    expect(rimSpot.value!.style.getPropertyValue('--akari-light-bleed-mix')).toBe('')

    // 3. Sweeping fast across all 6 cards caps concurrent decaying trails at 3.
    let ts = 200
    for (let i = 0; i < 6; i += 1) {
      ts += 16
      const cy = 160 + i * 260 + 2
      cards[i]!.dispatchEvent(makeMove(100, cy))
      flushOne(ts)
    }
    const activeDecaying = cards.filter((c) => c.hasAttribute(LIT_ACTIVE_ATTRIBUTE))
    // At most 3 decaying trails + 1 currently targeted card (cards[5]).
    expect(activeDecaying.length).toBeLessThanOrEqual(4)
  })

  it('decays corner rim excitation using rounded-rectangle SDF instead of saturating inside the AABB', async () => {
    const rafCallbacks: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})

    const surface = ref<HTMLElement | null>(null)
    const card = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    cleanups.push(() => {
      host.remove()
      vi.unstubAllGlobals()
    })

    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface)
          return () =>
            h('div', { ref: surface }, [
              h('div', { ref: card, 'data-akari-lit': '' }),
            ])
        },
      }),
    )
    app.mount(host)
    cleanups.push(() => app.unmount())
    await nextTick()

    card.value!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 200, right: 200, bottom: 200 }) as DOMRect

    const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
    Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
    Object.defineProperty(ev, 'clientX', { value: 2 })
    Object.defineProperty(ev, 'clientY', { value: 2 })
    card.value!.dispatchEvent(ev)
    rafCallbacks.shift()!(16)

    const opacity = Number.parseFloat(card.value!.style.getPropertyValue('--akari-light-opacity'))
    expect(opacity).toBeGreaterThan(0)
    expect(opacity).toBeLessThan(1)
  })

  it('defers MutationObserver tracked rebuilds while data-akari-vt-capturing is set and flushes on clear', async () => {
    const rafCallbacks: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})

    const surface = ref<HTMLElement | null>(null)
    const host = document.createElement('div')
    document.body.appendChild(host)
    cleanups.push(() => {
      document.documentElement.removeAttribute('data-akari-vt-capturing')
      host.remove()
      vi.unstubAllGlobals()
    })

    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(surface)
          return () => h('div', { ref: surface })
        },
      }),
    )
    app.mount(host)
    cleanups.push(() => app.unmount())
    await nextTick()

    // While VT capturing is active, new lit nodes must not trigger a synchronous rebuild/rect read.
    document.documentElement.setAttribute('data-akari-vt-capturing', '')
    const lateCard = document.createElement('div')
    lateCard.setAttribute('data-akari-lit', '')
    const rectSpy = vi.fn(
      () => ({ left: 0, top: 0, width: 200, height: 120, right: 200, bottom: 120 }) as DOMRect,
    )
    lateCard.getBoundingClientRect = rectSpy
    surface.value!.appendChild(lateCard)
    await Promise.resolve()
    await nextTick()
    expect(rectSpy).not.toHaveBeenCalled()

    // Clearing VT capturing triggers the deferred rebuild so hovering the new card lights it cleanly.
    document.documentElement.removeAttribute('data-akari-vt-capturing')
    await Promise.resolve()
    await nextTick()

    const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
    Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
    Object.defineProperty(ev, 'clientX', { value: 40 })
    Object.defineProperty(ev, 'clientY', { value: 4 })
    lateCard.dispatchEvent(ev)
    rafCallbacks.shift()?.(16)

    expect(rectSpy).toHaveBeenCalled()
    expect(lateCard.hasAttribute(LIT_ACTIVE_ATTRIBUTE)).toBe(true)
  })
})
