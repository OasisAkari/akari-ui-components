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
  CALLOUT_LOCALES,
  CalloutBox,
  type CalloutBoxProps,
  type CalloutKind,
  type CalloutType,
} from '../../src/prose'

function renderCallout(
  props: CalloutBoxProps,
  options?: {
    context?: AkariUiContext
    variants?: AkariVariantMap
    messages?: AkariMessagesOverride
    defaultSlot?: () => VNode | string | Array<VNode | string>
    iconSlot?: () => VNode | string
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
        h(CalloutBox, props, {
          default: options?.defaultSlot ?? (() => h('p', 'Callout body')),
          ...(options?.iconSlot ? { icon: options.iconSlot } : {}),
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

describe('CalloutBox', () => {
  it('renders default info tonal callout with flow attribute and icon', async () => {
    const html = await renderCallout({})
    expect(html).toContain('data-akari-block="flow"')
    expect(html).toContain('data-kind="info"')
    expect(html).toContain('data-type="tonal"')
    expect(html).toContain('callout-box--info')
    expect(html).toContain('callout-box--type-tonal')
    expect(html).toContain('name="info"')
    expect(html).toContain('Info')
    expect(html).toContain('Callout body')
  })

  it('supports all seven kinds with corresponding icons', async () => {
    const expectedIcons: Record<CalloutKind, string> = {
      info: 'info',
      tip: 'lightbulb',
      warning: 'warning',
      danger: 'dangerous',
      example: 'code',
      help: 'help',
      deprecated: 'block',
    }
    for (const [kind, icon] of Object.entries(expectedIcons) as Array<[CalloutKind, string]>) {
      const html = await renderCallout({ kind })
      expect(html).toContain(`data-kind="${kind}"`)
      expect(html).toContain(`name="${icon}"`)
    }
  })

  it('supports tonal, outlined, accent-bar, and luminous variants', async () => {
    for (const type of ['tonal', 'outlined', 'accent-bar', 'luminous'] as CalloutType[]) {
      const html = await renderCallout({ type })
      expect(html).toContain(`data-type="${type}"`)
      expect(html).toContain(`callout-box--type-${type}`)
      if (type === 'luminous') {
        expect(html).toContain('data-akari-energy')
        expect(html).toContain('data-akari-lit="custom"')
      }
    }
  })

  it('resolves variant via 4-tier priority (prop > page > preset > default)', async () => {
    const fromDefault = await renderCallout({})
    expect(fromDefault).toContain('data-type="tonal"')

    const fromPreset = await renderCallout(
      {},
      { variants: { CalloutBox: { type: 'outlined' } } },
    )
    expect(fromPreset).toContain('data-type="outlined"')

    const fromPage = await renderCallout(
      {},
      {
        variants: { CalloutBox: { type: 'outlined' } },
        context: { pageVariants: { CalloutBox: { type: 'accent-bar' } } },
      },
    )
    expect(fromPage).toContain('data-type="accent-bar"')

    const fromProp = await renderCallout(
      { type: 'tonal' },
      {
        variants: { CalloutBox: { type: 'outlined' } },
        context: { pageVariants: { CalloutBox: { type: 'accent-bar' } } },
      },
    )
    expect(fromProp).toContain('data-type="tonal"')
  })

  it('renders custom title and #icon slot override', async () => {
    const html = await renderCallout(
      { kind: 'warning', title: 'Watch out' },
      { iconSlot: () => h('span', { class: 'custom-icon' }, '!') },
    )
    expect(html).toContain('Watch out')
    expect(html).toContain('class="custom-icon"')
    expect(html).not.toContain('name="warning"')
  })

  it('supports collapsible mode with defaultOpen true and false', async () => {
    const openHtml = await renderCallout({
      collapsible: true,
      defaultOpen: true,
      title: 'Details',
    })
    expect(openHtml).toContain('callout-box--collapsible')
    expect(openHtml).not.toContain('callout-box--collapsed')
    expect(openHtml).toContain('aria-expanded="true"')
    expect(openHtml).toContain('aria-controls="')
    expect(openHtml).toContain('name="keyboard_arrow_down"')
    expect(openHtml).toContain('Details: Collapse callout')

    const closedHtml = await renderCallout({
      collapsible: true,
      defaultOpen: false,
      title: 'Details',
    })
    expect(closedHtml).toContain('callout-box--collapsed')
    expect(closedHtml).toContain('aria-expanded="false"')
    expect(closedHtml).toContain('Details: Expand callout')
    expect(closedHtml).toContain('aria-hidden="true"')
    expect(closedHtml).toContain('inert')
    expect(closedHtml).not.toContain('display:none')
  })

  it('provides all 6 locales with fallback to en and message overrides', async () => {
    const expectedTitles: Record<string, string> = {
      en: 'Warning',
      zh: '警告',
      ja: '警告',
      ko: '경고',
      fr: 'Avertissement',
      ar: 'تحذير',
      'xx-XX': 'Warning',
    }
    for (const [lang, expected] of Object.entries(expectedTitles)) {
      const html = await renderCallout({ kind: 'warning' }, { context: { lang } })
      expect(html).toContain(expected)
    }

    const overridden = await renderCallout(
      { kind: 'warning' },
      {
        context: { lang: 'zh' },
        messages: { callout: { warning: '自定义警告' } },
      },
    )
    expect(overridden).toContain('自定义警告')
    expect(Object.keys(CALLOUT_LOCALES)).toEqual(['en', 'zh', 'ja', 'ko', 'fr', 'ar'])
  })

  it('ignores invalid variant values from preset/page/prop and falls back gracefully', async () => {
    const html = await renderCallout(
      { type: 'invalid' as CalloutType },
      {
        variants: { CalloutBox: { type: 'bogus' as CalloutType } },
        context: { pageVariants: { CalloutBox: { type: 'nope' as CalloutType } } },
      },
    )
    expect(html).toContain('data-type="tonal"')
    expect(html).toContain('callout-box--type-tonal')
  })
})
