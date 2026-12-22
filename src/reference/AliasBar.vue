<script lang="ts">
export type AliasBarType = 'inline' | 'pills'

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
  { type: ['inline', 'pills'] as const },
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
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background-color: var(--md-sys-color-surface-container-highest, #e6e0e9);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.8125rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.akari-alias-bar--pills .akari-alias-bar__code {
  padding: 2px 10px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
}
</style>
