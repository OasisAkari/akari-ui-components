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
  it('omits prefix in cli and pattern modes, applies it in prefix mode', async () => {
    const cliHtml = await renderWithProviders(
      CommandSpec,
      { usage: 'build', prefix: '/' },
      { referenceData: { commandPrefix: '!' } },
    )
    expect(cliHtml).toContain('data-akari-block="flow"')
    expect(cliHtml).toContain('data-type="cli"')
    expect(cliHtml).toContain('>build<')
    expect(cliHtml).not.toContain('/build')
    expect(cliHtml).not.toContain('!build')

    const patternHtml = await renderWithProviders(
      CommandSpec,
      { usage: '^task-[0-9]+$', type: 'pattern', prefix: '/' },
      { referenceData: { commandPrefix: '!' } },
    )
    expect(patternHtml).toContain('data-type="pattern"')
    expect(patternHtml).toContain('>^task-[0-9]+$<')
    expect(patternHtml).not.toContain('/^task')

    const prefixFromContext = await renderWithProviders(
      CommandSpec,
      { usage: 'status', type: 'prefix' },
      { referenceData: { commandPrefix: '!' } },
    )
    expect(prefixFromContext).toContain('data-type="prefix"')
    expect(prefixFromContext).toContain('>!status<')

    const prefixInline = await renderWithProviders(
      CommandSpec,
      { usage: 'status', type: 'prefix', prefix: '~' },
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

  it('renders custom taxonomy badges and aliases', async () => {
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
            kind: { admin_cmd: { label: 'Admin Action', icon: 'shield', tone: 'error' } },
            scope: { org: { label: 'Organization', icon: 'public', tone: 'tertiary' } },
          },
        },
      },
    )
    expect(html).toContain('Admin Action')
    expect(html).toContain('akari-command-spec__badge--tone-error')
    expect(html).toContain('Scope: Organization')
    expect(html).toContain('akari-command-spec__badge--tone-tertiary')
    expect(html).toContain('akari-alias-bar')
    expect(html).toContain('>rm<')
    expect(html).toContain('>delete<')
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

  it('follows 4-tier variant override precedence', async () => {
    const presetHtml = await renderWithProviders(
      CommandSpec,
      { usage: 'ping' },
      {
        variants: { CommandSpec: { type: 'prefix' } },
        referenceData: { commandPrefix: '$' },
      },
    )
    expect(presetHtml).toContain('data-type="prefix"')
    expect(presetHtml).toContain('>$ping<')

    const pageHtml = await renderWithProviders(
      CommandSpec,
      { usage: 'ping' },
      {
        variants: { CommandSpec: { type: 'prefix' } },
        context: { pageVariants: { CommandSpec: { type: 'pattern' } } },
        referenceData: { commandPrefix: '$' },
      },
    )
    expect(pageHtml).toContain('data-type="pattern"')
    expect(pageHtml).toContain('>ping<')

    const propHtml = await renderWithProviders(
      CommandSpec,
      { usage: 'ping', type: 'cli' },
      {
        variants: { CommandSpec: { type: 'prefix' } },
        context: { pageVariants: { CommandSpec: { type: 'pattern' } } },
        referenceData: { commandPrefix: '$' },
      },
    )
    expect(propHtml).toContain('data-type="cli"')
    expect(propHtml).not.toContain('$ping')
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
