<script lang="ts">
export interface FoldBoxProps {
  title?: string
  subtitle?: string
  icon?: string
  open?: boolean
  defaultOpen?: boolean
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/keyboard_arrow_down'
import { ref, watch } from 'vue'

const props = withDefaults(defineProps<FoldBoxProps>(), {
  title: '',
  subtitle: '',
  icon: '',
  open: undefined,
  defaultOpen: false,
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  toggle: [value: boolean]
}>()

const isOpen = ref(props.open ?? props.defaultOpen)

watch(
  () => props.open,
  (next) => {
    if (next !== undefined) isOpen.value = next
  },
)

function onToggle(event: Event): void {
  const target = event.currentTarget
  if (!(target instanceof HTMLDetailsElement)) return
  isOpen.value = target.open
  emit('update:open', target.open)
  emit('toggle', target.open)
}
</script>

<template>
  <details
    class="akari-fold-box"
    :open="isOpen"
    @toggle="onToggle"
  >
    <summary
      class="akari-fold-box__header"
      data-akari-lit="custom"
      data-akari-lit-mode="soft"
    >
      <m3e-icon
        v-if="icon"
        class="akari-fold-box__icon"
        :name="icon"
        aria-hidden="true"
      ></m3e-icon>
      <span class="akari-fold-box__heading">
        <span class="akari-fold-box__title">
          <slot name="title">{{ title }}</slot>
        </span>
        <span v-if="subtitle" class="akari-fold-box__subtitle">
          {{ subtitle }}
        </span>
      </span>
      <m3e-icon
        class="akari-fold-box__chevron"
        name="keyboard_arrow_down"
        aria-hidden="true"
      ></m3e-icon>
    </summary>
    <div class="akari-fold-box__body">
      <slot />
    </div>
  </details>
</template>

<style scoped>
.akari-fold-box {
  --_surface: var(--md-sys-color-surface-container-low);
  margin-block: 14px;
  border: 0;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background-color: var(--_surface);
  color: var(--md-sys-color-on-surface);
  overflow: hidden;
  transition: background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-fold-box .akari-fold-box {
  --_surface: var(--md-sys-color-surface-container-high);
}

.akari-fold-box .akari-fold-box .akari-fold-box {
  --_surface: var(--md-sys-color-surface-container-highest);
}

.akari-fold-box__header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 18px;
  color: var(--md-sys-color-on-surface);
  font-size: 0.95rem;
  font-weight: 500;
  line-height: 1.4;
  cursor: pointer;
  user-select: none;
  list-style: none;
  transition: background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-fold-box__header::-webkit-details-marker {
  display: none;
}

.akari-fold-box__header:hover {
  background-color: color-mix(in oklab, currentColor 6%, transparent);
}

.akari-fold-box__header:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: -2px;
  border-radius: var(--md-sys-shape-corner-large, 16px);
}

.akari-fold-box__icon {
  flex: none;
  color: var(--md-sys-color-primary);
  --m3e-icon-size: 20px;
}

.akari-fold-box__heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}

.akari-fold-box__title {
  overflow-wrap: break-word;
}

.akari-fold-box__subtitle {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.8125rem;
  font-weight: 400;
}

.akari-fold-box__chevron {
  flex: none;
  color: var(--md-sys-color-on-surface-variant);
  --m3e-icon-size: 20px;
  transition: transform var(--md-sys-motion-spring-fast-spatial, 280ms cubic-bezier(0.38, 1.21, 0.22, 1));
}

.akari-fold-box[open] > .akari-fold-box__header .akari-fold-box__chevron {
  transform: rotate(180deg);
}

.akari-fold-box__body {
  padding: 4px 18px 16px;
  contain: layout style;
  border-block-start: 1px solid
    color-mix(in oklab, var(--md-sys-color-outline-variant) 42%, transparent);
  color: var(--md-sys-color-on-surface);
}

.akari-fold-box__body > :first-child {
  margin-block-start: 10px;
}

.akari-fold-box__body > :last-child {
  margin-block-end: 0;
}

@media (prefers-reduced-motion: reduce) {
  .akari-fold-box,
  .akari-fold-box__header,
  .akari-fold-box__chevron {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-fold-box {
    border: 1px solid CanvasText;
  }
}
</style>

<style>
[data-akari-energy] .akari-fold-box {
  interpolate-size: allow-keywords;
  outline: 2px solid transparent;
  outline-offset: 0px;
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary)) 4%,
    var(--_surface, var(--md-sys-color-surface-container-low))
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent),
    0 2px 10px -6px
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 22%,
        transparent
      );
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    outline-color var(--md-sys-motion-duration-medium-1, 220ms)
      var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)),
    outline-offset var(--md-sys-motion-spring-fast-spatial, 300ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

[data-akari-energy] .akari-fold-box > .akari-fold-box__header[data-akari-lit-hover] {
  background-image: radial-gradient(
    circle closest-side,
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary))
        calc(var(--akari-light-soft, 0) * 12%),
      transparent
    ) 0%,
    color-mix(
      in oklab,
      var(--akari-energy-spark, var(--md-sys-color-primary))
        calc(var(--akari-light-soft, 0) * 6%),
      transparent
    ) 56%,
    transparent 100%
  );
  background-size: 480px 480px;
  background-position:
    calc(var(--akari-light-x, -999px) - 240px)
      calc(var(--akari-light-y, -999px) - 240px);
  background-repeat: no-repeat;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  [data-akari-energy]
  .akari-fold-box
  > .akari-fold-box__header[data-akari-lit-hover] {
  background-image: radial-gradient(
    circle closest-side,
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary))
        calc(var(--akari-light-soft, 0) * 16%),
      transparent
    ) 0%,
    color-mix(
      in oklab,
      var(--akari-energy-spark, var(--md-sys-color-primary))
        calc(var(--akari-light-soft, 0) * 8%),
      transparent
    ) 56%,
    transparent 100%
  );
}

[data-akari-energy] .akari-fold-box:has(> .akari-fold-box__header:active),
[data-akari-energy] .akari-fold-box:has(> .akari-fold-box__header:focus-visible) {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary)) 78%,
    transparent
  );
  outline-offset: 3px;
}

:is([scheme='dark'], [data-theme='dark'], .dark) [data-akari-energy] .akari-fold-box {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary)) 7%,
    var(--_surface, var(--md-sys-color-surface-container-low))
  );
  box-shadow:
    inset 0 1px 0.5px
      color-mix(
        in oklab,
        #ffffff 16%,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 6%
      ),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 34%, transparent),
    0 3px 12px -6px
      color-mix(
        in oklab,
        #000000 48%,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 14%
      );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  [data-akari-energy]
  .akari-fold-box:has(> .akari-fold-box__header:active),
:is([scheme='dark'], [data-theme='dark'], .dark)
  [data-akari-energy]
  .akari-fold-box:has(> .akari-fold-box__header:focus-visible) {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary)) 84%,
    transparent
  );
}

[data-akari-energy] .akari-fold-box::details-content {
  interpolate-size: allow-keywords;
  overflow: clip;
  contain: layout style;
  opacity: 1;
}

[data-akari-energy] .akari-fold-box:not([open])::details-content {
  block-size: 0;
  opacity: 0;
}

@media (prefers-reduced-motion: no-preference) {
  [data-akari-energy] .akari-fold-box::details-content {
    transition:
      block-size 240ms cubic-bezier(0.2, 0, 0, 1),
      opacity 180ms cubic-bezier(0.2, 0, 0, 1),
      content-visibility 240ms allow-discrete;
  }

  [data-akari-energy] .akari-fold-box:not([open])::details-content {
    transition:
      block-size 180ms cubic-bezier(0.3, 0, 0.8, 0.15),
      opacity 120ms linear,
      content-visibility 180ms allow-discrete;
  }
}

@media (forced-colors: active) {
  [data-akari-energy] .akari-fold-box {
    box-shadow: none;
  }
}
</style>
