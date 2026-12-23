import { createSSRApp, defineComponent, h, type Component } from 'vue'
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
  CommandSpec,
  aliasNames,
  formatFactSegments,
  optionFlagTokens,
  paramDocs,
  provideReferenceData,
  templateSegments,
  usageSegments,
  type ReferenceData,
} from '../../src/reference'

function renderWithProviders(
  component: Component,
  props: Record<string, unknown> = {},
  options?: {
    context?: AkariUiContext
    variants?: AkariVariantMap
    messages?: AkariMessagesOverride
    referenceData?: ReferenceData
    slot?: () => unknown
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
      if (options?.referenceData) {
        provideReferenceData(options.referenceData)
      }
      return () =>
        h(
          component,
          props,
          options?.slot ? { default: options.slot } : undefined,
        )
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

describe('commandParser utilities', () => {
  it('parses templateSegments and formatFactSegments', () => {
    expect(templateSegments('')).toEqual([])
    expect(templateSegments('Edit `config.json` and restart.')).toEqual([
      { text: 'Edit ' },
      { code: 'config.json' },
      { text: ' and restart.' },
    ])
    expect(
      formatFactSegments('Defined in `{file}` ({count} fields).', {
        file: 'app.yaml',
        count: 4,
      }),
    ).toEqual([
      { text: 'Defined in ' },
      { code: 'app.yaml' },
      { text: ' (4 fields).' },
    ])
    expect(formatFactSegments('Keep `{missing}` intact.', {})).toEqual([
      { text: 'Keep ' },
      { code: '{missing}' },
      { text: ' intact.' },
    ])
  })

  it('normalizes aliasNames', () => {
    expect(aliasNames(undefined)).toEqual([])
    expect(aliasNames(' alpha , , beta ')).toEqual(['alpha', 'beta'])
    expect(aliasNames(['one', ' two ', ''])).toEqual(['one', 'two'])
  })

  it('extracts optionFlagTokens', () => {
    expect(optionFlagTokens('-f')).toEqual(['-f'])
    expect(optionFlagTokens('-o <file>')).toEqual(['-o'])
    expect(optionFlagTokens('-v, --verbose <level>')).toEqual(['-v', '--verbose'])
    expect(optionFlagTokens('build-cache')).toEqual([])
  })

  it('parses usageSegments with required/optional params and options', () => {
    expect(usageSegments('deploy <env>')).toEqual([
      { kind: 'text', text: 'deploy ' },
      { kind: 'param', text: '<env>', name: 'env', required: true },
    ])

    expect(usageSegments('search [<query>] [-l <limit>] [--dry-run]')).toEqual([
      { kind: 'text', text: 'search [' },
      { kind: 'param', text: '<query>', name: 'query', required: false },
      { kind: 'text', text: '] [' },
      { kind: 'option', text: '-l', name: '-l', required: false },
      { kind: 'text', text: ' ' },
      { kind: 'param', text: '<limit>', name: 'limit', required: false },
      { kind: 'text', text: '] [' },
      { kind: 'option', text: '--dry-run', name: '--dry-run', required: false },
      { kind: 'text', text: ']' },
    ])

    const nested = usageSegments('[<a> [<b>]]').filter((s) => s.kind === 'param')
    expect(nested.map((s) => s.required)).toEqual([false, false])

    expect(usageSegments('lint-check')).toEqual([{ kind: 'text', text: 'lint-check' }])
  })

  it('aggregates paramDocs across usage lines', () => {
    expect(
      paramDocs(['open <target> [<section>]'], ['section=Target section', 'target=File path']),
    ).toEqual([
      { name: 'target', symbol: '<target>', description: 'File path', required: true },
      { name: 'section', symbol: '[section]', description: 'Target section', required: false },
    ])

    const [doc] = paramDocs(['list [<count>]', 'list <count>'])
    expect(doc?.required).toBe(true)
    expect(doc?.symbol).toBe('<count>')

    expect(paramDocs(['<a> <b>'], { a: 'First value' })).toEqual([
      { name: 'a', symbol: '<a>', description: 'First value', required: true },
      { name: 'b', symbol: '<b>', description: '', required: true },
    ])
  })
})

describe('CommandSpec', () => {
  it('decouples syntax from visual type and applies prefix unless pattern', async () => {
    const cliDefault = await renderWithProviders(CommandSpec, { usage: 'build' })
    expect(cliDefault).toContain('data-akari-block="flow"')
    expect(cliDefault).toContain('data-syntax="cli"')
    expect(cliDefault).toContain('data-type="card"')
    expect(cliDefault).toContain('akari-command-spec--card')
    expect(cliDefault).toContain('>build<')

    const explicitPrefixNoSyntax = await renderWithProviders(CommandSpec, {
      usage: 'status',
      prefix: '~',
    })
    expect(explicitPrefixNoSyntax).toContain('data-syntax="prefix"')
    expect(explicitPrefixNoSyntax).toContain('>~status<')

    const patternHtml = await renderWithProviders(
      CommandSpec,
      { usage: '^task-[0-9]+$', syntax: 'pattern', type: 'inline', prefix: '/' },
      { referenceData: { commandPrefix: '!' } },
    )
    expect(patternHtml).toContain('data-syntax="pattern"')
    expect(patternHtml).toContain('data-type="inline"')
    expect(patternHtml).toContain('akari-command-spec--inline')
    expect(patternHtml).toContain('>^task-[0-9]+$<')
    expect(patternHtml).not.toContain('/^task')

    const prefixFromContext = await renderWithProviders(
      CommandSpec,
      { usage: 'status', syntax: 'prefix' },
      { referenceData: { commandPrefix: '!' } },
    )
    expect(prefixFromContext).toContain('data-syntax="prefix"')
    expect(prefixFromContext).toContain('>!status<')

    const prefixInline = await renderWithProviders(
      CommandSpec,
      { usage: 'status', prefix: '~' },
      { referenceData: { commandPrefix: '!' } },
    )
    expect(prefixInline).toContain('>~status<')
  })

  it('renders interactive params, option tooltips, and syntax note', async () => {
    const html = await renderWithProviders(CommandSpec, {
      usage: 'run <target> [-c <config>] [--strict]',
      params: ['target=Entry module', 'config=Config path'],
      options: [
        { flag: '-c <config>', description: 'Use a custom configuration file.' },
        { flag: '--strict', description: 'Fail on warnings.' },
      ],
    })
    expect(html).toContain('akari-command-spec__param')
    expect(html).toContain('akari-command-spec__option')
    expect(html).toContain('akari-command-spec__tip')
    expect(html).toContain('Entry module')
    expect(html).toContain('Config path')
    expect(html).toContain('Use a custom configuration file.')
    expect(html).toContain('Fail on warnings.')
    expect(html).toContain('Required')
    expect(html).toContain('Optional')
    expect(html).toContain('Optional option')
    expect(html).toContain('Angle brackets denote required arguments')
  })

  it('renders custom taxonomy badges, component icons, #badge-icon slot, and aliases', async () => {
    const CustomIcon = defineComponent({
      render: () => h('svg', { class: 'custom-badge-svg' }),
    })
    const html = await renderWithProviders(
      CommandSpec,
      {
        usage: 'purge <id>',
        kind: 'admin_cmd',
        aliases: ['rm', 'delete'],
        badges: [{ taxonomy: 'scope', key: 'org', prefix: 'Scope:' }],
      },
      {
        referenceData: {
          taxonomies: {
            kind: { admin_cmd: { label: 'Admin Action', icon: CustomIcon, tone: 'error' } },
            scope: { org: { label: 'Organization', icon: 'public', tone: 'tertiary' } },
          },
        },
      },
    )
    expect(html).toContain('Admin Action')
    expect(html).toContain('akari-command-spec__badge--tone-error')
    expect(html).toContain('custom-badge-svg')
    expect(html).toContain('Scope: Organization')
    expect(html).toContain('akari-command-spec__badge--tone-tertiary')
    expect(html).toContain('akari-alias-bar')
    expect(html).toContain('>rm<')
    expect(html).toContain('>delete<')

    const slotted = await renderToString(
      createSSRApp({
        render: () =>
          h(
            CommandSpec,
            { usage: 'sync', kind: 'job' },
            {
              'badge-icon': ({ badge }: { badge: { label: string } }) =>
                h('span', { class: 'slot-badge-icon', 'data-label': badge.label }),
            },
          ),
      }),
    )
    expect(slotted).toContain('slot-badge-icon')
  })

  it('stacks multiple usage lines when one has no parameters', async () => {
    const stacked = await renderWithProviders(CommandSpec, {
      usage: ['list', 'list <filter>'],
    })
    expect(stacked).toContain('akari-command-spec__usage--stacked')

    const inline = await renderWithProviders(CommandSpec, {
      usage: ['get <id>', 'get <slug>'],
    })
    expect(inline).not.toContain('akari-command-spec__usage--stacked')
  })

  it('wraps default slot without SSR inline height', async () => {
    const html = await renderWithProviders(
      CommandSpec,
      { usage: 'demo' },
      { slot: () => h('p', 'Sample output') },
    )
    expect(html).toContain('Sample output')
    expect(html).toContain('akari-command-spec__slot')
    expect(html).not.toContain('height:')
  })

  it('follows 4-tier variant override precedence and ignores invalid values', async () => {
    const asVariants = (v: Record<string, Record<string, unknown>>) =>
      v as unknown as AkariVariantMap

    const presetHtml = await renderWithProviders(
      CommandSpec,
      { usage: 'ping' },
      {
        variants: asVariants({ CommandSpec: { type: 'inline' } }),
      },
    )
    expect(presetHtml).toContain('data-type="inline"')
    expect(presetHtml).toContain('akari-command-spec--inline')

    const pageHtml = await renderWithProviders(
      CommandSpec,
      { usage: 'ping' },
      {
        variants: asVariants({ CommandSpec: { type: 'inline' } }),
        context: { pageVariants: asVariants({ CommandSpec: { type: 'card' } }) },
      },
    )
    expect(pageHtml).toContain('data-type="card"')
    expect(pageHtml).toContain('akari-command-spec--card')

    const propHtml = await renderWithProviders(
      CommandSpec,
      { usage: 'ping', type: 'inline' },
      {
        variants: asVariants({ CommandSpec: { type: 'card' } }),
        context: { pageVariants: asVariants({ CommandSpec: { type: 'card' } }) },
      },
    )
    expect(propHtml).toContain('data-type="inline"')

    const invalidFallback = await renderWithProviders(
      CommandSpec,
      { usage: 'ping' },
      {
        variants: asVariants({ CommandSpec: { type: 'bogus', syntax: 'invalid' } }),
        referenceData: { commandPrefix: '!' },
      },
    )
    expect(invalidFallback).toContain('data-type="card"')
    expect(invalidFallback).toContain('data-syntax="prefix"')
    expect(invalidFallback).toContain('>!ping<')

    const presetPattern = await renderWithProviders(
      CommandSpec,
      { usage: 'ping' },
      {
        variants: { CommandSpec: { type: 'card', syntax: 'pattern' } },
        referenceData: { commandPrefix: '!' },
      },
    )
    expect(presetPattern).toContain('data-syntax="pattern"')
    expect(presetPattern).toContain('>ping<')
    expect(presetPattern).not.toContain('!ping')

    const pageOverridesPreset = await renderWithProviders(
      CommandSpec,
      { usage: 'ping' },
      {
        variants: { CommandSpec: { type: 'card', syntax: 'pattern' } },
        context: { pageVariants: { CommandSpec: { syntax: 'prefix' } } },
        referenceData: { commandPrefix: '!' },
      },
    )
    expect(pageOverridesPreset).toContain('data-syntax="prefix"')
    expect(pageOverridesPreset).toContain('>!ping<')

    const explicitPrefixBeatsPreset = await renderWithProviders(
      CommandSpec,
      { usage: 'status', prefix: '~' },
      {
        variants: { CommandSpec: { type: 'card', syntax: 'pattern' } },
        context: { pageVariants: { CommandSpec: { syntax: 'pattern' } } },
      },
    )
    expect(explicitPrefixBeatsPreset).toContain('data-syntax="prefix"')
    expect(explicitPrefixBeatsPreset).toContain('>~status<')

    const explicitSyntaxBeatsPrefix = await renderWithProviders(
      CommandSpec,
      { usage: '^ok$', syntax: 'pattern', prefix: '~' },
      {
        variants: { CommandSpec: { syntax: 'prefix' } },
      },
    )
    expect(explicitSyntaxBeatsPrefix).toContain('data-syntax="pattern"')
    expect(explicitSyntaxBeatsPrefix).toContain('>^ok$<')
    expect(explicitSyntaxBeatsPrefix).not.toContain('~^ok$')

    const explicitCliSuppressesPrefix = await renderWithProviders(
      CommandSpec,
      { usage: 'akari doctor', syntax: 'cli' },
      {
        referenceData: { commandPrefix: '!' },
      },
    )
    expect(explicitCliSuppressesPrefix).toContain('data-syntax="cli"')
    expect(explicitCliSuppressesPrefix).toContain('>akari doctor<')
    expect(explicitCliSuppressesPrefix).not.toContain('!akari doctor')

    const presetCliSuppressesPrefix = await renderWithProviders(
      CommandSpec,
      { usage: 'akari doctor' },
      {
        variants: { CommandSpec: { syntax: 'cli' } },
        referenceData: { commandPrefix: '!' },
      },
    )
    expect(presetCliSuppressesPrefix).toContain('data-syntax="cli"')
    expect(presetCliSuppressesPrefix).toContain('>akari doctor<')
    expect(presetCliSuppressesPrefix).not.toContain('!akari doctor')
  })

  it('supports all 6 locales and message overrides', async () => {
    const expected: Array<[string, string]> = [
      ['en', 'Usage:'],
      ['zh', '用法：'],
      ['ja', '書式：'],
      ['ko', '사용법:'],
      ['fr', 'Syntaxe :'],
      ['ar', 'الاستخدام:'],
    ]
    for (const [lang, label] of expected) {
      const html = await renderWithProviders(
        CommandSpec,
        { usage: 'help' },
        { context: { lang } },
      )
      expect(html).toContain(label)
    }

    const overridden = await renderWithProviders(
      CommandSpec,
      { usage: 'help' },
      { messages: { reference: { usageLabel: 'Invoke:' } } },
    )
    expect(overridden).toContain('Invoke:')
  })
})
