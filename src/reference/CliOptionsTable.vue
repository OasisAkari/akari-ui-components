<script lang="ts">
import type { ReferenceCliCommand } from './context'

export type CliOptionsTableType = 'table' | 'list' | 'luminous'

export interface CliOptionsTableProps {
  command?: string
  data?: ReferenceCliCommand
  type?: CliOptionsTableType
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import {
  useReferenceData,
  type ReferenceCliArgument,
  type ReferenceCliOption,
} from './context'
import { REFERENCE_LOCALES } from './i18n'

const props = defineProps<CliOptionsTableProps>()

const variant = useUiVariant(
  'CliOptionsTable',
  props,
  { type: 'table' as CliOptionsTableType },
  { type: ['table', 'list', 'luminous'] as const },
)

const { t } = useComponentI18n('reference', REFERENCE_LOCALES)
const refData = useReferenceData()

const resolvedType = computed<CliOptionsTableType>(() => variant.value.type)

const found = computed<ReferenceCliCommand | undefined>(() => {
  if (props.data) {
    return props.data
  }
  const commands = refData.value.cli
  if (!commands || !props.command) {
    return undefined
  }
  return Object.prototype.hasOwnProperty.call(commands, props.command)
    ? commands[props.command]
    : undefined
})

const args = computed<ReferenceCliArgument[]>(() => {
  const list = found.value?.arguments
  return Array.isArray(list) ? list : []
})

const options = computed<ReferenceCliOption[]>(() => {
  const list = found.value?.options
  return Array.isArray(list) ? list : []
})

const hasDefaults = computed(() =>
  options.value.some((option) => option.default !== undefined && option.default !== null && option.default !== ''),
)

function optionNames(option: ReferenceCliOption): string {
  const names = Array.isArray(option.names) ? option.names : []
  return names.filter(Boolean).join(', ')
}

function optionValue(option: ReferenceCliOption): string {
  const metavar = option.metavar?.trim()
  return metavar || t('placeholder')
}

function optionDefault(option: ReferenceCliOption): string {
  if (option.default === undefined || option.default === null || option.default === '') {
    return t('placeholder')
  }
  return option.default
}
</script>

<template>
  <div
    class="akari-cli-options"
    :class="`akari-cli-options--${resolvedType}`"
    data-akari-block="flow"
    :data-type="resolvedType"
  >
    <p v-if="!found" class="akari-cli-options__empty">
      {{ t('cliMissingCommand', { command: props.command ?? '' }) }}
    </p>
    <template v-else>
      <p v-if="found.summary" class="akari-cli-options__summary">{{ found.summary }}</p>
      <pre v-if="found.usage" class="akari-cli-options__usage"><code>{{ found.usage }}</code></pre>
      <div v-if="args.length" class="akari-cli-options__arguments">
        <span class="akari-cli-options__label">{{ t('cliArgumentsLabel') }}</span>
        <span v-for="argument in args" :key="argument.name" class="akari-cli-options__arg">
          <code class="akari-cli-options__code">{{ argument.name }}</code>
          <span class="akari-cli-options__arg-state">{{
            argument.required ? t('paramRequired') : t('paramOptional')
          }}</span>
          <span v-if="argument.description" class="akari-cli-options__arg-desc">{{
            argument.description
          }}</span>
        </span>
      </div>

      <dl v-if="options.length && (resolvedType === 'list' || resolvedType === 'luminous')" class="akari-cli-options__list">
        <div
          v-for="(option, index) in options"
          :key="optionNames(option) || index"
          class="akari-cli-options__list-item"
          :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
          :data-akari-energy-surface="resolvedType === 'luminous' ? 'quiet' : undefined"
          :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
        >
          <dt class="akari-cli-options__list-term">
            <code class="akari-cli-options__code">{{ optionNames(option) }}</code>
            <span v-if="option.isFlag" class="akari-cli-options__flag">{{
              t('cliFlagLabel')
            }}</span>
            <code v-else-if="option.metavar?.trim()" class="akari-cli-options__metavar">{{
              option.metavar.trim()
            }}</code>
            <span v-if="option.required" class="akari-cli-options__tag">{{
              t('cliRequiredTag')
            }}</span>
            <span v-if="option.default" class="akari-cli-options__default">
              {{ t('apiDefaultPrefix', { value: option.default }) }}
            </span>
          </dt>
          <dd v-if="option.description" class="akari-cli-options__list-desc">
            {{ option.description }}
          </dd>
        </div>
      </dl>

      <div v-else-if="options.length" class="akari-cli-options__table-wrap">
        <div class="akari-cli-options__table-scroll">
          <table class="akari-cli-options__table">
            <thead>
              <tr>
                <th scope="col">{{ t('cliOptionColumn') }}</th>
                <th scope="col">{{ t('cliValueColumn') }}</th>
                <th v-if="hasDefaults" scope="col">{{ t('cliDefaultColumn') }}</th>
                <th scope="col">{{ t('cliDescriptionColumn') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(option, index) in options" :key="optionNames(option) || index">
                <td>
                  <span class="akari-cli-options__name">
                    <code class="akari-cli-options__code">{{ optionNames(option) }}</code>
                    <span v-if="option.required" class="akari-cli-options__tag">{{
                      t('cliRequiredTag')
                    }}</span>
                  </span>
                </td>
                <td>
                  <span v-if="option.isFlag" class="akari-cli-options__flag">{{
                    t('cliFlagLabel')
                  }}</span>
                  <code v-else class="akari-cli-options__code">{{ optionValue(option) }}</code>
                </td>
                <td v-if="hasDefaults">
                  <code v-if="option.default" class="akari-cli-options__code">{{
                    optionDefault(option)
                  }}</code>
                  <span v-else>{{ t('placeholder') }}</span>
                </td>
                <td>{{ option.description || '' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.akari-cli-options {
  margin-block: var(--akari-ui-cli-margin, 14px 22px);
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-cli-options__empty,
.akari-cli-options__summary,
.akari-cli-options__label,
.akari-cli-options__arg-state,
.akari-cli-options__arg-desc,
.akari-cli-options__flag,
.akari-cli-options__default {
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.akari-cli-options__summary {
  margin: 0 0 8px;
  font-size: 0.875rem;
  line-height: 1.6;
}

.akari-cli-options__usage {
  margin-block: 12px;
  padding: 12px 16px;
  overflow-x: auto;
  white-space: pre;
  border: 0;
  border-radius: var(--md-sys-shape-corner-small, 8px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
  color: var(--md-sys-color-on-surface, #1d1b20);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options__usage {
  background-color: var(--md-sys-color-surface-container, #211f26);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-cli-options__usage code {
  padding: 0;
  background: none;
  color: inherit;
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: var(--md-sys-typescale-body-medium-font-size, 0.875rem);
}

.akari-cli-options__arguments {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  align-items: center;
  margin-block: 8px 12px;
  font-size: 0.875rem;
}

.akari-cli-options__arg {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.akari-cli-options__arg-state,
.akari-cli-options__tag,
.akari-cli-options__default {
  font-size: 0.75rem;
}

.akari-cli-options__tag {
  padding: 0 6px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
}

.akari-cli-options__code,
.akari-cli-options__metavar {
  padding: 1px 6px;
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.8125rem;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options__code {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-cli-options__metavar {
  background-color: transparent;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  padding-inline: 2px;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options__metavar {
  background-color: transparent;
  color: var(--md-sys-color-on-surface-variant, #cac4d0);
}

.akari-cli-options__name {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.akari-cli-options__table-wrap {
  border: 0;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
  overflow: clip;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options__table-wrap {
  background-color: var(--md-sys-color-surface-container, #211f26);
}

.akari-cli-options__table-scroll {
  overflow-x: auto;
  overflow-y: hidden;
  border-radius: inherit;
  scrollbar-width: thin;
}

.akari-cli-options__table {
  inline-size: 100%;
  border-collapse: separate;
  border-spacing: 0;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: var(--md-sys-typescale-body-medium-font-size, 0.875rem);
  line-height: var(--md-sys-typescale-body-medium-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-body-medium-tracking, 0.0179em);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options__table {
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-cli-options__table th,
.akari-cli-options__table td {
  padding: 12px 16px;
  border: 0;
  text-align: start;
  vertical-align: top;
}

.akari-cli-options__table thead th {
  padding-block: 14px;
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-label-large-font-size, 0.875rem);
  font-weight: var(--md-sys-typescale-label-large-font-weight, 500);
  line-height: var(--md-sys-typescale-label-large-line-height, 1.25rem);
  letter-spacing: var(--md-sys-typescale-label-large-tracking, 0.00714em);
  white-space: nowrap;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options__table thead th {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface-variant, #cac4d0);
}

.akari-cli-options__table tbody td {
  border-block-start: 1px solid
    color-mix(in oklab, var(--md-sys-color-outline-variant, #cac4d0) 42%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options__table tbody td {
  border-block-start-color: color-mix(
    in oklab,
    var(--md-sys-color-outline-variant, #49454f) 42%,
    transparent
  );
}

.akari-cli-options__table tbody tr {
  transition: background-color var(--md-sys-motion-duration-short-3, 150ms) linear;
}

.akari-cli-options__table tbody tr:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #1d1b20) 8%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options__table tbody tr:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface, #e6e0e9) 8%,
    transparent
  );
}

.akari-cli-options__list {
  display: grid;
  gap: 10px;
  margin: 0;
}

.akari-cli-options__list-item {
  padding: 10px 14px;
  border: 0;
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
  transition: background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options__list-item {
  background-color: var(--md-sys-color-surface-container, #211f26);
}

.akari-cli-options__list-term {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 0;
}

.akari-cli-options__list-desc {
  margin: 6px 0 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.875rem;
  line-height: 1.55;
}

.akari-cli-options--luminous .akari-cli-options__usage {
  border-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 58%, transparent),
    inset 0 -1px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-cli-options--luminous .akari-cli-options__usage {
  border-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, transparent),
    inset 0 -1px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 32%, transparent);
}

.akari-cli-options--luminous .akari-cli-options__list-item {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--md-sys-shape-corner-medium, 12px);
  border: none;
  background: transparent;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-cli-options--luminous
  .akari-cli-options__list-item {
  background: transparent;
}

.akari-cli-options--luminous .akari-cli-options__list-item > * {
  position: relative;
  z-index: 1;
}

@media (prefers-reduced-motion: reduce) {
  .akari-cli-options__usage,
  .akari-cli-options__list-item,
  .akari-cli-options__table tbody tr {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-cli-options__table-wrap,
  .akari-cli-options__usage,
  .akari-cli-options__list-item {
    border: 1px solid CanvasText;
  }

  .akari-cli-options__table thead th {
    border-block-end: 1px solid CanvasText;
  }
}
</style>
