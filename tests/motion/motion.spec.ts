// @vitest-environment happy-dom
import { createApp, createSSRApp, defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { provideUiContext } from '../../src/core'
import {
  M3_SPATIAL_SPRINGS,
  MorphDialog,
  computeRevealMorph,
  createMorphDialog,
  cubicBezier,
  fullClipPath,
  getContainerMotionPreset,
  getSearchMotionPreset,
  insetClipPath,
  linearEasing,
  parseColor,
  parseEasing,
  prefersReducedMotion,
  readFlightMotion,
  springAt,
  springSettle,
  useCompositedDrawer,
  usePointerLight,
} from '../../src/motion'

beforeAll(() => {
  if (typeof HTMLElement !== 'undefined' && !('attachInternals' in HTMLElement.prototype)) {
    Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
      configurable: true,
      value() {
        return {
          states: new Set<string>(),
          setFormValue() {},
          setValidity() {},
        }
      },
    })
  }
})

const cleanups: Array<() => void> = []

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()?.()
  }
  delete document.documentElement.dataset.akariGpuTier
  delete document.documentElement.dataset.customGpu
  document.documentElement.style.overflow = ''
  vi.restoreAllMocks()
})

function mountNode(node: () => ReturnType<typeof h>) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const app = createApp(defineComponent({ render: node }))
  app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
  app.mount(container)
  cleanups.push(() => {
    app.unmount()
    container.remove()
  })
  return container
}

describe('motion tween utilities', () => {
  it('evaluates cubicBezier at endpoints and interior points', () => {
    const ease = cubicBezier(0.2, 0, 0, 1)
    expect(ease(0)).toBe(0)
    expect(ease(1)).toBe(1)
    expect(ease(-0.2)).toBe(0)
    expect(ease(1.5)).toBe(1)
    expect(ease(0.5)).toBeGreaterThan(0.5)
    expect(ease(0.5)).toBeLessThan(1)
  })

  it('parses CSS linear() easing with explicit and omitted stop positions', () => {
    const curve = linearEasing('0, 0.8 40%, 1')
    expect(curve).not.toBeNull()
    expect(curve!(0)).toBeCloseTo(0)
    expect(curve!(0.2)).toBeCloseTo(0.4)
    expect(curve!(0.4)).toBeCloseTo(0.8)
    expect(curve!(0.7)).toBeCloseTo(0.9)
    expect(curve!(1)).toBeCloseTo(1)

    const even = linearEasing('0, 0.5, 1')
    expect(even!(0.5)).toBeCloseTo(0.5)
    expect(even!(0.25)).toBeCloseTo(0.25)

    expect(linearEasing('0')).toBeNull()
    expect(linearEasing('bad, 1')).toBeNull()
    expect(linearEasing('0, 1 foo')).toBeNull()
  })

  it('parses cubic-bezier(), linear(), and falls back to linear for keywords', () => {
    const b = parseEasing('cubic-bezier(0.2, 0, 0, 1)')
    expect(b(0.5)).toBeGreaterThan(0.5)

    const l = parseEasing('linear(0, 1.2 50%, 1)')
    expect(l(0.5)).toBeCloseTo(1.2)

    const fallback = parseEasing('ease-in-out')
    expect(fallback(0.35)).toBeCloseTo(0.35)
  })

  it('parses rgb(), rgba(), and color(srgb ...)', () => {
    expect(parseColor('rgb(10, 20, 30)')).toEqual([10, 20, 30, 1])
    expect(parseColor('rgba(10, 20, 30, 0.5)')).toEqual([10, 20, 30, 0.5])
    const srgb = parseColor('color(srgb 1 0.5 0 / 0.25)')
    expect(srgb[0]).toBeCloseTo(255)
    expect(srgb[1]).toBeCloseTo(127.5)
    expect(srgb[2]).toBeCloseTo(0)
    expect(srgb[3]).toBeCloseTo(0.25)
  })

  it('models underdamped, critically damped, and overdamped springs', () => {
    expect(springAt(M3_SPATIAL_SPRINGS.expressive, 0)).toBe(0)
    expect(springAt(M3_SPATIAL_SPRINGS.expressive, -1)).toBe(0)
    expect(springAt(M3_SPATIAL_SPRINGS.expressive, 1)).toBeCloseTo(1, 3)

    // Expressive spatial spring overshoots slightly above 1.
    let peak = 0
    for (let ms = 0; ms <= 600; ms += 10) {
      peak = Math.max(peak, springAt(M3_SPATIAL_SPRINGS.expressive, ms / 1000))
    }
    expect(peak).toBeGreaterThan(1)

    // Critically damped and overdamped springs do not overshoot 1.
    expect(springAt({ dampingRatio: 1, stiffness: 400 }, 0.2)).toBeLessThan(1)
    expect(springAt({ dampingRatio: 1.5, stiffness: 400 }, 0.2)).toBeLessThan(1)

    const settleExpressive = springSettle(M3_SPATIAL_SPRINGS.expressive)
    const settleStandard = springSettle(M3_SPATIAL_SPRINGS.standard)
    expect(settleExpressive).toBeGreaterThan(0.1)
    expect(settleStandard).toBeGreaterThan(0.05)
    expect(settleStandard).toBeLessThan(settleExpressive)
  })

  it('reads flight motion from CSS custom properties and handles SSR fallbacks', () => {
    const host = document.createElement('div')
    host.style.setProperty('--md-sys-motion-spring-default-spatial', '0.6s linear(0, 1.1 60%, 1)')
    host.style.setProperty('--md-sys-motion-duration-medium-2', '320ms')
    host.style.setProperty('--md-sys-motion-easing-emphasized-decelerate', 'cubic-bezier(0.05, 0.7, 0.1, 1)')
    document.body.appendChild(host)
    cleanups.push(() => host.remove())

    const spatial = readFlightMotion({ host })
    expect(spatial.duration).toBe(600)
    expect(spatial.ease(0.6)).toBeCloseTo(1.1)

    const fast = readFlightMotion({ fast: true, host })
    expect(fast.duration).toBe(320)
    expect(fast.ease(0.5)).toBeGreaterThan(0.5)

    // Simulate SSR (no document).
    const origDocument = globalThis.document
    vi.stubGlobal('document', undefined)
    try {
      expect(readFlightMotion().duration).toBe(500)
      expect(readFlightMotion(true).duration).toBe(300)
    } finally {
      vi.stubGlobal('document', origDocument)
    }
  })
})

describe('motion reveal utilities', () => {
  it('computes reveal morph for LTR, RTL, and clamped bounds', () => {
    const trigger = { left: 20, top: 10, width: 200, height: 40 }
    const panel = { left: 100, top: 80, width: 500, height: 400 }
    const anchor = { left: 140, top: 100, width: 300, height: 48 }

    const ltr = computeRevealMorph(trigger, panel, anchor, false)
    expect(ltr.translateX).toBe(20 - 140)
    expect(ltr.translateY).toBe(10 - 104)
    expect(ltr.clip).toEqual({ top: 24, right: 260, bottom: 336, left: 40 })
    expect(ltr.radius).toBe(20)

    const rtl = computeRevealMorph(trigger, panel, anchor, true)
    // Right edge of anchor (440) minus trigger width (200) = 240.
    expect(rtl.translateX).toBe(20 - 240)
    expect(rtl.clip.left).toBe(140)
    expect(rtl.clip.right).toBe(160)

    const oversized = computeRevealMorph(
      { left: 0, top: 0, width: 900, height: 900 },
      panel,
      { left: 0, top: 0, width: 100, height: 100 },
      false,
    )
    expect(oversized.clip).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
    expect(oversized.radius).toBe(200)

    expect(insetClipPath(ltr.clip, ltr.radius)).toBe('inset(24px 260px 336px 40px round 20px)')
    expect(fullClipPath(28, 32)).toBe('inset(-32px round 60px)')
  })

  it('returns distinct expressive and standard presets (with search alias)', () => {
    expect(getSearchMotionPreset).toBe(getContainerMotionPreset)
    const exp = getContainerMotionPreset('expressive')
    const std = getContainerMotionPreset('standard')
    expect(exp.duration).toBeGreaterThan(std.duration)
    expect(exp.exitDuration).toBeGreaterThan(std.exitDuration)
  })

  it('detects reduced motion via GPU dataset flag or OS media query', () => {
    const matchSpy = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList)

    expect(prefersReducedMotion()).toBe(false)

    document.documentElement.dataset.akariGpuTier = 'bad'
    expect(prefersReducedMotion()).toBe(true)

    document.documentElement.dataset.akariGpuTier = 'good'
    expect(prefersReducedMotion()).toBe(false)

    document.documentElement.dataset.customGpu = 'bad'
    expect(prefersReducedMotion({ gpuDatasetKey: 'customGpu' })).toBe(true)

    delete document.documentElement.dataset.customGpu
    matchSpy.mockReturnValue({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList)
    expect(prefersReducedMotion()).toBe(true)
  })
})

describe('createMorphDialog and MorphDialog.vue', () => {
  it('manages open/close/finalizeClose and restores focus', () => {
    const btn = document.createElement('button')
    document.body.appendChild(btn)
    cleanups.push(() => btn.remove())
    btn.focus()

    const dialog = createMorphDialog({ closeOnNavigate: false })
    expect(dialog.isOpen.value).toBe(false)
    dialog.open(btn)
    expect(dialog.isOpen.value).toBe(true)
    expect(dialog.trigger.value).toBe(btn)

    dialog.close()
    expect(dialog.isOpen.value).toBe(false)
    btn.blur()
    dialog.finalizeClose()
    expect(document.activeElement).toBe(btn)
  })

  it('auto-closes on watchSource and uiContext.pagePath changes', async () => {
    const route = ref('/a')
    const trigger = document.createElement('button')
    let watchDialog!: ReturnType<typeof createMorphDialog>
    let pageDialog!: ReturnType<typeof createMorphDialog>

    const pagePath = ref('/one')

    const Child = defineComponent({
      setup() {
        watchDialog = createMorphDialog({ watchSource: () => route.value })
        pageDialog = createMorphDialog()
        return () => h('div')
      },
    })

    const Provider = defineComponent({
      setup() {
        provideUiContext(() => ({ pagePath: pagePath.value }))
        return () => h(Child)
      },
    })

    mountNode(() => h(Provider))

    watchDialog.open(trigger)
    pageDialog.open(trigger)
    expect(watchDialog.isOpen.value).toBe(true)
    expect(pageDialog.isOpen.value).toBe(true)

    route.value = '/b'
    await nextTick()
    expect(watchDialog.isOpen.value).toBe(false)
    expect(pageDialog.isOpen.value).toBe(true)

    pagePath.value = '/two'
    await nextTick()
    expect(pageDialog.isOpen.value).toBe(false)
  })

  it('renders MorphDialog cleanly in SSR and mounts in happy-dom with lockScroll', async () => {
    const ssrState = createMorphDialog({ closeOnNavigate: false })
    const ssrApp = createSSRApp(
      defineComponent({
        render: () =>
          h(MorphDialog, {
            state: ssrState,
            titleId: 'ssr-dialog-title',
            title: 'Preferences',
            icon: 'settings',
          }),
      }),
    )
    const html = await renderToString(ssrApp)
    expect(html).toContain('<dialog')
    expect(html).not.toMatch(/<dialog[^>]*\sopen(?:=|\s|>)/)

    const btn = document.createElement('button')
    document.body.appendChild(btn)
    cleanups.push(() => btn.remove())

    const state = createMorphDialog({ closeOnNavigate: false })
    const container = mountNode(() =>
      h(
        MorphDialog,
        {
          state,
          titleId: 'live-dialog-title',
          title: 'Settings',
          icon: 'tune',
          lockScroll: true,
        },
        { default: () => h('p', 'Dialog body') },
      ),
    )

    state.open(btn)
    await nextTick()
    expect(container.querySelector('#live-dialog-title')?.textContent).toContain('Settings')
    expect(container.textContent).toContain('Dialog body')
    expect(document.documentElement.style.overflow).toBe('hidden')

    state.close()
    await nextTick()
    expect(document.documentElement.style.overflow).toBe('')
  })
})

describe('useCompositedDrawer', () => {
  it('patches shadowRoot adoptedStyleSheets when custom element is defined and cleans up on unmount', async () => {
    const origCSSStyleSheet = globalThis.CSSStyleSheet
    class MockStyleSheet {
      text = ''
      replaceSync(value: string) {
        this.text = value
      }
    }
    vi.stubGlobal('CSSStyleSheet', MockStyleSheet)
    cleanups.push(() => vi.stubGlobal('CSSStyleSheet', origCSSStyleSheet))

    const whenDefinedSpy = vi
      .spyOn(customElements, 'whenDefined')
      .mockResolvedValue(class {} as CustomElementConstructor)

    const fakeRoot = {
      adoptedStyleSheets: [] as unknown[],
      querySelector: (sel: string) => (sel === '.start' ? document.createElement('div') : null),
      append() {},
    }
    const drawerEl = { shadowRoot: fakeRoot } as unknown as HTMLElement
    const drawerRef = shallowRef<HTMLElement | null>(drawerEl)

    const app = createApp(
      defineComponent({
        setup() {
          useCompositedDrawer(drawerRef)
          return () => h('div')
        },
      }),
    )
    const host = document.createElement('div')
    document.body.appendChild(host)
    app.mount(host)

    await Promise.resolve()
    await nextTick()

    expect(whenDefinedSpy).toHaveBeenCalledWith('m3e-drawer-container')
    expect(fakeRoot.adoptedStyleSheets.length).toBe(1)
    expect((fakeRoot.adoptedStyleSheets[0] as MockStyleSheet).text).toContain('transform')

    app.unmount()
    host.remove()
    expect(fakeRoot.adoptedStyleSheets.length).toBe(0)
  })
})

describe('usePointerLight GPU tier degradation', () => {
  it('skips tracking on bad GPU, clears existing lit state, and resumes on good GPU', async () => {
    const rafQueue: Array<(now: number) => void> = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    const flushRaf = (now = 16) => {
      while (rafQueue.length) {
        const cb = rafQueue.shift()!
        cb(now)
      }
    }

    const host = document.createElement('div')
    const card = document.createElement('div')
    card.setAttribute('data-akari-lit', '')
    card.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 200,
        bottom: 100,
        width: 200,
        height: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect
    host.getBoundingClientRect = card.getBoundingClientRect
    host.appendChild(card)
    document.body.appendChild(host)

    const scopeRef = ref<HTMLElement | null>(host)
    const app = createApp(
      defineComponent({
        setup() {
          usePointerLight(scopeRef)
          return () => h('div')
        },
      }),
    )
    const mountEl = document.createElement('div')
    document.body.appendChild(mountEl)
    app.mount(mountEl)
    cleanups.push(() => {
      app.unmount()
      mountEl.remove()
      host.remove()
    })

    const fireMove = (target: Element, x: number, y: number) => {
      const ev = new Event('pointermove', { bubbles: true }) as PointerEvent
      Object.defineProperty(ev, 'pointerType', { value: 'mouse' })
      Object.defineProperty(ev, 'clientX', { value: x })
      Object.defineProperty(ev, 'clientY', { value: y })
      target.dispatchEvent(ev)
      flushRaf()
    }

    // Start in bad mode: pointer move must do nothing
    document.documentElement.dataset.akariGpuTier = 'bad'
    await Promise.resolve()
    fireMove(card, 50, 50)
    expect(card.hasAttribute('data-akari-lit-hover')).toBe(false)
    expect(card.hasAttribute('data-akari-lit-active')).toBe(false)
    expect(document.documentElement.hasAttribute('data-akari-hover')).toBe(false)

    // Switch to good mode: tracking resumes
    document.documentElement.dataset.akariGpuTier = 'good'
    await Promise.resolve()
    await nextTick()
    fireMove(card, 50, 50)
    expect(card.hasAttribute('data-akari-lit-hover')).toBe(true)
    expect(document.documentElement.hasAttribute('data-akari-hover')).toBe(true)

    // Toggle back to bad mode: existing lit & hover state clears immediately
    document.documentElement.dataset.akariGpuTier = 'bad'
    await Promise.resolve()
    await nextTick()
    expect(card.hasAttribute('data-akari-lit-hover')).toBe(false)
    expect(card.hasAttribute('data-akari-lit-active')).toBe(false)
    expect(document.documentElement.hasAttribute('data-akari-hover')).toBe(false)
  })
})
