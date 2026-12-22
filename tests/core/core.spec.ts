import { describe, expect, it } from 'vitest'
import { createSSRApp, defineComponent, h, reactive, ref, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import {
  AKARI_HERO_BACKDROPS_KEY,
  AKARI_PIXEL_PREVIEW_CONFIG_KEY,
  AKARI_REFERENCE_DATA_KEY,
  AKARI_UI_CONTEXT_KEY,
  AKARI_UI_MESSAGES_KEY,
  AKARI_UI_VARIANTS_KEY,
  formatTemplate,
  isExternalUrl,
  isSafeUrl,
  normalizeLocaleCode,
  provideHeroBackdrops,
  provideUiContext,
  provideUiMessages,
  provideUiVariants,
  registerHeroBackdrop,
  useComponentI18n,
  useHeroBackdrops,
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
    expect(AKARI_REFERENCE_DATA_KEY).toBe(Symbol.for('akari:reference-data'))
    expect(AKARI_PIXEL_PREVIEW_CONFIG_KEY).toBe(Symbol.for('akari:pixel-preview-config'))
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
    expect(ctx.value.resolveUrl('/intro')).toBe('/docs/intro')
    expect(ctx.value.pageVariants).toEqual({ Card: { tone: 'accent', radius: 'md' } })

    langRef.value = 'ja-JP'
    expect(ctx.value.lang).toBe('ja-JP')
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

describe('useUiVariant 4-tier precedence', () => {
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

  it('merges nested preset variant providers without losing parent keys', async () => {
    const resolved = await runInApp(
      () => useUiVariant('Badge', {}, { shape: 'pill', tone: 'info', size: 'sm' }),
      (child) =>
        defineComponent({
          setup() {
            provideUiVariants({ Badge: { shape: 'square', tone: 'neutral' } })
            return () =>
              h(
                defineComponent({
                  setup() {
                    provideUiVariants({ Badge: { tone: 'success' } })
                    return () => h(child)
                  },
                }),
              )
          },
        }),
    )

    expect(resolved.value).toEqual({
      shape: 'square',
      tone: 'success',
      size: 'sm',
    })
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

  it('normalizes all 6 supported locale codes and falls back to en', () => {
    expect(normalizeLocaleCode('en-US')).toBe('en')
    expect(normalizeLocaleCode('zh-CN')).toBe('zh')
    expect(normalizeLocaleCode('zh_TW')).toBe('zh')
    expect(normalizeLocaleCode('ja-JP')).toBe('ja')
    expect(normalizeLocaleCode('ko-KR')).toBe('ko')
    expect(normalizeLocaleCode('fr-FR')).toBe('fr')
    expect(normalizeLocaleCode('ar-SA')).toBe('ar')
    expect(normalizeLocaleCode('de-DE')).toBe('en')
    expect(normalizeLocaleCode(undefined)).toBe('en')
  })

  it('formats templates including zero and preserves unknown placeholders', () => {
    expect(formatTemplate('{n} of {total} ({missing})', { n: 0, total: 5 })).toBe(
      '0 of 5 ({missing})',
    )
    expect(formatTemplate('Plain')).toBe('Plain')
  })

  it('resolves all 6 locales with English fallback for missing keys', async () => {
    const cases: Array<[string, string, string]> = [
      ['en', 'Title', '0 items'],
      ['zh-Hans', '标题', '0 项'],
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

  it('gives injected namespace overrides highest precedence', async () => {
    const i18n = await runInApp(
      () => useComponentI18n('demo', bundle),
      (child) =>
        defineComponent({
          setup() {
            provideUiContext({ lang: 'zh-CN' })
            provideUiMessages({
              demo: { title: '自定义标题' },
              other: { title: 'Should not leak' },
            })
            return () => h(child)
          },
        }),
    )

    expect(i18n.locale.value).toBe('zh')
    expect(i18n.t('title')).toBe('自定义标题')
    expect(i18n.t('count', { n: 3 })).toBe('3 项')
    expect(i18n.t('fallbackOnly')).toBe('English fallback')
  })
})

describe('hero backdrop registry', () => {
  it('supports isolated provider registries and unregister cleanup', async () => {
    const CompA = defineComponent({ name: 'BackdropA', render: () => h('div') })
    const CompB = defineComponent({ name: 'BackdropB', render: () => h('div') })

    const result = await runInApp(
      () => {
        const unregisterB = registerHeroBackdrop('b', CompB)
        const registry = useHeroBackdrops()
        return { registry, unregisterB }
      },
      (child) =>
        defineComponent({
          setup() {
            provideHeroBackdrops({ a: CompA })
            return () => h(child)
          },
        }),
    )

    expect(result.registry.has('a')).toBe(true)
    expect(result.registry.has('b')).toBe(true)
    expect(result.registry.get('a')).toBe(CompA)
    expect(result.registry.get('b')).toBe(CompB)
    expect(result.registry.list()).toEqual(['a', 'b'])

    result.unregisterB()
    expect(result.registry.has('b')).toBe(false)
    expect(useHeroBackdrops().has('a')).toBe(false)
  })

  it('works with fallback registry outside any provider', () => {
    const Comp = defineComponent({ name: 'FallbackBackdrop', render: () => h('div') })
    const unregister = registerHeroBackdrop('fallback-test', Comp)
    expect(useHeroBackdrops().get('fallback-test')).toBe(Comp)
    unregister()
    expect(useHeroBackdrops().has('fallback-test')).toBe(false)
  })
})
