// @vitest-environment happy-dom
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_LIGHT_SETTLE_FADE_MS,
  DEFAULT_LIGHT_SETTLE_HOLD_MS,
  LIGHT_SETTLE_ATTRIBUTE,
  LIGHT_SETTLE_FADE_MS_VAR,
  StateMorph,
  StateTransitionGroup,
  VT_CAPTURING_ATTRIBUTE,
  clearLightSettle,
  createSharedAnchorRegistry,
  provideSharedAnchors,
  safeAnimate,
  useSharedAnchor,
  useStateTransition,
} from '../../src/motion'

const cleanups: Array<() => void> = []

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.()
  clearLightSettle()
  document.documentElement.removeAttribute(VT_CAPTURING_ATTRIBUTE)
  document.body.innerHTML = ''
  document.head.querySelectorAll('style[data-akari-state-vt]').forEach((el) => el.remove())
  Reflect.deleteProperty(document, 'startViewTransition')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function mockRect(el: Element, left: number, top: number, width: number, height: number): void {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect)
}

function mountApp(root: ReturnType<typeof defineComponent>) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const app = createApp(root)
  app.mount(container)
  const unmount = () => {
    app.unmount()
    container.remove()
  }
  cleanups.push(unmount)
  return { container, app, unmount }
}

describe('useSharedAnchor & view-transition driver', () => {
  it('keeps idle anchors free of view-transition-name, assigns unique temp names during VT, cleans up, and routes focus', async () => {
    const registry = createSharedAnchorRegistry()
    const expanded = ref(false)
    let vtCalled = 0
    let observedOldNames: Record<string, string> = {}
    let observedNewNames: Record<string, string> = {}
    let resolveFinished!: () => void
    const finishedPromise = new Promise<void>((r) => {
      resolveFinished = r
    })

    let cardEl: HTMLElement | null = null
    let titleEl: HTMLElement | null = null
    let detailEl: HTMLElement | null = null
    let closeBtnEl: HTMLElement | null = null

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => {
        vtCalled += 1
        observedOldNames = {
          card: cardEl?.style.viewTransitionName ?? '',
          title: titleEl?.style.viewTransitionName ?? '',
        }
        const updateCallbackDone = Promise.resolve().then(async () => {
          await callback()
          observedNewNames = {
            detail: detailEl?.style.viewTransitionName ?? '',
          }
        })
        return {
          ready: Promise.resolve(),
          updateCallbackDone,
          finished: finishedPromise,
          skipTransition: vi.fn(),
        }
      }),
    })

    const CardItem = defineComponent({
      setup() {
        const { anchorRef: cardRef } = useSharedAnchor({
          id: 'post-1',
          slot: 'card',
          kind: 'box',
        })
        const { anchorRef: titleRef } = useSharedAnchor({
          id: 'post-1',
          slot: 'title',
          kind: 'text',
        })
        return () =>
          h('article', { ref: (el) => { cardRef.value = el as HTMLElement | null; cardEl = el as HTMLElement | null } }, [
            h('h2', { ref: (el) => { titleRef.value = el as HTMLElement | null; titleEl = el as HTMLElement | null } }, 'Hello'),
          ])
      },
    })

    const DetailView = defineComponent({
      setup() {
        const { anchorRef: cardRef } = useSharedAnchor({
          id: 'post-1',
          slot: 'card',
          kind: 'box',
        })
        return () =>
          h('section', { ref: (el) => { cardRef.value = el as HTMLElement | null; detailEl = el as HTMLElement | null } }, [
            h('button', { ref: (el) => { closeBtnEl = el as HTMLElement | null } }, 'Close'),
          ])
      },
    })

    let transitionApi!: ReturnType<typeof useStateTransition>
    mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          transitionApi = useStateTransition({ registry })
          return () => (expanded.value ? h(DetailView) : h(CardItem))
        },
      }),
    )

    await nextTick()
    expect(cardEl).not.toBeNull()
    expect(cardEl!.style.viewTransitionName).toBe('')
    expect(titleEl!.style.viewTransitionName).toBe('')

    const runPromise = transitionApi.run({
      driver: 'auto',
      sharedId: 'post-1',
      curve: 'm3-expressive',
      mutate: () => {
        expanded.value = true
      },
      focusTarget: () => closeBtnEl,
    })

    // Flush microtasks so updateCallbackDone completes while finished is still pending.
    await Promise.resolve()
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(vtCalled).toBe(1)
    expect(observedOldNames.card).toMatch(/^akari-vt-card/)
    expect(observedOldNames.title).toMatch(/^akari-vt-title/)
    expect(observedOldNames.card).not.toBe(observedOldNames.title)
    expect(observedNewNames.detail).toBe(observedOldNames.card)
    expect(document.head.querySelector('style[data-akari-state-vt]')).not.toBeNull()

    resolveFinished()
    const result = await runPromise
    expect(result.driverUsed).toBe('view-transition')
    expect(result.interrupted).toBe(false)
    expect(detailEl!.style.viewTransitionName).toBe('')
    expect(document.head.querySelector('style[data-akari-state-vt]')).toBeNull()
    expect(document.documentElement.hasAttribute('data-akari-vt-capturing')).toBe(false)
    expect(document.activeElement).toBe(closeBtnEl)
  })

  it('synchronizes root cross-fade duration, injects box class/radius keyframes, and applies content fade-through rules', async () => {
    const registry = createSharedAnchorRegistry()
    const expanded = ref(false)
    let resolveFinished!: () => void
    const finishedPromise = new Promise<void>((r) => {
      resolveFinished = r
    })

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => {
        const updateCallbackDone = Promise.resolve().then(() => callback())
        return {
          ready: Promise.resolve(),
          updateCallbackDone,
          finished: finishedPromise,
          skipTransition: vi.fn(),
        }
      }),
    })

    const Outgoing = defineComponent({
      setup() {
        const surface = useSharedAnchor({ id: 'card-bg', slot: 'surface', kind: 'box' })
        const content = useSharedAnchor({ id: 'card-bg', slot: 'content', kind: 'content' })
        return () =>
          h('div', [
            h('div', {
              ref: (el) => { surface.anchorRef.value = el as HTMLElement | null },
              style: { borderRadius: '20px', backgroundColor: 'rgb(240, 240, 245)' },
            }),
            h('div', {
              ref: (el) => { content.anchorRef.value = el as HTMLElement | null },
            }, 'Excerpt'),
          ])
      },
    })

    const Incoming = defineComponent({
      setup() {
        const surface = useSharedAnchor({ id: 'card-bg', slot: 'surface', kind: 'box' })
        const content = useSharedAnchor({ id: 'card-bg', slot: 'content', kind: 'content' })
        return () =>
          h('div', [
            h('div', {
              ref: (el) => { surface.anchorRef.value = el as HTMLElement | null },
              style: { borderRadius: '28px', backgroundColor: 'rgb(230, 224, 248)' },
            }),
            h('div', {
              ref: (el) => { content.anchorRef.value = el as HTMLElement | null },
            }, 'Article body'),
          ])
      },
    })

    let transitionApi!: ReturnType<typeof useStateTransition>
    mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          transitionApi = useStateTransition({ registry })
          return () => (expanded.value ? h(Incoming) : h(Outgoing))
        },
      }),
    )

    await nextTick()
    const runPromise = transitionApi.run({
      driver: 'view-transition',
      sharedId: 'card-bg',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 500 },
      mutate: () => {
        expanded.value = true
      },
    })

    await Promise.resolve()
    await nextTick()
    await Promise.resolve()
    await nextTick()

    const styleText = document.head.querySelector('style[data-akari-state-vt]')?.textContent ?? ''
    // Root cross-fade must follow ~0.88 * spatial (440ms), not premature 200ms effects default.
    expect(styleText).toContain('::view-transition-old(root), ::view-transition-new(root)')
    expect(styleText).toContain('animation-duration: 440ms')
    // Small radius delta (20px -> 28px, <= 12px) keeps compositor-only static border-radius.
    expect(styleText).not.toContain('@keyframes akari-vt-radius-akari-vt-surface')
    expect(styleText).toContain('::view-transition-image-pair(akari-vt-surface) { overflow: clip; border-radius: 28px; }')
    expect(styleText).toContain('::view-transition-old(akari-vt-content)')
    expect(styleText).toContain('akari-vt-fade-out')
    expect(styleText).toContain('akari-vt-fade-in')

    const incomingSurface = registry.getById('card-bg').find((e) => e.slot === 'surface')?.element
    expect(incomingSurface?.style.getPropertyValue('view-transition-class')).toBe('akari-vt-box')

    resolveFinished()
    await runPromise
  })

  it('emits enter-up rule for entering-only anchors, early typography handoff for text, and awaits updateComplete', async () => {
    const registry = createSharedAnchorRegistry()
    const expanded = ref(false)
    let resolveFinished!: () => void
    const finishedPromise = new Promise<void>((r) => {
      resolveFinished = r
    })

    let resolveLit!: () => void
    let litResolved = false
    const litUpdateComplete = new Promise<void>((r) => {
      resolveLit = () => {
        litResolved = true
        r()
      }
    })
    let observedLitSettledBeforeAssign = false

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => {
        const updateCallbackDone = Promise.resolve().then(async () => {
          await callback()
          observedLitSettledBeforeAssign = litResolved
        })
        return {
          ready: Promise.resolve(),
          updateCallbackDone,
          finished: finishedPromise,
          skipTransition: vi.fn(),
        }
      }),
    })

    const Outgoing = defineComponent({
      setup() {
        const title = useSharedAnchor({ id: 'hero-1', slot: 'title', kind: 'text' })
        return () =>
          h('div', [
            h('span', {
              ref: (el) => { title.anchorRef.value = el as HTMLElement | null },
            }, 'Old title'),
          ])
      },
    })

    const Incoming = defineComponent({
      setup() {
        const title = useSharedAnchor({ id: 'hero-1', slot: 'title', kind: 'text' })
        const subtitle = useSharedAnchor({ id: 'hero-1', slot: 'subtitle', kind: 'content' })
        return () =>
          h('div', [
            h('fake-lit-chip', {
              ref: (el) => {
                if (el) {
                  ;(el as unknown as { updateComplete: Promise<void> }).updateComplete =
                    litUpdateComplete
                }
              },
            }),
            h('h1', {
              ref: (el) => { title.anchorRef.value = el as HTMLElement | null },
            }, 'New title'),
            h('p', {
              ref: (el) => { subtitle.anchorRef.value = el as HTMLElement | null },
            }, 'Subtitle copy'),
          ])
      },
    })

    let transitionApi!: ReturnType<typeof useStateTransition>
    mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          transitionApi = useStateTransition({ registry })
          return () => (expanded.value ? h(Incoming) : h(Outgoing))
        },
      }),
    )

    await nextTick()
    const runPromise = transitionApi.run({
      driver: 'view-transition',
      sharedId: 'hero-1',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 500 },
      mutate: () => {
        expanded.value = true
      },
    })

    await Promise.resolve()
    await nextTick()
    setTimeout(() => resolveLit(), 5)
    await new Promise((r) => setTimeout(r, 25))
    await nextTick()

    expect(observedLitSettledBeforeAssign).toBe(true)
    const styleText = document.head.querySelector('style[data-akari-state-vt]')?.textContent ?? ''
    expect(styleText).toContain('::view-transition-new(akari-vt-subtitle):only-child')
    expect(styleText).toContain('akari-vt-enter-up')
    expect(styleText).toContain('::view-transition-old(akari-vt-title)')
    expect(styleText).toContain('akari-vt-fade-out 210ms cubic-bezier(0.3, 0, 0.8, 1)')
    expect(styleText).toContain('akari-vt-fade-in 260ms cubic-bezier(0.2, 0, 0, 1) both')
    expect(registry.getById('hero-1').find((e) => e.slot === 'title')?.element.hasAttribute('data-akari-vt-role')).toBe(false)

    resolveFinished()
    await runPromise
  })

  it('masks asymmetric 4-corner radii with clip-path and flies unpaired entering subtitle along the paired carrier', async () => {
    const registry = createSharedAnchorRegistry()
    const expanded = ref(false)
    let resolveFinished!: () => void
    const finishedPromise = new Promise<void>((r) => {
      resolveFinished = r
    })

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => {
        const updateCallbackDone = Promise.resolve().then(() => callback())
        return {
          ready: Promise.resolve(),
          updateCallbackDone,
          finished: finishedPromise,
          skipTransition: vi.fn(),
        }
      }),
    })

    const Outgoing = defineComponent({
      setup() {
        const surface = useSharedAnchor({ id: 'carrier-1', slot: 'surface', kind: 'box' })
        const cover = useSharedAnchor({ id: 'carrier-1', slot: 'cover', kind: 'media' })
        return () =>
          h('div', [
            h('div', {
              ref: (el) => {
                if (el) {
                  mockRect(el as Element, 620, 480, 280, 320)
                  surface.anchorRef.value = el as HTMLElement
                }
              },
              style: { borderRadius: '20px' },
            }),
            h('div', {
              ref: (el) => {
                if (el) {
                  mockRect(el as Element, 620, 480, 280, 157)
                  cover.anchorRef.value = el as HTMLElement
                }
              },
              style: {
                borderTopLeftRadius: '4px',
                borderTopRightRadius: '4px',
                borderBottomRightRadius: '0px',
                borderBottomLeftRadius: '0px',
              },
            }),
          ])
      },
    })

    const Incoming = defineComponent({
      setup() {
        const surface = useSharedAnchor({ id: 'carrier-1', slot: 'surface', kind: 'box' })
        const cover = useSharedAnchor({ id: 'carrier-1', slot: 'cover', kind: 'media' })
        const subtitle = useSharedAnchor({ id: 'carrier-1', slot: 'subtitle', kind: 'content' })
        return () =>
          h('div', [
            h('div', {
              ref: (el) => {
                if (el) {
                  mockRect(el as Element, 300, 480, 840, 720)
                  surface.anchorRef.value = el as HTMLElement
                }
              },
              style: { borderRadius: '28px' },
            }),
            h('div', {
              ref: (el) => {
                if (el) {
                  mockRect(el as Element, 300, 480, 840, 360)
                  cover.anchorRef.value = el as HTMLElement
                }
              },
              style: {
                borderTopLeftRadius: '28px',
                borderTopRightRadius: '28px',
                borderBottomRightRadius: '0px',
                borderBottomLeftRadius: '0px',
              },
            }),
            h('p', {
              ref: (el) => {
                if (el) {
                  mockRect(el as Element, 328, 920, 700, 24)
                  subtitle.anchorRef.value = el as HTMLElement
                }
              },
            }, 'One-line subtitle'),
          ])
      },
    })

    let transitionApi!: ReturnType<typeof useStateTransition>
    mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          transitionApi = useStateTransition({ registry })
          return () => (expanded.value ? h(Incoming) : h(Outgoing))
        },
      }),
    )

    await nextTick()
    const runPromise = transitionApi.run({
      driver: 'view-transition',
      sharedId: 'carrier-1',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 600 },
      mutate: () => {
        expanded.value = true
      },
    })

    await Promise.resolve()
    await nextTick()
    await Promise.resolve()
    await nextTick()

    const styleText = document.head.querySelector('style[data-akari-state-vt]')?.textContent ?? ''
    expect(styleText).toContain('@keyframes akari-vt-radius-akari-vt-cover')
    expect(styleText).toContain('border-radius: 4px 4px 0px 0px')
    expect(styleText).toContain('border-radius: 28px 28px 0px 0px')
    expect(styleText).not.toContain('clip-path:')
    expect(styleText).toContain('@keyframes akari-vt-travel-in-akari-vt-subtitle')
    expect(styleText).toContain('scale(0.3333)')
    expect(styleText).toContain('::view-transition-image-pair(akari-vt-subtitle)')

    resolveFinished()
    await runPromise
  })

  it('enforces explicit VT z-index hierarchy so entering hero-plate and cover never occlude title or chips', async () => {
    const registry = createSharedAnchorRegistry()
    const expanded = ref(false)
    let resolveFinished!: () => void
    const finishedPromise = new Promise<void>((r) => {
      resolveFinished = r
    })

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => {
        const updateCallbackDone = Promise.resolve().then(() => callback())
        return {
          ready: Promise.resolve(),
          updateCallbackDone,
          finished: finishedPromise,
          skipTransition: vi.fn(),
        }
      }),
    })

    const Outgoing = defineComponent({
      setup() {
        const surface = useSharedAnchor({ id: 'z-1', slot: 'surface', kind: 'box' })
        const cover = useSharedAnchor({ id: 'z-1', slot: 'cover', kind: 'media' })
        const title = useSharedAnchor({ id: 'z-1', slot: 'title', kind: 'text' })
        const categories = useSharedAnchor({ id: 'z-1', slot: 'categories', kind: 'text' })
        return () =>
          h('div', [
            h('div', { ref: (el) => { surface.anchorRef.value = el as HTMLElement | null } }),
            h('div', { ref: (el) => { cover.anchorRef.value = el as HTMLElement | null } }),
            h('span', { ref: (el) => { title.anchorRef.value = el as HTMLElement | null } }, 'Title'),
            h('div', { ref: (el) => { categories.anchorRef.value = el as HTMLElement | null } }, 'Chips'),
          ])
      },
    })

    const Incoming = defineComponent({
      setup() {
        const surface = useSharedAnchor({ id: 'z-1', slot: 'surface', kind: 'box' })
        const heroPlate = useSharedAnchor({ id: 'z-1', slot: 'hero-plate', kind: 'box' })
        const cover = useSharedAnchor({ id: 'z-1', slot: 'cover', kind: 'media' })
        const subtitle = useSharedAnchor({ id: 'z-1', slot: 'subtitle', kind: 'content' })
        const title = useSharedAnchor({ id: 'z-1', slot: 'title', kind: 'text' })
        const categories = useSharedAnchor({ id: 'z-1', slot: 'categories', kind: 'text' })
        return () =>
          h('div', [
            h('div', { ref: (el) => { surface.anchorRef.value = el as HTMLElement | null } }),
            h('div', { ref: (el) => { heroPlate.anchorRef.value = el as HTMLElement | null } }),
            h('div', { ref: (el) => { cover.anchorRef.value = el as HTMLElement | null } }),
            h('p', { ref: (el) => { subtitle.anchorRef.value = el as HTMLElement | null } }, 'Sub'),
            h('h1', { ref: (el) => { title.anchorRef.value = el as HTMLElement | null } }, 'Title'),
            h('div', { ref: (el) => { categories.anchorRef.value = el as HTMLElement | null } }, 'Chips'),
          ])
      },
    })

    let transitionApi!: ReturnType<typeof useStateTransition>
    mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          transitionApi = useStateTransition({ registry })
          return () => (expanded.value ? h(Incoming) : h(Outgoing))
        },
      }),
    )

    await nextTick()
    const runPromise = transitionApi.run({
      driver: 'view-transition',
      sharedId: 'z-1',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 500 },
      mutate: () => {
        expanded.value = true
      },
    })

    await Promise.resolve()
    await nextTick()
    await Promise.resolve()
    await nextTick()

    const styleText = document.head.querySelector('style[data-akari-state-vt]')?.textContent ?? ''
    expect(styleText).toMatch(/::view-transition-group\(akari-vt-surface\)\s*\{\s*z-index:\s*10;/)
    expect(styleText).toMatch(/::view-transition-group\(akari-vt-hero-plate\)\s*\{\s*z-index:\s*20;/)
    expect(styleText).toMatch(/::view-transition-group\(akari-vt-cover\)\s*\{\s*z-index:\s*25;/)
    expect(styleText).toMatch(/::view-transition-group\(akari-vt-subtitle\)\s*\{\s*z-index:\s*40;/)
    expect(styleText).toMatch(/::view-transition-group\(akari-vt-title\)\s*\{\s*z-index:\s*50;/)
    expect(styleText).toMatch(/::view-transition-group\(akari-vt-categories\)\s*\{\s*z-index:\s*50;/)

    resolveFinished()
    await runPromise
  })

  it('filters VT anchors with includeSlots, injects style only once inside callback, and prunes unrelated image decode waits', async () => {
    const registry = createSharedAnchorRegistry()
    const expanded = ref(false)
    let resolveFinished!: () => void
    const finishedPromise = new Promise<void>((r) => {
      resolveFinished = r
    })
    let styleCountBeforeCallback = -1
    let styleCountDuringCallback = -1
    const unrelatedDecode = vi.fn(() => new Promise<void>(() => {}))

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => {
        styleCountBeforeCallback = document.head.querySelectorAll('style[data-akari-state-vt]').length
        const updateCallbackDone = Promise.resolve().then(async () => {
          await callback()
          styleCountDuringCallback = document.head.querySelectorAll('style[data-akari-state-vt]').length
        })
        return {
          ready: Promise.resolve(),
          updateCallbackDone,
          finished: finishedPromise,
          skipTransition: vi.fn(),
        }
      }),
    })

    const Outgoing = defineComponent({
      setup() {
        const surface = useSharedAnchor({ id: 'perf-1', slot: 'surface', kind: 'box' })
        const cover = useSharedAnchor({ id: 'perf-1', slot: 'cover', kind: 'media' })
        const title = useSharedAnchor({ id: 'perf-1', slot: 'title', kind: 'text' })
        const meta = useSharedAnchor({ id: 'perf-1', slot: 'meta', kind: 'text' })
        return () =>
          h('div', [
            h('div', { ref: (el) => { surface.anchorRef.value = el as HTMLElement | null } }),
            h('div', { ref: (el) => { cover.anchorRef.value = el as HTMLElement | null } }),
            h('span', { ref: (el) => { title.anchorRef.value = el as HTMLElement | null } }, 'Title'),
            h('span', { ref: (el) => { meta.anchorRef.value = el as HTMLElement | null } }, 'Meta'),
          ])
      },
    })

    const Incoming = defineComponent({
      setup() {
        const surface = useSharedAnchor({ id: 'perf-1', slot: 'surface', kind: 'box' })
        const cover = useSharedAnchor({ id: 'perf-1', slot: 'cover', kind: 'media' })
        const title = useSharedAnchor({ id: 'perf-1', slot: 'title', kind: 'text' })
        const content = useSharedAnchor({ id: 'perf-1', slot: 'content', kind: 'content' })
        const heroPlate = useSharedAnchor({ id: 'perf-1', slot: 'hero-plate', kind: 'box' })
        const subtitle = useSharedAnchor({ id: 'perf-1', slot: 'subtitle', kind: 'content' })
        const categories = useSharedAnchor({ id: 'perf-1', slot: 'categories', kind: 'text' })
        const meta = useSharedAnchor({ id: 'perf-1', slot: 'meta', kind: 'text' })
        const updated = useSharedAnchor({ id: 'perf-1', slot: 'updated', kind: 'content' })
        return () =>
          h('div', [
            h('div', { ref: (el) => { surface.anchorRef.value = el as HTMLElement | null } }),
            h('div', { ref: (el) => { heroPlate.anchorRef.value = el as HTMLElement | null } }),
            h('div', { ref: (el) => { cover.anchorRef.value = el as HTMLElement | null } }),
            h('h1', { ref: (el) => { title.anchorRef.value = el as HTMLElement | null } }, 'Title'),
            h('p', { ref: (el) => { subtitle.anchorRef.value = el as HTMLElement | null } }, 'Sub'),
            h('div', { ref: (el) => { categories.anchorRef.value = el as HTMLElement | null } }, 'Cat'),
            h('span', { ref: (el) => { meta.anchorRef.value = el as HTMLElement | null } }, 'Meta'),
            h('span', { ref: (el) => { updated.anchorRef.value = el as HTMLElement | null } }, 'Upd'),
            h('div', { ref: (el) => { content.anchorRef.value = el as HTMLElement | null } }, [
              h('img', {
                src: '/offscreen.png',
                ref: (el) => {
                  if (el) {
                    Object.defineProperty(el, 'complete', { value: false, configurable: true })
                    Object.defineProperty(el, 'decode', { value: unrelatedDecode, configurable: true })
                  }
                },
              }),
            ]),
          ])
      },
    })

    let transitionApi!: ReturnType<typeof useStateTransition>
    mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          transitionApi = useStateTransition({ registry })
          return () => (expanded.value ? h(Incoming) : h(Outgoing))
        },
      }),
    )

    await nextTick()
    const runPromise = transitionApi.run({
      driver: 'view-transition',
      sharedId: 'perf-1',
      includeSlots: ['surface', 'cover', 'title'],
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 500 },
      mutate: () => {
        expanded.value = true
      },
    })

    await Promise.resolve()
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(styleCountBeforeCallback).toBe(0)
    expect(styleCountDuringCallback).toBe(1)
    expect(unrelatedDecode).not.toHaveBeenCalled()

    const styleText = document.head.querySelector('style[data-akari-state-vt]')?.textContent ?? ''
    expect(styleText).toContain('akari-vt-surface')
    expect(styleText).toContain('akari-vt-cover')
    expect(styleText).toContain('akari-vt-title')
    for (const excluded of ['content', 'hero-plate', 'subtitle', 'categories', 'meta', 'updated']) {
      expect(styleText).not.toContain(`akari-vt-${excluded}`)
    }

    resolveFinished()
    await runPromise
  })
})

describe('FLIP driver, non-stretching text, interruption & reduced motion', () => {
  it('scales boxes, only translates text, uses non-overshooting opacity, and supports interruption', async () => {
    const animateCalls: Array<{
      el: HTMLElement
      keyframes: Keyframe[]
      options: KeyframeAnimationOptions
      cancel: ReturnType<typeof vi.fn>
    }> = []

    const box = document.createElement('div')
    const label = document.createElement('span')
    box.appendChild(label)
    document.body.appendChild(box)

    const installAnimate = (el: HTMLElement) => {
      el.animate = vi.fn((keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) => {
        const cancel = vi.fn()
        animateCalls.push({
          el,
          keyframes: Array.isArray(keyframes) ? keyframes : [],
          options: (typeof options === 'number' ? { duration: options } : options) ?? {},
          cancel,
        })
        return {
          finished: new Promise<void>(() => {}),
          cancel,
        } as unknown as Animation
      })
    }
    installAnimate(box)
    installAnimate(label)

    let phase = 0
    mockRect(box, 10, 20, 100, 50)
    mockRect(label, 12, 24, 60, 20)

    const transition = useStateTransition()
    await transition.run({
      driver: 'flip',
      curve: { type: 'spring', dampingRatio: 0.55, stiffness: 420 },
      targets: () => [
        { element: box, slot: 'box', kind: 'box' },
        { element: label, slot: 'label', kind: 'text' },
      ],
      mutate: () => {
        phase = 1
        mockRect(box, 110, 80, 200, 100)
        mockRect(label, 112, 84, 120, 40)
      },
    })

    expect(phase).toBe(1)
    const boxTransform = animateCalls.find((c) => c.el === box && c.keyframes[0]?.transform)
    const labelTransform = animateCalls.find((c) => c.el === label && c.keyframes[0]?.transform)

    expect(String(boxTransform?.keyframes[0]?.transform)).toContain('scale(0.5, 0.5)')
    expect(String(labelTransform?.keyframes[0]?.transform)).toContain('translate3d(')
    expect(String(labelTransform?.keyframes[0]?.transform)).not.toContain('scale(')

    // Interruption cancels active animations before starting the new flight.
    const result2 = await transition.run({
      driver: 'flip',
      curve: 'm3-expressive',
      targets: () => [{ element: box, slot: 'box', kind: 'box' }],
      mutate: () => {
        mockRect(box, 40, 40, 150, 75)
      },
    })
    expect(result2.interrupted).toBe(true)
    expect(boxTransform?.cancel).toHaveBeenCalled()
  })

  it('FLIP driver interpolates box backgroundColor, counter-scales borderRadius, and fades in content', async () => {
    const animateCalls: Array<{
      el: HTMLElement
      keyframes: Keyframe[]
      options: KeyframeAnimationOptions
    }> = []

    const surface = document.createElement('div')
    const content = document.createElement('div')
    surface.style.backgroundColor = 'rgb(240, 240, 245)'
    surface.style.borderRadius = '20px'
    document.body.append(surface, content)

    const install = (el: HTMLElement) => {
      el.animate = vi.fn((keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) => {
        animateCalls.push({
          el,
          keyframes: Array.isArray(keyframes) ? keyframes : [],
          options: (typeof options === 'number' ? { duration: options } : options) ?? {},
        })
        return { finished: Promise.resolve(), cancel: vi.fn() } as unknown as Animation
      })
    }
    install(surface)
    install(content)
    mockRect(surface, 0, 0, 150, 100)
    mockRect(content, 0, 0, 150, 60)

    const transition = useStateTransition()
    await transition.run({
      driver: 'flip',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 500 },
      targets: () => [
        { element: surface, slot: 'surface', kind: 'box' },
        { element: content, slot: 'content', kind: 'content' },
      ],
      mutate: () => {
        surface.style.backgroundColor = 'rgb(230, 224, 248)'
        surface.style.borderRadius = '28px'
        mockRect(surface, 0, 0, 300, 200)
        mockRect(content, 0, 0, 300, 160)
      },
    })

    const bgCall = animateCalls.find((c) => c.el === surface && c.keyframes[0]?.backgroundColor)
    expect(bgCall?.keyframes[0]?.backgroundColor).toBe('rgb(240, 240, 245)')
    expect(bgCall?.keyframes[1]?.backgroundColor).toBe('rgb(230, 224, 248)')

    const radiusCall = animateCalls.find((c) => c.el === surface && c.keyframes[0]?.borderRadius)
    expect(radiusCall?.keyframes[0]?.borderRadius).toBe('40.00px / 40.00px')
    expect(radiusCall?.keyframes[1]?.borderRadius).toBe('28px')

    const contentCall = animateCalls.find((c) => c.el === content && c.keyframes[0]?.opacity === 0)
    expect(contentCall?.keyframes[1]?.opacity).toBe(1)
    expect(contentCall?.options.delay).toBe(0)
  })

  it('FLIP driver applies uniform fontSize scale on text when font sizes differ', async () => {
    const animateCalls: Keyframe[][] = []
    const textEl = document.createElement('h1')
    textEl.style.fontSize = '19px'
    document.body.appendChild(textEl)

    textEl.animate = vi.fn((keyframes: Keyframe[] | PropertyIndexedKeyframes | null) => {
      if (Array.isArray(keyframes)) animateCalls.push(keyframes)
      return { finished: Promise.resolve(), cancel: vi.fn() } as unknown as Animation
    })
    mockRect(textEl, 10, 20, 200, 30)

    const transition = useStateTransition()
    await transition.run({
      driver: 'flip',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 400 },
      targets: () => [{ element: textEl, slot: 'title', kind: 'text' }],
      mutate: () => {
        textEl.style.fontSize = '38px'
        mockRect(textEl, 20, 40, 400, 60)
      },
    })

    expect(String(animateCalls[0]?.[0]?.transform)).toContain('scale(0.5000)')
    expect(String(animateCalls[0]?.[1]?.transform)).toBe('translate3d(0, 0, 0) scale(1)')

    animateCalls.length = 0
    await transition.run({
      driver: 'flip',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 400 },
      targets: () => [{ element: textEl, slot: 'title', kind: 'text' }],
      mutate: () => {
        mockRect(textEl, 40, 60, 400, 60)
      },
    })
    expect(String(animateCalls[0]?.[0]?.transform)).not.toContain('scale(')
  })

  it('returns driverUsed: "none" under reduced motion or curve: "none" and routes focus', async () => {
    const targetBtn = document.createElement('button')
    document.body.appendChild(targetBtn)
    let mutated = false

    const transition = useStateTransition()
    const resNone = await transition.run({
      curve: 'none',
      mutate: () => {
        mutated = true
      },
      focusTarget: () => targetBtn,
    })
    expect(mutated).toBe(true)
    expect(resNone.driverUsed).toBe('none')
    expect(document.activeElement).toBe(targetBtn)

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
    const resReduced = await transition.run({
      driver: 'flip',
      curve: 'm3-expressive',
      mutate: () => {},
    })
    expect(resReduced.driverUsed).toBe('none')
  })

  it('safeAnimate falls back when el.animate throws on linear() or is missing', () => {
    const missing = document.createElement('div')
    ;(missing as Partial<HTMLElement>).animate = undefined
    expect(
      safeAnimate(missing, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'linear(0, 1)' }, 'ease'),
    ).toBeNull()

    const picky = document.createElement('div')
    const mockAnim = { finished: Promise.resolve(), cancel: vi.fn() } as unknown as Animation
    const spy = vi.fn((_kf: Keyframe[] | PropertyIndexedKeyframes | null, opts?: number | KeyframeAnimationOptions) => {
      if (typeof opts === 'object' && String(opts?.easing).startsWith('linear(')) {
        throw new Error('Unsupported easing')
      }
      return mockAnim
    })
    picky.animate = spy

    const result = safeAnimate(
      picky,
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 200, easing: 'linear(0, 0.5, 1)' },
      'cubic-bezier(0.2, 0, 0, 1)',
    )
    expect(result).toBe(mockAnim)
    expect(spy).toHaveBeenCalledTimes(2)
  })
})

describe('StateMorph & StateTransitionGroup components', () => {
  it('StateMorph animates dedicated surface & content layers on state change without stretching text', async () => {
    const state = ref<'a' | 'b'>('a')
    const animSpy = vi.fn(() => ({ finished: Promise.resolve(), cancel: vi.fn() }) as unknown as Animation)
    const origAnimate = HTMLElement.prototype.animate
    HTMLElement.prototype.animate = animSpy

    try {
      const { container } = mountApp(
        defineComponent({
          setup() {
            return () =>
              h(
                StateMorph,
                { state: state.value, curve: 'm3-expressive' },
                {
                  default: () =>
                    h('p', state.value === 'a' ? 'Short' : 'Much longer content block'),
                },
              )
          },
        }),
      )

      const surface = container.querySelector('.akari-state-morph__surface')!
      const content = container.querySelector('.akari-state-morph__content')!
      expect(surface).not.toBeNull()
      expect(content).not.toBeNull()

      mockRect(surface, 0, 0, 100, 40)
      state.value = 'b'
      await nextTick()
      mockRect(surface, 0, 0, 220, 80)
      await nextTick()

      // Surface transform animates scale; content animates opacity only.
      const calls = animSpy.mock.calls as unknown as Array<[Keyframe[], KeyframeAnimationOptions]>
      const hasOpacity = calls.some((c) => c[0]?.some((kf) => 'opacity' in kf))
      expect(hasOpacity).toBe(true)
    } finally {
      HTMLElement.prototype.animate = origAnimate
    }
  })

  it('StateTransitionGroup animates reordered [data-flip-key] items with translate3d', async () => {
    const items = ref(['one', 'two', 'three'])
    const animCalls: Keyframe[][] = []
    const origAnimate = HTMLElement.prototype.animate
    HTMLElement.prototype.animate = vi.fn((kf: Keyframe[] | PropertyIndexedKeyframes | null) => {
      if (Array.isArray(kf)) animCalls.push(kf)
      return { finished: Promise.resolve(), cancel: vi.fn() } as unknown as Animation
    })

    const origGetRect = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () {
      const parent = this.parentElement
      const idx = parent ? Array.from(parent.children).indexOf(this) : 0
      const top = Math.max(0, idx) * 48
      return {
        x: 0,
        y: top,
        left: 0,
        top,
        right: 200,
        bottom: top + 40,
        width: 200,
        height: 40,
        toJSON: () => ({}),
      } as DOMRect
    }

    try {
      const groupRef = ref<InstanceType<typeof StateTransitionGroup> | null>(null)
      const { container } = mountApp(
        defineComponent({
          setup() {
            return () =>
              h(
                StateTransitionGroup,
                { ref: groupRef, curve: 'm3-expressive' },
                {
                  default: () =>
                    items.value.map((key) =>
                      h('div', { key, 'data-flip-key': key }, key),
                    ),
                },
              )
          },
        }),
      )

      expect(container.querySelectorAll('[data-flip-key]').length).toBe(3)
      items.value = ['three', 'one', 'two']
      await nextTick()
      await nextTick()

      expect(animCalls.length).toBeGreaterThan(0)
      expect(
        animCalls.some((kfs) => String(kfs[0]?.transform ?? '').includes('translate3d(')),
      ).toBe(true)
    } finally {
      HTMLElement.prototype.animate = origAnimate
      HTMLElement.prototype.getBoundingClientRect = origGetRect
    }
  })

  it('supports multi-card sharedIds in View Transition with unique scoped names and per-group carriers', async () => {
    const registry = createSharedAnchorRegistry()
    const showExcerpt = ref(false)
    let resolveFinished!: () => void
    const finishedPromise = new Promise<void>((r) => {
      resolveFinished = r
    })

    const assignedNames: Record<string, string> = {}
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => {
        const updateCallbackDone = Promise.resolve().then(async () => {
          await callback()
          for (const id of ['card-a', 'card-b']) {
            for (const entry of registry.getById(id)) {
              assignedNames[`${id}:${entry.slot}`] = entry.element.style.viewTransitionName
            }
          }
        })
        return {
          ready: Promise.resolve(),
          updateCallbackDone,
          finished: finishedPromise,
          skipTransition: vi.fn(),
        }
      }),
    })

    const MultiCards = defineComponent({
      setup() {
        const aSurface = useSharedAnchor({ id: 'card-a', slot: 'surface', kind: 'box' })
        const bSurface = useSharedAnchor({ id: 'card-b', slot: 'surface', kind: 'box' })
        const bContent = useSharedAnchor({
          id: 'card-b',
          slot: 'content',
          kind: 'content',
          enabled: () => showExcerpt.value,
        })
        return () =>
          h('div', [
            h('div', {
              ref: (el) => {
                if (el) {
                  mockRect(el as Element, 0, 0, showExcerpt.value ? 300 : 200, 100)
                  aSurface.anchorRef.value = el as HTMLElement
                }
              },
            }),
            h('div', {
              ref: (el) => {
                if (el) {
                  mockRect(el as Element, 400, 0, showExcerpt.value ? 600 : 300, 200)
                  bSurface.anchorRef.value = el as HTMLElement
                }
              },
            }),
            showExcerpt.value
              ? h('p', {
                  ref: (el) => {
                    if (el) {
                      mockRect(el as Element, 420, 40, 500, 24)
                      bContent.anchorRef.value = el as HTMLElement
                    }
                  },
                }, 'Entering B')
              : null,
          ])
      },
    })

    let transitionApi!: ReturnType<typeof useStateTransition>
    mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          transitionApi = useStateTransition({ registry })
          return () => h(MultiCards)
        },
      }),
    )
    await nextTick()

    const runPromise = transitionApi.run({
      driver: 'view-transition',
      sharedIds: ['card-a', 'card-b'],
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 500 },
      mutate: () => {
        showExcerpt.value = true
      },
    })

    await Promise.resolve()
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(assignedNames['card-a:surface']).toBe('akari-vt-g0-surface')
    expect(assignedNames['card-b:surface']).toBe('akari-vt-g1-surface')
    expect(assignedNames['card-b:content']).toBe('akari-vt-g1-content')
    const styleText = document.head.querySelector('style[data-akari-state-vt]')?.textContent ?? ''
    // card-b entering content must scale from card-b's carrier (300/600 = 0.5000), not card-a's (200/300 = 0.6667)
    expect(styleText).toContain('@keyframes akari-vt-travel-in-akari-vt-g1-content')
    expect(styleText).toContain('scale(0.5000)')

    resolveFinished()
    await runPromise
  })

  it('StateTransitionGroup skips capture while data-akari-vt-capturing is active', async () => {
    const items = ref(['a', 'b'])
    const animSpy = vi.fn(() => ({ finished: Promise.resolve(), cancel: vi.fn() }) as unknown as Animation)
    const origAnimate = HTMLElement.prototype.animate
    HTMLElement.prototype.animate = animSpy

    try {
      mountApp(
        defineComponent({
          setup() {
            return () =>
              h(
                StateTransitionGroup,
                { curve: 'm3-expressive' },
                {
                  default: () => items.value.map((k) => h('div', { key: k, 'data-flip-key': k }, k)),
                },
              )
          },
        }),
      )
      await nextTick()
      document.documentElement.setAttribute('data-akari-vt-capturing', '')
      items.value = ['b', 'a']
      await nextTick()
      await nextTick()
      expect(animSpy).not.toHaveBeenCalled()
    } finally {
      document.documentElement.removeAttribute('data-akari-vt-capturing')
      HTMLElement.prototype.animate = origAnimate
    }
  })

  it('supports multi-card sharedIds in FLIP driver without slot collisions', async () => {
    const registry = createSharedAnchorRegistry()
    const moved = ref(false)
    const animCalls = new Map<HTMLElement, Keyframe[][]>()
    const origAnimate = HTMLElement.prototype.animate
    HTMLElement.prototype.animate = vi.fn(function (
      this: HTMLElement,
      kf: Keyframe[] | PropertyIndexedKeyframes | null,
    ) {
      const list = animCalls.get(this) ?? []
      if (Array.isArray(kf)) list.push(kf)
      animCalls.set(this, list)
      return { finished: Promise.resolve(), cancel: vi.fn() } as unknown as Animation
    })

    let aEl!: HTMLElement
    let bEl!: HTMLElement
    const MultiFlip = defineComponent({
      setup() {
        const aSurface = useSharedAnchor({ id: 'flip-a', slot: 'surface', kind: 'box' })
        const bSurface = useSharedAnchor({ id: 'flip-b', slot: 'surface', kind: 'box' })
        return () =>
          h('div', [
            h('div', {
              ref: (el) => {
                if (el) {
                  aEl = el as HTMLElement
                  mockRect(aEl, moved.value ? 100 : 0, 0, 200, 100)
                  aSurface.anchorRef.value = aEl
                }
              },
            }),
            h('div', {
              ref: (el) => {
                if (el) {
                  bEl = el as HTMLElement
                  mockRect(bEl, moved.value ? 500 : 300, 0, 200, 100)
                  bSurface.anchorRef.value = bEl
                }
              },
            }),
          ])
      },
    })

    try {
      let transitionApi!: ReturnType<typeof useStateTransition>
      mountApp(
        defineComponent({
          setup() {
            provideSharedAnchors(registry)
            transitionApi = useStateTransition({ registry })
            return () => h(MultiFlip)
          },
        }),
      )
      await nextTick()

      const res = await transitionApi.run({
        driver: 'flip',
        sharedIds: ['flip-a', 'flip-b'],
        curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 400 },
        mutate: () => {
          moved.value = true
        },
      })

      expect(res.driverUsed).toBe('flip')
      expect(String(animCalls.get(aEl)?.[0]?.[0]?.transform)).toContain('translate3d(-100px, 0px, 0)')
      expect(String(animCalls.get(bEl)?.[0]?.[0]?.transform)).toContain('translate3d(-200px, 0px, 0)')
    } finally {
      HTMLElement.prototype.animate = origAnimate
    }
  })
})

describe('post-morph light settle envelope', () => {
  it('holds then fades ambient light after View Transition completion and clears on end', async () => {
    vi.useFakeTimers()
    const registry = createSharedAnchorRegistry()
    const expanded = ref(false)
    let resolveFinished!: () => void
    const finishedPromise = new Promise<void>((r) => {
      resolveFinished = r
    })

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => {
        const updateCallbackDone = Promise.resolve().then(() => callback())
        return {
          ready: Promise.resolve(),
          updateCallbackDone,
          finished: finishedPromise,
          skipTransition: vi.fn(),
        }
      }),
    })

    let transitionApi!: ReturnType<typeof useStateTransition>
    mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          transitionApi = useStateTransition({ registry })
          return () => h('div', expanded.value ? 'detail' : 'grid')
        },
      }),
    )
    await nextTick()

    const runPromise = transitionApi.run({
      driver: 'view-transition',
      sharedId: 'post-settle',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 320 },
      mutate: () => {
        expanded.value = true
      },
    })

    await Promise.resolve()
    await nextTick()
    expect(document.documentElement.hasAttribute(VT_CAPTURING_ATTRIBUTE)).toBe(true)
    expect(document.documentElement.hasAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe(false)

    resolveFinished()
    await runPromise

    expect(document.documentElement.hasAttribute(VT_CAPTURING_ATTRIBUTE)).toBe(false)
    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('hold')
    expect(document.documentElement.style.getPropertyValue(LIGHT_SETTLE_FADE_MS_VAR)).toBe(
      `${DEFAULT_LIGHT_SETTLE_FADE_MS}ms`,
    )

    vi.advanceTimersByTime(DEFAULT_LIGHT_SETTLE_HOLD_MS - 1)
    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('hold')

    vi.advanceTimersByTime(1)
    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('fade')

    vi.advanceTimersByTime(DEFAULT_LIGHT_SETTLE_FADE_MS - 1)
    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('fade')

    vi.advanceTimersByTime(1)
    expect(document.documentElement.hasAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe(false)
    expect(document.documentElement.style.getPropertyValue(LIGHT_SETTLE_FADE_MS_VAR)).toBe('')
  })

  it('transitions FLIP runs through flight -> hold -> fade -> clear', async () => {
    vi.useFakeTimers()
    const box = document.createElement('div')
    document.body.appendChild(box)

    let resolveAnim!: () => void
    const animFinished = new Promise<void>((r) => {
      resolveAnim = r
    })
    box.animate = vi.fn(
      () => ({ finished: animFinished, cancel: vi.fn() }) as unknown as Animation,
    )
    mockRect(box, 0, 0, 120, 80)

    const transition = useStateTransition()
    const result = await transition.run({
      driver: 'flip',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 360 },
      lightSettle: { holdMs: 120, fadeMs: 260 },
      targets: () => [{ element: box, slot: 'surface', kind: 'box' }],
      mutate: () => {
        mockRect(box, 80, 40, 240, 160)
      },
    })

    expect(result.driverUsed).toBe('flip')
    expect(document.documentElement.hasAttribute(VT_CAPTURING_ATTRIBUTE)).toBe(false)
    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('flight')

    resolveAnim()
    for (let i = 0; i < 6; i += 1) {
      await Promise.resolve()
    }

    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('hold')
    expect(document.documentElement.style.getPropertyValue(LIGHT_SETTLE_FADE_MS_VAR)).toBe('260ms')

    vi.advanceTimersByTime(120)
    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('fade')

    vi.advanceTimersByTime(260)
    expect(document.documentElement.hasAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe(false)
    expect(document.documentElement.style.getPropertyValue(LIGHT_SETTLE_FADE_MS_VAR)).toBe('')
  })

  it('prevents an interrupted transition from clearing or overwriting a newer transition settle phase', async () => {
    vi.useFakeTimers()
    const resolvers: Array<() => void> = []
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => {
        const finished = new Promise<void>((r) => {
          resolvers.push(r)
        })
        const updateCallbackDone = Promise.resolve().then(() => callback())
        return {
          ready: Promise.resolve(),
          updateCallbackDone,
          finished,
          skipTransition: vi.fn(),
        }
      }),
    })

    const transition = useStateTransition()
    const first = transition.run({
      driver: 'view-transition',
      sharedId: 'race-1',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 300 },
      lightSettle: { holdMs: 50, fadeMs: 100 },
      mutate: () => {},
    })
    await Promise.resolve()
    await nextTick()

    const second = transition.run({
      driver: 'view-transition',
      sharedId: 'race-1',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 300 },
      lightSettle: { holdMs: 150, fadeMs: 400 },
      mutate: () => {},
    })
    await Promise.resolve()
    await nextTick()

    // Old VT resolves first — must NOT trigger hold or overwrite newer VT capturing state.
    resolvers[0]?.()
    await first
    expect(document.documentElement.hasAttribute(VT_CAPTURING_ATTRIBUTE)).toBe(true)
    expect(document.documentElement.hasAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe(false)

    // New VT resolves — enters hold with its own 150ms/400ms envelope.
    resolvers[1]?.()
    await second
    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('hold')
    expect(document.documentElement.style.getPropertyValue(LIGHT_SETTLE_FADE_MS_VAR)).toBe('400ms')

    vi.advanceTimersByTime(149)
    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('hold')
    vi.advanceTimersByTime(1)
    expect(document.documentElement.getAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe('fade')
    vi.advanceTimersByTime(400)
    expect(document.documentElement.hasAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe(false)
  })

  it('bypasses light settle when lightSettle is false or prefers-reduced-motion matches', async () => {
    vi.useFakeTimers()
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: vi.fn((callback: () => void | Promise<void>) => ({
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve().then(() => callback()),
        finished: Promise.resolve(),
        skipTransition: vi.fn(),
      })),
    })

    const transition = useStateTransition()
    const resDisabled = await transition.run({
      driver: 'view-transition',
      sharedId: 'no-settle',
      lightSettle: false,
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 300 },
      mutate: () => {},
    })
    expect(resDisabled.driverUsed).toBe('view-transition')
    expect(document.documentElement.hasAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe(false)
    expect(document.documentElement.style.getPropertyValue(LIGHT_SETTLE_FADE_MS_VAR)).toBe('')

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
    const resReduced = await transition.run({
      driver: 'view-transition',
      sharedId: 'reduced-settle',
      curve: { type: 'bezier', points: [0.2, 0, 0, 1], durationMs: 300 },
      mutate: () => {},
    })
    expect(resReduced.driverUsed).toBe('none')
    expect(document.documentElement.hasAttribute(LIGHT_SETTLE_ATTRIBUTE)).toBe(false)
  })
})
