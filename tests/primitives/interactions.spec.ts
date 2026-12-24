// @vitest-environment happy-dom
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { provideUiContext } from '../../src/core'
import { DocHint, ImagePreview, enhanceLazyMedia } from '../../src/primitives'

const mountedApps: Array<{ app: App; container: HTMLElement }> = []

function mountApp(rootComponent: ReturnType<typeof defineComponent>, parent?: HTMLElement) {
  const container = parent ?? document.createElement('div')
  if (!parent) {
    document.body.appendChild(container)
  }
  const app = createApp(rootComponent)
  app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
  app.mount(container)
  mountedApps.push({ app, container })
  return { app, container }
}

function attachMockTooltipMethods(tooltip: HTMLElement) {
  const state = { showCalls: 0, hideCalls: 0 }
  const dispatchToggle = (newState: 'open' | 'closed') => {
    const event = new Event('toggle')
    Object.defineProperty(event, 'newState', { value: newState })
    tooltip.dispatchEvent(event)
  }
  Object.assign(tooltip, {
    show: () => {
      state.showCalls += 1
      dispatchToggle('open')
    },
    hide: () => {
      state.hideCalls += 1
      dispatchToggle('closed')
    },
  })
  return state
}

async function flushAsync() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}

beforeEach(() => {
  if (typeof HTMLElement.prototype.attachInternals !== 'function') {
    Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
      configurable: true,
      value() {
        return {
          states: new Set<string>(),
          setValidity() {},
          setFormValue() {},
          checkValidity: () => true,
          reportValidity: () => true,
        }
      },
    })
  }
  if (typeof HTMLElement.prototype.showPopover !== 'function') {
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      configurable: true,
      value() {},
    })
  }
  if (typeof HTMLElement.prototype.hidePopover !== 'function') {
    Object.defineProperty(HTMLElement.prototype, 'hidePopover', {
      configurable: true,
      value() {},
    })
  }
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    value() {
      return {
        playState: 'finished',
        finished: Promise.resolve(),
        cancel() {},
        finish() {},
      }
    },
  })
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    cb(0)
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  document.documentElement.style.overflow = ''
})

afterEach(() => {
  while (mountedApps.length > 0) {
    const entry = mountedApps.pop()
    entry?.app.unmount()
    entry?.container.remove()
  }
  document.body.innerHTML = ''
  document.documentElement.style.overflow = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('DocHint DOM interactions', () => {
  it('opens on click pin, closes on second click, Escape, and outside pointerdown', async () => {
    const { container } = mountApp(
      defineComponent({
        setup() {
          provideUiContext({ lang: 'en', contentSelector: '.custom-prose' })
          return () =>
            h('div', { class: 'custom-prose' }, [
              h(DocHint, { label: 'Info', title: 'Details', text: 'Helpful body' }),
            ])
        },
      }),
    )

    const trigger = container.querySelector('.doc-hint__trigger') as HTMLButtonElement
    const tooltip = container.querySelector('m3e-rich-tooltip') as HTMLElement
    const spy = attachMockTooltipMethods(tooltip)

    trigger.click()
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(spy.showCalls).toBe(1)

    // Second click closes.
    trigger.click()
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(spy.hideCalls).toBe(1)

    // Reopen and close with Escape (restores focus to trigger).
    trigger.click()
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const escEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    document.dispatchEvent(escEvent)
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger)

    // Reopen and close on outside pointerdown.
    trigger.click()
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }))
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('opens on hover delay and closes on leave delay', async () => {
    vi.useFakeTimers()
    const { container } = mountApp(
      defineComponent({
        setup() {
          return () => h(DocHint, { label: 'Hover me', text: 'Body' })
        },
      }),
    )

    const trigger = container.querySelector('.doc-hint__trigger') as HTMLButtonElement
    const tooltip = container.querySelector('m3e-rich-tooltip') as HTMLElement
    attachMockTooltipMethods(tooltip)

    trigger.dispatchEvent(new Event('pointerenter', { bubbles: false }))
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    vi.advanceTimersByTime(60)
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    trigger.dispatchEvent(new Event('pointerleave', { bubbles: false }))
    vi.advanceTimersByTime(200)
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('scopes activeCloser per Vue App instance so separate apps do not close each other', async () => {
    const appA = mountApp(
      defineComponent({
        setup() {
          return () =>
            h('div', [
              h(DocHint, { label: 'A1', text: 'First in app A' }),
              h(DocHint, { label: 'A2', text: 'Second in app A' }),
            ])
        },
      }),
    )
    const appB = mountApp(
      defineComponent({
        setup() {
          return () => h(DocHint, { label: 'B1', text: 'Only in app B' })
        },
      }),
    )

    const [a1Trigger, a2Trigger] = Array.from(
      appA.container.querySelectorAll('.doc-hint__trigger'),
    ) as HTMLButtonElement[]
    const [a1Tooltip, a2Tooltip] = Array.from(
      appA.container.querySelectorAll('m3e-rich-tooltip'),
    ) as HTMLElement[]
    const b1Trigger = appB.container.querySelector('.doc-hint__trigger') as HTMLButtonElement
    const b1Tooltip = appB.container.querySelector('m3e-rich-tooltip') as HTMLElement

    attachMockTooltipMethods(a1Tooltip!)
    attachMockTooltipMethods(a2Tooltip!)
    attachMockTooltipMethods(b1Tooltip)

    // Open A1 then A2 inside same app -> A1 closes.
    a1Trigger!.click()
    await nextTick()
    expect(a1Trigger!.getAttribute('aria-expanded')).toBe('true')

    a2Trigger!.click()
    await nextTick()
    expect(a1Trigger!.getAttribute('aria-expanded')).toBe('false')
    expect(a2Trigger!.getAttribute('aria-expanded')).toBe('true')

    // Open B1 inside a DIFFERENT app -> A2 remains open.
    b1Trigger.click()
    await nextTick()
    expect(b1Trigger.getAttribute('aria-expanded')).toBe('true')
    expect(a2Trigger!.getAttribute('aria-expanded')).toBe('true')
  })

  it('uses uiContext.contentSelector as expand boundary without relying on .vp-doc', async () => {
    const { container } = mountApp(
      defineComponent({
        setup() {
          provideUiContext({ lang: 'en', contentSelector: '.editorial-body' })
          return () =>
            h('div', { class: 'editorial-body' }, [
              h(DocHint, { label: 'Very long editorial annotation label', text: 'Note' }),
            ])
        },
      }),
    )

    const boundary = container.querySelector('.editorial-body') as HTMLElement
    const hint = container.querySelector('.doc-hint') as HTMLElement
    const trigger = container.querySelector('.doc-hint__trigger') as HTMLButtonElement
    const matchesSpy = vi.spyOn(boundary, 'matches')

    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true })
    boundary.getBoundingClientRect = () =>
      ({ left: 100, right: 320, top: 0, bottom: 100, width: 220, height: 100, x: 100, y: 0, toJSON: () => ({}) }) as DOMRect
    hint.getBoundingClientRect = () =>
      ({ left: 260, right: 280, top: 10, bottom: 30, width: 20, height: 20, x: 260, y: 10, toJSON: () => ({}) }) as DOMRect

    trigger.dispatchEvent(new Event('focusin', { bubbles: true }))
    await nextTick()

    expect(matchesSpy).toHaveBeenCalled()
    expect(matchesSpy.mock.calls.some(([sel]) => sel.includes('.editorial-body') && !sel.includes('.vp-doc'))).toBe(true)
    expect(hint.classList.contains('doc-hint--align-end')).toBe(true)
  })

  it('positions tooltip using transform-immune dimensions synchronously on beforetoggle and style mutations before toggle fires', async () => {
    const { container } = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(DocHint, {
              label: 'Corner hint',
              position: 'above-after',
              text: 'Aligned flush',
            })
        },
      }),
    )

    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })

    const root = container.querySelector('.doc-hint') as HTMLElement
    const tooltip = container.querySelector('m3e-rich-tooltip') as HTMLElement & {
      updateComplete?: Promise<unknown>
    }
    await tooltip.updateComplete
    let base = tooltip.shadowRoot?.querySelector<HTMLElement>('.base') ?? null
    if (!base) {
      const shadow = tooltip.shadowRoot ?? tooltip.attachShadow({ mode: 'open' })
      base = document.createElement('div')
      base.className = 'base'
      shadow.appendChild(base)
    }
    expect(base).toBeTruthy()

    root.getBoundingClientRect = () =>
      ({
        left: 300,
        right: 320,
        top: 210,
        bottom: 230,
        width: 20,
        height: 20,
        x: 300,
        y: 210,
        toJSON: () => ({}),
      }) as DOMRect

    // Simulate un-transformed layout size (300x100) while scaled by 0.8 around center (250, 150).
    let leftPx = 100
    let topPx = 100
    Object.defineProperty(base, 'offsetWidth', { value: 300, configurable: true })
    Object.defineProperty(base, 'offsetHeight', { value: 100, configurable: true })
    base.style.left = `${leftPx}px`
    base.style.top = `${topPx}px`
    base.getBoundingClientRect = () => {
      const cx = Number.parseFloat(base.style.left) + 150
      const cy = Number.parseFloat(base.style.top) + 50
      return {
        left: cx - 120,
        right: cx + 120,
        top: cy - 40,
        bottom: cy + 40,
        width: 240,
        height: 80,
        x: cx - 120,
        y: cy - 40,
        toJSON: () => ({}),
      } as DOMRect
    }

    // Fire beforetoggle('open') WITHOUT firing toggle yet.
    const beforeOpen = new Event('beforetoggle')
    Object.defineProperty(beforeOpen, 'newState', { value: 'open' })
    tooltip.dispatchEvent(beforeOpen)

    // Expected flush above-after alignment:
    // desiredLeft = trigger.right (320) - offsetWidth (300) = 20
    // desiredTop = trigger.top (210) - gap (8) - offsetHeight (100) = 102
    expect(Number.parseFloat(base.style.left)).toBeCloseTo(20, 1)
    expect(Number.parseFloat(base.style.top)).toBeCloseTo(102, 1)

    // Simulate @m3e/web rewriting inline style position BEFORE async toggle fires.
    leftPx = 140
    topPx = 90
    base.style.left = `${leftPx}px`
    base.style.top = `${topPx}px`
    await flushAsync()

    // MutationObserver should re-clamp using positionActive (even though toggle hasn't fired yet).
    expect(Number.parseFloat(base.style.left)).toBeCloseTo(20, 1)
    expect(Number.parseFloat(base.style.top)).toBeCloseTo(102, 1)
  })
})

describe('ImagePreview DOM interactions', () => {
  it('supports controlled open/close, keyboard zoom/rotate/reset/Escape, and custom teleportTo', async () => {
    const portal = document.createElement('div')
    portal.id = 'custom-portal'
    document.body.appendChild(portal)

    const isOpen = ref(false)
    const updates: boolean[] = []

    const { container } = mountApp(
      defineComponent({
        setup() {
          provideUiContext({ lang: 'en', teleportTarget: '#unused-target' })
          return () =>
            h(ImagePreview, {
              src: '/img/sample.png',
              alt: 'Sample',
              open: isOpen.value,
              teleportTo: '#custom-portal',
              'onUpdate:open': (val: boolean) => {
                updates.push(val)
                isOpen.value = val
              },
            })
        },
      }),
    )

    const root = container.querySelector('.akari-image-preview') as HTMLElement
    expect(root).not.toBeNull()
    expect(root.hasAttribute('data-controlled')).toBe(true)
    expect(portal.querySelector('.akari-image-preview__overlay')).toBeNull()

    isOpen.value = true
    await flushAsync()

    expect(root.hasAttribute('data-controlled')).toBe(true)
    const overlay = portal.querySelector('.akari-image-preview__overlay') as HTMLElement
    expect(overlay).not.toBeNull()
    expect(overlay.getAttribute('role')).toBe('dialog')
    expect(document.documentElement.style.overflow).toBe('hidden')

    const img = portal.querySelector('.akari-image-preview__image') as HTMLImageElement
    const scaleBtn = portal.querySelector('.akari-image-preview__scale') as HTMLButtonElement
    expect(scaleBtn.textContent?.trim()).toBe('100%')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '+', cancelable: true }))
    await nextTick()
    expect(scaleBtn.textContent?.trim()).toBe('125%')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '-', cancelable: true }))
    await nextTick()
    expect(scaleBtn.textContent?.trim()).toBe('100%')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', cancelable: true }))
    await nextTick()
    expect(img.style.transform).toContain('rotate(90deg)')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'R', shiftKey: true, cancelable: true }))
    await nextTick()
    expect(img.style.transform).toContain('rotate(0deg)')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '=', cancelable: true }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', cancelable: true }))
    await nextTick()
    expect(scaleBtn.textContent?.trim()).toBe('125%')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '0', cancelable: true }))
    await nextTick()
    expect(scaleBtn.textContent?.trim()).toBe('100%')
    expect(img.style.transform).toContain('rotate(0deg)')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await flushAsync()
    expect(isOpen.value).toBe(false)
    expect(root.hasAttribute('data-controlled')).toBe(true)
    expect(updates).toContain(true)
    expect(updates).toContain(false)
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('uses uiContext.teleportTarget when teleportTo prop is omitted', async () => {
    const portal = document.createElement('div')
    portal.id = 'ctx-portal'
    document.body.appendChild(portal)

    const isOpen = ref(true)
    mountApp(
      defineComponent({
        setup() {
          provideUiContext({ lang: 'en', teleportTarget: '#ctx-portal' })
          return () =>
            h(ImagePreview, {
              src: '/img/b.png',
              alt: 'B',
              open: isOpen.value,
            })
        },
      }),
    )

    await flushAsync()
    expect(portal.querySelector('.akari-image-preview__overlay')).not.toBeNull()
  })

  it('handles nested scroll locks safely via acquireScrollLock', async () => {
    document.documentElement.style.overflow = 'auto'
    const open1 = ref(false)
    const open2 = ref(false)

    mountApp(
      defineComponent({
        setup() {
          return () =>
            h('div', [
              h(ImagePreview, { src: '/img/1.png', alt: '1', open: open1.value }),
              h(ImagePreview, { src: '/img/2.png', alt: '2', open: open2.value }),
            ])
        },
      }),
    )

    open1.value = true
    await flushAsync()
    expect(document.documentElement.style.overflow).toBe('hidden')

    open2.value = true
    await flushAsync()
    expect(document.documentElement.style.overflow).toBe('hidden')

    // Closing the first overlay must keep body locked while the second stays open.
    open1.value = false
    await flushAsync()
    expect(document.documentElement.style.overflow).toBe('hidden')

    // Closing the last overlay restores the original overflow.
    open2.value = false
    await flushAsync()
    expect(document.documentElement.style.overflow).toBe('auto')
  })

  it('releases scroll lock if unmounted while open', async () => {
    document.documentElement.style.overflow = 'scroll'
    const { app, container } = mountApp(
      defineComponent({
        setup() {
          return () => h(ImagePreview, { src: '/img/x.png', alt: 'X', open: true })
        },
      }),
    )
    await flushAsync()
    expect(document.documentElement.style.overflow).toBe('hidden')

    app.unmount()
    container.remove()
    mountedApps.pop()
    expect(document.documentElement.style.overflow).toBe('scroll')
  })

  it('opens modal from a slotted <img> without src prop using slotted src and alt', async () => {
    const { container } = mountApp(
      defineComponent({
        setup() {
          provideUiContext({
            lang: 'en',
            resolveMediaMeta: (key) =>
              key === './chart.png' ? { width: 1200, height: 600, color: '#3366ff' } : null,
          })
          return () =>
            h(ImagePreview, null, {
              default: () =>
                h('img', {
                  src: '/assets/chart.webp',
                  alt: 'Slotted alt',
                  'data-akari-image-src': './chart.png',
                }),
            })
        },
      }),
    )

    const slottedImg = container.querySelector('img') as HTMLImageElement
    Object.defineProperty(slottedImg, 'complete', { value: true, configurable: true })
    slottedImg.dispatchEvent(new Event('load'))
    await nextTick()

    const trigger = container.querySelector('.akari-image-preview__trigger') as HTMLButtonElement
    trigger.click()
    await flushAsync()

    const modalImg = document.body.querySelector('.akari-image-preview__image') as HTMLImageElement
    expect(modalImg).not.toBeNull()
    expect(new URL(modalImg.getAttribute('src') ?? '', window.location.href).pathname).toBe(
      '/assets/chart.webp',
    )
    expect(modalImg.getAttribute('alt')).toBe('Slotted alt')
  })

  it('enhanceLazyMedia skips images inside [data-akari-media="managed"] containers', () => {
    const root = document.createElement('div')
    root.innerHTML = `
      <section class="chat-transcript" data-akari-media="managed">
        <img class="avatar" src="/avatar.png" alt="Avatar" />
      </section>
      <p><img class="article-img" src="/article.png" alt="Article" /></p>
    `
    enhanceLazyMedia(root)

    const avatar = root.querySelector('.avatar') as HTMLImageElement
    const articleImg = root.querySelector('.article-img') as HTMLImageElement
    expect(avatar.closest('.akari-lazy-media')).toBeNull()
    expect(articleImg.closest('.akari-lazy-media')).not.toBeNull()
  })
})
