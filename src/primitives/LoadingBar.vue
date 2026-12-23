<script lang="ts">
export type LoadingBarProps = {
  progress?: number
  visible?: boolean
  booting?: boolean
  label?: string
  zIndex?: number | string
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useComponentI18n } from '../core'
import { LOADING_BAR_LOCALES } from './i18n'

const props = withDefaults(defineProps<LoadingBarProps>(), {
  progress: 0,
  visible: false,
  booting: false,
  label: '',
  zIndex: undefined,
})

const { t } = useComponentI18n('loadingBar', LOADING_BAR_LOCALES)

const element = ref<HTMLElement | null>(null)
const percent = computed(() => Math.round(props.progress * 100))
const ariaLabel = computed(() => props.label || t('label'))
const barStyle = computed<Record<string, string> | undefined>(() =>
  props.zIndex !== undefined ? { zIndex: String(props.zIndex) } : undefined,
)

defineExpose({ element })
</script>

<template>
  <div
    ref="element"
    class="akari-loading-bar"
    role="progressbar"
    :aria-label="ariaLabel"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent"
    :aria-hidden="props.visible ? undefined : 'true'"
    :data-visible="props.visible ? '' : undefined"
    :data-booting="props.booting ? '' : undefined"
    :style="barStyle"
  >
    <div
      class="akari-loading-bar__indicator"
      :style="{ transform: `scaleX(${props.progress})` }"
    ></div>
  </div>
</template>

<style scoped>
/*
 * An M3 linear progress indicator along the top edge of the window, over
 * the app bar: the active indicator only, without a track, so the idle
 * window shows nothing. It fades in and out; the indicator grows from the
 * start of the line.
 */
.akari-loading-bar {
  position: fixed;
  inset-block-start: 0;
  inset-inline: 0;
  z-index: var(--akari-ui-loading-bar-z, 20);
  height: var(--akari-loading-bar-height, 4px);
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-loading-bar[data-visible] {
  opacity: 1;
}

.akari-loading-bar__indicator {
  height: 100%;
  border-start-end-radius: var(--md-sys-shape-corner-full, 9999px);
  border-end-end-radius: var(--md-sys-shape-corner-full, 9999px);
  background-color: var(--akari-loading-bar-color, var(--md-sys-color-primary, #6750a4));
  transform-origin: left center;
  transition: transform var(--md-sys-motion-duration-medium-1, 250ms)
    var(--md-sys-motion-easing-standard-decelerate, cubic-bezier(0, 0, 0, 1));
}

/* Right to left, also when the reader chose it explicitly. */
:root[dir='rtl'] .akari-loading-bar__indicator,
:dir(rtl) .akari-loading-bar__indicator {
  transform-origin: right center;
}

/*
 * Before host scripts run, nothing drives the bar: when rendered on the
 * server with `booting`, it shows after a short delay and creeps forward.
 */
.akari-loading-bar[data-booting] {
  animation: akari-loading-bar-show 1ms 150ms forwards;
}

.akari-loading-bar[data-booting] .akari-loading-bar__indicator {
  animation: akari-loading-bar-boot 12s cubic-bezier(0.1, 0.6, 0.3, 1) forwards;
}

@keyframes akari-loading-bar-show {
  to {
    opacity: 1;
  }
}

@keyframes akari-loading-bar-boot {
  from {
    transform: scaleX(0.05);
  }

  to {
    transform: scaleX(0.6);
  }
}

@keyframes akari-loading-bar-still {
  to {
    transform: scaleX(0.3);
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-loading-bar,
  .akari-loading-bar__indicator {
    transition: none;
  }

  .akari-loading-bar[data-booting] .akari-loading-bar__indicator {
    animation: akari-loading-bar-still 1ms forwards;
  }
}

@media (forced-colors: active) {
  .akari-loading-bar__indicator {
    background-color: Highlight;
  }
}
</style>
