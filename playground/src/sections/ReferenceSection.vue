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
  type ApiCatalogSurface,
  type ApiCatalogType,
  type CapabilityMatrixSurface,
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
import WbSegmented from '../components/WbSegmented.vue'
import WbSelect, { type WbSelectOption } from '../components/WbSelect.vue'
import WbSlider from '../components/WbSlider.vue'
import WbSwitch from '../components/WbSwitch.vue'
import WbTextField from '../components/WbTextField.vue'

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
const capSurface = ref<'inherit' | CapabilityMatrixSurface>('inherit')
const capTarget = ref<TargetFilter>('all')

// 5. ApiCatalog controls
const apiType = ref<'inherit' | ApiCatalogType>('inherit')
const apiSurface = ref<'inherit' | ApiCatalogSurface>('inherit')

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

const dataSourceOptions = [
  { value: 'inline', label: 'Inline Props' },
  { value: 'context', label: 'provideReferenceData()' },
] as const

const cmdTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'card',
  'inline',
  'luminous',
]
const cmdSyntaxOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'cli',
  'prefix',
  'pattern',
]
const cliTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'table',
  'list',
  'luminous',
]
const schemaTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'table',
  'cards',
  'luminous',
]
const capTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'auto',
  'matrix',
  'single',
]
const capSurfaceOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'plain',
  'luminous',
]
const capTargetOptions: WbSelectOption[] = [
  { value: 'all', label: 'All' },
  'node',
  'deno',
  'bun',
]
const apiTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'detailed',
  'compact',
]
const apiSurfaceOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'plain',
  'luminous',
]
const depTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'auto',
  'collapsible',
  'pills',
  'luminous',
]
const entityTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'card',
  'inline',
  'luminous',
]
const aliasTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'inline',
  'pills',
  'luminous',
]
const factTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'subtle',
  'tinted',
  'luminous',
]
const tagTypeOptions: WbSelectOption[] = [
  { value: 'inherit', label: 'inherit (preset)' },
  'conjunction',
  'chips',
  'luminous',
]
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
      <WbSegmented
        :model-value="dataSource"
        aria-label="Data source mode"
        :options="dataSourceOptions"
        @update:model-value="(v) => (dataSource = v as DataSourceMode)"
      />
    </header>

    <component :is="isContextMode ? ContextScope : 'div'" class="ref-wb__grid">
      <!-- 1. CommandSpec -->
      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>CommandSpec</h3>
            <p class="ref-wb__desc">
              Decoupled <code>syntax</code> vs visual <code>type</code>, interactive hover/focus
              tooltips, taxonomy badge icons, and aliases.
            </p>
          </div>
          <m3e-chip variant="outlined">{{ isContextMode ? 'context' : 'inline' }}</m3e-chip>
        </div>

        <div class="wb-controls">
          <WbSelect
            compact
            :model-value="cmdType"
            label="type"
            :options="cmdTypeOptions"
            @update:model-value="(v) => (cmdType = v as 'inherit' | CommandSpecType)"
          />
          <WbSelect
            compact
            :model-value="cmdSyntax"
            label="syntax"
            :options="cmdSyntaxOptions"
            @update:model-value="(v) => (cmdSyntax = v as 'inherit' | CommandSpecSyntax)"
          />
          <WbTextField
            v-model="cmdPrefix"
            compact
            label="prefix"
            placeholder="e.g. ! or ~"
          />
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
      </m3e-card>

      <!-- 2. CliOptionsTable -->
      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>CliOptionsTable</h3>
            <p class="ref-wb__desc">
              Renders usage, positional arguments, option flags, defaults, and required tags.
            </p>
          </div>
          <m3e-chip variant="outlined">{{
            isContextMode ? 'cli["deploy"]' : 'data prop'
          }}</m3e-chip>
        </div>

        <div class="wb-controls">
          <WbSelect
            compact
            :model-value="cliType"
            label="type"
            :options="cliTypeOptions"
            @update:model-value="(v) => (cliType = v as 'inherit' | CliOptionsTableType)"
          />
        </div>

        <div class="wb-stage">
          <CliOptionsTable
            :command="isContextMode ? 'deploy' : undefined"
            :data="isContextMode ? undefined : cliCommandFixture"
            :type="optional(cliType)"
          />
        </div>
      </m3e-card>

      <!-- 3. ConfigSchemaTable -->
      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>ConfigSchemaTable</h3>
            <p class="ref-wb__desc">
              Schema fields in <code>table</code> or <code>cards</code> layout with secret badge,
              location hint, and cell <code>DocHint</code> annotations.
            </p>
          </div>
          <m3e-chip variant="outlined">{{
            isContextMode ? 'schemas["server_config"]' : 'fields prop'
          }}</m3e-chip>
        </div>

        <div class="wb-controls">
          <WbSelect
            compact
            :model-value="schemaType"
            label="type"
            :options="schemaTypeOptions"
            @update:model-value="(v) => (schemaType = v as 'inherit' | ConfigSchemaTableType)"
          />
          <WbSwitch v-model="schemaSecret" label="secret schema" />
          <div class="ref-wb__grow">
            <WbTextField v-model="schemaLocationHint" compact label="locationHint" />
          </div>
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
      </m3e-card>

      <!-- 4. CapabilityMatrix -->
      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>CapabilityMatrix</h3>
            <p class="ref-wb__desc">
              Compares feature support across targets or focuses on a single target with
              <code>DocHint</code> notes.
            </p>
          </div>
          <m3e-chip variant="outlined">{{
            isContextMode ? 'capabilities' : 'targets prop'
          }}</m3e-chip>
        </div>

        <div class="wb-controls">
          <WbSelect
            compact
            :model-value="capType"
            label="type"
            :options="capTypeOptions"
            @update:model-value="(v) => (capType = v as 'inherit' | CapabilityMatrixType)"
          />
          <WbSelect
            compact
            :model-value="capSurface"
            label="surface"
            :options="capSurfaceOptions"
            @update:model-value="(v) => (capSurface = v as 'inherit' | CapabilityMatrixSurface)"
          />
          <WbSelect
            compact
            :model-value="capTarget"
            label="target"
            :options="capTargetOptions"
            @update:model-value="(v) => (capTarget = v as TargetFilter)"
          />
        </div>

        <div class="wb-stage">
          <CapabilityMatrix
            :target="selectedTargetProp"
            :targets="isContextMode ? undefined : capabilityTargetsFixture"
            :feature-labels="isContextMode ? undefined : featureLabelsFixture"
            :notes="capabilityNotes"
            :hints="capabilityHints"
            :type="optional(capType)"
            :surface="optional(capSurface)"
          />
        </div>
      </m3e-card>

      <!-- 5. ApiCatalog -->
      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>ApiCatalog</h3>
            <p class="ref-wb__desc">
              Documents all 6 kinds: <code>class</code>, <code>function</code>,
              <code>interface</code>, <code>type</code>, <code>constant</code>, and
              <code>endpoint</code>.
            </p>
          </div>
          <m3e-chip variant="outlined">{{ isContextMode ? 'apis' : 'groups prop' }}</m3e-chip>
        </div>

        <div class="wb-controls">
          <WbSelect
            compact
            :model-value="apiType"
            label="type"
            :options="apiTypeOptions"
            @update:model-value="(v) => (apiType = v as 'inherit' | ApiCatalogType)"
          />
          <WbSelect
            compact
            :model-value="apiSurface"
            label="surface"
            :options="apiSurfaceOptions"
            @update:model-value="(v) => (apiSurface = v as 'inherit' | ApiCatalogSurface)"
          />
        </div>

        <div class="wb-stage">
          <ApiCatalog
            :groups="isContextMode ? undefined : apiGroupsFixture"
            :type="optional(apiType)"
            :surface="optional(apiSurface)"
          />
        </div>
      </m3e-card>

      <!-- 6. DependencyList -->
      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>DependencyList</h3>
            <p class="ref-wb__desc">
              Automatically switches between inline pills and a collapsible tile grid at
              <code>collapseThreshold</code> (default 8).
            </p>
          </div>
          <m3e-chip variant="outlined">{{
            isContextMode ? 'dependencies["web-toolkit"]' : `${depCount} items`
          }}</m3e-chip>
        </div>

        <div class="wb-controls">
          <WbSelect
            compact
            :model-value="depType"
            label="type"
            :options="depTypeOptions"
            @update:model-value="(v) => (depType = v as 'inherit' | DependencyListType)"
          />
          <div class="ref-wb__range">
            <WbSlider v-model="depCount" label="items" :min="3" :max="12" :step="1" />
          </div>
        </div>

        <div class="wb-stage">
          <DependencyList
            :package="isContextMode ? 'web-toolkit' : undefined"
            :items="isContextMode ? undefined : activeDependencies"
            :type="optional(depType)"
          />
        </div>
      </m3e-card>

      <!-- 7. EntityMeta & AliasBar -->
      <m3e-card variant="outlined" class="wb-card">
        <div class="wb-card__header">
          <div>
            <h3>EntityMeta &amp; AliasBar</h3>
            <p class="ref-wb__desc">
              Metadata cards or inline rows with taxonomy-resolved badges, custom Vue icon
              components, and standalone alias bars.
            </p>
          </div>
          <m3e-chip variant="outlined">{{
            isContextMode ? 'taxonomies' : 'inline badges'
          }}</m3e-chip>
        </div>

        <div class="wb-controls">
          <WbSelect
            compact
            :model-value="entityType"
            label="EntityMeta type"
            :options="entityTypeOptions"
            @update:model-value="(v) => (entityType = v as 'inherit' | EntityMetaType)"
          />
          <WbSelect
            compact
            :model-value="aliasType"
            label="AliasBar type"
            :options="aliasTypeOptions"
            @update:model-value="(v) => (aliasType = v as 'inherit' | AliasBarType)"
          />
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
      </m3e-card>

      <!-- 8. FactLine -->
      <m3e-card variant="outlined" class="wb-card">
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
          <WbSelect
            compact
            :model-value="factType"
            label="type"
            :options="factTypeOptions"
            @update:model-value="(v) => (factType = v as 'inherit' | FactLineType)"
          />
        </div>

        <div class="wb-stage">
          <FactLine
            text="Defaults are loaded from `config/default.json` and merged with environment overrides.\nSee the [configuration schema](https://example.com/docs/config) for supported keys."
            :type="optional(factType)"
          />
        </div>
      </m3e-card>

      <!-- 9. InlineTagList -->
      <m3e-card variant="outlined" class="wb-card">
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
          <WbSelect
            compact
            :model-value="tagType"
            label="type"
            :options="tagTypeOptions"
            @update:model-value="(v) => (tagType = v as 'inherit' | InlineTagListType)"
          />
        </div>

        <div class="wb-stage">
          <p class="ref-wb__inline-demo">
            Built with <InlineTagList :items="runtimeTags" :type="optional(tagType)" />.
          </p>
        </div>
      </m3e-card>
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

.ref-wb__grow {
  flex: 1 1 240px;
}

.ref-wb__range {
  flex: 1 1 220px;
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
