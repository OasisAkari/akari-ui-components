// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { provideUiContext, provideUiVariants } from '../../src/core'
import {
  createSharedAnchorRegistry,
  provideSharedAnchors,
} from '../../src/motion'
import PostCard, { type PostCardNavigatePayload } from '../../src/blog/PostCard.vue'
import PostCardGrid, { type PostCardGridItem } from '../../src/blog/PostCardGrid.vue'
import SiteNotice from '../../src/blog/SiteNotice.vue'
import DownloadCard, { type DownloadSourceItem } from '../../src/blog/DownloadCard.vue'

const mountedApps: Array<{ app: App; container: HTMLElement }> = []

function mountApp(rootComponent: ReturnType<typeof defineComponent>) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const app = createApp(rootComponent)
  app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
  app.mount(container)
  mountedApps.push({ app, container })
  return { app, container }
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
})

afterEach(() => {
  while (mountedApps.length > 0) {
    const entry = mountedApps.pop()
    entry?.app.unmount()
    entry?.container.remove()
  }
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('PostCard', () => {
  it('supports type and coverPosition variants via props and presets', () => {
    const types = ['elevated', 'filled', 'outlined', 'luminous'] as const
    const positions = ['top', 'side', 'end', 'overlay'] as const
    for (const type of types) {
      for (const coverPosition of positions) {
        const { container } = mountApp(
          defineComponent({
            setup() {
              return () =>
                h(PostCard, {
                  title: 'Hello',
                  url: '/posts/hello',
                  cover: '/img/cover.png',
                  type,
                  coverPosition,
                })
            },
          }),
        )
        const card = container.querySelector('.akari-post-card') as HTMLElement
        expect(card.getAttribute('data-type')).toBe(type)
        expect(card.getAttribute('data-cover-position')).toBe(coverPosition)
        expect(card.classList.contains(`akari-post-card--type-${type}`)).toBe(true)
        expect(card.classList.contains(`akari-post-card--cover-${coverPosition}`)).toBe(true)
        if (type === 'luminous') {
          expect(card.hasAttribute('data-akari-energy')).toBe(true)
          expect(card.getAttribute('data-akari-lit')).toBe('custom')
        }
      }
    }

    const { container } = mountApp(
      defineComponent({
        setup() {
          provideUiVariants({ PostCard: { type: 'outlined', coverPosition: 'side' } })
          return () => h(PostCard, { title: 'Preset', url: '/posts/preset' })
        },
      }),
    )
    const card = container.querySelector('.akari-post-card') as HTMLElement
    expect(card.getAttribute('data-type')).toBe('outlined')
    expect(card.getAttribute('data-cover-position')).toBe('side')
  })

  it('emits navigate on plain click, preserves modifier clicks, and isolates category clicks', async () => {
    const navigated: PostCardNavigatePayload[] = []
    const categories: string[] = []

    const { container } = mountApp(
      defineComponent({
        setup() {
          provideUiContext({
            resolveUrl: (href) => `/blog${href}`,
          })
          return () =>
            h(PostCard, {
              title: 'Click Test',
              url: '/posts/click',
              categories: ['Design', 'Notes'],
              onNavigate: (payload) => {
                payload.event.preventDefault()
                navigated.push(payload)
              },
              onSelectCategory: (cat) => categories.push(cat),
            })
        },
      }),
    )

    const link = container.querySelector('.akari-post-card__link') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/blog/posts/click')

    // Plain click emits navigate
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))
    expect(navigated).toHaveLength(1)
    expect(navigated[0]?.url).toBe('/blog/posts/click')

    // Ctrl / Meta click does NOT emit navigate (keeps native browser behavior)
    link.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true }),
    )
    link.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true }),
    )
    expect(navigated).toHaveLength(1)

    // Category chip emits selectCategory without triggering navigate
    const chip = container.querySelector('.akari-post-card__chip') as HTMLButtonElement
    chip.click()
    await nextTick()
    expect(categories).toEqual(['Design'])
    expect(navigated).toHaveLength(1)
  })

  it('registers shared anchors when sharedTransition is enabled and strips unsafe URLs', async () => {
    const registry = createSharedAnchorRegistry()
    const { container } = mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(registry)
          return () =>
            h(PostCard, {
              title: 'Shared Card',
              url: '/posts/shared',
              cover: '/img/c.png',
              date: '2026-01-01',
              sharedTransition: true,
            })
        },
      }),
    )
    await nextTick()

    const entries = registry.getById('/posts/shared')
    expect(entries.map((e) => e.slot).sort()).toEqual(['cover', 'meta', 'surface', 'title'])
    const surfaceEntry = entries.find((e) => e.slot === 'surface')
    const titleEntry = entries.find((e) => e.slot === 'title')
    expect(surfaceEntry?.element.classList.contains('akari-post-card__surface')).toBe(true)
    expect(titleEntry?.element.classList.contains('akari-post-card__title-text')).toBe(true)
    expect(titleEntry?.element.querySelector('a')).toBeNull()
    expect(surfaceEntry?.element.contains(titleEntry!.element)).toBe(false)
    expect(container.querySelector('.akari-post-card__link')?.getAttribute('href')).toBe(
      '/posts/shared',
    )

    // With excerpt & categories present, PostCard registers non-nested categories and content anchors.
    const withContentRegistry = createSharedAnchorRegistry()
    mountApp(
      defineComponent({
        setup() {
          provideSharedAnchors(withContentRegistry)
          return () =>
            h(PostCard, {
              title: 'Content Card',
              url: '/posts/content',
              excerpt: 'Summary paragraph',
              categories: ['Motion'],
              sharedTransition: true,
            })
        },
      }),
    )
    await nextTick()
    const contentEntries = withContentRegistry.getById('/posts/content')
    const contentEl = contentEntries.find((e) => e.slot === 'content' && e.kind === 'content')?.element
    const categoriesEl = contentEntries.find((e) => e.slot === 'categories' && e.kind === 'text')?.element
    expect(contentEl).toBeTruthy()
    expect(categoriesEl).toBeTruthy()
    expect(contentEl!.contains(categoriesEl!)).toBe(false)

    const unsafe = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(PostCard, {
              title: 'Unsafe',
              url: 'javascript:alert(1)',
              cover: 'javascript:evil()',
            })
        },
      }),
    )
    expect(unsafe.container.querySelector('a')).toBeNull()
    expect(unsafe.container.querySelector('img')).toBeNull()
  })

  it('gives luminous PostCard chips opaque background-color, GPU ::before sheen, and hover lift without swapping background: linear-gradient', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/blog/PostCard.vue'), 'utf8')
    expect(css).toMatch(/\.akari-post-card__categories\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*3;/s)
    expect(css).toMatch(
      /\.akari-post-card--type-luminous \.akari-post-card__chip\s*\{[^}]*background-color:\s*color-mix\(\s*in oklab,[^;]*--md-sys-color-surface-container-/s,
    )
    expect(css).not.toMatch(/\.akari-post-card__chip(?!::before)[^{]*\{[^}]*background:\s*linear-gradient/s)
    expect(css).toMatch(
      /\.akari-post-card--type-luminous \.akari-post-card__chip::before\s*\{[^}]*opacity:\s*0;/s,
    )
    expect(css).toMatch(
      /\.akari-post-card--type-luminous \.akari-post-card__chip:hover::before\s*\{[^}]*opacity:\s*1;/s,
    )
    expect(css).toContain('transform: translate3d(0, -1.5px, 0);')
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.akari-post-card--type-luminous \.akari-post-card__chip::before/)
    expect(css).toMatch(/@media \(forced-colors: active\)[\s\S]*?\.akari-post-card--type-luminous \.akari-post-card__chip::before/)
  })

  it('supports surface="clean" via prop and preset, flat hover + ringed active press, and light-mode rim/halo calibration', () => {
    const propMount = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(PostCard, {
              title: 'Clean Card',
              url: '/posts/clean',
              type: 'filled',
              surface: 'clean',
              cover: '/img/banner.png',
              categories: ['Docs'],
            })
        },
      }),
    )
    const propCard = propMount.container.querySelector('.akari-post-card') as HTMLElement
    expect(propCard.getAttribute('data-surface')).toBe('clean')
    expect(propCard.classList.contains('akari-post-card--surface-clean')).toBe(true)

    const presetMount = mountApp(
      defineComponent({
        setup() {
          provideUiVariants({ PostCard: { type: 'filled', surface: 'clean', coverPosition: 'top' } })
          return () => h(PostCard, { title: 'Clean Preset', url: '/posts/clean-preset' })
        },
      }),
    )
    const presetCard = presetMount.container.querySelector('.akari-post-card') as HTMLElement
    expect(presetCard.getAttribute('data-type')).toBe('filled')
    expect(presetCard.getAttribute('data-surface')).toBe('clean')
    expect(presetCard.classList.contains('akari-post-card--surface-clean')).toBe(true)

    const css = readFileSync(resolve(process.cwd(), 'src/blog/PostCard.vue'), 'utf8')
    expect(css).toContain('var(--akari-light-halo-core,')
    expect(css).toContain('var(--akari-light-rim-vivid,')
    expect(css).not.toContain('translateY(-2px)')
    expect(css).toMatch(/\.akari-post-card--clickable:hover\s*\{\s*transform:\s*none;\s*\}/)
    expect(css).toMatch(
      /\.akari-post-card\.akari-post-card--clickable:active:not\(:has\(\.akari-post-card__chip:active\)\)\s*\{[\s\S]*?outline:\s*3px solid/,
    )
    expect(css).toMatch(/\.akari-post-card--surface-clean\.akari-post-card--cover-top \.akari-post-card__media\s*\{[\s\S]*?aspect-ratio:\s*2\.8\s*\/\s*1;/)
    expect(css).toMatch(/html\[data-akari-gpu-tier='bad'\]\s*\.akari-post-card--surface-clean\.akari-post-card--has-cover\s*\.akari-post-card__chip\s*\{[\s\S]*?backdrop-filter:\s*none;/)
    expect(css).toMatch(/@media \(forced-colors: active\)[\s\S]*?\.akari-post-card--surface-clean \.akari-post-card__chip/)
  })
})

describe('PostCardGrid', () => {
  function makeItems(count: number): PostCardGridItem[] {
    return Array.from({ length: count }, (_, i) => ({
      id: `post-${i + 1}`,
      title: `Post ${i + 1}`,
      url: `/posts/${i + 1}`,
      cover: `/img/${i + 1}.png`,
      excerpt: `Excerpt ${i + 1}`,
      categories: ['Motion'],
    }))
  }

  it('renders all 5 layout types with expected roles, auto covers, and zero orphan spans for 1..5 items', () => {
    const layouts = ['grid', 'bento', 'magazine', 'list', 'compact'] as const
    for (const type of layouts) {
      const { container } = mountApp(
        defineComponent({
          setup() {
            return () => h(PostCardGrid, { items: makeItems(4), type })
          },
        }),
      )
      expect(container.querySelector('.akari-post-grid')?.getAttribute('data-type')).toBe(type)
      expect(container.querySelectorAll('.akari-post-grid__slot')).toHaveLength(4)
    }

    // Bento spans for 1..5 items
    for (const count of [1, 2, 3, 4, 5]) {
      const { container } = mountApp(
        defineComponent({
          setup() {
            return () => h(PostCardGrid, { items: makeItems(count), type: 'bento' })
          },
        }),
      )
      const slots = Array.from(container.querySelectorAll('.akari-post-grid__slot'))
      const spans = slots.map((s) => Number(s.getAttribute('data-span')))
      if (count === 1) expect(spans).toEqual([6])
      if (count === 2) expect(spans).toEqual([4, 2])
      if (count === 3) expect(spans).toEqual([4, 2, 6])
      if (count === 4) expect(spans).toEqual([4, 2, 3, 3])
      if (count === 5) expect(spans).toEqual([4, 2, 3, 3, 6])
      const cards = container.querySelectorAll('.akari-post-card')
      if (count === 1) {
        expect(cards[0]?.getAttribute('data-cover-position')).toBe('side')
      } else {
        expect(cards[0]?.getAttribute('data-cover-position')).toBe('overlay')
      }
    }

    // Magazine spans for 1..5 items (lead 6 + flush sub-rows)
    for (const count of [1, 2, 3, 4, 5, 6]) {
      const { container } = mountApp(
        defineComponent({
          setup() {
            return () => h(PostCardGrid, { items: makeItems(count), type: 'magazine' })
          },
        }),
      )
      const spans = Array.from(container.querySelectorAll('.akari-post-grid__slot')).map((s) =>
        Number(s.getAttribute('data-span')),
      )
      if (count === 1) expect(spans).toEqual([6])
      if (count === 2) expect(spans).toEqual([6, 6])
      if (count === 3) expect(spans).toEqual([6, 3, 3])
      if (count === 4) expect(spans).toEqual([6, 2, 2, 2])
      if (count === 5) expect(spans).toEqual([6, 3, 3, 3, 3])
      if (count === 6) expect(spans).toEqual([6, 2, 2, 2, 3, 3])
    }

    // Compact defaults to inline-end cover position
    const compact = mountApp(
      defineComponent({
        setup() {
          return () => h(PostCardGrid, { items: makeItems(2), type: 'compact', columns: 2 })
        },
      }),
    )
    expect(compact.container.querySelector('.akari-post-grid')?.getAttribute('data-columns')).toBe('2')
    expect(compact.container.querySelector('.akari-post-card')?.getAttribute('data-cover-position')).toBe('end')
  })

  it('inherits PostCardGrid presets and forwards navigate/selectCategory events', async () => {
    const navigated: string[] = []
    const categories: string[] = []
    const { container } = mountApp(
      defineComponent({
        setup() {
          provideUiVariants({
            PostCardGrid: { type: 'list', cardType: 'outlined' },
          })
          return () =>
            h(PostCardGrid, {
              items: makeItems(2),
              onNavigate: (payload) => {
                payload.event.preventDefault()
                navigated.push(payload.sharedId)
              },
              onSelectCategory: (cat) => categories.push(cat),
            })
        },
      }),
    )

    expect(container.querySelector('.akari-post-grid')?.getAttribute('data-type')).toBe('list')
    const firstCard = container.querySelector('.akari-post-card')!
    expect(firstCard.getAttribute('data-type')).toBe('outlined')
    expect(firstCard.getAttribute('data-cover-position')).toBe('side')

    const link = container.querySelector('.akari-post-card__link') as HTMLAnchorElement
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))
    expect(navigated).toEqual(['post-1'])

    const chip = container.querySelector('.akari-post-card__chip') as HTMLButtonElement
    chip.click()
    await nextTick()
    expect(categories).toEqual(['Motion'])

    const lumGrid = mountApp(
      defineComponent({
        setup() {
          provideUiVariants({
            PostCardGrid: { type: 'bento', cardType: 'luminous' },
          })
          return () => h(PostCardGrid, { items: makeItems(2) })
        },
      }),
    )
    const lumCard = lumGrid.container.querySelector('.akari-post-card')!
    expect(lumCard.getAttribute('data-type')).toBe('luminous')
    expect(lumCard.hasAttribute('data-akari-energy')).toBe(true)
  })
})

describe('SiteNotice', () => {
  it('auto-rotates with fake timers, pauses on mouseenter/focusin/manual toggle, and dismisses', async () => {
    vi.useFakeTimers()
    const changes: number[] = []
    const dismissed = vi.fn()
    const openUpdates: boolean[] = []
    const open = ref(true)

    const { container } = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(SiteNotice, {
              notices: ['First notice', { text: 'Second notice', href: '/updates', linkLabel: 'More' }],
              intervalMs: 1000,
              open: open.value,
              'onUpdate:open': (val: boolean) => {
                openUpdates.push(val)
                open.value = val
              },
              onDismiss: dismissed,
              onChange: (idx: number) => changes.push(idx),
            })
        },
      }),
    )

    expect(container.textContent).toContain('First notice')
    vi.advanceTimersByTime(1000)
    await nextTick()
    expect(container.textContent).toContain('Second notice')
    expect(changes).toEqual([1])

    // Pause on mouseenter
    const aside = container.querySelector('.akari-site-notice') as HTMLElement
    aside.dispatchEvent(new Event('mouseenter'))
    await nextTick()
    vi.advanceTimersByTime(2000)
    await nextTick()
    expect(container.textContent).toContain('Second notice')

    // Resume on mouseleave
    aside.dispatchEvent(new Event('mouseleave'))
    await nextTick()
    vi.advanceTimersByTime(1000)
    await nextTick()
    expect(container.textContent).toContain('First notice')

    // Pause on focusin
    aside.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await nextTick()
    vi.advanceTimersByTime(2000)
    await nextTick()
    expect(container.textContent).toContain('First notice')

    // Resume on focusout outside
    aside.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }))
    await nextTick()

    // Manual pause button (WCAG 2.2.2)
    const buttons = container.querySelectorAll('.akari-site-notice__btn')
    const pauseBtn = buttons[0] as HTMLElement
    pauseBtn.click()
    await nextTick()
    expect(pauseBtn.getAttribute('aria-pressed')).toBe('true')
    vi.advanceTimersByTime(3000)
    await nextTick()
    expect(container.textContent).toContain('First notice')

    // Dismiss
    const dismissBtn = buttons[1] as HTMLElement
    dismissBtn.click()
    await nextTick()
    expect(dismissed).toHaveBeenCalledTimes(1)
    expect(openUpdates).toEqual([false])
    expect(container.querySelector('.akari-site-notice')).toBeNull()
  })

  it('safely renders inline text without v-html and filters javascript: URLs', () => {
    const { container } = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(SiteNotice, {
              notices: [
                {
                  text: 'Watch <script>alert(1)</script> [Bad](javascript:alert(1)) and `code`',
                  href: 'javascript:evil()',
                  linkLabel: 'Unsafe',
                },
              ],
            })
        },
      }),
    )

    expect(container.querySelector('script')).toBeNull()
    expect(container.textContent).toContain('<script>alert(1)</script>')
    expect(container.querySelector('code')?.textContent).toBe('code')
    expect(container.querySelector('a')).toBeNull()
  })

  it('supports inline, floating, pill, spotlight, and aurora variants, kind/badge/title/accentColor, stepper dots, keyboard arrows, and elapsed-time pause/resume', async () => {
    vi.useFakeTimers()
    for (const type of ['inline', 'floating', 'pill', 'spotlight', 'aurora'] as const) {
      const { container } = mountApp(
        defineComponent({
          setup() {
            return () =>
              h(SiteNotice, {
                type,
                notices: [
                  {
                    id: 'rel',
                    kind: 'release',
                    badge: 'v0.4.0',
                    title: 'Release',
                    accentColor: '#6750A4',
                    text: 'Shipped new curves.',
                    href: '/releases',
                    linkLabel: 'Notes',
                  },
                  {
                    id: 'tip',
                    kind: 'tip',
                    badge: 'Tip',
                    text: 'Press arrows to jump.',
                  },
                ],
              })
          },
        }),
      )
      const aside = container.querySelector('.akari-site-notice') as HTMLElement
      expect(aside.getAttribute('data-type')).toBe(type)
      expect(aside.getAttribute('data-kind')).toBe('release')
      expect(aside.textContent).toContain('v0.4.0')
      expect(aside.textContent).toContain('Release')
      expect(aside.getAttribute('style')).toContain('--akari-notice-accent: #6750A4')
      if (type === 'spotlight') {
        expect(aside.getAttribute('data-akari-pattern')).toBe('dots')
        expect(aside.querySelectorAll('.akari-site-notice__step-arrow')).toHaveLength(2)
      }
      if (type === 'aurora') {
        expect(aside.getAttribute('data-akari-pattern')).toBe('waves')
        expect(aside.hasAttribute('data-akari-energy')).toBe(true)
        expect(aside.getAttribute('data-akari-lit')).toBe('custom')
        expect(aside.querySelectorAll('.akari-site-notice__step-arrow')).toHaveLength(2)
      }
      if (type === 'floating') {
        expect(aside.querySelector('.akari-site-notice__progress-bar')).not.toBeNull()
      }
    }

    const changes: number[] = []
    const { container } = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(SiteNotice, {
              type: 'spotlight',
              intervalMs: 1000,
              notices: ['One', 'Two', 'Three'],
              onChange: (idx: number) => changes.push(idx),
            })
        },
      }),
    )

    // Dot click jumps directly and emits change
    const dots = container.querySelectorAll<HTMLButtonElement>('.akari-site-notice__dot')
    expect(dots).toHaveLength(3)
    dots[2]!.click()
    await nextTick()
    expect(container.textContent).toContain('Three')
    expect(changes).toEqual([2])

    // ArrowRight / ArrowLeft keyboard navigation
    const aside = container.querySelector('.akari-site-notice') as HTMLElement
    aside.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await nextTick()
    expect(container.textContent).toContain('One')
    aside.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await nextTick()
    expect(container.textContent).toContain('Three')

    // Elapsed-time pause/resume mid-interval: advance 400ms, pause 2000ms, resume -> rotates after exact remaining 600ms
    vi.advanceTimersByTime(400)
    aside.dispatchEvent(new Event('mouseenter'))
    await nextTick()
    vi.advanceTimersByTime(2000)
    await nextTick()
    expect(container.textContent).toContain('Three')

    aside.dispatchEvent(new Event('mouseleave'))
    await nextTick()
    vi.advanceTimersByTime(599)
    await nextTick()
    expect(container.textContent).toContain('Three')
    vi.advanceTimersByTime(1)
    await nextTick()
    expect(container.textContent).toContain('One')
  })

  it('harmonizes tip and warning default accents with --md-sys-color-primary in light and dark modes while honoring accentColor overrides', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/blog/SiteNotice.vue'), 'utf8')
    expect(css).toContain(
      'color-mix(in oklab, #006874 78%, var(--md-sys-color-primary, #6750a4))',
    )
    expect(css).toContain(
      'color-mix(in oklab, #b35900 78%, var(--md-sys-color-primary, #6750a4))',
    )
    expect(css).toContain(
      'color-mix(in oklab, #4fd8eb 80%, var(--md-sys-color-primary, #d0bcff))',
    )
    expect(css).toContain(
      'color-mix(in oklab, #ffb870 80%, var(--md-sys-color-primary, #d0bcff))',
    )
    expect(css).toMatch(
      /\.akari-site-notice--kind-tip\s*\{[\s\S]*?--akari-notice-accent,[\s\S]*?color-mix\(in oklab, #006874 78%, var\(--md-sys-color-primary, #6750a4\)\)/,
    )
    expect(css).toMatch(
      /\.akari-site-notice--kind-warning\s*\{[\s\S]*?--akari-notice-accent,[\s\S]*?color-mix\(in oklab, #b35900 78%, var\(--md-sys-color-primary, #6750a4\)\)/,
    )
    expect(css).toMatch(
      /:is\(\[scheme='dark'\], \[data-theme='dark'\], \.dark\) \.akari-site-notice--kind-tip\s*\{[\s\S]*?--akari-notice-accent-dark,[\s\S]*?--akari-notice-accent,[\s\S]*?color-mix\(in oklab, #4fd8eb 80%, var\(--md-sys-color-primary, #d0bcff\)\)/,
    )
    expect(css).toMatch(
      /:is\(\[scheme='dark'\], \[data-theme='dark'\], \.dark\) \.akari-site-notice--kind-warning\s*\{[\s\S]*?--akari-notice-accent-dark,[\s\S]*?--akari-notice-accent,[\s\S]*?color-mix\(in oklab, #ffb870 80%, var\(--md-sys-color-primary, #d0bcff\)\)/,
    )

    const defaultTip = mountApp(
      defineComponent({
        setup() {
          return () => h(SiteNotice, { notices: [{ kind: 'tip', text: 'Default tip' }] })
        },
      }),
    )
    const defaultAside = defaultTip.container.querySelector('.akari-site-notice') as HTMLElement
    expect(defaultAside.getAttribute('data-kind')).toBe('tip')
    expect(defaultAside.getAttribute('style') ?? '').not.toContain('--akari-notice-accent')

    const customWarning = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(SiteNotice, {
              notices: [{ kind: 'warning', text: 'Custom warning', accentColor: '#9c4146' }],
            })
        },
      }),
    )
    const customAside = customWarning.container.querySelector('.akari-site-notice') as HTMLElement
    expect(customAside.getAttribute('data-kind')).toBe('warning')
    expect(customAside.getAttribute('style')).toContain('--akari-notice-accent: #9c4146')
  })

  it('uses rounded filled medallion icons and supports hiding the floating progress bar via prop or preset', async () => {
    const propHidden = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(SiteNotice, {
              type: 'floating',
              showProgressBar: false,
              notices: ['First', 'Second'],
            })
        },
      }),
    )
    expect(propHidden.container.querySelector('.akari-site-notice__progress-bar')).toBeNull()
    const icon = propHidden.container.querySelector('.akari-site-notice__icon') as HTMLElement & {
      variant?: string
      filled?: boolean
      updateComplete?: Promise<boolean>
    }
    await icon.updateComplete
    expect(icon.variant).toBe('rounded')
    expect(icon.getAttribute('variant')).toBe('rounded')
    expect(icon.filled).toBe(true)
    expect(icon.hasAttribute('filled')).toBe(true)

    const presetHidden = mountApp(
      defineComponent({
        setup() {
          provideUiVariants({ SiteNotice: { type: 'floating', showProgressBar: false } })
          return () => h(SiteNotice, { notices: ['One', 'Two'] })
        },
      }),
    )
    expect(presetHidden.container.querySelector('.akari-site-notice')?.getAttribute('data-type')).toBe('floating')
    expect(presetHidden.container.querySelector('.akari-site-notice__progress-bar')).toBeNull()

    const customIconMount = mountApp(
      defineComponent({
        setup() {
          return () => h(SiteNotice, { notices: [{ icon: 'star', text: 'Custom icon' }] })
        },
      }),
    )
    const customIcon = customIconMount.container.querySelector('.akari-site-notice__icon') as HTMLElement & {
      variant?: string
      filled?: boolean
      updateComplete?: Promise<boolean>
    }
    await customIcon.updateComplete
    expect(customIcon.variant).toBe('outlined')
    expect(customIcon.getAttribute('variant')).toBe('outlined')
    expect(customIcon.filled).toBe(true)
    expect(customIcon.hasAttribute('filled')).toBe(true)

    const blogFiles = [
      'PostCard.vue',
      'SiteNotice.vue',
      'ArticleSurface.vue',
      'ArticleHeader.vue',
      'LicenseCard.vue',
      'DownloadCard.vue',
      'PaginationBar.vue',
    ]
    for (const file of blogFiles) {
      const src = readFileSync(resolve(process.cwd(), 'src/blog', file), 'utf8')
      expect(src, `${file} must not use color-mix(in srgb)`).not.toMatch(/color-mix\(\s*in srgb\b/)
      expect(src, `${file} must not use !important`).not.toContain('!important')
      expect(src, `${file} must not put pseudo-elements inside :is()`).not.toMatch(/:is\([^)]*::(?:before|after)/)
    }
  })
})

describe('DownloadCard', () => {
  it('supports legacy Record and DownloadSourceItem[] inputs with custom sortSources and menu overflow', async () => {
    const downloads: DownloadSourceItem[] = []
    const legacy = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(DownloadCard, {
              filename: 'archive.zip',
              sources: {
                'Mirror C': 'https://c.example.com/archive.zip',
                'Mirror A': 'https://a.example.com/archive.zip',
                'Mirror B': 'https://b.example.com/archive.zip',
                Unsafe: 'javascript:alert(1)',
              },
              maxVisible: 2,
              sortSources: (items) => [...items].sort((a, b) => a.label.localeCompare(b.label)),
              onDownload: (src) => downloads.push(src),
            })
        },
      }),
    )

    const inlineBtns = legacy.container.querySelectorAll('.akari-download-card__btn')
    const menuItems = legacy.container.querySelectorAll('m3e-menu-item')
    expect(inlineBtns).toHaveLength(2)
    expect(inlineBtns[0]?.textContent?.trim()).toBe('Mirror A')
    expect(inlineBtns[1]?.textContent?.trim()).toBe('Mirror B')
    expect(menuItems).toHaveLength(1)
    expect(menuItems[0]?.textContent?.trim()).toBe('Mirror C')
    expect(legacy.container.innerHTML).not.toContain('javascript:')

    ;(inlineBtns[0] as HTMLElement).click()
    await nextTick()
    expect(downloads).toHaveLength(1)
    expect(downloads[0]?.label).toBe('Mirror A')

    const arrayMount = mountApp(
      defineComponent({
        setup() {
          return () =>
            h(DownloadCard, {
              filename: 'tool.tar.gz',
              type: 'outlined',
              fileSize: '4.2 MB',
              checksum: 'abc123',
              sources: [
                { label: 'Primary', url: '/files/tool.tar.gz', badge: 'Fast', download: true },
                { label: 'Bad', url: 'data:text/html,hi' },
              ],
            })
        },
      }),
    )

    const card = arrayMount.container.querySelector('.akari-download-card') as HTMLElement
    expect(card.getAttribute('data-type')).toBe('outlined')
    expect(arrayMount.container.querySelectorAll('.akari-download-card__btn')).toHaveLength(1)
    expect(arrayMount.container.querySelector('m3e-menu')).toBeNull()
    expect(arrayMount.container.textContent).toContain('Fast')
    expect(arrayMount.container.textContent).toContain('4.2 MB')
    expect(arrayMount.container.querySelector('code')?.textContent).toBe('abc123')

    const luminousMount = mountApp(
      defineComponent({
        setup() {
          provideUiVariants({ DownloadCard: { type: 'luminous' } })
          return () =>
            h(DownloadCard, {
              filename: 'luminous.tar.gz',
              sources: [{ label: 'CDN', url: 'https://example.com/luminous.tar.gz' }],
            })
        },
      }),
    )
    const lumCard = luminousMount.container.querySelector('.akari-download-card') as HTMLElement
    expect(lumCard.getAttribute('data-type')).toBe('luminous')
    expect(lumCard.hasAttribute('data-akari-energy')).toBe(true)
    expect(lumCard.hasAttribute('data-akari-energy-composited')).toBe(true)
    expect(lumCard.getAttribute('data-akari-lit')).toBe('custom')
    expect(lumCard.hasAttribute('data-akari-light-rig')).toBe(true)
    expect(lumCard.querySelector('[data-akari-light-halo]')).not.toBeNull()
    expect(lumCard.querySelector('[data-akari-light-rim]')).not.toBeNull()
    expect(lumCard.querySelector('[data-akari-light-sheen]')).not.toBeNull()
  })
})
