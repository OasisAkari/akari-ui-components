<script setup lang="ts">
import { computed, defineComponent, h, ref } from 'vue'
import {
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
  type AliasBarType,
  type ApiCatalogType,
  type CapabilityMatrixType,
  type CliOptionsTableType,
  type CommandSpecSyntax,
  type CommandSpecType,
  type ConfigSchemaTableType,
  type DependencyListType,
  type EntityMetaItem,
  type EntityMetaType,
  type FactLineType,
  type InlineTagListType,
  type ReferenceApiGroup,
  type ReferenceCapabilityTarget,
  type ReferenceCliCommand,
  type ReferenceConfigField,
  type ReferenceData,
} from '../../../src/reference'

type DataSourceMode = 'inline' | 'context'
type TargetFilter = 'all' | 'node' | 'deno' | 'bun'

function optional<T extends string>(value: 'inherit' | T): T | undefined {
  return value === 'inherit' ? undefined : value
}

const ShieldBadgeIcon = defineComponent({
  name: 'ShieldBadgeIcon',
  render: () =>
    h(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: 14,
        height: 14,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      [h('path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' })],
    ),
})

const BoltBadgeIcon = defineComponent({
  name: 'BoltBadgeIcon',
  render: () =>
    h(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: 14,
        height: 14,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      [h('polygon', { points: '13 2 3 14 12 14 11 22 21 10 12 10 13 2' })],
    ),
})

const LayersBadgeIcon = defineComponent({
  name: 'LayersBadgeIcon',
  render: () =>
    h(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: 14,
        height: 14,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      [
        h('polygon', { points: '12 2 2 7 12 12 22 7 12 2' }),
        h('polyline', { points: '2 17 12 22 22 17' }),
        h('polyline', { points: '2 12 12 17 22 12' }),
      ],
    ),
})

// Global data source switcher
const dataSource = ref<DataSourceMode>('inline')

// 1. CommandSpec controls
const cmdType = ref<'inherit' | CommandSpecType>('inherit')
const cmdSyntax = ref<'inherit' | CommandSpecSyntax>('inherit')
const cmdPrefix = ref('')

// 2. CliOptionsTable controls
const cliType = ref<'inherit' | CliOptionsTableType>('inherit')

// 3. ConfigSchemaTable controls
const schemaType = ref<'inherit' | ConfigSchemaTableType>('inherit')
const schemaSecret = ref(false)
const schemaLocationHint = ref('Override per environment via `APP_CONFIG_PATH`.')

// 4. CapabilityMatrix controls
const capType = ref<'inherit' | CapabilityMatrixType>('inherit')
const capTarget = ref<TargetFilter>('all')

// 5. ApiCatalog controls
const apiType = ref<'inherit' | ApiCatalogType>('inherit')

// 6. DependencyList controls
const depType = ref<'inherit' | DependencyListType>('inherit')
const depCount = ref(10)

// 7. EntityMeta & AliasBar controls
const entityType = ref<'inherit' | EntityMetaType>('inherit')
const aliasType = ref<'inherit' | AliasBarType>('inherit')

// 8. FactLine controls
const factType = ref<'inherit' | FactLineType>('inherit')

// 9. InlineTagList controls
const tagType = ref<'inherit' | InlineTagListType>('inherit')

// Generic software-engineering fixtures
const cliCommandFixture: ReferenceCliCommand = {
  usage: 'toolkit deploy [OPTIONS] <target>',
  summary: 'Bundle and publish build artifacts to a configured deployment target.',
  arguments: [
    { name: 'target', required: true, description: 'Named target environment (e.g. staging, prod).' },
    { name: 'tag', required: false, description: 'Optional release tag override.' },
  ],
  options: [
    {
      names: ['--out-dir', '-o'],
      metavar: 'DIR',
      description: 'Directory containing compiled build output.',
      default: './dist',
    },
    {
      names: ['--config', '-c'],
      metavar: 'FILE',
      description: 'Path to workspace configuration file.',
      default: './toolkit.config.ts',
    },
    {
      names: ['--dry-run'],
      description: 'Validate and print deployment plan without uploading artifacts.',
      isFlag: true,
    },
    {
      names: ['--token'],
      metavar: 'STRING',
      description: 'Explicit authentication token overriding environment variables.',
      required: true,
    },
  ],
}

const schemaFieldsFixture: ReferenceConfigField[] = [
  {
    name: 'host',
    type: 'string',
    default: '127.0.0.1',
    description: 'Interface address bound by the HTTP server.',
  },
  {
    name: 'port',
    type: 'number',
    default: 8080,
    description: 'TCP port used for incoming requests.',
    required: true,
  },
  {
    name: 'tls',
    type: 'boolean',
    default: true,
    description: 'Require TLS termination on external listeners.',
  },
  {
    name: 'signingKey',
    type: 'string',
    description: 'HMAC secret used to verify webhook signatures.',
    required: true,
    secret: true,
  },
]

const featureLabelsFixture: Record<string, string> = {
  esm: 'Native ESM',
  webCrypto: 'Web Crypto',
  workers: 'Worker Threads',
  sqlite: 'Built-in SQLite',
}

const capabilityTargetsFixture: ReferenceCapabilityTarget[] = [
  {
    key: 'node',
    label: 'node',
    features: { esm: true, webCrypto: true, workers: true, sqlite: true },
  },
  {
    key: 'deno',
    label: 'deno',
    features: { esm: true, webCrypto: true, workers: true, sqlite: false },
  },
  {
    key: 'bun',
    label: 'bun',
    features: { esm: true, webCrypto: true, workers: true, sqlite: true },
  },
]

const capabilitiesMapFixture: Record<string, Record<string, boolean>> = {
  node: { esm: true, webCrypto: true, workers: true, sqlite: true },
  deno: { esm: true, webCrypto: true, workers: true, sqlite: false },
  bun: { esm: true, webCrypto: true, workers: true, sqlite: true },
}

const apiGroupsFixture: ReferenceApiGroup[] = [
  {
    name: 'Runtime SDK',
    entries: [
      {
        name: 'HttpClient',
        kind: 'class',
        signature: 'new HttpClient(options: ClientOptions)',
        description: 'Configurable transport client with retry and timeout handling.',
        parameters: [
          { name: 'options', type: 'ClientOptions', description: 'Client initialization options.' },
        ],
        methods: [
          {
            name: 'request',
            kind: 'method',
            signature: 'request<T>(path: string, init?: RequestInit): Promise<T>',
            description: 'Sends a typed HTTP request and parses the JSON payload.',
            parameters: [
              { name: 'path', type: 'string', description: 'Relative endpoint path.' },
              { name: 'init', type: 'RequestInit', default: '{}', description: 'Fetch overrides.' },
            ],
          },
          {
            name: 'baseUrl',
            kind: 'property',
            signature: 'readonly baseUrl: string',
            description: 'Resolved origin URL shared across requests.',
          },
        ],
      },
      {
        name: 'createRetryPolicy',
        kind: 'function',
        signature: 'createRetryPolicy(maxAttempts?: number): RetryPolicy',
        description: 'Constructs an exponential backoff policy for transient failures.',
        parameters: [
          { name: 'maxAttempts', type: 'number', default: '3', description: 'Retry limit.' },
        ],
      },
      {
        name: 'ClientOptions',
        kind: 'interface',
        signature: 'interface ClientOptions { baseUrl: string; timeoutMs?: number }',
        description: 'Shape of configuration accepted by HttpClient.',
      },
      {
        name: 'HttpMethod',
        kind: 'type',
        signature: "type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'",
        description: 'Supported HTTP verbs.',
      },
      {
        name: 'DEFAULT_TIMEOUT_MS',
        kind: 'constant',
        signature: 'const DEFAULT_TIMEOUT_MS = 10_000',
        description: 'Fallback request timeout in milliseconds.',
      },
      {
        name: 'GET /v1/health',
        kind: 'endpoint',
        signature: 'GET /v1/health -> { status: "ok"; uptime: number }',
        description: 'Lightweight liveness probe endpoint.',
      },
    ],
  },
]

const allDependenciesFixture: string[] = [
  'vue ^3.5.0',
  'typescript ^5.9.0',
  'vite ^8.3.0',
  '@scope/logger ^2.1.4',
  '@scope/http-client ^1.4.0',
  'zod ^3.24.0',
  'yaml ^2.7.0',
  'picomatch ^4.0.2',
  'semver ^7.7.0',
  'validator[strict]>=2.0',
  'lru-cache ^11.0.0',
  'pathe ^2.0.0',
]

const activeDependencies = computed<string[]>(() => allDependenciesFixture.slice(0, depCount.value))

const entityItemsFixture: EntityMetaItem[] = [
  {
    name: 'scheduler',
    aliases: ['cron', 'jobs'],
    badges: [
      { taxonomy: 'tier', key: 'core' },
      { taxonomy: 'security', key: 'signed', prefix: 'Policy:' },
    ],
    note: 'Runs background tasks with bounded concurrency.',
  },
  {
    name: 'artifact-store',
    aliases: ['cache'],
    badges: [
      { taxonomy: 'tier', key: 'addon' },
      { label: 'Experimental', icon: BoltBadgeIcon, tone: 'tertiary' },
    ],
    note: 'Supports local filesystem and S3-compatible backends.',
  },
]

const referenceContextValue = computed<ReferenceData>(() => ({
  commandPrefix: '$ ',
  cli: { deploy: cliCommandFixture },
  schemas: {
    server_config: {
      name: 'server_config',
      file: 'config/server.yaml',
      secret: schemaSecret.value,
      fields: schemaFieldsFixture,
    },
  },
  apis: apiGroupsFixture,
  capabilities: capabilitiesMapFixture,
  featureLabels: featureLabelsFixture,
  dependencies: { 'web-toolkit': activeDependencies.value },
  taxonomies: {
    kind: {
      workflow: { label: 'Workflow', icon: LayersBadgeIcon, tone: 'primary' },
    },
    tier: {
      core: { label: 'Core', icon: BoltBadgeIcon, tone: 'primary' },
      addon: { label: 'Addon', icon: LayersBadgeIcon, tone: 'secondary' },
    },
    security: {
      signed: { label: 'Signed', icon: ShieldBadgeIcon, tone: 'error' },
    },
  },
}))

const ContextScope = defineComponent({
  name: 'ReferenceContextScope',
  setup(_, { slots }) {
    provideReferenceData(referenceContextValue)
    return () => slots.default?.()
  },
})

const selectedTargetProp = computed<string | undefined>(() =>
  capTarget.value === 'all' ? undefined : capTarget.value,
)

const commandPrefixProp = computed<string | undefined>(() => {
  const trimmed = cmdPrefix.value
  return trimmed.length > 0 ? trimmed : undefined
})

const isContextMode = computed(() => dataSource.value === 'context')

const schemaNotes = {
  port: { label: 'Range', kind: 'rule' as const, text: 'Must be between `1` and `65535`.' },
  signingKey: { label: 'Rotation', kind: 'tip' as const, text: 'Rotate credentials every 90 days.' },
}

const schemaHints = [
  { label: 'Reload', kind: 'detail' as const, text: 'Changes apply on `SIGHUP` without downtime.' },
]

const capabilityNotes = {
  sqlite: { label: 'Status', kind: 'limit' as const, text: 'Deno uses FFI or external drivers.' },
  webCrypto: { label: 'Spec', kind: 'detail' as const, text: 'Implements `SubtleCrypto` standard.' },
}

const capabilityHints = [
  { label: 'Matrix', kind: 'tip' as const, text: 'Tested against current LTS releases.' },
]

const runtimeTags = ['TypeScript', 'Vue 3', 'ESM', 'Web Components']
</script>

<template>
  <section class="wb-section">
    <header class="ref-wb__header">
      <div>
        <h2 class="ref-wb__title">Technical Reference</h2>
        <p class="ref-wb__subtitle">
          Zero-coupling documentation blocks driven by inline props or
          <code>provideReferenceData()</code>.
        </p>
      </div>
      <div class="ref-wb__source-toggle" role="group" aria-label="Data source mode">
        <button
          type="button"
          class="wb-btn"
          :class="{ 'is-active': dataSource === 'inline' }"
          :aria-pressed="dataSource === 'inline'"
          @click="dataSource = 'inline'"
        >
          Inline Props
        </button>
        <button
          type="button"
          class="wb-btn"
          :class="{ 'is-active': dataSource === 'context' }"
          :aria-pressed="dataSource === 'context'"
          @click="dataSource = 'context'"
        >
          provideReferenceData()
        </button>
      </div>
    </header>

    <component :is="isContextMode ? ContextScope : 'div'" class="ref-wb__grid">
      <!-- 1. CommandSpec -->
      <article class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>CommandSpec</h3>
            <p class="ref-wb__desc">
              Decoupled <code>syntax</code> vs visual <code>type</code>, interactive hover/focus
              tooltips, taxonomy badge icons, and aliases.
            </p>
          </div>
          <span class="ref-wb__pill">{{ isContextMode ? 'context' : 'inline' }}</span>
        </div>

        <div class="wb-controls">
          <label class="wb-control">
            <span>type</span>
            <select v-model="cmdType">
              <option value="inherit">inherit (preset)</option>
              <option value="card">card</option>
              <option value="inline">inline</option>
            </select>
          </label>
          <label class="wb-control">
            <span>syntax</span>
            <select v-model="cmdSyntax">
              <option value="inherit">inherit (preset)</option>
              <option value="cli">cli</option>
              <option value="prefix">prefix</option>
              <option value="pattern">pattern</option>
            </select>
          </label>
          <label class="wb-control">
            <span>prefix</span>
            <input v-model="cmdPrefix" type="text" placeholder="e.g. ! or ~" />
          </label>
        </div>

        <div class="wb-stage">
          <CommandSpec
            :usage="['deploy <target> [-c <config>] [--dry-run]', 'deploy']"
            :type="optional(cmdType)"
            :syntax="optional(cmdSyntax)"
            :prefix="commandPrefixProp"
            kind="workflow"
            :aliases="['dep', 'publish']"
            :badges="
              isContextMode
                ? [{ taxonomy: 'security', key: 'signed', prefix: 'Policy:' }]
                : [{ label: 'Production', icon: ShieldBadgeIcon, tone: 'error' }]
            "
            :params="{
              target: 'Target environment name',
              config: 'Optional configuration file path',
            }"
            :options="[
              { flag: '-c <config>', description: 'Override default workspace config.' },
              { flag: '--dry-run', description: 'Print execution plan without side effects.' },
            ]"
          />
        </div>
      </article>

      <!-- 2. CliOptionsTable -->
      <article class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>CliOptionsTable</h3>
            <p class="ref-wb__desc">
              Renders usage, positional arguments, option flags, defaults, and required tags.
            </p>
          </div>
          <span class="ref-wb__pill">{{ isContextMode ? 'cli["deploy"]' : 'data prop' }}</span>
        </div>

        <div class="wb-controls">
          <label class="wb-control">
            <span>type</span>
            <select v-model="cliType">
              <option value="inherit">inherit (preset)</option>
              <option value="table">table</option>
              <option value="list">list</option>
            </select>
          </label>
        </div>

        <div class="wb-stage">
          <CliOptionsTable
            :command="isContextMode ? 'deploy' : undefined"
            :data="isContextMode ? undefined : cliCommandFixture"
            :type="optional(cliType)"
          />
        </div>
      </article>

      <!-- 3. ConfigSchemaTable -->
      <article class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>ConfigSchemaTable</h3>
            <p class="ref-wb__desc">
              Schema fields in <code>table</code> or <code>cards</code> layout with secret badge,
              location hint, and cell <code>DocHint</code> annotations.
            </p>
          </div>
          <span class="ref-wb__pill">{{
            isContextMode ? 'schemas["server_config"]' : 'fields prop'
          }}</span>
        </div>

        <div class="wb-controls">
          <label class="wb-control">
            <span>type</span>
            <select v-model="schemaType">
              <option value="inherit">inherit (preset)</option>
              <option value="table">table</option>
              <option value="cards">cards</option>
            </select>
          </label>
          <label class="wb-control ref-wb__checkbox">
            <input v-model="schemaSecret" type="checkbox" />
            <span>secret schema</span>
          </label>
          <label class="wb-control ref-wb__grow">
            <span>locationHint</span>
            <input v-model="schemaLocationHint" type="text" />
          </label>
        </div>

        <div class="wb-stage">
          <ConfigSchemaTable
            schema="server_config"
            :fields="isContextMode ? undefined : schemaFieldsFixture"
            :file="isContextMode ? undefined : 'config/server.yaml'"
            :secret="isContextMode ? undefined : schemaSecret"
            :location-hint="schemaLocationHint"
            :notes="schemaNotes"
            :hints="schemaHints"
            :type="optional(schemaType)"
          />
        </div>
      </article>

      <!-- 4. CapabilityMatrix -->
      <article class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>CapabilityMatrix</h3>
            <p class="ref-wb__desc">
              Compares feature support across targets or focuses on a single target with
              <code>DocHint</code> notes.
            </p>
          </div>
          <span class="ref-wb__pill">{{ isContextMode ? 'capabilities' : 'targets prop' }}</span>
        </div>

        <div class="wb-controls">
          <label class="wb-control">
            <span>type</span>
            <select v-model="capType">
              <option value="inherit">inherit (preset)</option>
              <option value="auto">auto</option>
              <option value="matrix">matrix</option>
              <option value="single">single</option>
            </select>
          </label>
          <label class="wb-control">
            <span>target</span>
            <select v-model="capTarget">
              <option value="all">All</option>
              <option value="node">node</option>
              <option value="deno">deno</option>
              <option value="bun">bun</option>
            </select>
          </label>
        </div>

        <div class="wb-stage">
          <CapabilityMatrix
            :target="selectedTargetProp"
            :targets="isContextMode ? undefined : capabilityTargetsFixture"
            :feature-labels="isContextMode ? undefined : featureLabelsFixture"
            :notes="capabilityNotes"
            :hints="capabilityHints"
            :type="optional(capType)"
          />
        </div>
      </article>

      <!-- 5. ApiCatalog -->
      <article class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>ApiCatalog</h3>
            <p class="ref-wb__desc">
              Documents all 6 kinds: <code>class</code>, <code>function</code>,
              <code>interface</code>, <code>type</code>, <code>constant</code>, and
              <code>endpoint</code>.
            </p>
          </div>
          <span class="ref-wb__pill">{{ isContextMode ? 'apis' : 'groups prop' }}</span>
        </div>

        <div class="wb-controls">
          <label class="wb-control">
            <span>type</span>
            <select v-model="apiType">
              <option value="inherit">inherit (preset)</option>
              <option value="detailed">detailed</option>
              <option value="compact">compact</option>
            </select>
          </label>
        </div>

        <div class="wb-stage">
          <ApiCatalog
            :groups="isContextMode ? undefined : apiGroupsFixture"
            :type="optional(apiType)"
          />
        </div>
      </article>

      <!-- 6. DependencyList -->
      <article class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>DependencyList</h3>
            <p class="ref-wb__desc">
              Automatically switches between inline pills and a collapsible tile grid at
              <code>collapseThreshold</code> (default 8).
            </p>
          </div>
          <span class="ref-wb__pill">{{
            isContextMode ? 'dependencies["web-toolkit"]' : `${depCount} items`
          }}</span>
        </div>

        <div class="wb-controls">
          <label class="wb-control">
            <span>type</span>
            <select v-model="depType">
              <option value="inherit">inherit (preset)</option>
              <option value="auto">auto</option>
              <option value="collapsible">collapsible</option>
              <option value="pills">pills</option>
            </select>
          </label>
          <label class="wb-control ref-wb__range">
            <span>items: {{ depCount }}</span>
            <input v-model.number="depCount" type="range" min="3" max="12" step="1" />
          </label>
        </div>

        <div class="wb-stage">
          <DependencyList
            :package="isContextMode ? 'web-toolkit' : undefined"
            :items="isContextMode ? undefined : activeDependencies"
            :type="optional(depType)"
          />
        </div>
      </article>

      <!-- 7. EntityMeta & AliasBar -->
      <article class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>EntityMeta &amp; AliasBar</h3>
            <p class="ref-wb__desc">
              Metadata cards or inline rows with taxonomy-resolved badges, custom Vue icon
              components, and standalone alias bars.
            </p>
          </div>
          <span class="ref-wb__pill">{{ isContextMode ? 'taxonomies' : 'inline badges' }}</span>
        </div>

        <div class="wb-controls">
          <label class="wb-control">
            <span>EntityMeta type</span>
            <select v-model="entityType">
              <option value="inherit">inherit (preset)</option>
              <option value="card">card</option>
              <option value="inline">inline</option>
            </select>
          </label>
          <label class="wb-control">
            <span>AliasBar type</span>
            <select v-model="aliasType">
              <option value="inherit">inherit (preset)</option>
              <option value="inline">inline</option>
              <option value="pills">pills</option>
            </select>
          </label>
        </div>

        <div class="wb-stage ref-wb__stack">
          <EntityMeta
            :items="
              isContextMode
                ? entityItemsFixture
                : [
                    {
                      name: 'scheduler',
                      aliases: ['cron', 'jobs'],
                      badges: [
                        { label: 'Core', icon: BoltBadgeIcon, tone: 'primary' },
                        { label: 'Signed', icon: ShieldBadgeIcon, tone: 'error' },
                      ],
                      note: 'Runs background tasks with bounded concurrency.',
                    },
                    {
                      name: 'artifact-store',
                      aliases: ['cache'],
                      badges: [{ label: 'Addon', icon: LayersBadgeIcon, tone: 'secondary' }],
                      note: 'Supports local filesystem and S3-compatible backends.',
                    },
                  ]
            "
            :type="optional(entityType)"
          />
          <AliasBar :names="['build', 'bundle', 'pkg']" :type="optional(aliasType)" />
        </div>
      </article>

      <!-- 8. FactLine -->
      <article class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>FactLine</h3>
            <p class="ref-wb__desc">
              Structured fact callouts supporting inline <code>code</code> spans and safe markdown
              links via <code>parseInlineNodes()</code>.
            </p>
          </div>
        </div>

        <div class="wb-controls">
          <label class="wb-control">
            <span>type</span>
            <select v-model="factType">
              <option value="inherit">inherit (preset)</option>
              <option value="subtle">subtle</option>
              <option value="tinted">tinted</option>
            </select>
          </label>
        </div>

        <div class="wb-stage">
          <FactLine
            text="Defaults are loaded from `config/default.json` and merged with environment overrides.\nSee the [configuration schema](https://example.com/docs/config) for supported keys."
            :type="optional(factType)"
          />
        </div>
      </article>

      <!-- 9. InlineTagList -->
      <article class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>InlineTagList</h3>
            <p class="ref-wb__desc">
              Conjunction mode uses native <code>Intl.ListFormat</code> and updates immediately when
              you switch the global locale.
            </p>
          </div>
        </div>

        <div class="wb-controls">
          <label class="wb-control">
            <span>type</span>
            <select v-model="tagType">
              <option value="inherit">inherit (preset)</option>
              <option value="conjunction">conjunction</option>
              <option value="chips">chips</option>
            </select>
          </label>
        </div>

        <div class="wb-stage">
          <p class="ref-wb__inline-demo">
            Built with <InlineTagList :items="runtimeTags" :type="optional(tagType)" />.
          </p>
        </div>
      </article>
    </component>
  </section>
</template>

<style scoped>
.ref-wb__header {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: flex-end;
  justify-content: space-between;
  margin-block-end: 20px;
}

.ref-wb__title {
  margin: 0 0 4px;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 1.5rem;
  font-weight: 700;
}

.ref-wb__subtitle {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.9rem;
}

.ref-wb__subtitle code {
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 0.85em;
}

.ref-wb__source-toggle {
  display: inline-flex;
  gap: 6px;
  padding: 4px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
}

.ref-wb__source-toggle .wb-btn.is-active {
  background: var(--md-sys-color-primary, #6750a4);
  color: var(--md-sys-color-on-primary, #ffffff);
  border-color: transparent;
}

.ref-wb__grid {
  display: grid;
  gap: 18px;
}

.ref-wb__desc {
  margin: 2px 0 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.84rem;
  line-height: 1.45;
}

.ref-wb__desc code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  font-size: 0.85em;
}

.ref-wb__pill {
  padding: 2px 10px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
}

.ref-wb__checkbox {
  flex-direction: row;
  align-items: center;
  gap: 6px;
  padding-top: 16px;
}

.ref-wb__grow {
  flex: 1 1 240px;
}

.ref-wb__range {
  min-inline-size: 180px;
}

.ref-wb__stack {
  display: grid;
  gap: 12px;
}

.ref-wb__inline-demo {
  margin: 0;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 0.95rem;
  line-height: 1.7;
}
</style>
