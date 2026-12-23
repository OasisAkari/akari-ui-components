// @vitest-environment happy-dom
import { createApp, createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_LIT_SELECTOR,
  POINTER_HOVER_ATTRIBUTE,
  usePointerLight,
  useTabIndicator,
} from '../../src/motion'

const cleanups: Array<() => void> = []

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.()
  document.documentElement.removeAttribute(POINTER_HOVER_ATTRIBUTE)
  document.documentElement.removeAttribute('data-custom-hover')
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
    expect(DEFAULT_LIT_SELECTOR).toBe('[data-akari-lit]')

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

    outer.value!.getBoundingClientRect = () =>
      ({ left: 10, top: 20, width: 200, height: 100, right: 210, bottom: 120 }) as DOMRect
    inner.value!.getBoundingClientRect = () =>
      ({ left: 50, top: 60, width: 100, height: 40, right: 150, bottom: 100 }) as DOMRect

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

    // Mouse/pen move writes coordinates onto nested lit elements in rAF
    inner.value!.dispatchEvent(makePointerEvent('pointermove', 'pen', 100, 90))
    expect(rafCallbacks.length).toBe(1)
    rafCallbacks.shift()!(16)

    expect(inner.value!.style.getPropertyValue('--akari-light-x')).toBe('50px')
    expect(inner.value!.style.getPropertyValue('--akari-light-y')).toBe('30px')
    expect(outer.value!.style.getPropertyValue('--akari-light-x')).toBe('90px')
    expect(outer.value!.style.getPropertyValue('--akari-light-y')).toBe('70px')

    // Pending rAF is cancelled and hover attribute removed on unmount
    inner.value!.dispatchEvent(makePointerEvent('pointermove', 'mouse', 120, 80))
    expect(rafCallbacks.length).toBe(1)

    app.unmount()
    host.remove()
    expect(cancelSpy).toHaveBeenCalled()
    expect(document.documentElement.hasAttribute('data-custom-hover')).toBe(false)
  })
})
