import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { provideUiContext, provideUiMessages, useComponentI18n } from '../../src/core'
import {
  SEARCH_DOCK_ANCHOR_NAME,
  SEARCH_LOCALES,
  normalizeSearchDockAnchor,
  pluralCategory,
  resetSearchDockAnchorSupport,
  searchDockHasRoom,
  searchDockSize,
  splitHighlight,
  splitMessageTemplate,
  supportsSearchDockAnchor,
} from '../../src/search'

afterEach(() => {
  resetSearchDockAnchorSupport()
  vi.unstubAllGlobals()
})

describe('splitHighlight', () => {
  it('handles empty text and empty queries', () => {
    expect(splitHighlight('', 'foo')).toEqual([])
    expect(splitHighlight('Hello world', '   ')).toEqual([{ text: 'Hello world', match: false }])
  })

  it('highlights multiple terms and prefers longer overlapping matches', () => {
    expect(splitHighlight('Hello TypeScript World', 'type typescript')).toEqual([
      { text: 'Hello ', match: false },
      { text: 'TypeScript', match: true },
      { text: ' World', match: false },
    ])

    expect(splitHighlight('Search dock anchor', 'doc', ['dock', 'anchor'])).toEqual([
      { text: 'Search ', match: false },
      { text: 'dock', match: true },
      { text: ' ', match: false },
      { text: 'anchor', match: true },
    ])
  })

  it('escapes regex metacharacters safely', () => {
    expect(splitHighlight('Call fn(a+b) [ok]', 'fn(a+b) [ok]')).toEqual([
      { text: 'Call ', match: false },
      { text: 'fn(a+b)', match: true },
      { text: ' ', match: false },
      { text: '[ok]', match: true },
    ])
  })
})

describe('search dock utilities', () => {
  it('normalizes anchor options and validates ranges', () => {
    expect(normalizeSearchDockAnchor(undefined)).toEqual({
      placeholder: undefined,
      variant: 'bar',
      align: 'start',
      immersive: false,
      showShortcut: true,
      background: undefined,
      borderColor: undefined,
      shadow: true,
      elevation: undefined,
      priority: 0,
    })

    expect(
      normalizeSearchDockAnchor({
        placeholder: '  Find anything  ',
        variant: 'hero',
        align: 'center',
        immersive: true,
        showShortcut: false,
        background: '  #fff  ',
        borderColor: '   ',
        shadow: false,
        elevation: 3.4,
        priority: 10,
      }),
    ).toEqual({
      placeholder: 'Find anything',
      variant: 'hero',
      align: 'center',
      immersive: true,
      showShortcut: false,
      background: '#fff',
      borderColor: undefined,
      shadow: false,
      elevation: 3,
      priority: 10,
    })

    expect(normalizeSearchDockAnchor({ elevation: 9 }).elevation).toBeUndefined()
    expect(normalizeSearchDockAnchor({ elevation: -1 }).elevation).toBeUndefined()
    expect(normalizeSearchDockAnchor({ variant: 'bogus' as never }).variant).toBe('bar')
    expect(normalizeSearchDockAnchor({ align: 'bogus' as never }).align).toBe('start')
  })

  it('computes dock sizes for natural, explicit, and fill modes', () => {
    expect(searchDockSize('bar')).toEqual({ width: '280px', height: '40px' })
    expect(searchDockSize('hero')).toEqual({ width: '420px', height: '56px' })
    expect(searchDockSize('icon')).toEqual({ width: '56px', height: '56px' })
    expect(searchDockSize('bar', 320, '3rem')).toEqual({ width: '320px', height: '3rem' })
    expect(searchDockSize('pill', undefined, undefined, true)).toEqual({
      width: '100%',
      height: '100%',
    })
  })

  it('checks room against viewport margin, page bounds, and obstacles', () => {
    const viewport = { width: 1200, height: 800 }
    const page = { left: 100, top: 80, right: 1100, bottom: 720 }
    const ok = { left: 200, top: 120, width: 280, height: 40 }

    expect(searchDockHasRoom(ok, viewport, page)).toBe(true)
    expect(searchDockHasRoom({ ...ok, width: 0 }, viewport, page)).toBe(false)
    expect(searchDockHasRoom({ ...ok, left: 4 }, viewport, page)).toBe(false)
    expect(searchDockHasRoom({ ...ok, left: 90 }, viewport, page)).toBe(false)
    expect(searchDockHasRoom({ ...ok, left: 900 }, viewport, page)).toBe(false)

    const obstacle = { left: 400, top: 100, right: 500, bottom: 200 }
    expect(searchDockHasRoom(ok, viewport, page, [obstacle])).toBe(false)
    expect(
      searchDockHasRoom(ok, viewport, page, [{ left: 500, top: 100, right: 600, bottom: 200 }]),
    ).toBe(true)
  })

  it('caches and resets CSS anchor positioning support detection', () => {
    vi.stubGlobal('CSS', undefined)
    expect(supportsSearchDockAnchor()).toBe(false)

    resetSearchDockAnchorSupport()
    const supports = vi.fn(
      (prop: string, val: string) =>
        (prop === 'anchor-name' && val === SEARCH_DOCK_ANCHOR_NAME) ||
        prop === 'left' ||
        prop === 'width',
    )
    vi.stubGlobal('CSS', { supports })
    expect(supportsSearchDockAnchor()).toBe(true)
    expect(supportsSearchDockAnchor()).toBe(true)
    expect(supports).toHaveBeenCalledTimes(3)
  })
})

describe('search i18n helpers and 6 locales', () => {
  it('resolves pluralCategory and splitMessageTemplate', () => {
    expect(pluralCategory('en', 1)).toBe('one')
    expect(pluralCategory('en', 2)).toBe('other')
    expect(pluralCategory('invalid_locale_tag!', 1)).toBe('one')

    expect(splitMessageTemplate('Press {keys} to open', 'keys')).toEqual([
      'Press ',
      ' to open',
    ])
    expect(splitMessageTemplate('No placeholder here', 'keys')).toEqual([
      'No placeholder here',
      '',
    ])
  })

  it('provides all 6 built-in locales and honors provideUiMessages overrides', async () => {
    const locales = ['en', 'zh', 'ja', 'ko', 'fr', 'ar'] as const
    for (const lang of locales) {
      expect(SEARCH_LOCALES[lang]?.placeholder).toBeTruthy()
      const Consumer = defineComponent({
        setup() {
          const { t } = useComponentI18n('search', SEARCH_LOCALES)
          return () => h('span', t('placeholder'))
        },
      })
      const Probe = defineComponent({
        setup() {
          provideUiContext({ lang })
          return () => h(Consumer)
        },
      })
      const html = await renderToString(createSSRApp(Probe))
      expect(html).toContain(SEARCH_LOCALES[lang]!.placeholder)
    }

    const OverrideConsumer = defineComponent({
      setup() {
        const { t } = useComponentI18n('search', SEARCH_LOCALES)
        return () => h('span', t('placeholder'))
      },
    })
    const Override = defineComponent({
      setup() {
        provideUiContext({ lang: 'en' })
        provideUiMessages({ search: { placeholder: 'Find in guide' } })
        return () => h(OverrideConsumer)
      },
    })
    expect(await renderToString(createSSRApp(Override))).toContain('Find in guide')
  })
})
