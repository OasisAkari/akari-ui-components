<script lang="ts">
import type { FieldHintInput, ReferenceCapabilityTarget } from './context'

export type CapabilityMatrixType = 'auto' | 'matrix' | 'single'
export type CapabilityMatrixSurface = 'plain' | 'luminous'

export interface CapabilityMatrixProps {
  target?: string
  targets?: ReferenceCapabilityTarget[]
  featureLabels?: Record<string, string>
  notes?: Record<string, FieldHintInput>
  hints?: FieldHintInput[]
  type?: CapabilityMatrixType
  surface?: CapabilityMatrixSurface
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import { DocHint } from '../primitives'
import { normalizeFieldHint, useReferenceData, type FieldHint } from './context'
import { REFERENCE_LOCALES } from './i18n'

const props = defineProps<CapabilityMatrixProps>()

const variant = useUiVariant(
  'CapabilityMatrix',
  {
    get type() {
      return props.type
    },
    get surface() {
      return props.surface
    },
  },
  { type: 'auto' as CapabilityMatrixType, surface: 'plain' as CapabilityMatrixSurface },
  { type: ['auto', 'matrix', 'single'] as const, surface: ['plain', 'luminous'] as const },
)

const { t } = useComponentI18n('reference', REFERENCE_LOCALES)
const refData = useReferenceData()

const resolvedType = computed<CapabilityMatrixType>(() => variant.value.type)
const resolvedSurface = computed<CapabilityMatrixSurface>(() => variant.value.surface)

const allTargets = computed<ReferenceCapabilityTarget[]>(() => {
  if (props.targets !== undefined) {
    return props.targets
  }
  const capabilities = refData.value.capabilities
  if (!capabilities) {
    return []
  }
  const list: ReferenceCapabilityTarget[] = []
  for (const [key, features] of Object.entries(capabilities)) {
    if (!features || typeof features !== 'object') continue
    if (!Object.keys(features).length) continue
    list.push({ key, features })
  }
  return list.sort((a, b) => a.key.localeCompare(b.key))
})

const selectedKey = computed(() => props.target?.trim() ?? '')

function matchesTarget(key: string, candidate: string): boolean {
  return (
    key === candidate ||
    key.endsWith(`.${candidate}`) ||
    key.endsWith(`/${candidate}`) ||
    key.endsWith(`-${candidate}`)
  )
}

const rows = computed<ReferenceCapabilityTarget[]>(() => {
  if (!selectedKey.value) {
    return allTargets.value
  }
  const match = allTargets.value.find((item) => matchesTarget(item.key, selectedKey.value))
  return match ? [match] : []
})

const effectiveMode = computed<'matrix' | 'single'>(() => {
  if (resolvedType.value === 'single') return 'single'
  if (resolvedType.value === 'matrix') return 'matrix'
  return selectedKey.value ? 'single' : 'matrix'
})

const singleRow = computed<ReferenceCapabilityTarget | undefined>(() =>
  effectiveMode.value === 'single' ? rows.value[0] : undefined,
)

const mergedFeatureLabels = computed<Record<string, string>>(() => ({
  ...(refData.value.featureLabels ?? {}),
  ...(props.featureLabels ?? {}),
}))

const labelRank = computed<Record<string, number>>(() => {
  const rank: Record<string, number> = {}
  let index = 0
  for (const key of Object.keys(mergedFeatureLabels.value)) {
    rank[key] = index
    index += 1
  }
  return rank
})

const featureKeys = computed<string[]>(() => {
  const seen = new Set<string>()
  const sourceRows = singleRow.value ? [singleRow.value] : rows.value
  for (const row of sourceRows) {
    for (const key of Object.keys(row.features)) {
      seen.add(key)
    }
  }
  return [...seen].sort((a, b) => {
    const left = Object.prototype.hasOwnProperty.call(labelRank.value, a)
      ? (labelRank.value[a] ?? Number.MAX_SAFE_INTEGER)
      : Number.MAX_SAFE_INTEGER
    const right = Object.prototype.hasOwnProperty.call(labelRank.value, b)
      ? (labelRank.value[b] ?? Number.MAX_SAFE_INTEGER)
      : Number.MAX_SAFE_INTEGER
    return left === right ? a.localeCompare(b) : left - right
  })
})

const tableHints = computed<FieldHint[]>(() =>
  (props.hints ?? [])
    .map(normalizeFieldHint)
    .filter((item): item is FieldHint => Boolean(item)),
)

function featureLabel(key: string): string {
  return Object.prototype.hasOwnProperty.call(mergedFeatureLabels.value, key)
    ? (mergedFeatureLabels.value[key] ?? key)
    : key
}

function noteFor(key: string): FieldHint | undefined {
  const notes = props.notes
  if (!notes || !Object.prototype.hasOwnProperty.call(notes, key)) {
    return undefined
  }
  return normalizeFieldHint(notes[key])
}

function statusOf(row: ReferenceCapabilityTarget, key: string): string {
  return row.features[key] === true ? t('supportedLabel') : t('placeholder')
}

const singleStatuses = computed(() =>
  featureKeys.value.map((key) => ({
    key,
    name: featureLabel(key),
    status: singleRow.value ? statusOf(singleRow.value, key) : t('placeholder'),
    supported: singleRow.value ? singleRow.value.features[key] === true : false,
    note: noteFor(key),
  })),
)
</script>

<template>
  <div
    class="akari-capability-matrix"
    :class="[
      `akari-capability-matrix--${effectiveMode}`,
      `akari-capability-matrix--surface-${resolvedSurface}`,
    ]"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-surface="resolvedSurface"
    :data-akari-energy="resolvedSurface === 'luminous' ? '' : undefined"
    :data-akari-energy-surface="resolvedSurface === 'luminous' ? 'quiet' : undefined"
    :data-akari-lit="resolvedSurface === 'luminous' ? 'custom' : undefined"
  >
    <p v-if="!rows.length" class="akari-capability-matrix__empty">
      {{ t('capabilityMissing') }}
    </p>

    <div v-else class="akari-capability-matrix__table-wrap">
      <div class="akari-capability-matrix__table-scroll">
        <table v-if="singleRow" class="akari-capability-matrix__table">
          <thead>
            <tr>
              <th scope="col">{{ t('capabilityColumn') }}</th>
              <th scope="col">
                <span class="akari-capability-matrix__cell">
                  <span>{{ t('statusColumn') }}</span>
                  <DocHint
                    v-for="(hint, idx) in tableHints"
                    :key="idx"
                    :kind="hint.kind"
                    :label="hint.label"
                    :text="hint.text"
                  />
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in singleStatuses" :key="entry.key">
              <td>{{ entry.name }}</td>
              <td>
                <span class="akari-capability-matrix__cell">
                  <span
                    :class="{
                      'akari-capability-matrix__supported': entry.supported,
                      'akari-capability-matrix__unsupported': !entry.supported,
                    }"
                    >{{ entry.status }}</span
                  >
                  <DocHint
                    v-if="entry.note"
                    :kind="entry.note.kind"
                    :label="entry.note.label"
                    :text="entry.note.text"
                  />
                </span>
              </td>
            </tr>
          </tbody>
        </table>

        <table v-else class="akari-capability-matrix__table">
          <thead>
            <tr>
              <th scope="col">{{ t('targetColumn') }}</th>
              <th v-for="key in featureKeys" :key="key" scope="col">
                {{ featureLabel(key) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.key">
              <td>
                <code class="akari-capability-matrix__code">{{ row.label ?? row.key }}</code>
              </td>
              <td v-for="key in featureKeys" :key="key">
                <span
                  :class="{
                    'akari-capability-matrix__supported': row.features[key] === true,
                    'akari-capability-matrix__unsupported': row.features[key] !== true,
                  }"
                  >{{ statusOf(row, key) }}</span
                >
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<style scoped>
.akari-capability-matrix {
  margin-block: var(--akari-ui-capability-margin, 16px 24px);
  color: var(--md-sys-color-on-surface, #1d1b20);
  transition:
    padding var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    border-radius var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix {
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-capability-matrix__empty,
.akari-capability-matrix__unsupported {
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix__empty,
:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix__unsupported {
  color: var(--md-sys-color-on-surface-variant, #cac4d0);
}

.akari-capability-matrix__supported {
  color: var(--md-sys-color-primary, #6750a4);
  font-weight: 500;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix__supported {
  color: var(--md-sys-color-primary, #d0bcff);
}

.akari-capability-matrix__table-wrap {
  border: 0;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
  overflow: clip;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix__table-wrap {
  background-color: var(--md-sys-color-surface-container, #211f26);
}

.akari-capability-matrix__table-scroll {
  overflow-x: auto;
  overflow-y: hidden;
  border-radius: inherit;
  scrollbar-width: thin;
}

.akari-capability-matrix__table {
  inline-size: 100%;
  border-collapse: separate;
  border-spacing: 0;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: var(--md-sys-typescale-body-medium-font-size, 0.875rem);
  line-height: var(--md-sys-typescale-body-medium-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-body-medium-tracking, 0.0179em);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix__table {
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-capability-matrix__table th,
.akari-capability-matrix__table td {
  padding: 12px 16px;
  border: 0;
  text-align: start;
  vertical-align: middle;
}

.akari-capability-matrix__table thead th {
  padding-block: 14px;
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-label-large-font-size, 0.875rem);
  font-weight: var(--md-sys-typescale-label-large-font-weight, 500);
  line-height: var(--md-sys-typescale-label-large-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-label-large-tracking, 0.00714em);
  white-space: nowrap;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix__table thead th {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface-variant, #cac4d0);
}

.akari-capability-matrix__table tbody td {
  border-block-start: 1px solid
    color-mix(in oklab, var(--md-sys-color-outline-variant, #cac4d0) 42%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix__table tbody td {
  border-block-start-color: color-mix(
    in oklab,
    var(--md-sys-color-outline-variant, #49454f) 42%,
    transparent
  );
}

.akari-capability-matrix__table tbody tr {
  transition: background-color var(--md-sys-motion-duration-short-3, 150ms) linear;
}

.akari-capability-matrix__table tbody tr:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #1d1b20) 8%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix__table tbody tr:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #e6e0e9) 8%,
    transparent
  );
}

.akari-capability-matrix__cell {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}

.akari-capability-matrix__code {
  padding: 1px 6px;
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.8125rem;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-capability-matrix__code {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-capability-matrix--single th:last-child,
.akari-capability-matrix--single td:last-child {
  min-inline-size: 11rem;
}

.akari-capability-matrix--surface-luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--md-sys-shape-corner-large, 20px);
  padding: 1.5px;
  border-radius: var(--md-sys-shape-corner-large, 20px);
  background: transparent;
  overflow: visible;
}

.akari-capability-matrix--surface-luminous:has(> .akari-capability-matrix__empty) {
  padding: 14px 18px;
}

.akari-capability-matrix--surface-luminous > * {
  position: relative;
  z-index: 1;
}

.akari-capability-matrix--surface-luminous .akari-capability-matrix__table-wrap {
  border-radius: calc(var(--md-sys-shape-corner-large, 20px) - 1.5px);
  background-color: transparent;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-capability-matrix--surface-luminous
  .akari-capability-matrix__table-wrap {
  background-color: transparent;
}

.akari-capability-matrix--surface-luminous .akari-capability-matrix__table thead th {
  border-block-end: 1px solid
    color-mix(
      in oklab,
      var(--akari-energy-base, var(--md-sys-color-outline-variant, #cac4d0)) 16%,
      transparent
    );
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 8%,
    transparent
  );
  color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 44%,
    var(--md-sys-color-on-surface, #1d1b20)
  );
  font-weight: 600;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-capability-matrix--surface-luminous
  .akari-capability-matrix__table
  thead
  th {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #d0bcff)) 13%,
    transparent
  );
  color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 52%,
    var(--md-sys-color-on-surface, #e6e0e9)
  );
}

.akari-capability-matrix--surface-luminous .akari-capability-matrix__table tbody tr:first-child td {
  border-block-start: 0;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-capability-matrix--surface-luminous
  .akari-capability-matrix__table
  tbody
  td {
  border-block-start-color: color-mix(
    in oklab,
    var(--md-sys-color-outline-variant, #49454f) 32%,
    transparent
  );
}

.akari-capability-matrix--surface-luminous .akari-capability-matrix__table tbody tr:hover {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 7%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-capability-matrix--surface-luminous
  .akari-capability-matrix__table
  tbody
  tr:hover {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #d0bcff)) 11%,
    transparent
  );
}

.akari-capability-matrix--surface-luminous .akari-capability-matrix__supported {
  color: var(--akari-energy-base);
}

@media (prefers-reduced-motion: reduce) {
  .akari-capability-matrix,
  .akari-capability-matrix__table tbody tr {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-capability-matrix__table-wrap {
    border: 1px solid CanvasText;
  }

  .akari-capability-matrix__table thead th {
    border-block-end: 1px solid CanvasText;
  }
}
</style>
