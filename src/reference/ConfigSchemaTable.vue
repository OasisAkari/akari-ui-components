<script lang="ts">
import type { FieldHintInput, ReferenceConfigField } from './context'

export type ConfigSchemaTableType = 'table' | 'cards' | 'luminous'

export interface ConfigSchemaTableProps {
  schema?: string
  fields?: ReferenceConfigField[]
  file?: string
  locationHint?: string
  secret?: boolean
  notes?: Record<string, FieldHintInput>
  hints?: FieldHintInput[]
  type?: ConfigSchemaTableType
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import { DocHint } from '../primitives'
import {
  normalizeFieldHint,
  useReferenceData,
  type FieldHint,
  type ReferenceConfigSchema,
} from './context'
import { REFERENCE_LOCALES } from './i18n'

const props = withDefaults(defineProps<ConfigSchemaTableProps>(), {
  secret: undefined,
})

const variant = useUiVariant(
  'ConfigSchemaTable',
  props,
  { type: 'table' as ConfigSchemaTableType },
  { type: ['table', 'cards', 'luminous'] as const },
)

const { t } = useComponentI18n('reference', REFERENCE_LOCALES)
const refData = useReferenceData()

const resolvedType = computed<ConfigSchemaTableType>(() => variant.value.type)

const schemaEntry = computed<ReferenceConfigSchema | undefined>(() => {
  const schemas = refData.value.schemas
  if (!schemas || !props.schema) {
    return undefined
  }
  return Object.prototype.hasOwnProperty.call(schemas, props.schema)
    ? schemas[props.schema]
    : undefined
})

const hasSource = computed(() => props.fields !== undefined || schemaEntry.value !== undefined)

const resolvedTitle = computed(() => props.schema ?? schemaEntry.value?.name ?? '')

const resolvedFile = computed(() => props.file ?? schemaEntry.value?.file ?? '')

const resolvedSecret = computed<boolean>(() =>
  props.secret !== undefined ? props.secret : (schemaEntry.value?.secret ?? false),
)

const resolvedLocationHint = computed(() => {
  if (props.locationHint?.trim()) {
    return props.locationHint.trim()
  }
  if (resolvedFile.value.trim()) {
    return t('schemaLocationFile', { file: resolvedFile.value.trim() })
  }
  return ''
})

const fields = computed<ReferenceConfigField[]>(() => {
  if (props.fields !== undefined) {
    return Array.isArray(props.fields) ? props.fields : []
  }
  const list = schemaEntry.value?.fields
  return Array.isArray(list) ? list : []
})

const tableHints = computed<FieldHint[]>(() =>
  (props.hints ?? [])
    .map(normalizeFieldHint)
    .filter((item): item is FieldHint => Boolean(item)),
)

function noteFor(fieldName: string): FieldHint | undefined {
  const notes = props.notes
  if (!notes || !Object.prototype.hasOwnProperty.call(notes, fieldName)) {
    return undefined
  }
  return normalizeFieldHint(notes[fieldName])
}

function formatDefault(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return t(value ? 'boolTrue' : 'boolFalse')
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  const serialized = JSON.stringify(value)
  return serialized === undefined ? String(value) : serialized
}

const rows = computed(() =>
  fields.value.map((field) => ({
    name: field.name,
    type: field.type ?? '',
    description: field.description ?? '',
    required: field.required === true,
    secret: field.secret === true,
    defaultText: formatDefault(field.default),
    note: noteFor(field.name),
  })),
)
</script>

<template>
  <div
    class="akari-config-schema"
    :class="`akari-config-schema--${resolvedType}`"
    data-akari-block="flow"
    :data-type="resolvedType"
  >
    <p v-if="!hasSource" class="akari-config-schema__empty">
      {{ t('schemaMissing', { schema: resolvedTitle }) }}
    </p>
    <p v-else-if="!rows.length" class="akari-config-schema__empty">
      {{ t('schemaEmpty') }}
    </p>
    <template v-else>
      <div
        v-if="resolvedTitle || resolvedSecret || resolvedLocationHint || ((resolvedType === 'cards' || resolvedType === 'luminous') && tableHints.length)"
        class="akari-config-schema__header"
      >
        <code v-if="resolvedTitle" class="akari-config-schema__title">{{ resolvedTitle }}</code>
        <span v-if="resolvedSecret" class="akari-config-schema__secret-badge">{{
          t('schemaSecretBadge')
        }}</span>
        <DocHint
          v-if="resolvedLocationHint"
          kind="detail"
          :label="t('schemaLocationLabel')"
          :text="resolvedLocationHint"
        />
        <template v-if="resolvedType === 'cards' || resolvedType === 'luminous'">
          <DocHint
            v-for="(hint, idx) in tableHints"
            :key="idx"
            :label="hint.label"
            :kind="hint.kind"
            :text="hint.text"
          />
        </template>
      </div>

      <div v-if="resolvedType === 'cards' || resolvedType === 'luminous'" class="akari-config-schema__cards">
        <article
          v-for="row in rows"
          :key="row.name"
          class="akari-config-schema__card"
          :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
          :data-akari-energy-surface="resolvedType === 'luminous' ? 'quiet' : undefined"
          :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
        >
          <div class="akari-config-schema__card-head">
            <code class="akari-config-schema__code">{{ row.name }}</code>
            <span v-if="row.type" class="akari-config-schema__card-type">{{ row.type }}</span>
            <span v-if="row.required" class="akari-config-schema__tag">{{
              t('schemaRequiredTag')
            }}</span>
            <span v-if="row.secret" class="akari-config-schema__tag akari-config-schema__tag--secret">{{
              t('schemaSecretTag')
            }}</span>
          </div>
          <p v-if="row.defaultText" class="akari-config-schema__card-default">
            <span class="akari-config-schema__card-label">{{ t('schemaDefaultColumn') }}:</span>
            <code class="akari-config-schema__code">{{ row.defaultText }}</code>
          </p>
          <p v-if="row.description || row.note" class="akari-config-schema__card-desc">
            <span>{{ row.description }}</span>
            <DocHint
              v-if="row.note"
              :label="row.note.label"
              :kind="row.note.kind"
              :text="row.note.text"
            />
          </p>
        </article>
      </div>

      <div v-else class="akari-config-schema__table-wrap">
        <div class="akari-config-schema__table-scroll">
          <table class="akari-config-schema__table">
            <thead>
              <tr>
                <th scope="col">{{ t('schemaFieldColumn') }}</th>
                <th scope="col">{{ t('schemaTypeColumn') }}</th>
                <th scope="col">{{ t('schemaDefaultColumn') }}</th>
                <th scope="col">
                  <span class="akari-config-schema__desc-header">
                    <span>{{ t('schemaDescriptionColumn') }}</span>
                    <DocHint
                      v-for="(hint, idx) in tableHints"
                      :key="idx"
                      :label="hint.label"
                      :kind="hint.kind"
                      :text="hint.text"
                    />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.name">
                <td>
                  <span class="akari-config-schema__name">
                    <code class="akari-config-schema__code">{{ row.name }}</code>
                    <span v-if="row.required" class="akari-config-schema__tag">{{
                      t('schemaRequiredTag')
                    }}</span>
                    <span v-if="row.secret" class="akari-config-schema__tag akari-config-schema__tag--secret">{{
                      t('schemaSecretTag')
                    }}</span>
                  </span>
                </td>
                <td>{{ row.type || t('placeholder') }}</td>
                <td>
                  <code v-if="row.defaultText" class="akari-config-schema__code">{{
                    row.defaultText
                  }}</code>
                  <span v-else>{{ t('placeholder') }}</span>
                </td>
                <td>
                  <span>{{ row.description }}</span>
                  <DocHint
                    v-if="row.note"
                    :label="row.note.label"
                    :kind="row.note.kind"
                    :text="row.note.text"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.akari-config-schema {
  margin-block: var(--akari-ui-schema-margin, 16px 24px);
  color: var(--md-sys-color-on-surface, #1d1b20);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema {
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-config-schema__header {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-block: 0 10px;
}

.akari-config-schema__title {
  padding: 2px 10px;
  border: none;
  border-radius: var(--md-sys-shape-corner-small, 8px);
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.5;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__title {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-config-schema__secret-badge {
  padding: 1px 8px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: var(--md-sys-color-tertiary-container, #ffd8e4);
  color: var(--md-sys-color-on-tertiary-container, #31111d);
  font-size: var(--md-sys-typescale-body-small-font-size, 0.75rem);
  font-weight: 500;
  line-height: 1.5;
}

.akari-config-schema__empty {
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__empty {
  color: var(--md-sys-color-on-surface-variant, #cac4d0);
}

.akari-config-schema__table-wrap {
  border: 0;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
  overflow: clip;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__table-wrap {
  background-color: var(--md-sys-color-surface-container, #211f26);
}

.akari-config-schema__table-scroll {
  overflow-x: auto;
  overflow-y: hidden;
  border-radius: inherit;
  scrollbar-width: thin;
}

.akari-config-schema__table {
  inline-size: 100%;
  border-collapse: separate;
  border-spacing: 0;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: var(--md-sys-typescale-body-medium-font-size, 0.875rem);
  line-height: var(--md-sys-typescale-body-medium-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-body-medium-tracking, 0.0179em);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__table {
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-config-schema__table th,
.akari-config-schema__table td {
  padding: 12px 16px;
  border: 0;
  text-align: start;
  vertical-align: top;
}

.akari-config-schema__table thead th {
  padding-block: 14px;
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-label-large-font-size, 0.875rem);
  font-weight: var(--md-sys-typescale-label-large-font-weight, 500);
  line-height: var(--md-sys-typescale-label-large-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-label-large-tracking, 0.00714em);
  white-space: nowrap;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__table thead th {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface-variant, #cac4d0);
}

.akari-config-schema__table tbody td {
  border-block-start: 1px solid
    color-mix(in oklab, var(--md-sys-color-outline-variant, #cac4d0) 42%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__table tbody td {
  border-block-start-color: color-mix(
    in oklab,
    var(--md-sys-color-outline-variant, #49454f) 42%,
    transparent
  );
}

.akari-config-schema__table tbody tr {
  transition: background-color var(--md-sys-motion-duration-short-3, 150ms) linear;
}

.akari-config-schema__table tbody tr:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #1d1b20) 8%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__table tbody tr:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #e6e0e9) 8%,
    transparent
  );
}

.akari-config-schema__table td:not(:first-child) .akari-config-schema__code {
  overflow-wrap: anywhere;
}

.akari-config-schema__name {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: baseline;
}

.akari-config-schema__code {
  padding: 1px 6px;
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.8125rem;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__code {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-config-schema__desc-header {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.akari-config-schema__tag {
  padding: 0 6px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-body-small-font-size, 0.75rem);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__tag {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface-variant, #cac4d0);
}

.akari-config-schema__tag--secret {
  background-color: var(--md-sys-color-tertiary-container, #ffd8e4);
  color: var(--md-sys-color-on-tertiary-container, #31111d);
}

.akari-config-schema__cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: 10px;
}

.akari-config-schema__card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border: 0;
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    border-radius var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-config-schema__card {
  background-color: var(--md-sys-color-surface-container, #211f26);
}

.akari-config-schema__card-head {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.akari-config-schema__card-type,
.akari-config-schema__card-label {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.75rem;
}

.akari-config-schema__card-default {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin: 0;
  font-size: 0.8125rem;
}

.akari-config-schema__card-desc {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.875rem;
  line-height: 1.5;
}

.akari-config-schema--luminous .akari-config-schema__cards {
  gap: 14px;
}

.akari-config-schema--luminous .akari-config-schema__card {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--md-sys-shape-corner-large, 16px);
  border: none;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background: transparent;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-config-schema--luminous
  .akari-config-schema__card {
  background: transparent;
}

.akari-config-schema--luminous .akari-config-schema__card > * {
  position: relative;
  z-index: 1;
}

@media (prefers-reduced-motion: reduce) {
  .akari-config-schema__card,
  .akari-config-schema__table tbody tr {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-config-schema__table-wrap,
  .akari-config-schema__card {
    border: 1px solid CanvasText;
  }

  .akari-config-schema__table thead th {
    border-block-end: 1px solid CanvasText;
  }
}
</style>
