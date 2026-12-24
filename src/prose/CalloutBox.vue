<script lang="ts">
export type CalloutKind =
  | 'info'
  | 'tip'
  | 'warning'
  | 'danger'
  | 'example'
  | 'help'
  | 'deprecated'

export type CalloutType = 'tonal' | 'outlined' | 'accent-bar' | 'luminous'

export interface CalloutBoxProps {
  kind?: CalloutKind
  title?: string
  collapsible?: boolean
  defaultOpen?: boolean
  type?: CalloutType
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/info'
import '@m3e/icons/outlined/lightbulb'
import '@m3e/icons/outlined/warning'
import '@m3e/icons/outlined/dangerous'
import '@m3e/icons/outlined/code'
import '@m3e/icons/outlined/help'
import '@m3e/icons/outlined/block'
import '@m3e/icons/outlined/keyboard_arrow_down'

import { computed, ref, useId, watch } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import { CALLOUT_LOCALES } from './i18n'

const KIND_ICONS: Record<CalloutKind, string> = {
  info: 'info',
  tip: 'lightbulb',
  warning: 'warning',
  danger: 'dangerous',
  example: 'code',
  help: 'help',
  deprecated: 'block',
}

const props = withDefaults(defineProps<CalloutBoxProps>(), {
  kind: 'info',
  title: '',
  collapsible: false,
  defaultOpen: true,
})

const CALLOUT_TYPES: readonly CalloutType[] = ['tonal', 'outlined', 'accent-bar', 'luminous']

const variant = useUiVariant('CalloutBox', props, { type: 'tonal' }, { type: CALLOUT_TYPES })
const resolvedType = computed<CalloutType>(() => variant.value.type)
const { t } = useComponentI18n('callout', CALLOUT_LOCALES)

const bodyId = useId()
const isOpen = ref(props.defaultOpen)

watch(
  () => props.defaultOpen,
  (next) => {
    isOpen.value = next
  },
)

const heading = computed(() => props.title || t(props.kind))
const iconName = computed(() => KIND_ICONS[props.kind] ?? 'info')
const toggleLabel = computed(() => (isOpen.value ? t('collapse') : t('expand')))

function toggle(): void {
  if (!props.collapsible) {
    return
  }
  isOpen.value = !isOpen.value
}
</script>

<template>
  <aside
    class="callout-box"
    :class="[
      `callout-box--${props.kind}`,
      `callout-box--type-${resolvedType}`,
      {
        'callout-box--collapsible': props.collapsible,
        'callout-box--collapsed': props.collapsible && !isOpen,
      },
    ]"
    data-akari-block="flow"
    :data-kind="props.kind"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
  >
    <button
      v-if="props.collapsible"
      type="button"
      class="callout-box__header callout-box__toggle"
      :aria-expanded="isOpen"
      :aria-controls="bodyId"
      :aria-label="`${heading}: ${toggleLabel}`"
      @click="toggle"
    >
      <span class="callout-box__icon" aria-hidden="true">
        <slot name="icon">
          <m3e-icon :name="iconName"></m3e-icon>
        </slot>
      </span>
      <span class="callout-box__title-text">{{ heading }}</span>
      <span class="callout-box__chevron" aria-hidden="true">
        <m3e-icon name="keyboard_arrow_down"></m3e-icon>
      </span>
    </button>
    <p v-else class="callout-box__header callout-box__title">
      <span class="callout-box__icon" aria-hidden="true">
        <slot name="icon">
          <m3e-icon :name="iconName"></m3e-icon>
        </slot>
      </span>
      <span class="callout-box__title-text">{{ heading }}</span>
    </p>
    <div
      :id="bodyId"
      class="callout-box__body-shell"
      :aria-hidden="props.collapsible && !isOpen ? 'true' : undefined"
      :inert="props.collapsible && !isOpen ? true : undefined"
    >
      <div class="callout-box__body-clip">
        <div class="callout-box__body">
          <slot />
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.callout-box {
  --callout-color: var(--md-sys-color-primary, #6750a4);
  --callout-radius: var(--akari-ui-callout-radius, var(--md-sys-shape-corner-large-increased, 20px));
  --callout-surface: var(--md-sys-color-surface-container-high, #ece6f0);
  margin: 16px 0;
  padding: 16px 20px;
  border-radius: var(--callout-radius);
  color: var(--md-sys-color-on-surface, #1d1b20);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    border-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

.callout-box--collapsible {
  padding: 0;
  overflow: hidden;
}

.callout-box--info,
.callout-box--help {
  --callout-color: var(--md-sys-color-primary, #6750a4);
}

.callout-box--tip,
.callout-box--example {
  --callout-color: var(--md-sys-color-tertiary, #7d5260);
}

.callout-box--warning,
.callout-box--danger {
  --callout-color: var(--md-sys-color-error, #b3261e);
}

.callout-box--deprecated {
  --callout-color: var(--md-sys-color-on-surface-variant, #49454f);
}

/* Variant: tonal (default) */
.callout-box--type-tonal {
  border: 1px solid transparent;
  background: color-mix(in srgb, var(--callout-color) 10%, var(--callout-surface));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .callout-box--type-tonal {
  background: color-mix(in srgb, var(--callout-color) 14%, var(--md-sys-color-surface-container-high, #2b2930));
}

/* Variant: outlined */
.callout-box--type-outlined {
  border: 1px solid color-mix(in srgb, var(--callout-color) 42%, var(--md-sys-color-outline-variant, #cac4d0));
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .callout-box--type-outlined {
  background: var(--md-sys-color-surface-container-low, #1d1b20);
}

/* Variant: accent-bar */
.callout-box--type-accent-bar {
  border: 1px solid transparent;
  background: color-mix(in srgb, var(--callout-color) 7%, var(--md-sys-color-surface-container-low, #f7f2fa));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .callout-box--type-accent-bar {
  background: color-mix(in srgb, var(--callout-color) 11%, var(--md-sys-color-surface-container-low, #1d1b20));
}

/* Variant: luminous (AI-era hue-shifted energy) */
.callout-box--type-luminous {
  --akari-energy-source: var(--callout-color);
  --akari-light-x: 18%;
  --akari-light-y: 24%;
  position: relative;
  isolation: isolate;
  border: 1.5px solid transparent;
  background:
    radial-gradient(
      ellipse 68% 92% at 0% 0%,
      color-mix(in oklab, var(--akari-energy-base) 16%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 62% 84% at 100% 0%,
      color-mix(in oklab, var(--akari-energy-shift) 15%, transparent) 0%,
      transparent 64%
    ) padding-box,
    radial-gradient(
      ellipse 44% 62% at 50% 0%,
      color-mix(in oklab, var(--akari-energy-spark) 10%, transparent) 0%,
      transparent 72%
    ) padding-box,
    linear-gradient(
      var(--md-sys-color-surface-container-low, #f7f2fa),
      var(--md-sys-color-surface-container-low, #f7f2fa)
    ) padding-box,
    linear-gradient(
      135deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 68%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 62%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 56%, transparent)
    ) border-box;
  box-shadow:
    0 6px 20px -10px color-mix(in oklab, var(--akari-energy-base) 20%, transparent),
    0 2px 8px -4px color-mix(in oklab, var(--akari-energy-shift) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .callout-box--type-luminous {
  background:
    radial-gradient(
      ellipse 68% 92% at 0% 0%,
      color-mix(in oklab, var(--akari-energy-base) 22%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 62% 84% at 100% 0%,
      color-mix(in oklab, var(--akari-energy-shift) 20%, transparent) 0%,
      transparent 64%
    ) padding-box,
    radial-gradient(
      ellipse 44% 62% at 50% 0%,
      color-mix(in oklab, var(--akari-energy-spark) 15%, transparent) 0%,
      transparent 72%
    ) padding-box,
    linear-gradient(
      var(--md-sys-color-surface-container-low, #1d1b20),
      var(--md-sys-color-surface-container-low, #1d1b20)
    ) padding-box,
    linear-gradient(
      135deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 76%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 70%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 64%, transparent)
    ) border-box;
  box-shadow:
    0 10px 26px -10px color-mix(in oklab, var(--md-sys-color-shadow, #000) 48%, transparent),
    0 2px 10px -4px color-mix(in oklab, var(--akari-energy-shift) 22%, transparent);
}

.callout-box--type-luminous::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  background: radial-gradient(
    circle 260px at var(--akari-light-x) var(--akari-light-y),
    color-mix(in oklab, var(--akari-energy-shift) 18%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-spark) 8%, transparent) 44%,
    transparent 74%
  );
  transition: opacity var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

:root[data-akari-hover] .callout-box--type-luminous:hover::after {
  opacity: 1;
}

.callout-box--type-luminous .callout-box__icon {
  inline-size: 28px;
  block-size: 28px;
  border-radius: 9px;
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 18%, transparent),
    color-mix(in oklab, var(--akari-energy-shift) 20%, transparent)
  );
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--akari-energy-base) 20%, transparent);
}

.callout-box--type-luminous.callout-box--collapsible .callout-box__toggle {
  position: relative;
  z-index: 1;
}

.callout-box--type-luminous .callout-box__body-shell {
  position: relative;
  z-index: 1;
}

.callout-box__header {
  display: flex;
  gap: 8px;
  align-items: center;
  inline-size: 100%;
  margin: 0 0 6px;
  color: var(--callout-color);
  font-size: 14px;
  font-weight: 600;
  line-height: 20px;
  text-align: start;
}

.callout-box--collapsed .callout-box__header {
  margin-block-end: 0;
}

.callout-box__toggle {
  margin: 0;
  padding: 16px 20px;
  border: 0;
  background: transparent;
  font-family: inherit;
  cursor: pointer;
  transition: background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.callout-box__toggle:hover {
  background-color: color-mix(in srgb, var(--callout-color) 8%, transparent);
}

.callout-box__toggle:active {
  background-color: color-mix(in srgb, var(--callout-color) 12%, transparent);
}

.callout-box__toggle:focus-visible {
  outline: 3px solid var(--callout-color);
  outline-offset: -3px;
  border-radius: inherit;
}

.callout-box__icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
}

.callout-box__icon :deep(m3e-icon) {
  --m3e-icon-size: 18px;
}

.callout-box__title-text {
  flex: 1;
  min-inline-size: 0;
}

.callout-box__chevron {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  inline-size: 26px;
  block-size: 26px;
  border-radius: 50%;
  transition:
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.callout-box__toggle:hover .callout-box__chevron {
  background-color: color-mix(in srgb, var(--callout-color) 10%, transparent);
}

.callout-box__chevron :deep(m3e-icon) {
  --m3e-icon-size: 18px;
}

.callout-box--collapsible:not(.callout-box--collapsed) .callout-box__chevron {
  transform: rotate(180deg);
}

.callout-box__toggle:active .callout-box__chevron {
  transform: scale(0.88);
}

.callout-box--collapsible:not(.callout-box--collapsed) .callout-box__toggle:active .callout-box__chevron {
  transform: rotate(180deg) scale(0.88);
}

.callout-box--collapsible .callout-box__body-shell {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
}

.callout-box--collapsed .callout-box__body-shell {
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--md-sys-motion-duration-medium-2, 300ms)
    var(--md-sys-motion-easing-emphasized, cubic-bezier(0.2, 0, 0, 1));
}

.callout-box--collapsible .callout-box__body-clip {
  min-block-size: 0;
  overflow: hidden;
}

.callout-box__body {
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 14px;
  line-height: 22px;
}

.callout-box--collapsible .callout-box__body {
  padding: 0 20px 18px;
  contain: layout style;
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00))
      var(--md-sys-motion-duration-short-1, 50ms),
    transform var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
}

.callout-box--collapsed .callout-box__body {
  opacity: 0;
  transform: translateY(-6px);
  transition:
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    transform var(--md-sys-motion-duration-medium-1, 250ms)
      var(--md-sys-motion-easing-emphasized-accelerate, cubic-bezier(0.3, 0, 0.8, 0.15));
}

.callout-box__body :deep(> :first-child) {
  margin-block-start: 0;
}

.callout-box__body :deep(> :last-child) {
  margin-block-end: 0;
}

@media (prefers-reduced-motion: reduce) {
  .callout-box,
  .callout-box::after,
  .callout-box__toggle,
  .callout-box__chevron,
  .callout-box__body-shell,
  .callout-box__body-clip,
  .callout-box__body {
    transition: none;
  }
}

@media (forced-colors: active) {
  .callout-box--type-luminous {
    border-color: CanvasText;
    background: Canvas;
    box-shadow: none;
  }

  .callout-box--type-luminous::after {
    display: none;
  }
}
</style>
