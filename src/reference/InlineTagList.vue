<script lang="ts">
export type InlineTagListType = 'conjunction' | 'chips' | 'luminous'

export interface InlineTagListProps {
  items: string[]
  type?: InlineTagListType
  emptyText?: string
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import { REFERENCE_LOCALES } from './i18n'

const props = defineProps<InlineTagListProps>()

const variant = useUiVariant(
  'InlineTagList',
  props,
  { type: 'conjunction' as InlineTagListType },
  { type: ['conjunction', 'chips', 'luminous'] as const },
)

const { locale, t } = useComponentI18n('reference', REFERENCE_LOCALES)

const resolvedType = computed<InlineTagListType>(() => variant.value.type)

const normalizedItems = computed<string[]>(() =>
  props.items.map((item) => item.trim()).filter(Boolean),
)

const formattedParts = computed(() => {
  if (!normalizedItems.value.length) return []
  try {
    const formatter = new Intl.ListFormat(locale.value, {
      style: 'long',
      type: 'conjunction',
    })
    return formatter.formatToParts(normalizedItems.value)
  } catch {
    return normalizedItems.value.flatMap((value, index) => {
      const parts: Array<{ type: 'element' | 'literal'; value: string }> = [
        { type: 'element', value },
      ]
      if (index < normalizedItems.value.length - 1) {
        parts.push({ type: 'literal', value: ', ' })
      }
      return parts
    })
  }
})

const fallbackText = computed(() => props.emptyText ?? t('emptyList'))
</script>

<template>
  <span
    class="akari-inline-tag-list"
    :class="`akari-inline-tag-list--${resolvedType}`"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
  >
    <span v-if="!normalizedItems.length" class="akari-inline-tag-list__empty">{{
      fallbackText
    }}</span>
    <template v-else-if="resolvedType === 'chips' || resolvedType === 'luminous'">
      <span v-for="item in normalizedItems" :key="item" class="akari-inline-tag-list__chip">
        <code class="akari-inline-tag-list__code">{{ item }}</code>
      </span>
    </template>
    <template v-else>
      <template v-for="(part, index) in formattedParts" :key="index">
        <code v-if="part.type === 'element'" class="akari-inline-tag-list__code">{{
          part.value
        }}</code>
        <span v-else class="akari-inline-tag-list__literal">{{ part.value }}</span>
      </template>
    </template>
  </span>
</template>

<style scoped>
.akari-inline-tag-list {
  display: inline;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: var(--akari-ui-tag-list-font-size, inherit);
}

.akari-inline-tag-list--chips {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.akari-inline-tag-list--luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.akari-inline-tag-list--luminous .akari-inline-tag-list__chip {
  border-color: transparent;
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

.akari-inline-tag-list__chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background-color: var(--md-sys-color-surface-container, #f3edf7);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 0.8125rem;
  line-height: 1.4;
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    border-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1.00)),
    color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-inline-tag-list--chips .akari-inline-tag-list__chip {
  border-color: var(--md-sys-color-outline-variant, #49454f);
  background-color: var(--md-sys-color-surface-container, #211f26);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-inline-tag-list--luminous .akari-inline-tag-list__chip {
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

.akari-inline-tag-list__code {
  padding: 1px 6px;
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 6px);
  background-color: var(--md-sys-color-surface-container-high, #ece6f0);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.85em;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-inline-tag-list__code {
  background-color: var(--md-sys-color-surface-container-high, #2b2930);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-inline-tag-list__chip .akari-inline-tag-list__code {
  padding: 0;
  background-color: transparent;
  color: inherit;
  font-size: inherit;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-inline-tag-list__chip .akari-inline-tag-list__code {
  background-color: transparent;
  color: inherit;
}

.akari-inline-tag-list__empty {
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

@media (prefers-reduced-motion: reduce) {
  .akari-inline-tag-list__chip {
    transition: none;
  }
}
</style>
