import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, h, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'

const mockLang = ref('zh-CN')
const mockSite = ref({ base: '/docs/' })
const mockTitle = ref('Home')
const mockPage = ref({ title: 'Fallback Title' })
const mockFrontmatter = ref<Record<string, unknown>>({
  variants: { CalloutBox: { type: 'accent-bar' } },
})
const mockRoute = { path: '/docs/guide' }
const mockRouter: { onBeforeRouteChange?: (to: string) => unknown } = {}

vi.mock('vitepress', () => ({
  useData: () => ({
    lang: mockLang,
    site: mockSite,
    title: mockTitle,
    page: mockPage,
    frontmatter: mockFrontmatter,
  }),
  useRoute: () => mockRoute,
  useRouter: () => mockRouter,
  withBase: (href: string) => `/docs${href.startsWith('/') ? href : `/${href}`}`,
}))

import {
  useHeroBackdrops,
  useHostLayouts,
  useHostOverlays,
  useHostSettingsPanels,
  useUiContext,
} from '../../src/core'
import { createVitePressUiPlugin, provideVitePressUiBridge } from '../../src/vitepress'

describe('vitepress bridge and plugin', () => {
  beforeEach(() => {
    mockLang.value = 'zh-CN'
    mockSite.value = { base: '/docs/' }
    mockTitle.value = 'Home'
    mockPage.value = { title: 'Fallback Title' }
    mockFrontmatter.value = {
      variants: { CalloutBox: { type: 'accent-bar' } },
    }
    mockRoute.path = '/docs/guide'
    mockRouter.onBeforeRouteChange = undefined
  })

  it('registers all 4 host plugin fields and exposes them via plugin & composables', async () => {
    const Backdrop = defineComponent({ name: 'DemoBackdrop', render: () => h('div') })
    const Overlay = defineComponent({ name: 'DemoOverlay', render: () => h('div') })
    const Panel = defineComponent({ name: 'DemoPanel', render: () => h('div') })
    const Layout = defineComponent({ name: 'DemoLayout', render: () => h('div') })
    const setupSpy = vi.fn()
    const fakeRouter = { id: 'router-1' }

    const plugin = createVitePressUiPlugin({
      router: fakeRouter,
      resolveMediaMeta: (src) => (src === '/pic.png' ? { width: 100, height: 50 } : null),
      contentSelector: '.custom-doc',
      teleportTarget: '#custom-teleport',
      hostReady: { timeoutMs: 400, event: 'custom-host-ready' },
      plugins: [
        {
          name: 'full-plugin',
          setup: setupSpy,
          heroBackdrops: { main: Backdrop },
          overlays: [Overlay],
          settingsPanels: [Panel],
          layouts: { landing: Layout },
        },
      ],
    })

    expect(plugin.heroBackdrops.get('main')).toBe(Backdrop)
    expect(plugin.overlays).toEqual([Overlay])
    expect(plugin.settingsPanels).toEqual([Panel])
    expect(plugin.layouts.landing).toBe(Layout)

    let capturedCtx!: ReturnType<typeof useUiContext>
    let capturedBackdrops!: ReturnType<typeof useHeroBackdrops>
    let capturedOverlays!: ReturnType<typeof useHostOverlays>
    let capturedPanels!: ReturnType<typeof useHostSettingsPanels>
    let capturedLayouts!: ReturnType<typeof useHostLayouts>

    const Child = defineComponent({
      setup() {
        capturedCtx = useUiContext()
        capturedBackdrops = useHeroBackdrops()
        capturedOverlays = useHostOverlays()
        capturedPanels = useHostSettingsPanels()
        capturedLayouts = useHostLayouts()
        return () => h('div')
      },
    })

    const Root = defineComponent({
      setup() {
        provideVitePressUiBridge()
        return () => h(Child)
      },
    })

    const app = createSSRApp(Root)
    app.use(plugin)
    await renderToString(app)

    expect(setupSpy).toHaveBeenCalledTimes(1)
    expect(setupSpy).toHaveBeenCalledWith({ app, router: fakeRouter })
    expect(capturedBackdrops.get('main')).toBe(Backdrop)
    expect(capturedOverlays.value).toEqual([Overlay])
    expect(capturedPanels.value).toEqual([Panel])
    expect(capturedLayouts.value.landing).toBe(Layout)

    // Bridge inherits defaults from AKARI_HOST_BRIDGE_DEFAULTS_KEY
    expect(capturedCtx.value.contentSelector).toBe('.custom-doc')
    expect(capturedCtx.value.teleportTarget).toBe('#custom-teleport')
    expect(capturedCtx.value.hostReady).toEqual({ timeoutMs: 400, event: 'custom-host-ready' })
    expect(capturedCtx.value.resolveMediaMeta('/pic.png')).toEqual({ width: 100, height: 50 })
    expect(capturedCtx.value.pageVariants).toEqual({ CalloutBox: { type: 'accent-bar' } })
    expect(capturedCtx.value.resolveUrl('/intro')).toBe('/docs/intro')
    expect(capturedCtx.value.resolveUrl('https://example.com')).toBe('https://example.com')
  })

  it('runs navigation guards concurrently and cancels when any guard returns false', async () => {
    const previousHandler = vi.fn(async () => undefined)
    mockRouter.onBeforeRouteChange = previousHandler

    let ctx!: ReturnType<typeof useUiContext>
    const app = createSSRApp(
      defineComponent({
        setup() {
          ctx = provideVitePressUiBridge()
          return () => h('div')
        },
      }),
    )
    await renderToString(app)

    const events: string[] = []
    let resolveFirst!: (val: boolean) => void
    const firstPromise = new Promise<boolean>((resolve) => {
      resolveFirst = resolve
    })

    const off1 = ctx.value.onBeforeNavigate(async () => {
      events.push('g1-start')
      const res = await firstPromise
      events.push('g1-end')
      return res
    })
    const off2 = ctx.value.onBeforeNavigate(async () => {
      events.push('g2-start')
      return false
    })

    const navPromise = mockRouter.onBeforeRouteChange!('/next')
    // Yield microtask so previousHandler finishes and both guards start concurrently.
    await Promise.resolve()
    await Promise.resolve()
    expect(events).toEqual(['g1-start', 'g2-start'])

    resolveFirst(true)
    const navResult = await navPromise
    expect(previousHandler).toHaveBeenCalledWith('/next')
    expect(navResult).toBe(false)
    expect(events).toContain('g1-end')

    off1()
    off2()
    expect(mockRouter.onBeforeRouteChange).toBe(previousHandler)
  })
})
