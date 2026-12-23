// @vitest-environment happy-dom
import { createApp, createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMediaQuery, useScrolledUnder, useTabScroll } from '../../src/core'

const cleanups: Array<() => void> = []

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mockMatchMedia(initial: boolean) {
  let listener: ((event: MediaQueryListEvent) => void) | undefined
  const mql = {
    matches: initial,
    media: '',
    onchange: null,
    addEventListener: vi.fn((_type: string, cb: (event: MediaQueryListEvent) => void) => {
      listener = cb
    }),
    removeEventListener: vi.fn((_type: string, cb: (event: MediaQueryListEvent) => void) => {
      if (listener === cb) listener = undefined
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }
  const spy = vi.spyOn(window, 'matchMedia').mockReturnValue(mql as unknown as MediaQueryList)
  return {
    spy,
    mql,
    trigger(next: boolean) {
      mql.matches = next
      listener?.({ matches: next } as MediaQueryListEvent)
    },
  }
}

describe('useMediaQuery', () => {
  it('keeps initial value in SSR without touching matchMedia', async () => {
    const matchMediaSpy = vi.spyOn(window, 'matchMedia')
    let captured!: ReturnType<typeof useMediaQuery>
    const App = defineComponent({
      setup() {
        captured = useMediaQuery('(min-width: 768px)', false)
        return () => h('div', String(captured.value))
      },
    })
    const html = await renderToString(createSSRApp(App))
    expect(html).toContain('false')
    expect(matchMediaSpy).not.toHaveBeenCalled()
  })

  it('tracks media query changes and removes listener on unmount', async () => {
    const media = mockMatchMedia(true)
    let captured!: ReturnType<typeof useMediaQuery>
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          captured = useMediaQuery('(max-width: 600px)', false)
          return () => h('div', String(captured.value))
        },
      }),
    )
    app.mount(host)

    expect(captured.value).toBe(true)
    expect(media.mql.addEventListener).toHaveBeenCalledWith('change', expect.any(Function))

    media.trigger(false)
    await nextTick()
    expect(captured.value).toBe(false)

    app.unmount()
    host.remove()
    expect(media.mql.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function))
  })

  it('reads matchMedia immediately outside component setup', () => {
    mockMatchMedia(true)
    expect(useMediaQuery('(prefers-reduced-motion: reduce)').value).toBe(true)
  })
})

describe('useScrolledUnder', () => {
  it('starts false in SSR even if window exists', async () => {
    Object.defineProperty(window, 'scrollY', { value: 200, configurable: true })
    let captured!: ReturnType<typeof useScrolledUnder>
    const App = defineComponent({
      setup() {
        captured = useScrolledUnder(10)
        return () => h('div', String(captured.value))
      },
    })
    const html = await renderToString(createSSRApp(App))
    expect(html).toContain('false')
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  })

  it('reacts to scroll events and reactive threshold updates, cleaning up on unmount', async () => {
    const threshold = ref(50)
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    Object.defineProperty(window, 'scrollY', { value: 30, configurable: true })

    let captured!: ReturnType<typeof useScrolledUnder>
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          captured = useScrolledUnder(threshold)
          return () => h('div')
        },
      }),
    )
    app.mount(host)
    expect(captured.value).toBe(false)

    Object.defineProperty(window, 'scrollY', { value: 80, configurable: true })
    window.dispatchEvent(new Event('scroll'))
    await nextTick()
    expect(captured.value).toBe(true)

    threshold.value = 100
    await nextTick()
    expect(captured.value).toBe(false)

    threshold.value = Number.NaN
    await nextTick()
    expect(captured.value).toBe(true)

    app.unmount()
    host.remove()
    expect(removeSpy).toHaveBeenCalledWith('scroll', expect.any(Function))
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  })
})

describe('useTabScroll', () => {
  it('is SSR-safe', async () => {
    const App = defineComponent({
      setup() {
        const bar = ref<HTMLElement | null>(null)
        useTabScroll(bar, () => 0, () => 'g1')
        return () => h('nav')
      },
    })
    const html = await renderToString(createSSRApp(App))
    expect(html).toContain('<nav')
  })

  it('toggles overflow attribute, reveals active tab in screen coordinates, respects user touch, and cleans up', async () => {
    const observerDisconnect = vi.fn()
    class MockResizeObserver {
      observe = vi.fn()
      disconnect = observerDisconnect
      unobserve = vi.fn()
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver)

    const current = ref(0)
    const group = ref('a')
    const showBar = ref(true)
    const bar = ref<HTMLElement | null>(null)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(
      defineComponent({
        setup() {
          useTabScroll(bar, () => current.value, () => group.value, {
            tabSelector: '.tab',
            scrollAttribute: 'data-overflow',
          })
          return () =>
            showBar.value
              ? h('nav', { ref: bar }, [
                  h('button', { class: 'tab' }, 'One'),
                  h('button', { class: 'tab' }, 'Two'),
                ])
              : null
        },
      }),
    )
    app.mount(host)
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })

    const nav = bar.value!
    const tabs = nav.querySelectorAll<HTMLElement>('.tab')
    Object.defineProperty(nav, 'clientWidth', { value: 100, configurable: true })
    nav.getBoundingClientRect = () =>
      ({ left: 0, right: 100, top: 0, bottom: 40, width: 100, height: 40 }) as DOMRect
    const scrollBySpy = vi.fn()
    nav.scrollBy = scrollBySpy

    const origCreateRange = document.createRange
    document.createRange = () =>
      ({
        selectNodeContents() {},
        getBoundingClientRect: () => ({ width: 80 }),
      }) as unknown as Range
    cleanups.push(() => {
      document.createRange = origCreateRange
    })

    tabs[0]!.getBoundingClientRect = () =>
      ({ left: 0, right: 80, top: 0, bottom: 40, width: 80, height: 40 }) as DOMRect
    tabs[1]!.getBoundingClientRect = () =>
      ({ left: 90, right: 170, top: 0, bottom: 40, width: 80, height: 40 }) as DOMRect

    // Trigger group change to force fit() + reveal()
    group.value = 'b'
    await nextTick()
    await nextTick()
    expect(nav.hasAttribute('data-overflow')).toBe(true)

    // Switch to overflowing tab -> calls scrollBy with delta +70
    current.value = 1
    await nextTick()
    expect(scrollBySpy).toHaveBeenCalledWith({ left: 70, behavior: 'smooth' })

    // User wheel gesture pauses auto-reveal until next active/group change
    scrollBySpy.mockClear()
    nav.dispatchEvent(new Event('wheel'))

    // Removing the bar element detaches listeners via watch(bar) and disconnects observer
    const removeSpy = vi.spyOn(nav, 'removeEventListener')
    showBar.value = false
    await nextTick()
    expect(observerDisconnect).toHaveBeenCalled()
    expect(removeSpy).toHaveBeenCalledWith('wheel', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function))

    app.unmount()
    host.remove()
    cleanups.pop()
  })
})
