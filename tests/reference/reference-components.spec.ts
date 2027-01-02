import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { createSSRApp, defineComponent, h, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it } from 'vitest'

import {
  provideUiContext,
  provideUiVariants,
  type AkariUiContext,
  type AkariVariantMap,
} from '../../src/core'
import {
  AKARI_REFERENCE_DATA_KEY,
  AliasBar,
  ApiCatalog,
  CapabilityMatrix,
  CliOptionsTable,
  CommandSpec,
  ConfigSchemaTable,
  DependencyList,
  EntityMeta,
  FactLine,
  InlineTagList,
  provideReferenceData,
  useReferenceData,
  type ReferenceApiGroup,
  type ReferenceCliCommand,
  type ReferenceData,
} from '../../src/reference'

function renderWithProviders(
  component: Component,
  props: Record<string, unknown> = {},
  options?: {
    context?: AkariUiContext
    variants?: AkariVariantMap
    referenceData?: ReferenceData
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
      if (options?.referenceData) {
        provideReferenceData(options.referenceData)
      }
      return () => h(component, props)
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
  return renderToString(app)
}

describe('AliasBar', () => {
  it('renders array and comma-separated aliases, supports inline/pills types, and hides when empty', async () => {
    const empty = await renderWithProviders(AliasBar)
    expect(empty).not.toContain('akari-alias-bar')

    const html = await renderWithProviders(AliasBar, {
      names: 'alpha, beta',
      label: 'Also known as:',
    })
    expect(html).toContain('data-akari-block="flow"')
    expect(html).toContain('data-type="inline"')
    expect(html).toContain('Also known as:')
    expect(html).toContain('>alpha<')
    expect(html).toContain('>beta<')

    const pills = await renderWithProviders(
      AliasBar,
      { names: ['x', 'y'] },
      { variants: { AliasBar: { type: 'pills' } } },
    )
    expect(pills).toContain('data-type="pills"')
    expect(pills).toContain('akari-alias-bar--pills')

    const invalid = await renderWithProviders(
      AliasBar,
      { names: ['z'] },
      { variants: { AliasBar: { type: 'unknown' } } as unknown as AkariVariantMap },
    )
    expect(invalid).toContain('data-type="inline"')
  })
})

describe('FactLine', () => {
  it('supports segments, paragraphs, text templates with safe links, and type switching', async () => {
    const fromSegments = await renderWithProviders(FactLine, {
      segments: [{ text: 'Reads ' }, { code: 'settings.toml' }],
    })
    expect(fromSegments).toContain('data-type="subtle"')
    expect(fromSegments).toMatch(/<code class="akari-fact-line__code"[^>]*>settings\.toml<\/code>/)

    const fromText = await renderWithProviders(
      FactLine,
      { text: 'First `a.json` line.\nSecond [docs](https://example.com/docs) and [bad](javascript:alert(1)).' },
      { variants: { FactLine: { type: 'tinted' } } },
    )
    expect(fromText).toContain('data-type="tinted"')
    expect(fromText).toContain('akari-fact-line--tinted')
    expect(fromText).toContain('>a.json<')
    expect(fromText).toContain('href="https://example.com/docs"')
    expect(fromText).toContain('rel="noopener noreferrer"')
    expect(fromText).not.toContain('href="javascript:')
    expect(fromText).toContain('[bad](javascript:alert(1))')

    const fromParagraphs = await renderWithProviders(FactLine, {
      paragraphs: [[{ text: 'Line 1' }], [{ text: 'Line 2' }]],
      type: 'subtle',
    })
    expect(fromParagraphs).toContain('Line 1')
    expect(fromParagraphs).toContain('Line 2')
  })
})

describe('InlineTagList', () => {
  it('formats conjunction lists with native Intl.ListFormat across locales', async () => {
    const enHtml = await renderWithProviders(
      InlineTagList,
      { items: ['en', 'zh', 'fr'] },
      { context: { lang: 'en' } },
    )
    expect(enHtml).toContain('data-type="conjunction"')
    expect(enHtml).toContain('and')
    expect(enHtml).toContain('>en<')

    const zhHtml = await renderWithProviders(
      InlineTagList,
      { items: ['en', 'zh', 'fr'] },
      { context: { lang: 'zh-CN' } },
    )
    const expectedZh = new Intl.ListFormat('zh', {
      style: 'long',
      type: 'conjunction',
    }).formatToParts(['en', 'zh', 'fr'])
    for (const part of expectedZh) {
      if (part.type === 'literal') {
        expect(zhHtml).toContain(part.value)
      }
    }

    const frHtml = await renderWithProviders(
      InlineTagList,
      { items: ['en', 'fr'] },
      { context: { lang: 'fr' } },
    )
    expect(frHtml).toContain(' et ')
  })

  it('supports chips mode, variant presets, and emptyText', async () => {
    const chips = await renderWithProviders(
      InlineTagList,
      { items: ['node', 'deno'] },
      { variants: { InlineTagList: { type: 'chips' } } },
    )
    expect(chips).toContain('data-type="chips"')
    expect(chips).toContain('akari-inline-tag-list__chip')
    expect(chips).toContain('>deno<')

    const empty = await renderWithProviders(InlineTagList, {
      items: [],
      emptyText: 'No runtimes listed',
    })
    expect(empty).toContain('No runtimes listed')
  })
})

describe('EntityMeta', () => {
  it('renders custom taxonomies, component icons, #badge-icon slot, aliases, notes, and card/inline modes', async () => {
    const TierIcon = defineComponent({
      render: () => h('svg', { class: 'tier-svg-icon' }),
    })
    const html = await renderWithProviders(
      EntityMeta,
      {
        items: [
          {
            name: 'indexer',
            aliases: ['idx'],
            badges: [
              { taxonomy: 'tier', key: 'core' },
              { taxonomy: 'access', key: 'internal', prefix: 'Access:' },
            ],
            note: 'Runs on startup',
          },
        ],
      },
      {
        referenceData: {
          taxonomies: {
            tier: { core: { label: 'Core', tone: 'primary', icon: TierIcon } },
            access: { internal: { label: 'Internal', tone: 'secondary' } },
          },
        },
        variants: { EntityMeta: { type: 'inline' } },
      },
    )
    expect(html).toContain('data-type="inline"')
    expect(html).toContain('akari-entity-meta--inline')
    expect(html).toContain('Core')
    expect(html).toContain('tier-svg-icon')
    expect(html).toContain('akari-meta-badge--tone-primary')
    expect(html).toContain('Access: Internal')
    expect(html).toContain('Runs on startup')
    expect(html).toContain('>idx<')

    const slotted = await renderToString(
      createSSRApp({
        render: () =>
          h(
            EntityMeta,
            { items: [{ name: 'worker', badges: [{ label: 'BG' }] }], type: 'card' },
            {
              'badge-icon': ({ badge }: { badge: { label: string } }) =>
                h('span', { class: 'entity-slot-icon', 'data-label': badge.label }),
            },
          ),
      }),
    )
    expect(slotted).toContain('data-type="card"')
    expect(slotted).toContain('akari-entity-meta--card')
    expect(slotted).toContain('entity-slot-icon')
  })
})

describe('CliOptionsTable', () => {
  const sampleCommand: ReferenceCliCommand = {
    usage: 'tool sync [OPTIONS] <target>',
    summary: 'Synchronize workspace artifacts.',
    arguments: [{ name: 'target', required: true, description: 'Directory path' }],
    options: [
      {
        names: ['--output', '-o'],
        metavar: 'PATH',
        description: 'Output directory.',
        default: './dist',
      },
      {
        names: ['--force', '-f'],
        description: 'Overwrite existing files.',
        isFlag: true,
        required: true,
      },
    ],
  }

  it('reads from provideReferenceData and supports table/list modes', async () => {
    const tableHtml = await renderWithProviders(
      CliOptionsTable,
      { command: 'sync' },
      { referenceData: { cli: { sync: sampleCommand } } },
    )
    expect(tableHtml).toContain('data-type="table"')
    expect(tableHtml).toContain('tool sync [OPTIONS] &lt;target&gt;')
    expect(tableHtml).toContain('Synchronize workspace artifacts.')
    expect(tableHtml).toContain('--output, -o')
    expect(tableHtml).toContain('PATH')
    expect(tableHtml).toContain('./dist')
    expect(tableHtml).toContain('Flag')
    expect(tableHtml).toContain('Required')

    const listHtml = await renderWithProviders(CliOptionsTable, {
      data: sampleCommand,
      type: 'list',
    })
    expect(listHtml).toContain('data-type="list"')
    expect(listHtml).toContain('<dl')
    expect(listHtml).toContain('default ./dist')

    const missing = await renderWithProviders(CliOptionsTable, { command: 'unknown' })
    expect(missing).toContain('No reference data found for command')
  })
})

describe('ConfigSchemaTable', () => {
  it('supports provider fallback, secret inheritance, DocHint notes, and table/cards modes', async () => {
    const refData: ReferenceData = {
      schemas: {
        auth_config: {
          name: 'auth_config',
          file: 'config/auth.yaml',
          secret: true,
          fields: [
            {
              name: 'token',
              type: 'string',
              required: true,
              secret: true,
              description: 'Bearer token.',
            },
            {
              name: 'strict',
              type: 'boolean',
              default: false,
              description: 'Reject weak ciphers.',
            },
          ],
        },
      },
    }

    const tableHtml = await renderWithProviders(
      ConfigSchemaTable,
      {
        schema: 'auth_config',
        notes: { token: { label: 'Rotation', kind: 'tip', text: 'Rotate every 90 days.' } },
        hints: [{ label: 'Reload', kind: 'detail', text: 'Reloads on SIGHUP.' }],
      },
      { referenceData: refData },
    )
    expect(tableHtml).toContain('data-type="table"')
    expect(tableHtml).toContain('auth_config')
    expect(tableHtml).toContain('Sensitive')
    expect(tableHtml).toContain('Location')
    expect(tableHtml).toContain('Rotation')
    expect(tableHtml).toContain('Reload')
    expect(tableHtml).toContain('false')

    const cardsHtml = await renderWithProviders(
      ConfigSchemaTable,
      {
        schema: 'inline_cfg',
        fields: [{ name: 'port', type: 'number', default: 8080, description: 'Listen port.' }],
        locationHint: 'Configured via environment.',
        secret: false,
      },
      { variants: { ConfigSchemaTable: { type: 'cards' } } },
    )
    expect(cardsHtml).toContain('data-type="cards"')
    expect(cardsHtml).toContain('akari-config-schema__cards')
    expect(cardsHtml).toContain('8080')
    expect(cardsHtml).not.toContain('Sensitive')

    const missing = await renderWithProviders(ConfigSchemaTable, { schema: 'nope' })
    expect(missing).toContain('No schema found')

    const empty = await renderWithProviders(ConfigSchemaTable, { schema: 'empty', fields: [] })
    expect(empty).toContain('This schema defines no fields.')
  })
})

describe('CapabilityMatrix', () => {
  const refData: ReferenceData = {
    capabilities: {
      'driver-alpha': { streaming: true, batching: false },
      'driver-beta': { batching: true, retry: true },
    },
    featureLabels: {
      batching: 'Batch Mode',
      streaming: 'Streaming',
      retry: 'Auto Retry',
    },
  }

  it('orders matrix columns by featureLabels and supports auto/matrix/single modes', async () => {
    const matrixHtml = await renderWithProviders(
      CapabilityMatrix,
      {},
      { referenceData: refData },
    )
    expect(matrixHtml).toContain('data-type="auto"')
    expect(matrixHtml).toContain('akari-capability-matrix--matrix')
    const batchIdx = matrixHtml.indexOf('>Batch Mode<')
    const streamIdx = matrixHtml.indexOf('>Streaming<')
    const retryIdx = matrixHtml.indexOf('>Auto Retry<')
    expect(batchIdx).toBeGreaterThan(-1)
    expect(batchIdx).toBeLessThan(streamIdx)
    expect(streamIdx).toBeLessThan(retryIdx)

    const singleHtml = await renderWithProviders(
      CapabilityMatrix,
      {
        target: 'alpha',
        notes: { streaming: { label: 'SSE', kind: 'detail', text: 'Uses server-sent events.' } },
        hints: [{ label: 'Note', kind: 'limit', text: 'BETA features may change.' }],
      },
      { referenceData: refData },
    )
    expect(singleHtml).toContain('akari-capability-matrix--single')
    expect(singleHtml).toContain('>Streaming<')
    expect(singleHtml).not.toContain('>Auto Retry<')
    expect(singleHtml).toContain('SSE')
    expect(singleHtml).toContain('BETA features may change.')

    const inlineForced = await renderWithProviders(CapabilityMatrix, {
      targets: [{ key: 'svc-a', label: 'Service A', features: { tls: true } }],
      featureLabels: { tls: 'TLS 1.3' },
      type: 'single',
    })
    expect(inlineForced).toContain('data-type="single"')
    expect(inlineForced).toContain('TLS 1.3')

    const missing = await renderWithProviders(CapabilityMatrix)
    expect(missing).toContain('No capability data found.')
  })
})

describe('ApiCatalog', () => {
  const groups: ReferenceApiGroup[] = [
    {
      name: 'Core SDK',
      entries: [
        {
          name: 'Client',
          kind: 'class',
          signature: 'new Client(options)',
          description: 'Primary transport client.',
          parameters: [{ name: 'options', type: 'ClientOptions', default: '{}' }],
          methods: [
            {
              name: 'send',
              kind: 'method',
              signature: 'send(payload): Promise<void>',
              description: 'Dispatches a payload.',
            },
            {
              name: 'connected',
              kind: 'property',
              description: 'Connection state.',
            },
          ],
        },
        { name: 'formatUrl', kind: 'function', description: 'Normalizes URLs.' },
        { name: 'ClientOptions', kind: 'interface' },
        { name: 'RequestId', kind: 'type' },
        { name: 'DEFAULT_TIMEOUT', kind: 'constant' },
        { name: '/v1/health', kind: 'endpoint' },
      ],
    },
  ]

  it('renders all 6 entry kinds in detailed and compact modes', async () => {
    const detailed = await renderWithProviders(
      ApiCatalog,
      {},
      { referenceData: { apis: groups } },
    )
    expect(detailed).toContain('data-type="detailed"')
    expect(detailed).toContain('Class')
    expect(detailed).toContain('Function')
    expect(detailed).toContain('Interface')
    expect(detailed).toContain('Type')
    expect(detailed).toContain('Constant')
    expect(detailed).toContain('Endpoint')
    expect(detailed).toContain('Method')
    expect(detailed).toContain('Property')
    expect(detailed).toContain('default {}')

    const compact = await renderWithProviders(ApiCatalog, { groups, type: 'compact' })
    expect(compact).toContain('data-type="compact"')
    expect(compact).toContain('<table')
    expect(compact).toContain('2 members')

    const empty = await renderWithProviders(ApiCatalog)
    expect(empty).toContain('No API reference entries available.')
  })
})

describe('DependencyList', () => {
  it('supports auto threshold, collapsible/pills modes, scoped names, and provider fallback', async () => {
    const pills = await renderWithProviders(DependencyList, {
      items: ['@scope/pkg ^1.2.0', 'validator[extra]>=2.0', 'plain'],
    })
    expect(pills).toContain('data-type="auto"')
    expect(pills).toContain('akari-dependency-list--pills')
    expect(pills).toContain('>@scope/pkg<')
    expect(pills).toContain('>^1.2.0<')
    expect(pills).toContain('>validator[extra]<')
    expect(pills).toContain('>&gt;=2.0<')

    const folded = await renderWithProviders(
      DependencyList,
      {
        package: 'my-app',
        collapseThreshold: 2,
        title: 'Runtime libs',
      },
      {
        referenceData: {
          dependencies: {
            'my-app': ['dep-a ^1.0.0', 'dep-b ^2.0.0', 'dep-c ^3.0.0'],
          },
        },
      },
    )
    expect(folded).toContain('akari-dependency-list--collapsible')
    expect(folded).toContain('Runtime libs')
    expect(folded).toContain('>3<')
    expect(folded).toContain('Expand')

    const forcedPills = await renderWithProviders(DependencyList, {
      items: ['a', 'b', 'c'],
      collapseThreshold: 1,
      type: 'pills',
    })
    expect(forcedPills).toContain('data-type="pills"')
    expect(forcedPills).toContain('akari-dependency-list--pills')

    const forcedCollapsible = await renderWithProviders(DependencyList, {
      items: ['a'],
      type: 'collapsible',
    })
    expect(forcedCollapsible).toContain('data-type="collapsible"')
    expect(forcedCollapsible).toContain('akari-dependency-list--collapsible')

    const empty = await renderWithProviders(DependencyList)
    expect(empty).toContain('No dependencies declared.')
  })
})

describe('provideReferenceData nested merging & local key', () => {
  it('exposes strongly typed AKARI_REFERENCE_DATA_KEY and merges api groups by name', async () => {
    expect(AKARI_REFERENCE_DATA_KEY).toBe(Symbol.for('akari:reference-data'))

    const Leaf = defineComponent({
      setup() {
        const data = useReferenceData()
        return () =>
          h(
            'pre',
            { class: 'merged-groups' },
            (data.value.apis ?? []).map((g) => `${g.name}:${g.entries.map((e) => e.name).join(',')}`).join('|'),
          )
      },
    })

    const Inner = defineComponent({
      props: { replace: { type: Boolean, default: false } },
      setup(props) {
        provideReferenceData(
          {
            apis: [
              { name: 'Core', entries: [{ name: 'ClientV2', kind: 'class' }] },
              { name: 'Plugins', entries: [{ name: 'definePlugin', kind: 'function' }] },
            ],
          },
          { replaceApis: props.replace },
        )
        return () => h(Leaf)
      },
    })

    const Outer = (replace: boolean) =>
      defineComponent({
        setup() {
          provideReferenceData({
            apis: [
              { name: 'Core', entries: [{ name: 'ClientV1', kind: 'class' }] },
              { name: 'Utils', entries: [{ name: 'clamp', kind: 'function' }] },
            ],
          })
          return () => h(Inner, { replace })
        },
      })

    const mergedHtml = await renderToString(createSSRApp(Outer(false)))
    expect(mergedHtml).toContain('Core:ClientV2|Utils:clamp|Plugins:definePlugin')

    const replacedHtml = await renderToString(createSSRApp(Outer(true)))
    expect(replacedHtml).toContain('Core:ClientV2|Plugins:definePlugin')
    expect(replacedHtml).not.toContain('Utils:clamp')
  })
})

describe('reference subpackage zero-coupling guard', () => {
  it('contains no vitepress, virtual imports, prose coupling, html.dark, or :global(:is(', () => {
    const dir = resolve(process.cwd(), 'src/reference')
    const files = readdirSync(dir)
    expect(files.length).toBe(14)

    const forbidden = [
      'vitepress',
      'virtual:akari-',
      'useAkariConfig',
      '.akari-prose',
      'html.dark',
      ':global(:is(',
    ]

    for (const file of files) {
      const content = readFileSync(resolve(dir, file), 'utf-8')
      for (const token of forbidden) {
        expect(content, `${file} should not contain "${token}"`).not.toContain(token)
      }
    }
  })

  it('supports luminous variants with quiet energy tier and surface props across reference components', async () => {
    const variants: AkariVariantMap = {
      AliasBar: { type: 'luminous' },
      FactLine: { type: 'luminous' },
      InlineTagList: { type: 'luminous' },
      EntityMeta: { type: 'luminous' },
      CommandSpec: { type: 'luminous' },
      CliOptionsTable: { type: 'luminous' },
      ConfigSchemaTable: { type: 'luminous' },
      CapabilityMatrix: { type: 'auto', surface: 'luminous' },
      ApiCatalog: { type: 'detailed', surface: 'luminous' },
      DependencyList: { type: 'luminous' },
    }
    const aliasHtml = await renderWithProviders(AliasBar, { names: ['a', 'b'] }, { variants })
    expect(aliasHtml).toContain('data-type="luminous"')
    expect(aliasHtml).toContain('data-akari-energy')

    const factHtml = await renderWithProviders(FactLine, { text: 'Hello `world`' }, { variants })
    expect(factHtml).toContain('data-type="luminous"')
    expect(factHtml).toContain('data-akari-energy-surface="quiet"')

    const tagsHtml = await renderWithProviders(InlineTagList, { items: ['Vue', 'M3E'] }, { variants })
    expect(tagsHtml).toContain('data-type="luminous"')
    expect(tagsHtml).toContain('akari-inline-tag-list__chip')

    const entityHtml = await renderWithProviders(
      EntityMeta,
      { items: [{ name: 'worker', note: 'Runs jobs' }] },
      { variants },
    )
    expect(entityHtml).toContain('data-type="luminous"')
    expect(entityHtml).toContain('data-akari-energy-surface="quiet"')

    const cmdHtml = await renderWithProviders(
      CommandSpec,
      { usage: 'build --watch', kind: 'cli' },
      { variants },
    )
    expect(cmdHtml).toContain('data-type="luminous"')
    expect(cmdHtml).toContain('data-akari-energy-surface="quiet"')

    const cliHtml = await renderWithProviders(
      CliOptionsTable,
      {
        data: {
          usage: 'run [OPTIONS]',
          options: [{ names: ['--verbose'], isFlag: true, description: 'Verbose logs' }],
        },
      },
      { variants },
    )
    expect(cliHtml).toContain('data-type="luminous"')
    expect(cliHtml).toContain('data-akari-energy-surface="quiet"')

    const schemaHtml = await renderWithProviders(
      ConfigSchemaTable,
      {
        fields: [{ name: 'host', type: 'string', default: 'localhost' }],
        hints: [{ label: 'Note', kind: 'tip', text: 'Reload required.' }],
      },
      { variants },
    )
    expect(schemaHtml).toContain('data-type="luminous"')
    expect(schemaHtml).toContain('data-akari-energy-surface="quiet"')
    expect(schemaHtml).toContain('Reload required.')

    const capHtml = await renderWithProviders(
      CapabilityMatrix,
      { targets: [{ key: 'node', features: { esm: true } }] },
      { variants },
    )
    expect(capHtml).toContain('data-surface="luminous"')
    expect(capHtml).toContain('data-akari-energy-surface="quiet"')

    const apiDetailedHtml = await renderWithProviders(
      ApiCatalog,
      { groups: [{ name: 'Core', entries: [{ name: 'run', kind: 'function' }] }] },
      { variants },
    )
    expect(apiDetailedHtml).toContain('data-surface="luminous"')
    expect(apiDetailedHtml).toMatch(/<section[^>]*class="akari-api-catalog__group"(?![^>]*data-akari-energy-surface)/)
    expect(apiDetailedHtml).toMatch(/<article[^>]*class="akari-api-catalog__entry"[^>]*data-akari-energy-surface="quiet"/)

    const apiCompactHtml = await renderWithProviders(
      ApiCatalog,
      { groups: [{ name: 'Core', entries: [{ name: 'run', kind: 'function' }] }] },
      { variants: { ApiCatalog: { type: 'compact', surface: 'luminous' } } },
    )
    expect(apiCompactHtml).toContain('data-type="compact"')
    expect(apiCompactHtml).toContain('data-surface="luminous"')
    expect(apiCompactHtml).toMatch(/<section[^>]*class="akari-api-catalog__group"[^>]*data-akari-energy-surface="quiet"/)

    const depsFoldedHtml = await renderWithProviders(
      DependencyList,
      { items: ['a', 'b', 'c'], collapseThreshold: 2 },
      { variants },
    )
    expect(depsFoldedHtml).toContain('data-type="luminous"')
    expect(depsFoldedHtml).toContain('data-akari-energy-surface="quiet"')

    const depsPillsHtml = await renderWithProviders(
      DependencyList,
      { items: ['a', 'b'], collapseThreshold: 4 },
      { variants },
    )
    expect(depsPillsHtml).toContain('data-type="luminous"')
    expect(depsPillsHtml).toContain('akari-dependency-list--pills')
  })

  it('switches cleanly between default, structural, and luminous presets and includes dark-mode overrides', async () => {
    const dir = resolve(process.cwd(), 'src/reference')
    const darkRequired = [
      'AliasBar.vue',
      'InlineTagList.vue',
      'ApiCatalog.vue',
      'EntityMeta.vue',
      'CommandSpec.vue',
      'DependencyList.vue',
      'CliOptionsTable.vue',
      'ConfigSchemaTable.vue',
      'CapabilityMatrix.vue',
      'FactLine.vue',
    ]
    for (const file of darkRequired) {
      const content = readFileSync(resolve(dir, file), 'utf-8')
      expect(content, `${file} should not use empty data-akari-energy-surface`).not.toMatch(
        /data-akari-energy-surface="[^"]*\?\s*''/,
      )
      expect(content, `${file} should use oklab rather than srgb`).not.toContain('in srgb')
      expect(content, `${file} should not nest pseudo-elements inside :is()`).not.toMatch(
        /:is\([^)]*::(?:before|after)/,
      )
      expect(content, `${file} should include dark-mode override`).toContain(
        ":is([scheme='dark'], [data-theme='dark'], .dark)",
      )
    }

    const switchingCases: Array<{
      component: Component
      props: Record<string, unknown>
      states: Array<{ variants: AkariVariantMap; expectType: string; expectQuiet: boolean }>
    }> = [
      {
        component: AliasBar,
        props: { names: ['a', 'b'] },
        states: [
          { variants: { AliasBar: { type: 'inline' } }, expectType: 'inline', expectQuiet: false },
          { variants: { AliasBar: { type: 'pills' } }, expectType: 'pills', expectQuiet: false },
          { variants: { AliasBar: { type: 'luminous' } }, expectType: 'luminous', expectQuiet: false },
        ],
      },
      {
        component: FactLine,
        props: { text: 'Sample `fact`' },
        states: [
          { variants: { FactLine: { type: 'subtle' } }, expectType: 'subtle', expectQuiet: false },
          { variants: { FactLine: { type: 'tinted' } }, expectType: 'tinted', expectQuiet: false },
          { variants: { FactLine: { type: 'luminous' } }, expectType: 'luminous', expectQuiet: true },
        ],
      },
      {
        component: EntityMeta,
        props: { items: [{ name: 'svc' }] },
        states: [
          { variants: { EntityMeta: { type: 'card' } }, expectType: 'card', expectQuiet: false },
          { variants: { EntityMeta: { type: 'inline' } }, expectType: 'inline', expectQuiet: false },
          { variants: { EntityMeta: { type: 'luminous' } }, expectType: 'luminous', expectQuiet: true },
        ],
      },
      {
        component: CommandSpec,
        props: { usage: 'app start' },
        states: [
          { variants: { CommandSpec: { type: 'card' } }, expectType: 'card', expectQuiet: false },
          { variants: { CommandSpec: { type: 'inline' } }, expectType: 'inline', expectQuiet: false },
          { variants: { CommandSpec: { type: 'luminous' } }, expectType: 'luminous', expectQuiet: true },
        ],
      },
      {
        component: CliOptionsTable,
        props: { data: { usage: 'app', options: [{ names: ['--opt'], description: 'Opt' }] } },
        states: [
          { variants: { CliOptionsTable: { type: 'table' } }, expectType: 'table', expectQuiet: false },
          { variants: { CliOptionsTable: { type: 'list' } }, expectType: 'list', expectQuiet: false },
          { variants: { CliOptionsTable: { type: 'luminous' } }, expectType: 'luminous', expectQuiet: true },
        ],
      },
      {
        component: ConfigSchemaTable,
        props: { fields: [{ name: 'port', type: 'number', default: 3000 }] },
        states: [
          { variants: { ConfigSchemaTable: { type: 'table' } }, expectType: 'table', expectQuiet: false },
          { variants: { ConfigSchemaTable: { type: 'cards' } }, expectType: 'cards', expectQuiet: false },
          { variants: { ConfigSchemaTable: { type: 'luminous' } }, expectType: 'luminous', expectQuiet: true },
        ],
      },
      {
        component: ApiCatalog,
        props: { groups: [{ name: 'G', entries: [{ name: 'fn', kind: 'function' }] }] },
        states: [
          { variants: { ApiCatalog: { type: 'detailed', surface: 'plain' } }, expectType: 'detailed', expectQuiet: false },
          { variants: { ApiCatalog: { type: 'compact', surface: 'plain' } }, expectType: 'compact', expectQuiet: false },
          { variants: { ApiCatalog: { type: 'compact', surface: 'luminous' } }, expectType: 'compact', expectQuiet: true },
          { variants: { ApiCatalog: { type: 'detailed', surface: 'luminous' } }, expectType: 'detailed', expectQuiet: true },
        ],
      },
    ]

    for (const testCase of switchingCases) {
      for (const state of testCase.states) {
        const html = await renderWithProviders(testCase.component, testCase.props, {
          variants: state.variants,
        })
        expect(html).toContain(`data-type="${state.expectType}"`)
        if (state.expectQuiet) {
          expect(html).toContain('data-akari-energy-surface="quiet"')
        } else {
          expect(html).not.toContain('data-akari-energy-surface')
        }
      }
    }
  })

  it('keeps DependencyList luminous trigger hover transparent and uses oklab background-color', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/reference/DependencyList.vue'), 'utf-8')
    expect(src).toMatch(
      /\.akari-dependency-list__trigger:hover\s*\{\s*background-color:\s*color-mix\(in oklab,/,
    )
    expect(src).toMatch(
      /\.akari-dependency-list--luminous\s+\.akari-dependency-list__trigger:hover\s*\{\s*background-color:\s*transparent;/,
    )
    expect(src).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.akari-dependency-list__trigger/,
    )
  })

  it('uses low-saturation oklab tint and tonal code chips in FactLine', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/reference/FactLine.vue'), 'utf-8')
    expect(src).not.toContain('primary-container, #eaddff) 55%')
    expect(src).not.toContain('surface-container-lowest')
    expect(src).toMatch(/in oklab,[\s\S]*?--md-sys-color-primary[^)]*\)\s*5%/)
    expect(src).toMatch(/in oklab,[\s\S]*?--md-sys-color-primary[^)]*\)\s*7%/)
    expect(src).not.toMatch(/color-mix\(\s*in\s+srgb/i)
  })

  it('uses MD3 tonal rounded table wrappers with hover states and forced-colors fallbacks across reference tables', async () => {
    const capHtml = await renderWithProviders(CapabilityMatrix, {
      targets: [{ key: 'node', features: { esm: true } }],
    })
    expect(capHtml).toContain('akari-capability-matrix__table-wrap')
    expect(capHtml).toContain('akari-capability-matrix__table-scroll')

    const schemaHtml = await renderWithProviders(ConfigSchemaTable, {
      fields: [{ name: 'host', type: 'string', default: 'localhost' }],
    })
    expect(schemaHtml).toContain('akari-config-schema__table-wrap')
    expect(schemaHtml).toContain('akari-config-schema__table-scroll')

    const cliHtml = await renderWithProviders(CliOptionsTable, {
      data: { usage: 'run', options: [{ names: ['--opt'], description: 'Opt' }] },
    })
    expect(cliHtml).toContain('akari-cli-options__table-wrap')
    expect(cliHtml).toContain('akari-cli-options__table-scroll')

    const apiHtml = await renderWithProviders(ApiCatalog, {
      groups: [{ name: 'Core', entries: [{ name: 'run', kind: 'function' }] }],
      type: 'compact',
    })
    expect(apiHtml).toContain('akari-api-catalog__table-wrap')
    expect(apiHtml).toContain('akari-api-catalog__table-scroll')

    const files = [
      'CapabilityMatrix.vue',
      'ConfigSchemaTable.vue',
      'CliOptionsTable.vue',
      'ApiCatalog.vue',
    ]
    for (const file of files) {
      const src = readFileSync(resolve(process.cwd(), 'src/reference', file), 'utf-8')
      expect(src, `${file} should use border-collapse: separate`).toContain(
        'border-collapse: separate;',
      )
      expect(src, `${file} should use surface-container for table wrapper`).toContain(
        'var(--md-sys-color-surface-container,',
      )
      expect(src, `${file} should use surface-container-high for thead th`).toContain(
        'var(--md-sys-color-surface-container-high,',
      )
      expect(src, `${file} should use 42% border-block-start row divider`).toMatch(
        /border-block-start:\s*1px solid\s+color-mix\(in oklab,[\s\S]*?42%, transparent\)/,
      )
      expect(src, `${file} should use oklab hover state layer`).toMatch(
        /tbody\s+tr:hover\s*\{\s*background-color:\s*color-mix\(\s*in oklab,/,
      )
      expect(src, `${file} should include forced-colors fallback`).toContain(
        '@media (forced-colors: active)',
      )
      expect(src, `${file} should not keep raw outline-variant bottom borders`).not.toContain(
        'border-block-end: 1px solid var(--md-sys-color-outline-variant',
      )
      expect(src, `${file} should not use color-mix(in srgb)`).not.toMatch(
        /color-mix\(\s*in\s+srgb/i,
      )
    }

    const morphSrc = readFileSync(resolve(process.cwd(), 'src/motion/MorphDialog.vue'), 'utf-8')
    expect(morphSrc).toMatch(/\.akari-dialog__body\s*\{[\s\S]*?overflow-x:\s*hidden;/)
  })
})
