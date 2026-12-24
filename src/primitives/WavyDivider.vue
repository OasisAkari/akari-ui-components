<script lang="ts">
export type WavyDividerType = 'wavy' | 'hairline' | 'luminous'

export type WavyDividerProps = {
  type?: WavyDividerType
  color?: string
}

const WAVY_DIVIDER_TYPES = ['wavy', 'hairline', 'luminous'] as const
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useUiVariant } from '../core'

const props = defineProps<WavyDividerProps>()

const variant = useUiVariant(
  'WavyDivider',
  {
    get type() {
      return props.type
    },
  },
  { type: 'wavy' },
  { type: WAVY_DIVIDER_TYPES },
)

const style = computed<Record<string, string> | undefined>(() =>
  props.color ? { '--akari-wavy-divider-color': props.color } : undefined,
)
</script>

<template>
  <div
    class="akari-wavy-divider"
    :class="`akari-wavy-divider--${variant.type}`"
    :data-type="variant.type"
    :data-akari-energy="variant.type === 'luminous' ? '' : undefined"
    :style="style"
    role="separator"
  ></div>
</template>

<style scoped>
/*
 * M3 Expressive wavy divider. The wave is a mask over the theme color, so it
 * follows the active palette; one 32px period tiles across any width.
 */
.akari-wavy-divider {
  flex: none;
  background-color: var(
    --akari-wavy-divider-color,
    var(--md-sys-color-outline-variant, #cac4d0)
  );
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00)),
    height var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

.akari-wavy-divider--wavy {
  height: 8px;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='8'%3E%3Cpath d='M0 4c5.333 4.667 10.667 4.667 16 0s10.667-4.667 16 0' fill='none' stroke='black' stroke-width='1.5'/%3E%3C/svg%3E")
    left center / 32px 8px repeat-x;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='8'%3E%3Cpath d='M0 4c5.333 4.667 10.667 4.667 16 0s10.667-4.667 16 0' fill='none' stroke='black' stroke-width='1.5'/%3E%3C/svg%3E")
    left center / 32px 8px repeat-x;
}

.akari-wavy-divider--hairline {
  height: 1px;
}

.akari-wavy-divider--luminous {
  --akari-energy-source: var(--akari-wavy-divider-color, var(--md-sys-color-primary, #6750a4));
  height: 8px;
  background: linear-gradient(
    90deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 40%, var(--md-sys-color-outline-variant, #cac4d0)),
    color-mix(in oklab, var(--akari-energy-shift) 42%, var(--md-sys-color-outline-variant, #cac4d0)),
    color-mix(in oklab, var(--akari-energy-spark) 38%, var(--md-sys-color-outline-variant, #cac4d0)),
    color-mix(in oklab, var(--akari-energy-cyan) 40%, var(--md-sys-color-outline-variant, #cac4d0)),
    color-mix(in oklab, var(--akari-energy-base) 40%, var(--md-sys-color-outline-variant, #cac4d0))
  );
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='8'%3E%3Cpath d='M0 4c5.333 4.667 10.667 4.667 16 0s10.667-4.667 16 0' fill='none' stroke='black' stroke-width='1.75'/%3E%3C/svg%3E")
    left center / 32px 8px repeat-x;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='8'%3E%3Cpath d='M0 4c5.333 4.667 10.667 4.667 16 0s10.667-4.667 16 0' fill='none' stroke='black' stroke-width='1.75'/%3E%3C/svg%3E")
    left center / 32px 8px repeat-x;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-wavy-divider--luminous {
  background: linear-gradient(
    90deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 44%, var(--md-sys-color-outline-variant, #49454f)),
    color-mix(in oklab, var(--akari-energy-shift) 44%, var(--md-sys-color-outline-variant, #49454f)),
    color-mix(in oklab, var(--akari-energy-spark) 40%, var(--md-sys-color-outline-variant, #49454f)),
    color-mix(in oklab, var(--akari-energy-cyan) 42%, var(--md-sys-color-outline-variant, #49454f)),
    color-mix(in oklab, var(--akari-energy-base) 44%, var(--md-sys-color-outline-variant, #49454f))
  );
}

@media (prefers-reduced-motion: reduce) {
  .akari-wavy-divider {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-wavy-divider {
    background: CanvasText;
    filter: none;
  }
}
</style>
