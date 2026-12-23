import { describe, expect, it } from 'vitest'
import { createSSRApp, defineComponent, h, reactive, ref, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import {
  AKARI_GPU_KEY,
  AKARI_HERO_BACKDROPS_KEY,
  AKARI_HOST_BRIDGE_DEFAULTS_KEY,
  AKARI_HOST_REGISTRY_KEY,
  AKARI_UI_CONTEXT_KEY,
  AKARI_UI_MESSAGES_KEY,
  AKARI_UI_VARIANTS_KEY,
  acquireScrollLock,
  formatInlineSegments,
  formatTemplate,
  isExternalUrl,
  isSafeUrl,
  normalizeLocaleCode,
  normalizeLocaleTag,
  parseInlineCode,
  parseInlineNodes,
  provideHeroBackdrops,
  provideHostRegistry,
  provideUiContext,
  provideUiMessages,
  provideUiVariants,
  registerHeroBackdrop,
  splitInlineParagraphs,
  useComponentI18n,
  useHeroBackdrops,
  useHostLayouts,
  useHostOverlays,
  useHostRegistry,
  useHostSettingsPanels,
  useUiContext,
  useUiVariant,
  type AkariLocaleBundle,
} from '../../src/core'

async function runInApp<T>(
  setup: () => T,
  wrap?: (child: Component) => Component,
): Promise<T> {
  let captured!: T
  const Consumer = defineComponent({
    setup() {
      captured = setup()
      return () => h('div')
    },
  })
  const Root = wrap ? wrap(Consumer) : Consumer
  await renderToString(createSSRApp(Root))
  return captured
}

describe('symbols', () => {
  it('uses stable global Symbol.for keys', () => {
    expect(AKARI_UI_CONTEXT_KEY).toBe(Symbol.for('akari:ui-context'))
    expect(AKARI_UI_VARIANTS_KEY).toBe(Symbol.for('akari:ui-variants'))
    expect(AKARI_UI_MESSAGES_KEY).toBe(Symbol.for('akari:ui-messages'))
    expect(AKARI_HERO_BACKDROPS_KEY).toBe(Symbol.for('akari:hero-backdrops'))
    expect(AKARI_HOST_REGISTRY_KEY).toBe(Symbol.for('akari:host-registry'))
    expect(AKARI_HOST_BRIDGE_DEFAULTS_KEY).toBe(Symbol.for('akari:host-bridge-defaults'))
    expect(AKARI_GPU_KEY).toBe(Symbol.for('akari:gpu'))
  })
})

describe('useUiContext', () => {
  it('returns safe defaults outside any provider and outside component setup', () => {
    const outside = useUiContext().value
    expect(outside.lang).toBe('en')
    expect(outside.base).toBe('/')
    expect(outside.pagePath).toBe('')
    expect(outside.pageTitle).toBe('')
    expect(outside.pageVariants).toEqual({})
    expect(outside.contentSelector).toBe('main')
    expect(outside.teleportTarget).toBe('body')
    expect(outside.hostReady).toEqual({})
    expect(outside.resolveUrl('/guide')).toBe('/guide')
    expect(outside.resolveMediaMeta('/img.png')).toBeNull()
    const off = outside.onBeforeNavigate(() => false)
    expect(typeof off).toBe('function')
    expect(() => off()).not.toThrow()
  })

  it('merges nested context providers reactively', async () => {
    const langRef = ref('zh-CN')
    const ctx = await runInApp(
      () => useUiContext(),
      (child) =>
        defineComponent({
          setup() {
            provideUiContext(() => ({
              lang: langRef.value,
              base: '/docs/',
              teleportTarget: '#portal',
              hostReady: { timeoutMs: 2500 },
              pageVariants: { Card: { tone: 'neutral', radius: 'md' } },
              resolveUrl: (href) => `/docs${href}`,
            }))
            return () =>
              h(
                defineComponent({
                  setup() {
                    provideUiContext({
                      pageTitle: 'Guide',
                      pageVariants: { Card: { tone: 'accent' } },
                    })
                    return () => h(child)
                  },
                }),
              )
          },
        }),
    )

    expect(ctx.value.lang).toBe('zh-CN')
    expect(ctx.value.base).toBe('/docs/')
    expect(ctx.value.pageTitle).toBe('Guide')
    expect(ctx.value.teleportTarget).toBe('#portal')
    expect(ctx.value.hostReady).toEqual({ timeoutMs: 2500 })
    expect(ctx.value.resolveUrl('/intro')).toBe('/docs/intro')
    expect(ctx.value.pageVariants).toEqual({ Card: { tone: 'accent', radius: 'md' } })

    langRef.value = 'ja-JP'
    expect(ctx.value.lang).toBe('ja-JP')
  })

  it('inherits AKARI_HOST_BRIDGE_DEFAULTS_KEY when no ancestor context overrides them', async () => {
    const meta = { width: 640, height: 480 }
    let captured!: ReturnType<typeof useUiContext>
    const app = createSSRApp(
      defineComponent({
        setup() {
          provideUiContext({ lang: 'fr' })
          return () =>
            h(
              defineComponent({
                setup() {
                  captured = useUiContext()
                  return () => h('div')
                },
              }),
            )
        },
      }),
    )
    app.provide(AKARI_HOST_BRIDGE_DEFAULTS_KEY, {
      contentSelector: '.vp-doc',
      teleportTarget: '#app-modals',
      hostReady: { timeoutMs: 300 },
      resolveMediaMeta: () => meta,
    })
    await renderToString(app)

    expect(captured.value.lang).toBe('fr')
    expect(captured.value.contentSelector).toBe('.vp-doc')
    expect(captured.value.teleportTarget).toBe('#app-modals')
    expect(captured.value.hostReady).toEqual({ timeoutMs: 300 })
    expect(captured.value.resolveMediaMeta('/a.png')).toEqual(meta)
  })
})

describe('acquireScrollLock', () => {
  it('reference-counts nested locks and restores previous overflow idempotently', () => {
    const style = { overflow: 'auto' }
    const fakeDoc = { documentElement: { style } } as unknown as Document

    const release1 = acquireScrollLock(fakeDoc)
    expect(style.overflow).toBe('hidden')

    const release2 = acquireScrollLock(fakeDoc)
    expect(style.overflow).toBe('hidden')

    // Releasing first lock keeps scroll locked while second is active.
    release1()
    expect(style.overflow).toBe('hidden')

    // Releasing first lock again is a no-op (idempotent).
    release1()
    expect(style.overflow).toBe('hidden')

    // Releasing final lock restores original overflow.
    release2()
    expect(style.overflow).toBe('auto')

    // Safe no-op on SSR / missing document.
    const noop = acquireScrollLock(undefined)
    expect(() => noop()).not.toThrow()
  })
})

describe('inlineFormat', () => {
  it('parses inline code while preserving unclosed backticks and empty pairs', () => {
    expect(parseInlineCode('Run `npm test` now')).toEqual([
      { text: 'Run ' },
      { code: 'npm test' },
      { text: ' now' },
    ])
    expect(parseInlineCode('Empty `` pair and `ok`')).toEqual([
      { text: 'Empty `` pair and ' },
      { code: 'ok' },
    ])
    expect(parseInlineCode('Trailing `unclosed')).toEqual([{ text: 'Trailing `unclosed' }])
  })

  it('parses links safely, respects code spans, and normalizes relative .md hrefs', () => {
    const nodes = parseInlineNodes(
      'See [Guide `./intro`](./guide.md#sec), [Index](/guide/index.md#top), [Root](index.md?tab=1), [Ext](https://example.com), [Bad](javascript:alert(1)), `[skip](https://no.test)`',
      {
        allowRelativeMdNormalize: true,
        resolveUrl: (href) => `/docs${href.replace(/^\./, '')}`,
      },
    )

    expect(nodes).toEqual([
      { text: 'See ' },
      {
        link: {
          href: '/docs/guide#sec',
          external: false,
          children: [{ text: 'Guide ' }, { code: './intro' }],
        },
      },
      { text: ', ' },
      {
        link: {
          href: '/docs/guide/#top',
          external: false,
          children: [{ text: 'Index' }],
        },
      },
      { text: ', ' },
      {
        link: {
          href: '/docs/?tab=1',
          external: false,
          children: [{ text: 'Root' }],
        },
      },
      { text: ', ' },
      {
        link: {
          href: 'https://example.com',
          external: true,
          children: [{ text: 'Ext' }],
        },
      },
      { text: ', [Bad](javascript:alert(1)), ' },
      { code: '[skip](https://no.test)' },
    ])
  })

  it('splits paragraphs on real and escaped newlines outside code spans', () => {
    expect(splitInlineParagraphs('First\\nSecond\nThird\r\n`keep\ninside` Fourth')).toEqual([
      'First',
      'Second',
      'Third',
      '`keep\ninside` Fourth',
    ])
  })

  it('formats templates and parses inline code segments', () => {
    expect(formatInlineSegments('Use `{cmd}` ({n})', { cmd: 'akari init', n: 0 })).toEqual([
      { text: 'Use ' },
      { code: 'akari init' },
      { text: ' (0)' },
    ])
  })
})

describe('URL helpers', () => {
  it('detects external URLs accurately', () => {
    expect(isExternalUrl('https://example.com')).toBe(true)
    expect(isExternalUrl('http://example.com/a')).toBe(true)
    expect(isExternalUrl('//cdn.example.com/a.js')).toBe(true)
    expect(isExternalUrl('mailto:user@example.com')).toBe(true)
    expect(isExternalUrl('tel:+15550100')).toBe(true)

    expect(isExternalUrl('/guide')).toBe(false)
    expect(isExternalUrl('./guide')).toBe(false)
    expect(isExternalUrl('../guide')).toBe(false)
    expect(isExternalUrl('guide/intro')).toBe(false)
    expect(isExternalUrl('#section')).toBe(false)
    expect(isExternalUrl('?q=1')).toBe(false)
    expect(isExternalUrl('')).toBe(false)
  })

  it('allows safe URLs and rejects dangerous schemes', () => {
    expect(isSafeUrl('https://example.com')).toBe(true)
    expect(isSafeUrl('http://example.com')).toBe(true)
    expect(isSafeUrl('mailto:user@example.com')).toBe(true)
    expect(isSafeUrl('tel:+15550100')).toBe(true)
    expect(isSafeUrl('/docs/start')).toBe(true)
    expect(isSafeUrl('./local')).toBe(true)
    expect(isSafeUrl('../parent')).toBe(true)
    expect(isSafeUrl('relative/path')).toBe(true)
    expect(isSafeUrl('//cdn.example.com/x.png')).toBe(true)
    expect(isSafeUrl('#anchor')).toBe(true)
    expect(isSafeUrl('?tab=api')).toBe(true)

    expect(isSafeUrl('')).toBe(false)
    expect(isSafeUrl('   ')).toBe(false)
    expect(isSafeUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeUrl('JavaScript:alert(1)')).toBe(false)
    expect(isSafeUrl('java\tscript:alert(1)')).toBe(false)
    expect(isSafeUrl('java\nscript:alert(1)')).toBe(false)
    expect(isSafeUrl('vbscript:msgbox(1)')).toBe(false)
    expect(isSafeUrl('data:text/html,<script>alert(1)</script>')).toBe(false)
    expect(isSafeUrl('file:///etc/passwd')).toBe(false)
  })
})

describe('useUiVariant 4-tier precedence, booleans, and allowed validation', () => {
  it('resolves explicit prop > page variant > preset variant > default per key', async () => {
    const props = reactive<{
      tone?: string
      size?: string
      density?: string
      elevation?: string
    }>({
      tone: 'prop-tone',
    })

    const resolved = await runInApp(
      () =>
        useUiVariant('Panel', props, {
          tone: 'default-tone',
          size: 'default-size',
          density: 'default-density',
          elevation: 'default-elevation',
        }),
      (child) =>
        defineComponent({
          setup() {
            provideUiVariants({
              Panel: {
                tone: 'preset-tone',
                size: 'preset-size',
                density: 'preset-density',
              },
            })
            provideUiContext({
              pageVariants: {
                Panel: {
                  tone: 'page-tone',
                  size: 'page-size',
                },
              },
            })
            return () => h(child)
          },
        }),
    )

    expect(resolved.value).toEqual({
      tone: 'prop-tone',
      size: 'page-size',
      density: 'preset-density',
      elevation: 'default-elevation',
    })

    props.tone = undefined
    expect(resolved.value.tone).toBe('page-tone')
    props.size = 'prop-size'
    expect(resolved.value.size).toBe('prop-size')
  })

  it('does not let Vue omitted Boolean false shadow page/preset overrides', async () => {
    let omittedResult!: ReturnType<typeof useUiVariant>
    let explicitResult!: ReturnType<typeof useUiVariant>

    const BoolComp = defineComponent({
      props: {
        collapsible: Boolean,
        autoOpen: Boolean,
      },
      setup(props) {
        const res = useUiVariant('CalloutBox', props, {
          collapsible: false,
          autoOpen: false,
        })
        return { res }
      },
      render() {
        return h('div')
      },
    })

    const OmittedCapture = defineComponent({
      props: {
        collapsible: Boolean,
        autoOpen: Boolean,
      },
      setup(props) {
        omittedResult = useUiVariant('CalloutBox', props, {
          collapsible: false,
          autoOpen: false,
        })
        return () => h('div')
      },
    })

    const ExplicitCapture = defineComponent({
      props: {
        collapsible: Boolean,
        autoOpen: Boolean,
      },
      setup(props) {
        explicitResult = useUiVariant('CalloutBox', props, {
          collapsible: false,
          autoOpen: false,
        })
        return () => h('div')
      },
    })

    expect(BoolComp).toBeDefined()

    const Root = defineComponent({
      setup() {
        provideUiVariants({
          CalloutBox: { collapsible: true, autoOpen: true },
        })
        return () =>
          h('div', [
            h(OmittedCapture),
            h(ExplicitCapture, { collapsible: false, 'auto-open': false }),
          ])
      },
    })

    await renderToString(createSSRApp(Root))
    expect(omittedResult.value).toEqual({ collapsible: true, autoOpen: true })
    expect(explicitResult.value).toEqual({ collapsible: false, autoOpen: false })
  })

  it('skips invalid values using the allowed list', async () => {
    const resolved = await runInApp(
      () =>
        useUiVariant(
          'DocHint',
          { type: 'bogus' as 'pill' | 'icon' | 'underline' },
          { type: 'pill' },
          { type: ['pill', 'icon', 'underline'] },
        ),
      (child) =>
        defineComponent({
          setup() {
            provideUiVariants({ DocHint: { type: 'underline' } })
            provideUiContext({
              pageVariants: { DocHint: { type: 'invalid-page' as 'pill' } },
            })
            return () => h(child)
          },
        }),
    )

    expect(resolved.value).toEqual({ type: 'underline' })
  })
})

describe('i18n', () => {
  const bundle: AkariLocaleBundle<{ title: string; count: string; fallbackOnly: string }> = {
    en: {
      title: 'Title',
      count: '{n} items',
      fallbackOnly: 'English fallback',
    },
    zh: {
      title: '标题',
      count: '{n} 项',
    },
    'zh-tw': {
      title: '繁體標題',
    },
    ja: {
      title: 'タイトル',
    },
    ko: {
      title: '제목',
    },
    fr: {
      title: 'Titre',
    },
    ar: {
      title: 'عنوان',
    },
  }

  it('normalizes locale tags and codes accurately', () => {
    expect(normalizeLocaleTag('zh-TW')).toEqual({ exact: 'zh-tw', primary: 'zh', builtin: 'zh' })
    expect(normalizeLocaleTag('de-DE')).toEqual({ exact: 'de-de', primary: 'de', builtin: 'en' })
    expect(normalizeLocaleCode('ja-JP')).toBe('ja')
    expect(normalizeLocaleCode('de-DE')).toBe('en')
    expect(normalizeLocaleCode(undefined)).toBe('en')
  })

  it('formats templates including zero and preserves unknown placeholders', () => {
    expect(formatTemplate('{n} of {total} ({missing})', { n: 0, total: 5 })).toBe(
      '0 of 5 ({missing})',
    )
    expect(formatTemplate('Plain')).toBe('Plain')
  })

  it('supports exact locale bundle, builtin fallback, and all 6 built-in locales', async () => {
    const cases: Array<[string, string, string]> = [
      ['en', 'Title', '0 items'],
      ['zh-Hans', '标题', '0 项'],
      ['zh-TW', '繁體標題', '0 项'],
      ['ja-JP', 'タイトル', '0 items'],
      ['ko-KR', '제목', '0 items'],
      ['fr-CA', 'Titre', '0 items'],
      ['ar-EG', 'عنوان', '0 items'],
    ]

    for (const [lang, expectedTitle, expectedCount] of cases) {
      const i18n = await runInApp(
        () => useComponentI18n('demo', bundle),
        (child) =>
          defineComponent({
            setup() {
              provideUiContext({ lang })
              return () => h(child)
            },
          }),
      )
      expect(i18n.t('title')).toBe(expectedTitle)
      expect(i18n.t('count', { n: 0 })).toBe(expectedCount)
      expect(i18n.t('fallbackOnly')).toBe('English fallback')
    }
  })

  it('resolves locale-scoped and global overrides in exact precedence order', async () => {
    const tw = await runInApp(
      () => useComponentI18n('demo', bundle),
      (child) =>
        defineComponent({
          setup() {
            provideUiContext({ lang: 'zh-TW' })
            provideUiMessages({
              demo: { title: 'Global Title', fallbackOnly: 'Global Fallback' },
              locales: {
                zh: { demo: { title: 'Primary ZH', count: 'Primary {n}' } },
                'zh-TW': { demo: { title: 'Exact TW' } },
              },
            })
            return () => h(child)
          },
        }),
    )

    expect(tw.t('title')).toBe('Exact TW')
    expect(tw.t('count', { n: 2 })).toBe('Primary 2')
    expect(tw.t('fallbackOnly')).toBe('Global Fallback')

    const de = await runInApp(
      () => useComponentI18n('demo', bundle),
      (child) =>
        defineComponent({
          setup() {
            provideUiContext({ lang: 'de-DE' })
            provideUiMessages({
              de: { demo: { title: 'Deutsch Titel' } },
              '*': { demo: { fallbackOnly: 'Wildcard' } },
            })
            return () => h(child)
          },
        }),
    )

    expect(de.locale.value).toBe('en')
    expect(de.localeTag.value.exact).toBe('de-de')
    expect(de.t('title')).toBe('Deutsch Titel')
    expect(de.t('fallbackOnly')).toBe('Wildcard')
    expect(de.t('count', { n: 4 })).toBe('4 items')
  })
})

describe('host registry and SSR isolation', () => {
  it('registers heroBackdrops, overlays, settingsPanels, and layouts cleanly', async () => {
    const Backdrop = defineComponent({ name: 'Backdrop', render: () => h('div') })
    const Overlay = defineComponent({ name: 'Overlay', render: () => h('div') })
    const Panel = defineComponent({ name: 'Panel', render: () => h('div') })
    const Layout = defineComponent({ name: 'Layout', render: () => h('div') })

    const captured = await runInApp(
      () => ({
        registry: useHostRegistry(),
        backdrops: useHeroBackdrops(),
        overlays: useHostOverlays(),
        settingsPanels: useHostSettingsPanels(),
        layouts: useHostLayouts(),
      }),
      (child) =>
        defineComponent({
          setup() {
            const registry = provideHostRegistry()
            registry.applyPlugin({
              name: 'demo-plugin',
              heroBackdrops: { main: Backdrop },
              overlays: [Overlay],
              settingsPanels: [Panel],
              layouts: { custom: Layout },
            })
            return () => h(child)
          },
        }),
    )

    expect(captured.backdrops.get('main')).toBe(Backdrop)
    expect(captured.overlays.value).toEqual([Overlay])
    expect(captured.settingsPanels.value).toEqual([Panel])
    expect(captured.layouts.value.custom).toBe(Layout)
  })

  it('scopes fallback registry per Vue app with no shared SSR singleton', async () => {
    const CompA = defineComponent({ name: 'BackdropA', render: () => h('div') })
    const CompB = defineComponent({ name: 'BackdropB', render: () => h('div') })

    const resultA = await runInApp(() => {
      registerHeroBackdrop('isolated', CompA)
      return useHeroBackdrops()
    })
    const resultB = await runInApp(() => {
      return useHeroBackdrops()
    })

    expect(resultA.get('isolated')).toBe(CompA)
    expect(resultB.has('isolated')).toBe(false)

    const provided = await runInApp(
      () => {
        const unregisterB = registerHeroBackdrop('b', CompB)
        return { registry: useHeroBackdrops(), unregisterB }
      },
      (child) =>
        defineComponent({
          setup() {
            provideHeroBackdrops({ a: CompA })
            return () => h(child)
          },
        }),
    )

    expect(provided.registry.list()).toEqual(['a', 'b'])
    provided.unregisterB()
    expect(provided.registry.has('b')).toBe(false)
    expect(useHeroBackdrops().has('a')).toBe(false)
  })
})
