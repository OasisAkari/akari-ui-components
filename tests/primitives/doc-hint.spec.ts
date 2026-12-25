// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { createApp, createSSRApp, defineComponent, h, nextTick, ref, type VNode } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { beforeEach, describe, expect, it } from 'vitest'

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
})

import {
  provideUiContext,
  provideUiMessages,
  provideUiVariants,
  type AkariMessagesOverride,
  type AkariUiContext,
  type AkariVariantMap,
} from '../../src/core'
import { DocHint, type DocHintProps } from '../../src/primitives'

function renderDocHint(
  props: DocHintProps,
  options?: {
    context?: AkariUiContext
    variants?: AkariVariantMap
    messages?: AkariMessagesOverride
    slot?: () => VNode | string | Array<VNode | string>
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
        h('p', [h(DocHint, props, options?.slot ? { default: options.slot } : undefined)])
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
  app.component(
    'm3e-rich-tooltip',
    defineComponent({
      props: {
        id: { type: String, default: '' },
        for: { type: String, default: '' },
        position: { type: String, default: 'above' },
      },
      setup(tooltipProps, { slots }) {
        return () =>
          h(
            'm3e-rich-tooltip',
            {
              id: tooltipProps.id,
              for: tooltipProps.for,
              position: tooltipProps.position,
            },
            [slots.subhead?.(), slots.default?.()],
          )
      },
    }),
  )
  return renderToString(app).then((html) => html.replace(/ data-v-[a-z0-9]+/gi, ''))
}

describe('DocHint', () => {
  it('renders only phrase-level HTML elements without close actions so it is valid inside <p>', async () => {
    const html = await renderDocHint({
      label: 'Cooldown note',
      title: 'Trigger interval',
      text: 'Each user can trigger once every `30` seconds.',
      kind: 'limit',
    })
    expect(html.startsWith('<p>')).toBe(true)
    expect(html.endsWith('</p>')).toBe(true)
    const innerHtml = html.slice(3, -4)
    expect(innerHtml).not.toMatch(/<(?:div|p|section|aside|ul|ol|h[1-6])\b/i)
    expect(html).toContain('class="doc-hint doc-hint--limit doc-hint--type-pill"')
    expect(html).toContain('data-type="pill"')
    expect(html).toContain('type="button"')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('class="doc-hint__expand"')
    expect(html).toContain('class="doc-hint__expand-inner"')
    expect(html).toContain('name="keyboard_arrow_down"')
    expect(html).toContain('name="error"')
    expect(html).not.toContain('doc-hint__close-btn')
    expect(html).not.toContain('m3e-rich-tooltip-action')
    expect(html).not.toContain('doc-hint-sheet')
  })

  it('provides localized default labels and icons for all 6 supported locales and falls back to English', async () => {
    const cases: Array<[string, string, string]> = [
      ['en', 'Tip', 'View note: Tip'],
      ['zh-CN', '提示', '查看说明：提示'],
      ['ja-JP', 'ヒント', '説明を表示：ヒント'],
      ['ko-KR', '팁', '설명 보기: 팁'],
      ['fr-FR', 'Astuce', 'Voir la note : Astuce'],
      ['ar-SA', 'تلميح', 'عرض الملاحظة: تلميح'],
      ['de-DE', 'Tip', 'View note: Tip'],
    ]
    for (const [lang, label, ariaLabel] of cases) {
      const html = await renderDocHint(
        { kind: 'tip', text: 'Sample note' },
        { context: { lang } },
      )
      expect(html).toContain(`<span class="doc-hint__label">${label}</span>`)
      expect(html).toContain(`aria-label="${ariaLabel}"`)
      expect(html).toContain('name="lightbulb"')
    }
  })

  it('supports default kind labels and semantic icons in Chinese via provideUiContext', async () => {
    const cases: Array<[DocHintProps['kind'], string, string]> = [
      ['detail', '细节', 'info'],
      ['tip', '提示', 'lightbulb'],
      ['rule', '规则', 'rule'],
      ['limit', '限制', 'error'],
    ]
    for (const [kind, label, icon] of cases) {
      const html = await renderDocHint(
        { kind, text: '示例说明' },
        { context: { lang: 'zh-CN' } },
      )
      expect(html).toContain(`doc-hint--${kind}`)
      expect(html).toContain(`<span class="doc-hint__label">${label}</span>`)
      expect(html).toContain(`name="${icon}"`)
      expect(html).toContain(`aria-label="查看说明：${label}"`)
    }
  })

  it('supports message overrides through provideUiMessages', async () => {
    const html = await renderDocHint(
      { kind: 'detail', text: 'Body' },
      {
        context: { lang: 'en' },
        messages: {
          docHint: {
            detail: 'More info',
            openLabel: 'Open {label}',
          },
        },
      },
    )
    expect(html).toContain('<span class="doc-hint__label">More info</span>')
    expect(html).toContain('aria-label="Open More info"')
  })

  it('switches between pill, icon, and underline visual modes with 4-tier variant resolution', async () => {
    const defaultPill = await renderDocHint({ kind: 'detail', text: 'Body' })
    expect(defaultPill).toContain('data-type="pill"')
    expect(defaultPill).toContain('doc-hint--type-pill')
    expect(defaultPill).toContain('class="doc-hint__expand"')

    const presetIcon = await renderDocHint(
      { kind: 'detail', text: 'Body' },
      { variants: { DocHint: { type: 'icon' } } },
    )
    expect(presetIcon).toContain('data-type="icon"')
    expect(presetIcon).toContain('doc-hint--type-icon')
    expect(presetIcon).toContain('class="doc-hint__icon"')
    expect(presetIcon).not.toContain('class="doc-hint__expand"')

    const pageUnderline = await renderDocHint(
      { kind: 'detail', label: 'editorial note', text: 'Body' },
      {
        variants: { DocHint: { type: 'icon' } },
        context: { pageVariants: { DocHint: { type: 'underline' } } },
      },
    )
    expect(pageUnderline).toContain('data-type="underline"')
    expect(pageUnderline).toContain('doc-hint--type-underline')
    expect(pageUnderline).toContain('class="doc-hint__underline-text">editorial note</span>')
    expect(pageUnderline).not.toContain('class="doc-hint__expand"')
    expect(pageUnderline).not.toContain('class="doc-hint__icon"')

    const propOverridesPage = await renderDocHint(
      { kind: 'detail', type: 'pill', text: 'Body' },
      {
        variants: { DocHint: { type: 'icon' } },
        context: { pageVariants: { DocHint: { type: 'underline' } } },
      },
    )
    expect(propOverridesPage).toContain('data-type="pill"')
    expect(propOverridesPage).toContain('class="doc-hint__expand"')
  })

  it('escapes inline code HTML and preserves unclosed backticks', async () => {
    const html = await renderDocHint({
      text: 'Run `~help` then `<script>alert(1)</script>`, and unclosed `abc',
    })
    expect(html).toContain('<code class="doc-hint__code">~help</code>')
    expect(html).toContain(
      '<code class="doc-hint__code">&lt;script&gt;alert(1)&lt;/script&gt;</code>',
    )
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('`abc')
  })

  it('ignores empty backticks and supports adjacent inline code spans', async () => {
    const html = await renderDocHint({
      text: 'Empty````, adjacent `a``b`.',
    })
    expect(html).toContain('<code class="doc-hint__code">a</code>')
    expect(html).toContain('<code class="doc-hint__code">b</code>')
  })

  it('parses markdown links, resolves internal URLs via uiContext.resolveUrl, and blocks unsafe schemes', async () => {
    const html = (
      await renderDocHint(
        {
          text: 'First rule.\nSee [`Config.repair()`](/core/api/config#repair) or [Guide](guide.md#sec) and [Docs](https://example.com).\n[Bad](javascript:alert(1)) [AlsoBad](data:text/html,<script>)',
        },
        {
          context: {
            resolveUrl: (href) => (href.startsWith('/') ? `/docs${href}` : href),
          },
        },
      )
    ).replace(/<!--[\s\S]*?-->/g, '')
    expect(html.match(/class="doc-hint__para"/g)).toHaveLength(3)
    expect(html).toContain(
      '<a class="doc-hint__link" href="/docs/core/api/config#repair"><code class="doc-hint__code">Config.repair()</code></a>',
    )
    expect(html).toContain('<a class="doc-hint__link" href="guide#sec">Guide</a>')
    expect(html).toContain(
      '<a class="doc-hint__link" href="https://example.com" target="_blank" rel="noreferrer noopener">Docs</a>',
    )
    expect(html).not.toContain('href="javascript:')
    expect(html).not.toContain('href="data:')
    expect(html).not.toContain('<script>')
    expect(html).toContain('Bad')
    expect(html).toContain('AlsoBad')
  })

  it('normalizes relative .md links and keeps unmatched brackets as text', async () => {
    const html = await renderDocHint(
      { text: 'See [Home](/guide/index.md#top), [Index](index.md#intro), and [optional] param.' },
      { context: { resolveUrl: (href) => (href.startsWith('/') ? `/docs${href}` : href) } },
    )
    expect(html).toContain('href="/docs/guide/#top"')
    expect(html).toContain('href="./#intro"')
    expect(html).toContain('[optional] param.')
  })

  it('splits literal \\n and real newlines while preserving \\n inside code spans', async () => {
    const literalHtml = (
      await renderDocHint({ text: 'First.\\n\\nSecond.\\n' })
    ).replace(/<!--[\s\S]*?-->/g, '')
    expect(literalHtml.match(/class="doc-hint__para"/g)).toHaveLength(2)
    expect(literalHtml).toContain('<span class="doc-hint__para">First.</span>')
    expect(literalHtml).toContain('<span class="doc-hint__para">Second.</span>')

    const mixedHtml = (
      await renderDocHint({ text: 'Use `\\n` to break.\r\nSecond.\\nThird.' })
    ).replace(/<!--[\s\S]*?-->/g, '')
    expect(mixedHtml.match(/class="doc-hint__para"/g)).toHaveLength(3)
    expect(mixedHtml).toContain(
      '<span class="doc-hint__para">Use <code class="doc-hint__code">\\n</code> to break.</span>',
    )
    expect(mixedHtml).toContain('<span class="doc-hint__para">Second.</span>')
    expect(mixedHtml).toContain('<span class="doc-hint__para">Third.</span>')
  })

  it('supports title subhead, position, and default slot content', async () => {
    const html = await renderDocHint(
      {
        title: 'Fallback mode',
        kind: 'rule',
        position: 'below-after',
        text: 'Defaults to `button`.',
      },
      {
        context: { lang: 'zh-CN' },
        slot: () => h('a', { href: '/guide/' }, 'Read docs'),
      },
    )
    expect(html).toContain('position="below-after"')
    expect(html).toContain('class="doc-hint__title-text">Fallback mode</span>')
    expect(html).toContain('<a href="/guide/">Read docs</a>')
    expect(html).toContain('doc-hint__slot')
    expect(html).not.toContain('doc-hint__close-btn')
  })

  it('generates unique matching ids and aria references across multiple instances', async () => {
    const Root = defineComponent({
      setup() {
        return () =>
          h('p', [
            h(DocHint, { label: 'One', text: 'First note' }),
            h(DocHint, { label: 'Two', text: 'Second note' }),
          ])
      },
    })
    const app = createSSRApp(Root)
    app.component('m3e-icon', defineComponent({ props: { name: String }, setup: () => () => h('span') }))
    app.component(
      'm3e-rich-tooltip',
      defineComponent({
        props: { id: String, for: String, position: String },
        setup(tooltipProps, { slots }) {
          return () =>
            h('m3e-rich-tooltip', { id: tooltipProps.id, for: tooltipProps.for }, slots.default?.())
        },
      }),
    )
    const html = await renderToString(app)
    const triggerIds = [...html.matchAll(/id="(doc-hint-trigger-[^"]+)"/g)].map((m) => m[1])
    const panelIds = [...html.matchAll(/id="(doc-hint-panel-[^"]+)"/g)].map((m) => m[1])
    expect(triggerIds).toHaveLength(2)
    expect(new Set(triggerIds).size).toBe(2)
    expect(panelIds).toHaveLength(2)
    expect(new Set(panelIds).size).toBe(2)
    expect(html).toContain(`for="${triggerIds[0]}"`)
    expect(html).toContain(`aria-controls="${panelIds[0]}"`)
    expect(html).toContain(`aria-describedby="${panelIds[0]}"`)
  })

  it('keeps zero coupling to host themes and isolates tooltip typography', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/primitives/DocHint.vue'),
      'utf-8',
    )
    expect(source).not.toContain('vitepress')
    expect(source).not.toContain('virtual:akari-')
    expect(source).not.toContain('.akari-prose')
    expect(source).not.toContain('.akari-frame')
    expect(source).not.toContain('.vp-doc')
    expect(source).not.toContain(':global(:is(')
    expect(source).not.toContain('html.dark')
    expect(source).not.toContain('useAkariConfig')
    expect(source).toContain('<style scoped>')
    expect(source).toContain(":is([scheme='dark'], [data-theme='dark'], .dark)")
    expect(source).toContain('var(--akari-ui-z-popover, 20)')
    expect(source).toContain('var(--akari-ui-z-sheet, 200)')
    expect(source).toContain('parseInlineNodes')
    expect(source).toContain('splitInlineParagraphs')

    const tooltipBlock = /\.doc-hint__tooltip\s*\{([^}]*)\}/.exec(source)?.[1] ?? ''
    const titleBlock = /\.doc-hint__title\s*\{([^}]*)\}/.exec(source)?.[1] ?? ''
    const bodyBlock = /\.doc-hint__body\s*\{([^}]*)\}/.exec(source)?.[1] ?? ''
    expect(tooltipBlock).toContain('white-space: normal;')
    expect(tooltipBlock).toContain('text-align: start;')
    expect(tooltipBlock).toContain('--m3e-rich-tooltip-supporting-text-font-weight: 400;')
    expect(titleBlock).toContain('white-space: normal;')
    expect(bodyBlock).toContain('white-space: normal;')
    expect(bodyBlock).toContain('text-align: start;')
  })

  it('falls back gracefully when an invalid type variant is provided', async () => {
    const html = await renderDocHint(
      { kind: 'detail', text: 'Body' },
      { variants: { DocHint: { type: 'bogus' as never } } },
    )
    expect(html).toContain('data-type="pill"')
    expect(html).toContain('class="doc-hint__expand"')
  })

  it('honors explicit expandDirection and passes above-after/above-before positions through', async () => {
    const startHtml = await renderDocHint({
      kind: 'detail',
      expandDirection: 'start',
      position: 'above-after',
      text: 'Body',
    })
    expect(startHtml).toContain('doc-hint--align-end')
    expect(startHtml).toContain('position="above-after"')

    const endHtml = await renderDocHint({
      kind: 'detail',
      expandDirection: 'end',
      position: 'above-before',
      text: 'Body',
    })
    expect(endHtml).not.toContain('doc-hint--align-end')
    expect(endHtml).toContain('position="above-before"')
  })

  it('renders type="badge" as an always-expanded inline phrase-level badge via prop, preset, and page variant', async () => {
    const assertBadge = (html: string, expectedLabel: string) => {
      expect(html.startsWith('<p>')).toBe(true)
      expect(html.endsWith('</p>')).toBe(true)
      const innerHtml = html.slice(3, -4)
      expect(innerHtml).not.toMatch(/<(?:div|p|section|aside|ul|ol|h[1-6])\b/i)
      expect(html).toContain('data-type="badge"')
      expect(html).toContain('doc-hint--type-badge')
      expect(html).toContain('class="doc-hint__icon"')
      expect(html).toContain(`<span class="doc-hint__label">${expectedLabel}</span>`)
      expect(html).toContain('class="doc-hint__cue"')
      expect(html).toContain('name="keyboard_arrow_down"')
      expect(html).not.toContain('class="doc-hint__expand"')
    }

    const fromProp = await renderDocHint({
      kind: 'tip',
      type: 'badge',
      label: 'Always visible',
      expandDirection: 'start',
      text: 'Body',
    })
    assertBadge(fromProp, 'Always visible')
    expect(fromProp).toContain('doc-hint--align-end')

    const fromPreset = await renderDocHint(
      { kind: 'rule', label: 'Preset badge', text: 'Body' },
      { variants: { DocHint: { type: 'badge' } } },
    )
    assertBadge(fromPreset, 'Preset badge')
    expect(fromPreset).not.toContain('doc-hint--align-end')

    const fromPage = await renderDocHint(
      { kind: 'detail', label: 'Page badge', text: 'Body' },
      {
        variants: { DocHint: { type: 'icon' } },
        context: { pageVariants: { DocHint: { type: 'badge' } } },
      },
    )
    assertBadge(fromPage, 'Page badge')
  })

  it('supports luminous variant via prop and preset', async () => {
    const html = await renderDocHint(
      { kind: 'tip', label: 'AI Note', text: 'Body' },
      { variants: { DocHint: { type: 'luminous' } } },
    )
    expect(html).toContain('data-type="luminous"')
    expect(html).toContain('doc-hint--type-luminous')
    expect(html).toContain('data-akari-energy')
    expect(html).toContain('AI Note')
    expect(html).not.toContain('class="doc-hint__expand"')
  })

  it('resets transient open/expand state when switching type dynamically across pill, luminous, icon, and underline', async () => {
    const variants = ref<AkariVariantMap>({ DocHint: { type: 'pill' } })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const app = createApp(
      defineComponent({
        setup() {
          provideUiVariants(variants)
          return () => h('p', [h(DocHint, { kind: 'tip', label: 'Switch note', text: 'Body' })])
        },
      }),
    )
    app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('m3e-')
    app.mount(container)

    try {
      const root = container.querySelector('.doc-hint') as HTMLElement
      const trigger = container.querySelector('.doc-hint__trigger') as HTMLButtonElement
      const tooltip = container.querySelector('m3e-rich-tooltip') as HTMLElement
      let hideCalls = 0
      Object.assign(tooltip, {
        show: () => {
          const ev = new Event('toggle')
          Object.defineProperty(ev, 'newState', { value: 'open' })
          tooltip.dispatchEvent(ev)
        },
        hide: () => {
          hideCalls += 1
          const ev = new Event('toggle')
          Object.defineProperty(ev, 'newState', { value: 'closed' })
          tooltip.dispatchEvent(ev)
        },
      })

      expect(root.getAttribute('data-type')).toBe('pill')
      expect(container.querySelector('.doc-hint__expand')).not.toBeNull()

      // Open the pill hint before switching variant.
      trigger.click()
      await nextTick()
      expect(root.classList.contains('doc-hint--open')).toBe(true)
      expect(trigger.getAttribute('aria-expanded')).toBe('true')

      variants.value = { DocHint: { type: 'luminous' } }
      await nextTick()
      expect(hideCalls).toBe(1)
      expect(root.getAttribute('data-type')).toBe('luminous')
      expect(root.hasAttribute('data-akari-energy')).toBe(true)
      expect(root.classList.contains('doc-hint--open')).toBe(false)
      expect(trigger.getAttribute('aria-expanded')).toBe('false')
      expect(container.querySelector('.doc-hint__expand')).toBeNull()
      expect(container.querySelector('.doc-hint__cue')).not.toBeNull()

      variants.value = { DocHint: { type: 'icon' } }
      await nextTick()
      expect(root.getAttribute('data-type')).toBe('icon')
      expect(root.hasAttribute('data-akari-energy')).toBe(false)
      expect(container.querySelector('.doc-hint__icon')).not.toBeNull()
      expect(container.querySelector('.doc-hint__label')).toBeNull()
      expect(container.querySelector('.doc-hint__expand')).toBeNull()

      variants.value = { DocHint: { type: 'underline' } }
      await nextTick()
      expect(root.getAttribute('data-type')).toBe('underline')
      expect(container.querySelector('.doc-hint__underline-text')?.textContent).toBe('Switch note')
      expect(container.querySelector('.doc-hint__icon')).toBeNull()
    } finally {
      app.unmount()
      container.remove()
    }
  })

  it('keeps luminous trigger calm at rest with matched 3-shadow tuples in light and dark modes', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/primitives/DocHint.vue'),
      'utf-8',
    )
    const luminousStart = source.indexOf('.doc-hint--type-luminous .doc-hint__trigger {')
    const luminousEnd = source.indexOf('/* Variant: underline', luminousStart)
    const luminousBlock = source.slice(luminousStart, luminousEnd)

    expect(luminousBlock).not.toContain('drop-shadow(')
    expect(luminousBlock).not.toContain('in srgb')
    expect(luminousBlock).toContain('filter: none;')
    expect(luminousBlock).toContain("[aria-expanded='true']")
    expect(luminousBlock).toContain(".doc-hint--open")
    expect(luminousBlock).toContain(":is([scheme='dark'], [data-theme='dark'], .dark)")
    expect(luminousBlock).toContain('color-mix(in oklab, #ffffff 18%, transparent)')
    expect(luminousBlock).toContain('color-mix(in oklab, #ffffff 26%, transparent)')
    expect(luminousBlock).toContain('--md-sys-motion-spring-default-effects')
    expect(luminousBlock).toContain('--md-sys-motion-spring-fast-spatial')

    const shadowDeclarations = [...luminousBlock.matchAll(/box-shadow:([\s\S]*?);/g)].map(
      (m) => m[1] ?? '',
    )
    expect(shadowDeclarations).toHaveLength(4)
    for (const decl of shadowDeclarations) {
      const layers = decl.split(/,\s*(?=(?:inset|0)\b)/)
      expect(layers).toHaveLength(3)
    }

    // Smooth sheen cross-fade: no background: linear-gradient snap directly on trigger hover/open.
    expect(luminousBlock).toContain('.doc-hint__trigger::before')
    expect(luminousBlock).toContain('opacity: 0.55;')
    expect(luminousBlock).toContain('isolation: isolate;')
    const hoverRuleMatch = luminousBlock.match(
      /\.doc-hint--type-luminous \.doc-hint__trigger:is\(:hover[^)]*\)[^{]*\{([^}]*)\}/,
    )
    expect(hoverRuleMatch?.[1] ?? '').not.toContain('linear-gradient')
    expect(hoverRuleMatch?.[1] ?? '').toContain('background-color:')
    expect(source).toContain('.doc-hint--type-luminous .doc-hint__trigger::before,')
  })
})
