import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createSSRApp, defineComponent, h, ref, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import {
  provideUiContext,
  provideUiMessages,
  provideUiVariants,
} from '../../src/core'
import {
  REVIEW_LOCALES,
  ReviewSettings,
  ReviewTool,
  createReviewPlugin,
  formatReviewExport,
  getPhrasePunctuation,
  parseQuickPhrases,
  provideReview,
  useReview,
  type ReviewOptions,
} from '../../src/review'

async function runInApp<T>(
  setup: () => T,
  wrap?: (child: Component) => Component,
): Promise<{ result: T; html: string }> {
  let captured!: T
  const Consumer = defineComponent({
    setup() {
      captured = setup()
      return () => h('div')
    },
  })
  const Root = wrap ? wrap(Consumer) : Consumer
  const html = await renderToString(createSSRApp(Root))
  return { result: captured, html }
}

describe('review i18n helpers', () => {
  it('defines all 6 supported locales with quick phrases', () => {
    const locales = ['en', 'zh', 'ja', 'ko', 'fr', 'ar'] as const
    for (const locale of locales) {
      const entry = REVIEW_LOCALES[locale]
      expect(entry).toBeDefined()
      expect(entry?.title).toBeTruthy()
      expect(entry?.quickPhrases).toBeTruthy()
      expect(parseQuickPhrases(entry?.quickPhrases ?? '').length).toBeGreaterThanOrEqual(8)
    }
  })

  it('uses locale-appropriate phrase punctuation', () => {
    expect(getPhrasePunctuation('zh')).toEqual({ separator: '，', terminator: '。' })
    expect(getPhrasePunctuation('ja')).toEqual({ separator: '，', terminator: '。' })
    expect(getPhrasePunctuation('ar')).toEqual({ separator: '، ', terminator: '.' })
    expect(getPhrasePunctuation('en')).toEqual({ separator: ', ', terminator: '.' })
    expect(getPhrasePunctuation('ko')).toEqual({ separator: ', ', terminator: '.' })
    expect(getPhrasePunctuation('fr')).toEqual({ separator: ', ', terminator: '.' })
  })
})

describe('useReview CRUD and export', () => {
  it('supports annotation CRUD scoped per page and ignores blank quotes', async () => {
    const pathRef = ref('/guide/intro')
    const titleRef = ref('Intro')

    const { result: api } = await runInApp(
      () => provideReview(),
      (child) =>
        defineComponent({
          setup() {
            provideUiContext(() => ({
              lang: 'en',
              pagePath: pathRef.value,
              pageTitle: titleRef.value,
              contentSelector: 'article.doc',
            }))
            return () => h(child)
          },
        }),
    )

    expect(api.enabled.value).toBe(false)
    api.toggleEnabled()
    expect(api.enabled.value).toBe(true)
    expect(api.contentSelector.value).toBe('article.doc')

    api.addAnnotation('   ', 'ignored')
    expect(api.total.value).toBe(0)

    api.addAnnotation('First sentence\nwith wrap', 'Too long.')
    expect(api.current.value).toHaveLength(1)
    expect(api.total.value).toBe(1)
    expect(api.status.value).toBe('Saved')

    pathRef.value = '/guide/api'
    titleRef.value = 'API Reference'
    expect(api.current.value).toHaveLength(0)

    api.addAnnotation('Second quote', '')
    expect(api.current.value).toHaveLength(1)
    expect(api.total.value).toBe(2)

    const markdown = api.exportText.value
    expect(markdown).toContain('# Page Annotations')
    expect(markdown).toContain('## Intro')
    expect(markdown).toContain('Page: /guide/intro')
    expect(markdown).toContain('> First sentence\n> with wrap')
    expect(markdown).toContain('Too long.')
    expect(markdown).toContain('## API Reference')
    expect(markdown).toContain('Page: /guide/api')
    expect(markdown).toContain('> Second quote')

    const apiItemId = api.current.value[0]?.id ?? ''
    api.removeAnnotation(apiItemId)
    expect(api.current.value).toHaveLength(0)
    expect(api.total.value).toBe(1)

    pathRef.value = '/guide/intro'
    expect(api.current.value).toHaveLength(1)
    api.clearPage()
    expect(api.current.value).toHaveLength(0)
    expect(api.total.value).toBe(0)

    api.addAnnotation('Temp note', 'Cleanup')
    expect(api.total.value).toBe(1)
    api.clearAll()
    expect(api.total.value).toBe(0)
    expect(api.status.value).toBe('All annotations cleared')
    expect(api.exportText.value).toBe('')
  })

  it('formats empty export as empty string', () => {
    expect(formatReviewExport({}, 'Page Annotations', 'Page: ')).toBe('')
  })

  it('updates localized labels, export headings, and quick phrases when locale changes', async () => {
    const langRef = ref('en')
    const { result: api } = await runInApp(
      () => provideReview(),
      (child) =>
        defineComponent({
          setup() {
            provideUiContext(() => ({
              lang: langRef.value,
              pagePath: '/docs/start',
              pageTitle: 'Start',
            }))
            return () => h(child)
          },
        }),
    )

    api.addAnnotation('Hello world', 'Clarify.')
    expect(api.quickPhrases.value).toContain('Too long')
    expect(api.exportText.value).toContain('# Page Annotations')
    expect(api.exportText.value).toContain('Page: /docs/start')

    langRef.value = 'zh-CN'
    expect(api.quickPhrases.value).toContain('太长')
    expect(api.exportText.value).toContain('# 文档标注')
    expect(api.exportText.value).toContain('页面：/docs/start')

    langRef.value = 'ja-JP'
    expect(api.quickPhrases.value).toContain('長すぎる')
    expect(api.exportText.value).toContain('# ページ注釈')

    langRef.value = 'ko-KR'
    expect(api.quickPhrases.value).toContain('너무 김')

    langRef.value = 'fr-FR'
    expect(api.quickPhrases.value).toContain('Trop long')

    langRef.value = 'ar-SA'
    expect(api.quickPhrases.value).toContain('طويل جداً')
  })

  it('supports custom quickPhrases option and message overrides', async () => {
    const { result: customApi } = await runInApp(() =>
      provideReview({
        contentSelector: '.custom-prose',
        quickPhrases: ['Fix typo', 'Add example'],
      }),
    )
    expect(customApi.contentSelector.value).toBe('.custom-prose')
    expect(customApi.quickPhrases.value).toEqual(['Fix typo', 'Add example'])

    const { result: overrideApi } = await runInApp(
      () => provideReview(),
      (child) =>
        defineComponent({
          setup() {
            provideUiMessages({
              review: {
                quickPhrases: 'Shorten|Expand',
                exportHeading: 'Custom Review',
              },
            })
            return () => h(child)
          },
        }),
    )
    overrideApi.addAnnotation('Sample quote', 'Note')
    expect(overrideApi.quickPhrases.value).toEqual(['Shorten', 'Expand'])
    expect(overrideApi.exportText.value).toContain('# Custom Review')
  })
})

describe('createReviewPlugin contract', () => {
  it('returns an AkariHostPlugin with overlays, settingsPanels, and options setup', async () => {
    const options: ReviewOptions = {
      contentSelector: '#doc-body',
      storageKey: 'custom-review',
      enabledKey: 'custom-review-enabled',
      quickPhrases: ['Custom A', 'Custom B'],
    }
    const plugin = createReviewPlugin(options)

    expect(plugin.name).toBe('akari-review')
    expect(plugin.overlays).toEqual([ReviewTool])
    expect(plugin.settingsPanels).toEqual([ReviewSettings])

    let capturedApi!: ReturnType<typeof useReview>
    const app = createSSRApp(
      defineComponent({
        setup() {
          capturedApi = useReview()
          return () => h('div', [h(ReviewTool), h(ReviewSettings)])
        },
      }),
    )
    plugin.setup?.({ app })

    const html = await renderToString(app)
    expect(capturedApi.contentSelector.value).toBe('#doc-body')
    expect(capturedApi.quickPhrases.value).toEqual(['Custom A', 'Custom B'])
    expect(html).toContain('data-type="floating"')
    expect(html).toContain('Page Annotations')
  })

  it('shares fallback ReviewApi between sibling ReviewTool and ReviewSettings within the same app', async () => {
    let toolApi!: ReturnType<typeof useReview>
    let settingsApi!: ReturnType<typeof useReview>

    const ToolHost = defineComponent({
      setup() {
        toolApi = useReview()
        return () => h(ReviewTool, { type: 'compact' })
      },
    })
    const SettingsHost = defineComponent({
      setup() {
        settingsApi = useReview()
        return () => h(ReviewSettings)
      },
    })

    const app = createSSRApp(
      defineComponent({
        setup() {
          provideUiContext({ lang: 'zh', pagePath: '/shared' })
          return () => h('div', [h(ToolHost), h(SettingsHost)])
        },
      }),
    )
    const html = await renderToString(app)
    expect(toolApi).toBe(settingsApi)
    expect(html).toContain('data-type="compact"')
    expect(html).toContain('页面标注')
  })

  it('isolates fallback state between separate SSR apps', async () => {
    const first = await runInApp(() => {
      const api = useReview()
      api.addAnnotation('App one only', 'note')
      return api
    })
    const second = await runInApp(() => useReview())

    expect(first.result.total.value).toBe(1)
    expect(second.result.total.value).toBe(0)
  })
})

describe('ReviewTool variants and ReviewSettings SSR', () => {
  it('renders floating vs compact modes and resolves variant hierarchy', async () => {
    const floatingHtml = await renderToString(createSSRApp(ReviewTool))
    expect(floatingHtml).toContain('data-type="floating"')
    expect(floatingHtml).not.toContain('akari-review__compact-bar')

    const compactHtml = await renderToString(createSSRApp(ReviewTool, { type: 'compact' }))
    expect(compactHtml).toContain('data-type="compact"')
    expect(compactHtml).toContain('akari-review__compact-bar')
    expect(compactHtml).toContain('0 notes')

    const presetHtml = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ ReviewTool: { type: 'compact' } })
            return () => h(ReviewTool)
          },
        }),
      ),
    )
    expect(presetHtml).toContain('data-type="compact"')

    const overrideHtml = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiVariants({ ReviewTool: { type: 'compact' } })
            provideUiContext({ pageVariants: { ReviewTool: { type: 'floating' } } })
            return () => h(ReviewTool)
          },
        }),
      ),
    )
    expect(overrideHtml).toContain('data-type="floating"')
  })

  it('renders localized ReviewSettings panel', async () => {
    const html = await renderToString(
      createSSRApp(
        defineComponent({
          setup() {
            provideUiContext({ lang: 'fr' })
            return () => h(ReviewSettings)
          },
        }),
      ),
    )
    expect(html).toContain('Annotations de page')
    expect(html).toContain('Tout copier')
    expect(html).toContain('Télécharger en Markdown')
  })

  it('uses borderless M3E tonal controls with forced-colors fallback in ReviewSettings', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/review/ReviewSettings.vue'), 'utf-8')
    expect(src).toMatch(/\.akari-review-settings__track\s*\{[^}]*border:\s*0;/s)
    expect(src).toMatch(/\.akari-review-settings__item\s*\{[^}]*border:\s*0;/s)
    expect(src).toMatch(/\.akari-review-settings__actions button\s*\{[^}]*border:\s*0;/s)
    expect(src).toMatch(/@media\s*\(forced-colors:\s*active\)/)
    expect(src).not.toMatch(/color-mix\(\s*in\s+srgb/i)
  })
})
