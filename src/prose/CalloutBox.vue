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
    :data-akari-energy-surface="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-energy-composited="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
    :data-akari-light-rig="resolvedType === 'luminous' ? '' : undefined"
  >
    <span
      v-if="resolvedType === 'luminous'"
      class="callout-box__halo"
      data-akari-halo-shell
      aria-hidden="true"
    >
      <span
        class="callout-box__halo-spot"
        data-akari-light-halo
        data-akari-halo-inset="14"
      ></span>
    </span>
    <span
      v-if="resolvedType === 'luminous'"
      class="callout-box__rim"
      aria-hidden="true"
    >
      <span class="callout-box__rim-spot" data-akari-light-rim></span>
    </span>
    <span
      v-if="resolvedType === 'luminous'"
      class="callout-box__sheen"
      data-akari-light-sheen-layer
      aria-hidden="true"
    >
      <span
        class="callout-box__sheen-spot"
        data-akari-light-sheen
        data-akari-sheen-scale="4"
      ></span>
    </span>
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

/* Variant: luminous (borderless outward energy + cursor-driven 3D emboss) */
.callout-box--type-luminous {
  --akari-energy-source: var(--callout-color);
  --akari-energy-radius: var(--callout-radius);
  border: 1px solid transparent;
  background: transparent;
  overflow: visible;
}

.callout-box--type-luminous.callout-box--collapsible .callout-box__toggle {
  position: relative;
  z-index: 1;
  border-start-start-radius: var(--callout-radius);
  border-start-end-radius: var(--callout-radius);
}

.callout-box--type-luminous.callout-box--collapsible.callout-box--collapsed .callout-box__toggle {
  border-radius: var(--callout-radius);
}

.callout-box--type-luminous .callout-box__header,
.callout-box--type-luminous .callout-box__body-shell {
  position: relative;
  z-index: 1;
}

.callout-box__halo {
  --_hr: var(--callout-radius, 20px);
}

.callout-box__halo-spot {
  --_lit-shift: color-mix(
    in oklab,
    var(--akari-energy-shift),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--akari-energy-spark),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  position: absolute;
  top: 0;
  left: 0;
  width: 104px;
  height: 104px;
  pointer-events: none;
  opacity: 0;
  transform-origin: 50% 50%;
  will-change: transform, opacity;
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-shift) 27%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 24%, transparent) 22%,
    color-mix(in oklab, var(--_lit-spark) 14%, transparent) 50%,
    color-mix(in oklab, var(--akari-energy-base) 4.5%, transparent) 76%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .callout-box--type-luminous
  .callout-box__halo-spot {
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-shift) 31%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 27.5%, transparent) 22%,
    color-mix(in oklab, var(--_lit-spark) 16%, transparent) 50%,
    color-mix(in oklab, var(--akari-energy-base) 5.5%, transparent) 76%,
    transparent 100%
  );
}

.callout-box__rim {
  position: absolute;
  inset: 0;
  z-index: -2;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
  opacity: 1;
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 74%, transparent) 0%,
    color-mix(in oklab, #ffffff 20%, transparent) 42%,
    color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent) 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .callout-box--type-luminous
  .callout-box__rim {
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 16%, transparent) 0%,
    color-mix(in oklab, #ffffff 4%, transparent) 42%,
    color-mix(in oklab, #000000 24%, transparent) 100%
  );
}

.callout-box__rim-spot {
  --_lit-shift: color-mix(
    in oklab,
    var(--akari-energy-shift),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--akari-energy-spark),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  --_lit-bevel-hi: color-mix(
    in oklab,
    #ffffff var(--akari-energy-bevel-white, 54%),
    var(--_lit-shift)
  );
  --_lit-bevel-shoulder: color-mix(
    in oklab,
    #ffffff var(--akari-energy-bevel-shoulder-white, 36%),
    var(--_lit-shift)
  );
  position: absolute;
  top: 0;
  left: 0;
  width: 104px;
  height: 104px;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  transform-origin: 50% 50%;
  will-change: transform, opacity;
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-bevel-hi) 38%, transparent) 0%,
    color-mix(in oklab, var(--_lit-bevel-shoulder) 34%, transparent) 22%,
    color-mix(in oklab, var(--_lit-shift) 24%, transparent) 48%,
    color-mix(in oklab, var(--_lit-spark) 10%, transparent) 74%,
    transparent 100%
  );
}

.callout-box__sheen {
  position: absolute;
  inset: 1.5px;
  z-index: 0;
  border-radius: calc(var(--callout-radius, 20px) - 1.5px);
  overflow: hidden;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  will-change: opacity;
}

.callout-box__sheen-spot {
  --_lit-shift: color-mix(
    in oklab,
    var(--akari-energy-shift),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--akari-energy-spark),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  position: absolute;
  top: 0;
  left: 0;
  width: 160px;
  height: 160px;
  border-radius: 50%;
  pointer-events: none;
  transform-origin: 50% 50%;
  will-change: transform;
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 6.2%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 5.2%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 3.0%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.1%, transparent) 80%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .callout-box--type-luminous
  .callout-box__sheen-spot {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 8.0%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 6.6%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 3.8%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.4%, transparent) 80%,
    transparent 100%
  );
}

.callout-box--type-luminous[data-akari-lit-active] > .callout-box__halo {
  visibility: visible;
}

.callout-box--type-luminous[data-akari-lit-active] > .callout-box__rim > .callout-box__rim-spot {
  visibility: visible;
}

.callout-box--type-luminous[data-akari-lit-hover] > .callout-box__sheen {
  visibility: visible;
}

[data-akari-vt-capturing] .callout-box__halo,
[data-akari-vt-capturing] .callout-box__rim,
[data-akari-vt-capturing] .callout-box__sheen,
:root[data-akari-light-settling='flight'] .callout-box__halo,
:root[data-akari-light-settling='flight'] .callout-box__rim,
:root[data-akari-light-settling='flight'] .callout-box__sheen,
:root[data-akari-light-settling='hold'] .callout-box__halo,
:root[data-akari-light-settling='hold'] .callout-box__rim,
:root[data-akari-light-settling='hold'] .callout-box__sheen {
  visibility: hidden;
  opacity: 0;
  will-change: auto;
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
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 60%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .callout-box--type-luminous
  .callout-box__icon {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 22%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 38%, transparent);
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
  background-color: color-mix(in oklab, var(--callout-color) 8%, transparent);
}

.callout-box__toggle:active {
  background-color: color-mix(in oklab, var(--callout-color) 12%, transparent);
}

.callout-box--type-luminous .callout-box__toggle:hover,
.callout-box--type-luminous .callout-box__toggle:active {
  background-color: transparent;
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
  background-color: color-mix(in oklab, var(--callout-color) 10%, transparent);
}

.callout-box--type-luminous .callout-box__toggle:hover .callout-box__chevron {
  background-color: color-mix(in oklab, var(--akari-energy-shift) 16%, transparent);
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
  transition: grid-template-rows 260ms cubic-bezier(0.2, 0, 0, 1);
}

.callout-box--collapsed .callout-box__body-shell {
  grid-template-rows: 0fr;
  transition: grid-template-rows 180ms cubic-bezier(0.3, 0, 0.8, 0.15);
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
    opacity 180ms cubic-bezier(0.2, 0, 0, 1),
    transform 260ms cubic-bezier(0.2, 0, 0, 1);
}

.callout-box--collapsed .callout-box__body {
  opacity: 0;
  transform: translateY(-6px);
  transition:
    opacity 120ms linear,
    transform 180ms cubic-bezier(0.3, 0, 0.8, 0.15);
}

.callout-box__body :deep(> :first-child) {
  margin-block-start: 0;
}

.callout-box__body :deep(> :last-child) {
  margin-block-end: 0;
}

@media (prefers-reduced-motion: reduce) {
  .callout-box,
  .callout-box__halo-spot,
  .callout-box__rim-spot,
  .callout-box__sheen,
  .callout-box__sheen-spot,
  .callout-box__toggle,
  .callout-box--type-luminous .callout-box__icon,
  .callout-box__chevron,
  .callout-box__body-shell,
  .callout-box__body-clip,
  .callout-box__body {
    transition: none;
  }

  .callout-box__halo-spot,
  .callout-box__rim-spot,
  .callout-box__sheen,
  .callout-box__sheen-spot {
    will-change: auto;
  }
}

@media (forced-colors: active) {
  .callout-box__halo,
  .callout-box__rim,
  .callout-box__sheen {
    display: none;
  }
}
</style>
