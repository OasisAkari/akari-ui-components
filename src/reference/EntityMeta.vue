<script lang="ts">
import type { EntityMetaItem, ResolvedEntityBadge } from './context'

export type EntityMetaType = 'card' | 'inline' | 'luminous'

export interface EntityMetaProps {
  items: EntityMetaItem[]
  type?: EntityMetaType
}

export interface ResolvedEntityMetaItem {
  name: string
  aliases: string[]
  badges: ResolvedEntityBadge[]
  note?: string
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'

import { computed } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import AliasBar from './AliasBar.vue'
import { resolveEntityBadge, useReferenceData } from './context'
import { REFERENCE_LOCALES } from './i18n'

const props = defineProps<EntityMetaProps>()

const variant = useUiVariant(
  'EntityMeta',
  props,
  { type: 'card' as EntityMetaType },
  { type: ['card', 'inline', 'luminous'] as const },
)

const { t } = useComponentI18n('reference', REFERENCE_LOCALES)
const refData = useReferenceData()

const resolvedType = computed<EntityMetaType>(() => variant.value.type)

const resolvedItems = computed<ResolvedEntityMetaItem[]>(() =>
  props.items.map((item) => ({
    name: item.name,
    aliases: item.aliases ?? [],
    badges: (item.badges ?? [])
      .map((badge) => resolveEntityBadge(badge, refData.value.taxonomies))
      .filter((badge) => Boolean(badge.label)),
    note: item.note,
  })),
)
</script>

<template>
  <section
    v-if="resolvedItems.length"
    class="akari-entity-meta"
    :class="`akari-entity-meta--${resolvedType}`"
    :aria-label="t('entityMetaAriaLabel')"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-energy-surface="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
  >
    <div v-for="item in resolvedItems" :key="item.name" class="akari-entity-meta__item">
      <div class="akari-entity-meta__name">
        <code class="akari-entity-meta__code">{{ item.name }}</code>
      </div>
      <div v-if="item.badges.length || item.note" class="akari-entity-meta__badges">
        <span
          v-for="(badge, idx) in item.badges"
          :key="`${badge.label}-${idx}`"
          class="akari-meta-badge"
          :class="[
            `akari-meta-badge--tone-${badge.tone}`,
            badge.classKey ? `akari-meta-badge--${badge.classKey}` : '',
          ]"
        >
          <slot name="badge-icon" :badge="badge" :item="item">
            <component
              v-if="badge.icon && typeof badge.icon !== 'string'"
              :is="badge.icon"
              class="akari-meta-badge__icon"
              aria-hidden="true"
            />
            <m3e-icon
              v-else-if="typeof badge.icon === 'string' && badge.icon"
              class="akari-meta-badge__icon"
              :name.attr="badge.icon"
              aria-hidden="true"
            ></m3e-icon>
          </slot>
          <span>{{ badge.label }}</span>
        </span>
        <span v-if="item.note" class="akari-entity-meta__note">{{ item.note }}</span>
      </div>
      <AliasBar
        v-if="item.aliases.length"
        :names="item.aliases"
        class="akari-entity-meta__alias"
      />
    </div>
  </section>
</template>

<style scoped>
.akari-entity-meta {
  margin: var(--akari-ui-entity-meta-margin, 16px 0);
}

.akari-entity-meta--card {
  padding: 10px 16px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--akari-ui-entity-meta-radius, var(--md-sys-shape-corner-extra-large, 28px));
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
}

.akari-entity-meta--inline {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0;
  border: none;
  background: transparent;
}

.akari-entity-meta--luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--akari-ui-entity-meta-radius, var(--md-sys-shape-corner-extra-large, 28px));
  padding: 12px 18px;
  border-radius: var(--akari-ui-entity-meta-radius, var(--md-sys-shape-corner-extra-large, 28px));
}

.akari-entity-meta--luminous > * {
  position: relative;
  z-index: 1;
}

.akari-entity-meta--luminous .akari-entity-meta__item + .akari-entity-meta__item {
  border-top: 1px dashed color-mix(in oklab, var(--md-sys-color-outline-variant, #cac4d0) 55%, transparent);
}

.akari-entity-meta--luminous .akari-meta-badge {
  border-color: transparent;
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 55%, transparent);
}

.akari-entity-meta__item {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  padding: 6px 0;
}

.akari-entity-meta--card .akari-entity-meta__item + .akari-entity-meta__item {
  border-top: 1px dashed var(--md-sys-color-outline-variant, #cac4d0);
}

.akari-entity-meta__name {
  min-inline-size: 8em;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 0.875rem;
}

.akari-entity-meta__code {
  padding: 2px 6px;
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.85em;
}

.akari-entity-meta__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.akari-entity-meta__item > .akari-entity-meta__alias {
  flex-basis: 100%;
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.5;
}

.akari-entity-meta__note {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.75rem;
}

.akari-meta-badge {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  padding: 1px 8px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: var(--md-sys-color-surface-container, #f3edf7);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.75rem;
  line-height: 1.65;
  white-space: nowrap;
}

.akari-meta-badge__icon {
  --m3e-icon-size: 14px;
  opacity: 0.9;
}

.akari-meta-badge--tone-primary {
  border-color: color-mix(in srgb, var(--md-sys-color-primary, #6750a4) 35%, transparent);
  background: var(--md-sys-color-primary-container, #eaddff);
  color: var(--md-sys-color-on-primary-container, #21005d);
}

.akari-meta-badge--tone-secondary {
  border-color: color-mix(in srgb, var(--md-sys-color-secondary, #625b71) 35%, transparent);
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
}

.akari-meta-badge--tone-tertiary {
  border-color: color-mix(in srgb, var(--md-sys-color-tertiary, #7d5260) 35%, transparent);
  background: var(--md-sys-color-tertiary-container, #ffd8e4);
  color: var(--md-sys-color-on-tertiary-container, #31111d);
}

.akari-meta-badge--tone-error {
  border-color: color-mix(in srgb, var(--md-sys-color-error, #b3261e) 35%, transparent);
  background: var(--md-sys-color-error-container, #f9dedc);
  color: var(--md-sys-color-on-error-container, #410e0b);
}
</style>
