import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSSRApp, defineComponent, h, type VNode } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it } from 'vitest'

import {
  provideUiContext,
  provideUiMessages,
  provideUiVariants,
  type AkariMessagesOverride,
  type AkariUiContext,
  type AkariVariantMap,
} from '../../src/core'
import {
  LINK_CARD_LOCALES,
  LinkCard,
  type LinkCardProps,
  type LinkCardType,
} from '../../src/prose'

function renderLinkCard(
  props: LinkCardProps,
  options?: {
    context?: AkariUiContext
    variants?: AkariVariantMap
    messages?: AkariMessagesOverride
    metaSlot?: () => VNode | string
    footerSlot?: () => VNode | string
  },
): Promise<string> {
  const Root = defineComponent({
    setup() {
      if (options?.context) {
        provideUiContext(options.context)
      }
      if (options?.variants) {
        provideUiVariants(options.variants)
      }
      if (options?.messages) {
        provideUiMessages(options.messages)
      }
      return () =>
        h(LinkCard, props, {
          ...(options?.metaSlot ? { meta: options.metaSlot } : {}),
          ...(options?.footerSlot ? { footer: options.footerSlot } : {}),
        })
    },
  })
  const app = createSSRApp(Root)
  app.component(
    'm3e-icon',
    defineComponent({
      props: { name: { type: String, default: '' } },
      setup(iconProps) {
        return () => h('span', { class: 'm3e-icon', 'data-name': iconProps.name })
      },
    }),
  )
  return renderToString(app)
}

describe('LinkCard', () => {
  it('renders compact card with safe external link and managed media container', async () => {
    const html = await renderLinkCard({
      title: 'Example Guide',
      description: 'Read the documentation.',
      url: 'https://example.com/guide',
      image: '/assets/thumb.png',
    })
    expect(html.startsWith('<a ')).toBe(true)
    expect(html).toContain('data-akari-block="flow"')
    expect(html).toContain('data-type="compact"')
    expect(html).toContain('data-akari-media="managed"')
    expect(html).toContain('href="https://example.com/guide"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noreferrer noopener"')
    expect(html).toContain('example.com')
    expect(html).toContain('name="open_in_new"')
    expect(html).toContain('src="/assets/thumb.png"')
  })

  it('resolves internal urls and images via UiContext.resolveUrl', async () => {
    const html = await renderLinkCard(
      {
        title: 'Internal Page',
        url: '/docs/start',
        image: '/images/cover.png',
        domain: 'docs.local',
      },
      {
        context: {
          resolveUrl: (href) => `/app${href}`,
        },
      },
    )
    expect(html).toContain('href="/app/docs/start"')
    expect(html).toContain('src="/app/images/cover.png"')
    expect(html).not.toContain('target="_blank"')
    expect(html).toContain('name="link"')
    expect(html).toContain('docs.local')
  })

  it('blocks unsafe javascript URLs on link and image', async () => {
    const html = await renderLinkCard({
      title: 'Unsafe',
      url: 'javascript:alert(1)',
      image: 'javascript:alert(2)',
    })
    expect(html.startsWith('<div ')).toBe(true)
    expect(html).not.toContain('href=')
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('<img')
  })

  it('supports compact, cover, and post variants', async () => {
    for (const type of ['compact', 'cover', 'post'] as LinkCardType[]) {
      const html = await renderLinkCard({
        title: 'Card',
        image: '/hero.png',
        type,
      })
      expect(html).toContain(`data-type="${type}"`)
      expect(html).toContain(`link-card--type-${type}`)
    }
  })

  it('renders post variant metadata, tags, reading time, and custom slots', async () => {
    const html = await renderLinkCard(
      {
        title: 'Release Notes',
        description: 'What changed in this release.',
        date: '2026-12-01',
        tags: ['release', 'ui'],
        readingTime: 5,
        image: '/release.png',
        type: 'post',
      },
      { context: { lang: 'en' } },
    )
    expect(html.startsWith('<article ')).toBe(true)
    expect(html).toContain('2026-12-01')
    expect(html).toContain('5 min read')
    expect(html).toContain('release')
    expect(html).toContain('ui')
    expect(html).toContain('name="calendar_today"')
    expect(html).toContain('name="schedule"')
    expect(html).toContain('data-akari-media="managed"')

    const slotted = await renderLinkCard(
      { title: 'Custom Post', type: 'post' },
      {
        metaSlot: () => h('span', { class: 'slot-meta' }, 'Featured'),
        footerSlot: () => h('span', { class: 'slot-footer' }, 'Read more'),
      },
    )
    expect(slotted).toContain('class="slot-meta"')
    expect(slotted).toContain('Featured')
    expect(slotted).toContain('class="slot-footer"')
    expect(slotted).toContain('Read more')
  })

  it('resolves variant via 4-tier priority (prop > page > preset > default)', async () => {
    const fromPreset = await renderLinkCard(
      { title: 'T' },
      { variants: { LinkCard: { type: 'cover' } } },
    )
    expect(fromPreset).toContain('data-type="cover"')

    const fromPage = await renderLinkCard(
      { title: 'T' },
      {
        variants: { LinkCard: { type: 'cover' } },
        context: { pageVariants: { LinkCard: { type: 'post' } } },
      },
    )
    expect(fromPage).toContain('data-type="post"')

    const fromProp = await renderLinkCard(
      { title: 'T', type: 'compact' },
      {
        variants: { LinkCard: { type: 'cover' } },
        context: { pageVariants: { LinkCard: { type: 'post' } } },
      },
    )
    expect(fromProp).toContain('data-type="compact"')
  })

  it('supports 6-locale reading time formatting with fallback and overrides', async () => {
    const expected: Record<string, string> = {
      en: '4 min read',
      zh: '约 4 分钟阅读',
      ja: '読了目安 4 分',
      ko: '약 4분 소요',
      fr: '4 min de lecture',
      ar: '4 د للقراءة',
      unknown: '4 min read',
    }
    for (const [lang, label] of Object.entries(expected)) {
      const html = await renderLinkCard(
        { title: 'Article', readingTime: 4, type: 'post' },
        { context: { lang } },
      )
      expect(html).toContain(label)
    }

    const overridden = await renderLinkCard(
      { title: 'Article', readingTime: 3, type: 'post' },
      {
        context: { lang: 'en' },
        messages: { linkCard: { readingTime: '{minutes}m' } },
      },
    )
    expect(overridden).toContain('3m')
    expect(Object.keys(LINK_CARD_LOCALES)).toEqual(['en', 'zh', 'ja', 'ko', 'fr', 'ar'])
  })

  it('supports imageFit prop and falls back cleanly on invalid variant values', async () => {
    const html = await renderLinkCard(
      {
        title: 'Pixel Art',
        image: '/sprite.png',
        imageFit: 'pixelated',
        type: 'unknown' as LinkCardType,
      },
      { variants: { LinkCard: { type: 'invalid' as LinkCardType } } },
    )
    expect(html).toContain('data-type="compact"')
    expect(html).toContain('link-card__img--fit-pixelated')
  })

  it('resolves imageFit through preset and page variants and ignores invalid values', async () => {
    const fromDefaultCompact = await renderLinkCard({
      title: 'Compact Default',
      image: '/icon.png',
    })
    expect(fromDefaultCompact).not.toContain('link-card__img--fit-')

    const fromPreset = await renderLinkCard(
      { title: 'Preset Pixel', image: '/sprite.png' },
      { variants: { LinkCard: { imageFit: 'pixelated' } } },
    )
    expect(fromPreset).toContain('link-card__img--fit-pixelated')

    const fromPage = await renderLinkCard(
      { title: 'Page Cover', image: '/photo.png' },
      {
        variants: { LinkCard: { imageFit: 'pixelated' } },
        context: { pageVariants: { LinkCard: { imageFit: 'cover' } } },
      },
    )
    expect(fromPage).toContain('link-card__img--fit-cover')
    expect(fromPage).not.toContain('link-card__img--fit-pixelated')

    const fromProp = await renderLinkCard(
      { title: 'Prop Contain', image: '/icon.png', imageFit: 'contain' },
      {
        variants: { LinkCard: { imageFit: 'pixelated' } },
        context: { pageVariants: { LinkCard: { imageFit: 'cover' } } },
      },
    )
    expect(fromProp).toContain('link-card__img--fit-contain')

    const invalidIgnored = await renderLinkCard(
      { title: 'Invalid Fit', image: '/icon.png', imageFit: 'stretch' as never },
      {
        variants: { LinkCard: { imageFit: 'bogus' as never } },
        context: { pageVariants: { LinkCard: { imageFit: 'nope' as never } } },
      },
    )
    expect(invalidIgnored).not.toContain('link-card__img--fit-')
  })

  it('binds accentColor / accentColorDark CSS variables and renders tags in cover and compact variants', async () => {
    for (const type of ['cover', 'compact'] as const) {
      const html = await renderLinkCard({
        title: 'Themed Resource',
        url: 'https://example.com/themed',
        image: '/cover.png',
        tags: ['tokens', 'm3e'],
        accentColor: '#006874',
        accentColorDark: '#4FD8EB',
        type,
      })
      expect(html).toContain('--akari-link-accent:#006874')
      expect(html).toContain('--akari-link-accent-dark:#4FD8EB')
      expect(html).toContain('link-card__tags')
      expect(html).toContain('tokens')
      expect(html).toContain('m3e')
    }
  })

  it('supports luminous surface via prop and preset without breaking type resolution', async () => {
    const fromPreset = await renderLinkCard(
      { title: 'AI Resource', url: 'https://example.com/ai', image: '/ai.png' },
      { variants: { LinkCard: { type: 'cover', surface: 'luminous' } } },
    )
    expect(fromPreset).toContain('data-type="cover"')
    expect(fromPreset).toContain('data-surface="luminous"')
    expect(fromPreset).toContain('link-card--surface-luminous')
    expect(fromPreset).toContain('data-akari-energy')
    expect(fromPreset).toContain('data-akari-energy-composited')
    expect(fromPreset).toContain('data-akari-lit="custom"')
    expect(fromPreset).toContain('data-akari-light-rig')
    expect(fromPreset).toContain('data-akari-light-halo')
    expect(fromPreset).toContain('data-akari-light-rim')
    expect(fromPreset).toContain('data-akari-light-sheen')

    const fromProp = await renderLinkCard(
      { title: 'Plain Override', url: 'https://example.com/plain', surface: 'tonal' },
      { variants: { LinkCard: { surface: 'luminous' } } },
    )
    expect(fromProp).toContain('data-surface="tonal"')
    expect(fromProp).not.toContain('data-akari-energy')

    const coverMetaHtml = await renderLinkCard({
      title: 'Cover Meta Card',
      type: 'cover',
      date: '2026-12-23',
      readingTime: '4 min',
      tags: ['vue3', 'm3e'],
      image: '/covers/spring-curves.svg',
    })
    expect(coverMetaHtml).toContain('link-card__meta')
    expect(coverMetaHtml).toContain('2026-12-23')
    expect(coverMetaHtml).toContain('4 min')
    expect(coverMetaHtml).toContain('link-card__tags')
    expect(coverMetaHtml).not.toContain('link-card__footer')
  })

  it('positions compact cover images edge-to-edge with zero padding and object-fit: cover', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/prose/LinkCard.vue'), 'utf8')
    expect(css).toMatch(/\.link-card__media--compact\s*\{[^}]*position:\s*relative;/s)
    expect(css).toMatch(
      /\.link-card__media--compact\s+img\.link-card__img--fit-cover\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;[^}]*object-fit:\s*cover;[^}]*padding:\s*0;/s,
    )
    expect(css).toMatch(
      /a\.link-card:not\(\.link-card--surface-luminous\):is\(:hover,\s*:focus-visible\)\s*\{[^}]*background-color:\s*color-mix\(\s*in oklab,/s,
    )
  })
})
