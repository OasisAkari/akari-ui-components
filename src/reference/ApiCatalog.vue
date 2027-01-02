<script lang="ts">
import type { ReferenceApiGroup } from './context'

export type ApiCatalogType = 'detailed' | 'compact'
export type ApiCatalogSurface = 'plain' | 'luminous'

export interface ApiCatalogProps {
  groups?: ReferenceApiGroup[]
  type?: ApiCatalogType
  surface?: ApiCatalogSurface
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import {
  useReferenceData,
  type ReferenceApiEntry,
  type ReferenceApiEntryKind,
  type ReferenceApiMethod,
  type ReferenceApiParameter,
} from './context'
import { REFERENCE_LOCALES, type ReferenceMessages } from './i18n'

const props = defineProps<ApiCatalogProps>()

const variant = useUiVariant(
  'ApiCatalog',
  {
    get type() {
      return props.type
    },
    get surface() {
      return props.surface
    },
  },
  { type: 'detailed' as ApiCatalogType, surface: 'plain' as ApiCatalogSurface },
  { type: ['detailed', 'compact'] as const, surface: ['plain', 'luminous'] as const },
)

const { t } = useComponentI18n('reference', REFERENCE_LOCALES)
const refData = useReferenceData()

const resolvedType = computed<ApiCatalogType>(() => variant.value.type)
const resolvedSurface = computed<ApiCatalogSurface>(() => variant.value.surface)
const resolvedGroups = computed<ReferenceApiGroup[]>(() => props.groups ?? refData.value.apis ?? [])

const KIND_KEYS: Record<ReferenceApiEntryKind, keyof ReferenceMessages & string> = {
  class: 'apiKindClass',
  function: 'apiKindFunction',
  interface: 'apiKindInterface',
  type: 'apiKindType',
  constant: 'apiKindConstant',
  endpoint: 'apiKindEndpoint',
}

function paramsOf(entry: ReferenceApiEntry | ReferenceApiMethod): ReferenceApiParameter[] {
  return entry.parameters ?? []
}

function kindLabel(kind: ReferenceApiEntryKind): string {
  return t(KIND_KEYS[kind])
}

function memberKindLabel(kind: 'method' | 'property' | undefined): string {
  if (!kind) return ''
  return kind === 'property' ? t('apiMemberProperty') : t('apiMemberMethod')
}
</script>

<template>
  <div
    class="akari-api-catalog"
    :class="[`akari-api-catalog--${resolvedType}`, `akari-api-catalog--surface-${resolvedSurface}`]"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-surface="resolvedSurface"
  >
    <p v-if="!resolvedGroups.length" class="akari-api-catalog__empty">
      {{ t('apiEmpty') }}
    </p>

    <template v-else-if="resolvedType === 'compact'">
      <section
        v-for="group in resolvedGroups"
        :key="group.name"
        class="akari-api-catalog__group"
        :data-akari-energy="resolvedSurface === 'luminous' ? '' : undefined"
        :data-akari-energy-surface="resolvedSurface === 'luminous' ? 'quiet' : undefined"
        :data-akari-lit="resolvedSurface === 'luminous' ? 'custom' : undefined"
      >
        <h2 class="akari-api-catalog__group-title">{{ group.name }}</h2>
        <div class="akari-api-catalog__table-wrap">
          <div class="akari-api-catalog__table-scroll">
            <table class="akari-api-catalog__table">
              <thead>
                <tr>
                  <th scope="col">{{ t('apiNameColumn') }}</th>
                  <th scope="col">{{ t('apiKindColumn') }}</th>
                  <th scope="col">{{ t('apiSignatureColumn') }}</th>
                  <th scope="col">{{ t('apiDescriptionColumn') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="entry in group.entries" :key="entry.name">
                  <td>
                    <code class="akari-api-catalog__code">{{ entry.name }}</code>
                  </td>
                  <td>
                    <span class="akari-api-catalog__kind" :data-kind="entry.kind">{{
                      kindLabel(entry.kind)
                    }}</span>
                  </td>
                  <td>
                    <code v-if="entry.signature" class="akari-api-catalog__sig-inline">{{
                      entry.signature
                    }}</code>
                    <span v-else>{{ t('placeholder') }}</span>
                  </td>
                  <td>
                    <span>{{ entry.description || '' }}</span>
                    <span v-if="entry.methods?.length" class="akari-api-catalog__members-count">
                      {{ t('apiMethodsCount', { count: entry.methods.length }) }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </template>

    <template v-else>
      <section
        v-for="group in resolvedGroups"
        :key="group.name"
        class="akari-api-catalog__group"
        :data-akari-energy="resolvedSurface === 'luminous' ? '' : undefined"
      >
        <h2 class="akari-api-catalog__group-title">{{ group.name }}</h2>
        <article
          v-for="entry in group.entries"
          :key="entry.name"
          class="akari-api-catalog__entry"
          :data-akari-energy="resolvedSurface === 'luminous' ? '' : undefined"
          :data-akari-energy-surface="resolvedSurface === 'luminous' ? 'quiet' : undefined"
          :data-akari-lit="resolvedSurface === 'luminous' ? 'custom' : undefined"
        >
          <h3 class="akari-api-catalog__entry-title">
            <code class="akari-api-catalog__code">{{ entry.name }}</code>
            <span class="akari-api-catalog__kind" :data-kind="entry.kind">{{
              kindLabel(entry.kind)
            }}</span>
          </h3>
          <p v-if="entry.description" class="akari-api-catalog__description">
            {{ entry.description }}
          </p>
          <p v-if="entry.signature" class="akari-api-catalog__signature">
            <code class="akari-api-catalog__code">{{ entry.signature }}</code>
          </p>
          <dl v-if="paramsOf(entry).length" class="akari-api-catalog__params">
            <template v-for="parameter in paramsOf(entry)" :key="parameter.name">
              <dt>
                <code class="akari-api-catalog__code">{{ parameter.name }}</code>
                <span v-if="parameter.type" class="akari-api-catalog__type">{{
                  parameter.type
                }}</span>
                <span v-if="parameter.default" class="akari-api-catalog__default">{{
                  t('apiDefaultPrefix', { value: parameter.default })
                }}</span>
              </dt>
              <dd v-if="parameter.description">{{ parameter.description }}</dd>
            </template>
          </dl>
          <section v-if="entry.methods?.length" class="akari-api-catalog__methods">
            <article
              v-for="method in entry.methods"
              :key="method.name"
              class="akari-api-catalog__method"
            >
              <h4 class="akari-api-catalog__method-title">
                <code class="akari-api-catalog__code">{{ method.name }}</code>
                <span v-if="method.kind" class="akari-api-catalog__kind">{{
                  memberKindLabel(method.kind)
                }}</span>
              </h4>
              <p v-if="method.description" class="akari-api-catalog__description">
                {{ method.description }}
              </p>
              <p v-if="method.signature" class="akari-api-catalog__signature">
                <code class="akari-api-catalog__code">{{ method.signature }}</code>
              </p>
              <dl v-if="paramsOf(method).length" class="akari-api-catalog__params">
                <template v-for="parameter in paramsOf(method)" :key="parameter.name">
                  <dt>
                    <code class="akari-api-catalog__code">{{ parameter.name }}</code>
                    <span v-if="parameter.type" class="akari-api-catalog__type">{{
                      parameter.type
                    }}</span>
                    <span v-if="parameter.default" class="akari-api-catalog__default">{{
                      t('apiDefaultPrefix', { value: parameter.default })
                    }}</span>
                  </dt>
                  <dd v-if="parameter.description">{{ parameter.description }}</dd>
                </template>
              </dl>
            </article>
          </section>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
.akari-api-catalog {
  display: grid;
  gap: 28px;
  margin-block: var(--akari-ui-api-margin, 24px 0);
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-api-catalog__group-title {
  margin-block: 0 14px;
  font-size: 1.25rem;
  font-weight: 600;
}

.akari-api-catalog__entry,
.akari-api-catalog__method {
  padding-block: 14px;
  border-block-start: 1px solid
    color-mix(in oklab, var(--md-sys-color-outline-variant, #cac4d0) 42%, transparent);
  transition:
    padding var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    border-radius var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__entry,
:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__method {
  border-block-start-color: color-mix(
    in oklab,
    var(--md-sys-color-outline-variant, #49454f) 42%,
    transparent
  );
}

.akari-api-catalog__entry-title,
.akari-api-catalog__method-title {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-block: 0 6px;
}

.akari-api-catalog__code,
.akari-api-catalog__sig-inline {
  padding: 1px 6px;
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.85em;
}

.akari-api-catalog__sig-inline {
  overflow-wrap: anywhere;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__code,
:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__sig-inline {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-api-catalog__kind {
  padding: 1px 8px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.75rem;
  font-weight: 500;
  white-space: nowrap;
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1.00)),
    color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__kind {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface-variant, #cac4d0);
}

.akari-api-catalog__type,
.akari-api-catalog__default,
.akari-api-catalog__members-count {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.78rem;
  font-weight: 400;
}

.akari-api-catalog__members-count {
  margin-inline-start: 8px;
}

.akari-api-catalog__description {
  margin-block: 4px 8px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  line-height: 1.6;
}

.akari-api-catalog__signature {
  margin-block: 6px 10px;
  overflow-x: auto;
}

.akari-api-catalog__params {
  display: grid;
  grid-template-columns: minmax(8rem, max-content) 1fr;
  gap: 4px 14px;
  margin-block: 8px 0;
}

.akari-api-catalog__params dt {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: baseline;
}

.akari-api-catalog__params dd {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.akari-api-catalog__methods {
  display: grid;
  gap: 8px;
  margin-block-start: 12px;
  padding-inline-start: 14px;
  border-inline-start: 1px solid
    color-mix(in oklab, var(--md-sys-color-outline-variant, #cac4d0) 42%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__methods {
  border-inline-start-color: color-mix(
    in oklab,
    var(--md-sys-color-outline-variant, #49454f) 42%,
    transparent
  );
}

.akari-api-catalog__table-wrap {
  border: 0;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
  overflow: clip;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__table-wrap {
  background-color: var(--md-sys-color-surface-container, #211f26);
}

.akari-api-catalog__table-scroll {
  overflow-x: auto;
  overflow-y: hidden;
  border-radius: inherit;
  scrollbar-width: thin;
}

.akari-api-catalog__table {
  inline-size: 100%;
  border-collapse: separate;
  border-spacing: 0;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: var(--md-sys-typescale-body-medium-font-size, 0.875rem);
  line-height: var(--md-sys-typescale-body-medium-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-body-medium-tracking, 0.0179em);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__table {
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-api-catalog__table th,
.akari-api-catalog__table td {
  padding: 12px 16px;
  border: 0;
  text-align: start;
  vertical-align: top;
}

.akari-api-catalog__table thead th {
  padding-block: 14px;
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-label-large-font-size, 0.875rem);
  font-weight: var(--md-sys-typescale-label-large-font-weight, 500);
  line-height: var(--md-sys-typescale-label-large-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-label-large-tracking, 0.00714em);
  white-space: nowrap;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__table thead th {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface-variant, #cac4d0);
}

.akari-api-catalog__table tbody td {
  border-block-start: 1px solid
    color-mix(in oklab, var(--md-sys-color-outline-variant, #cac4d0) 42%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__table tbody td {
  border-block-start-color: color-mix(
    in oklab,
    var(--md-sys-color-outline-variant, #49454f) 42%,
    transparent
  );
}

.akari-api-catalog__table tbody tr {
  transition: background-color var(--md-sys-motion-duration-short-3, 150ms) linear;
}

.akari-api-catalog__table tbody tr:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #1d1b20) 8%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-api-catalog__table tbody tr:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #e6e0e9) 8%,
    transparent
  );
}

.akari-api-catalog__empty {
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.akari-api-catalog--surface-luminous .akari-api-catalog__group {
  display: grid;
  gap: 14px;
}

.akari-api-catalog--surface-luminous .akari-api-catalog__group-title {
  margin-block: 0;
}

.akari-api-catalog--surface-luminous.akari-api-catalog--compact .akari-api-catalog__group,
.akari-api-catalog--surface-luminous .akari-api-catalog__entry {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--md-sys-shape-corner-large, 20px);
  padding: 16px 20px;
  border-block-start: none;
  border-radius: var(--md-sys-shape-corner-large, 20px);
  background: transparent;
}

.akari-api-catalog--surface-luminous.akari-api-catalog--compact .akari-api-catalog__group > *,
.akari-api-catalog--surface-luminous .akari-api-catalog__entry > * {
  position: relative;
  z-index: 1;
}

.akari-api-catalog--surface-luminous.akari-api-catalog--compact .akari-api-catalog__table-wrap {
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  background-color: transparent;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-api-catalog--surface-luminous.akari-api-catalog--compact
  .akari-api-catalog__table-wrap {
  background-color: transparent;
}

.akari-api-catalog--surface-luminous.akari-api-catalog--compact .akari-api-catalog__table thead th {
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
  .akari-api-catalog--surface-luminous.akari-api-catalog--compact
  .akari-api-catalog__table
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

.akari-api-catalog--surface-luminous.akari-api-catalog--compact
  .akari-api-catalog__table
  tbody
  tr:first-child
  td {
  border-block-start: 0;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-api-catalog--surface-luminous.akari-api-catalog--compact
  .akari-api-catalog__table
  tbody
  td {
  border-block-start-color: color-mix(
    in oklab,
    var(--md-sys-color-outline-variant, #49454f) 32%,
    transparent
  );
}

.akari-api-catalog--surface-luminous.akari-api-catalog--compact
  .akari-api-catalog__table
  tbody
  tr:hover {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 7%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-api-catalog--surface-luminous.akari-api-catalog--compact
  .akari-api-catalog__table
  tbody
  tr:hover {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #d0bcff)) 11%,
    transparent
  );
}

.akari-api-catalog--surface-luminous .akari-api-catalog__kind {
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 14%, transparent),
    color-mix(in oklab, var(--akari-energy-shift) 16%, transparent)
  );
  color: var(--akari-energy-base);
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 55%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-api-catalog--surface-luminous
  .akari-api-catalog__kind {
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 18%, transparent),
    color-mix(in oklab, var(--akari-energy-shift) 20%, transparent)
  );
  color: var(--akari-energy-base);
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .akari-api-catalog__entry,
  .akari-api-catalog__method,
  .akari-api-catalog__kind,
  .akari-api-catalog__table tbody tr {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-api-catalog__table-wrap {
    border: 1px solid CanvasText;
  }

  .akari-api-catalog__table thead th {
    border-block-end: 1px solid CanvasText;
  }
}

@media (max-width: 640px) {
  .akari-api-catalog__params {
    grid-template-columns: 1fr;
    gap: 2px;
  }

  .akari-api-catalog__params dd {
    margin-block-end: 6px;
  }
}
</style>
