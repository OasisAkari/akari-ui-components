<script lang="ts">
export type AliasBarType = 'inline' | 'pills' | 'luminous'

export interface AliasBarProps {
  names?: string | string[]
  label?: string
  type?: AliasBarType
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/sell'

import { computed } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import { aliasNames } from './commandParser'
import { REFERENCE_LOCALES } from './i18n'

const props = defineProps<AliasBarProps>()

const variant = useUiVariant(
  'AliasBar',
  props,
  { type: 'inline' as AliasBarType },
  { type: ['inline', 'pills', 'luminous'] as const },
)

const { t } = useComponentI18n('reference', REFERENCE_LOCALES)

const resolvedType = computed<AliasBarType>(() => variant.value.type)
const items = computed(() => aliasNames(props.names))
const resolvedLabel = computed(() => props.label ?? t('aliasLabel'))
</script>

<template>
  <p
    v-if="items.length"
    class="akari-alias-bar"
    :class="`akari-alias-bar--${resolvedType}`"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
  >
    <span class="akari-alias-bar__label">
      <m3e-icon class="akari-alias-bar__icon" name="sell" aria-hidden="true"></m3e-icon>
      <span>{{ resolvedLabel }}</span>
    </span>
    <code v-for="name in items" :key="name" class="akari-alias-bar__code">{{ name }}</code>
  </p>
</template>

<style scoped>
.akari-alias-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  max-inline-size: 100%;
  margin: var(--akari-ui-alias-margin, 4px 0 16px);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--akari-ui-alias-font-size, 0.875rem);
  line-height: 1.5;
}

.akari-alias-bar__label {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  margin-inline-end: 2px;
}

.akari-alias-bar__icon {
  --m3e-icon-size: 15px;
  opacity: 0.85;
}

.akari-alias-bar__code {
  max-inline-size: 100%;
  padding: 1px 6px;
  border: 1px solid transparent;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background-color: var(--md-sys-color-surface-container-highest, #e6e0e9);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.8125rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    border-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1.00)),
    border-radius var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    padding var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-alias-bar__code {
  background-color: var(--md-sys-color-surface-container-highest, #36343b);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-alias-bar--pills .akari-alias-bar__code {
  padding: 2px 10px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-alias-bar--pills .akari-alias-bar__code {
  border-color: var(--md-sys-color-outline-variant, #49454f);
  background-color: var(--md-sys-color-surface-container, #211f26);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-alias-bar--luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
}

.akari-alias-bar--luminous .akari-alias-bar__code {
  padding: 2px 10px;
  border: 1px solid transparent;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 7%, var(--md-sys-color-surface-container-low, #f7f2fa)),
    color-mix(in oklab, var(--akari-energy-shift) 8%, var(--md-sys-color-surface-container, #f3edf7))
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 58%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 7%, transparent),
    0 2px 6px -4px color-mix(in oklab, var(--akari-energy-shift) 13%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-alias-bar--luminous .akari-alias-bar__code {
  border-color: transparent;
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 12%, var(--md-sys-color-surface-container-low, #1d1b20)),
    color-mix(in oklab, var(--akari-energy-shift) 14%, var(--md-sys-color-surface-container, #211f26))
  );
  color: var(--md-sys-color-on-surface, #e6e0e9);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000000) 42%, transparent),
    0 2px 8px -4px color-mix(in oklab, var(--md-sys-color-shadow, #000000) 48%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .akari-alias-bar__code {
    transition: none;
  }
}
</style>
