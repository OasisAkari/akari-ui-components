<script lang="ts">
export type DependencyListType = 'auto' | 'collapsible' | 'pills' | 'luminous'

export interface DependencyListProps {
  package?: string
  items?: string[]
  collapseThreshold?: number
  title?: string
  type?: DependencyListType
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/package_2'
import '@m3e/icons/outlined/keyboard_arrow_down'

import { computed, ref, useId } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import { useReferenceData } from './context'
import { REFERENCE_LOCALES } from './i18n'

interface DependencyEntry {
  raw: string
  name: string
  spec: string
}

const DEP_PATTERN = /^([@A-Za-z0-9._/-]+(?:\[[^\]]+\])?)\s*(.*)$/

const props = withDefaults(defineProps<DependencyListProps>(), {
  collapseThreshold: 8,
})

const variant = useUiVariant(
  'DependencyList',
  props,
  { type: 'auto' as DependencyListType },
  { type: ['auto', 'collapsible', 'pills', 'luminous'] as const },
)

const { t } = useComponentI18n('reference', REFERENCE_LOCALES)
const refData = useReferenceData()

const uid = useId()
const panelId = `akari-deps-panel-${uid}`
const isOpen = ref(false)

const resolvedType = computed<DependencyListType>(() => variant.value.type)

const rawItems = computed<string[]>(() => {
  if (props.items !== undefined) {
    return props.items
  }
  const deps = refData.value.dependencies
  if (!deps || !props.package) {
    return []
  }
  return Object.prototype.hasOwnProperty.call(deps, props.package)
    ? (deps[props.package] ?? [])
    : []
})

const parsedItems = computed<DependencyEntry[]>(() =>
  rawItems.value
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((trimmed) => {
      const match = DEP_PATTERN.exec(trimmed)
      if (!match) {
        return { raw: trimmed, name: trimmed, spec: '' }
      }
      return {
        raw: trimmed,
        name: match[1] ?? trimmed,
        spec: (match[2] ?? '').trim(),
      }
    }),
)

const shouldFold = computed(() => {
  if (!parsedItems.value.length) return false
  if (resolvedType.value === 'collapsible') return true
  if (resolvedType.value === 'pills') return false
  return parsedItems.value.length > props.collapseThreshold
})

const titleLabel = computed(() => props.title ?? t('dependenciesTitle'))
const toggleLabel = computed(() => (isOpen.value ? t('collapseLabel') : t('expandLabel')))

function toggleOpen(): void {
  isOpen.value = !isOpen.value
}
</script>

<template>
  <div
    class="akari-dependency-list"
    :class="[
      `akari-dependency-list--${shouldFold ? 'collapsible' : 'pills'}`,
      { 'akari-dependency-list--luminous': resolvedType === 'luminous' },
    ]"
    :aria-label="titleLabel"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
  >
    <div
      v-if="shouldFold"
      class="akari-dependency-list__card"
      :class="{ 'is-open': isOpen }"
      :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
      :data-akari-energy-surface="resolvedType === 'luminous' ? 'quiet' : undefined"
      :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
    >
      <div class="akari-dependency-list__surface">
        <button
          type="button"
          class="akari-dependency-list__trigger"
          :aria-expanded="isOpen"
          :aria-controls="panelId"
          @click="toggleOpen"
        >
          <span class="akari-dependency-list__icon-badge" aria-hidden="true">
            <m3e-icon class="akari-dependency-list__icon" name="package_2"></m3e-icon>
          </span>
          <span class="akari-dependency-list__title">{{ titleLabel }}</span>
          <span class="akari-dependency-list__count">{{ parsedItems.length }}</span>
          <span class="akari-dependency-list__spacer" aria-hidden="true"></span>
          <span class="akari-dependency-list__action">{{ toggleLabel }}</span>
          <span class="akari-dependency-list__chevron-wrap" aria-hidden="true">
            <m3e-icon
              class="akari-dependency-list__chevron"
              name="keyboard_arrow_down"
            ></m3e-icon>
          </span>
        </button>
        <div
          :id="panelId"
          class="akari-dependency-list__collapse"
          :aria-hidden="!isOpen"
          :inert="!isOpen ? true : undefined"
        >
          <div class="akari-dependency-list__collapse-inner">
            <div class="akari-dependency-list__divider" aria-hidden="true"></div>
            <ul class="akari-dependency-list__grid">
              <li v-for="item in parsedItems" :key="item.raw" class="akari-dependency-list__tile">
                <code class="akari-dependency-list__name">{{ item.name }}</code>
                <span v-if="item.spec" class="akari-dependency-list__spec">{{ item.spec }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <ul v-else-if="parsedItems.length" class="akari-dependency-list__inline-list">
      <li v-for="item in parsedItems" :key="item.raw" class="akari-dependency-list__pill">
        <code class="akari-dependency-list__name">{{ item.name }}</code>
        <span v-if="item.spec" class="akari-dependency-list__pill-spec">{{ item.spec }}</span>
      </li>
    </ul>

    <ul v-else-if="props.package" class="akari-dependency-list__inline-list" data-empty="true">
      <li class="akari-dependency-list__pill akari-dependency-list__pill--bare">
        <code class="akari-dependency-list__name">{{ props.package }}</code>
      </li>
    </ul>

    <p v-else class="akari-dependency-list__empty">
      {{ t('emptyDependencies') }}
    </p>
  </div>
</template>

<style scoped>
.akari-dependency-list {
  margin-block: var(--akari-ui-deps-margin, 14px 22px);
}

.akari-dependency-list__empty {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.875rem;
}

.akari-dependency-list__card {
  --_card-radius: var(--akari-ui-deps-radius, var(--md-sys-shape-corner-extra-large, 24px));
  position: relative;
  border: none;
  border-radius: var(--_card-radius);
  overflow: visible;
}

.akari-dependency-list__surface {
  border-radius: inherit;
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
  overflow: hidden;
}

.akari-dependency-list:not(.akari-dependency-list--luminous) .akari-dependency-list__card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  box-shadow:
    0 2px 10px -2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent),
    0 1px 3px color-mix(in oklab, var(--md-sys-color-shadow, #000) 5%, transparent);
  transition: opacity
    var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1.00));
}

.akari-dependency-list:not(.akari-dependency-list--luminous) .akari-dependency-list__card.is-open::after {
  opacity: 1;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-dependency-list:not(.akari-dependency-list--luminous)
  .akari-dependency-list__card::after {
  box-shadow:
    0 4px 14px -2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 34%, transparent),
    0 1px 4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 24%, transparent);
}

.akari-dependency-list__trigger {
  display: flex;
  gap: 10px;
  align-items: center;
  inline-size: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: 12px 14px;
  border: none;
  border-radius: 0;
  background: transparent;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font: inherit;
  font-size: 0.875rem;
  line-height: 1.4;
  text-align: start;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color
    var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.akari-dependency-list__trigger:hover {
  background-color: color-mix(in oklab, var(--md-sys-color-primary, #6750a4) 6%, transparent);
}

.akari-dependency-list--luminous .akari-dependency-list__trigger:hover {
  background-color: transparent;
}

.akari-dependency-list__trigger:active .akari-dependency-list__chevron-wrap {
  transform: scale(0.92);
}

.akari-dependency-list__trigger:focus-visible {
  outline: 3px solid var(--md-sys-color-primary, #6750a4);
  outline-offset: -3px;
  border-start-start-radius: var(--_card-radius);
  border-start-end-radius: var(--_card-radius);
}

.akari-dependency-list__card:not(.is-open) .akari-dependency-list__trigger:focus-visible {
  border-radius: var(--_card-radius);
}

.akari-dependency-list__icon-badge {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  inline-size: 32px;
  block-size: 32px;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background: var(--md-sys-color-primary-container, #eaddff);
  color: var(--md-sys-color-on-primary-container, #21005d);
}

.akari-dependency-list__icon {
  --m3e-icon-size: 18px;
}

.akari-dependency-list__title {
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 0.90625rem;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.akari-dependency-list__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-inline-size: 24px;
  block-size: 22px;
  padding-inline: 8px;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
  font-size: 0.75rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.akari-dependency-list__spacer {
  flex: 1 1 auto;
}

.akari-dependency-list__action {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 0.78125rem;
  font-weight: 500;
}

.akari-dependency-list__chevron-wrap {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  inline-size: 28px;
  block-size: 28px;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background: var(--md-sys-color-surface-container, #f3edf7);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.akari-dependency-list__trigger:hover .akari-dependency-list__chevron-wrap,
.akari-dependency-list__card.is-open .akari-dependency-list__chevron-wrap {
  background: var(--md-sys-color-primary-container, #eaddff);
  color: var(--md-sys-color-on-primary-container, #21005d);
}

.akari-dependency-list__chevron {
  --m3e-icon-size: 18px;
  transition: transform
    var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.akari-dependency-list__card.is-open .akari-dependency-list__chevron {
  transform: rotate(180deg);
}

.akari-dependency-list__collapse {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--md-sys-motion-duration-medium-2, 300ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.akari-dependency-list__card.is-open .akari-dependency-list__collapse {
  grid-template-rows: 1fr;
  transition: grid-template-rows
    var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
}

.akari-dependency-list__collapse-inner {
  min-block-size: 0;
  overflow: hidden;
  opacity: 0;
  transform: translateY(-6px);
  transition:
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-duration-medium-1, 250ms)
      var(--md-sys-motion-easing-emphasized-accelerate, cubic-bezier(0.3, 0, 0.8, 0.15));
}

.akari-dependency-list__card.is-open .akari-dependency-list__collapse-inner {
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00))
      var(--md-sys-motion-duration-short-1, 50ms),
    transform var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
}

.akari-dependency-list__divider {
  block-size: 1px;
  margin-inline: 16px;
  background: color-mix(in oklab, var(--md-sys-color-outline-variant, #cac4d0) 55%, transparent);
}

.akari-dependency-list__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(185px, 100%), 1fr));
  gap: 8px;
  box-sizing: border-box;
  inline-size: 100%;
  max-inline-size: none;
  margin: 0;
  padding: 14px 16px 16px;
  list-style: none;
  contain: layout style;
}

.akari-dependency-list__tile {
  display: flex;
  flex-direction: column;
  gap: 2px;
  justify-content: center;
  min-inline-size: 0;
  margin: 0;
  padding: 9px 12px;
  border: none;
  border-radius: var(--md-sys-shape-corner-medium, 12px);
  background: var(--md-sys-color-surface-container-lowest, #ffffff);
  color: var(--md-sys-color-on-surface, #1d1b20);
  overflow-wrap: anywhere;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1.00)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
}

.akari-dependency-list__tile:hover {
  transform: translateY(-1px);
  background: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #eaddff) 55%,
    var(--md-sys-color-surface-container-lowest, #ffffff)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-dependency-list__tile {
  background: var(--md-sys-color-surface-container, #211f26);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-dependency-list__tile:hover {
  background: color-mix(
    in oklab,
    var(--md-sys-color-primary, #d0bcff) 12%,
    var(--md-sys-color-surface-container, #211f26)
  );
}

.akari-dependency-list__name {
  padding: 0;
  border: none;
  border-radius: 0;
  background: transparent;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.8125rem;
  font-weight: 600;
  line-height: 1.35;
}

.akari-dependency-list__spec {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.71875rem;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

.akari-dependency-list__inline-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-inline-size: none;
  margin: 0;
  padding: 0;
  list-style: none;
}

.akari-dependency-list__pill {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  max-inline-size: 100%;
  margin: 0;
  padding: 4px 6px 4px 12px;
  border: none;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background: var(--md-sys-color-surface-container, #f3edf7);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 0.8125rem;
  line-height: 1.35;
  overflow-wrap: anywhere;
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-dependency-list__pill {
  background: var(--md-sys-color-surface-container, #211f26);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-dependency-list__pill:not(:has(.akari-dependency-list__pill-spec)),
.akari-dependency-list__pill--bare {
  padding-inline-end: 12px;
}

.akari-dependency-list__pill-spec {
  padding: 2px 8px;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background: var(--md-sys-color-surface-container-highest, #e6e0e9);
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.71875rem;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

.akari-dependency-list--luminous .akari-dependency-list__card {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--_card-radius);
}

.akari-dependency-list--luminous .akari-dependency-list__surface {
  position: relative;
  z-index: 1;
  background: transparent;
}

.akari-dependency-list--luminous .akari-dependency-list__tile {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 58%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-dependency-list--luminous
  .akari-dependency-list__tile {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 30%, transparent);
}

.akari-dependency-list--luminous .akari-dependency-list__pill {
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 7%, var(--md-sys-color-surface-container-low, #f7f2fa)),
    color-mix(in oklab, var(--akari-energy-shift) 8%, var(--md-sys-color-surface-container, #f3edf7))
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 58%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, transparent),
    0 2px 8px -4px color-mix(in oklab, var(--akari-energy-shift) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-dependency-list--luminous
  .akari-dependency-list__pill {
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 12%, var(--md-sys-color-surface-container-low, #1d1b20)),
    color-mix(in oklab, var(--akari-energy-shift) 14%, var(--md-sys-color-surface-container, #211f26))
  );
  color: var(--md-sys-color-on-surface, #e6e0e9);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 16%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--md-sys-color-shadow, #000) 42%, transparent),
    0 2px 8px -4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 48%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .akari-dependency-list__card::after,
  .akari-dependency-list__trigger,
  .akari-dependency-list__collapse,
  .akari-dependency-list__collapse-inner,
  .akari-dependency-list__chevron-wrap,
  .akari-dependency-list__chevron,
  .akari-dependency-list__tile,
  .akari-dependency-list__pill {
    transition: none;
  }
}
</style>
