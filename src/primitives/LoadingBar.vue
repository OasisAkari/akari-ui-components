<script lang="ts">
export type LoadingBarType = 'default' | 'luminous'
export type LoadingBarScope = 'fullscreen' | 'contained'

export type LoadingBarProps = {
  progress?: number
  visible?: boolean
  booting?: boolean
  /**
   * Keeps the fullscreen laser field mounted while its completion fade-out tail
   * plays. When omitted, `LoadingBar` automatically holds a smooth fade tail
   * whenever `visible` or `booting` transitions from active to idle.
   */
  flowing?: boolean
  type?: LoadingBarType
  /**
   * Renders the fullscreen GPU-composited laser field + stationary halftone dot
   * cluster effect during loading. Defaults to `true` when `type === 'luminous'`.
   */
  laserField?: boolean
  /**
   * Positioning scope: `'fullscreen'` (`position: fixed; inset: 0`) for viewport
   * page loads, or `'contained'` (`position: absolute; inset: 0`) for bounded
   * preview containers.
   */
  scope?: LoadingBarScope
  label?: string
  zIndex?: number | string
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import { LOADING_BAR_LOCALES } from './i18n'

const LOADING_FADE_TAIL_MS = 720
const ALLOWED_TYPES: readonly LoadingBarType[] = ['default', 'luminous']

const props = withDefaults(defineProps<LoadingBarProps>(), {
  progress: 0,
  visible: false,
  booting: false,
  flowing: undefined,
  type: undefined,
  laserField: undefined,
  scope: 'fullscreen',
  label: '',
  zIndex: undefined,
})

const { t } = useComponentI18n('loadingBar', LOADING_BAR_LOCALES)

const resolvedVariant = useUiVariant(
  'LoadingBar',
  props,
  {
    type: 'default' as LoadingBarType,
    laserField: false,
  },
  {
    type: ALLOWED_TYPES,
  },
)

const resolvedType = computed<LoadingBarType>(() => resolvedVariant.value.type)
const resolvedLaserField = computed<boolean>(() => {
  if (props.laserField !== undefined) return props.laserField
  if (resolvedVariant.value.laserField) return true
  return resolvedType.value === 'luminous'
})

const clampedProgress = computed(() =>
  Number.isFinite(props.progress) ? Math.min(1, Math.max(0, props.progress)) : 0,
)
const element = ref<HTMLElement | null>(null)
const percent = computed(() => Math.round(clampedProgress.value * 100))
const ariaLabel = computed(() => props.label || t('label'))

const isActive = computed(() => Boolean(props.visible || props.booting))
const internalFlowing = ref(isActive.value)
let fadeTailTimer: ReturnType<typeof setTimeout> | null = null

function clearFadeTailTimer(): void {
  if (fadeTailTimer !== null) {
    clearTimeout(fadeTailTimer)
    fadeTailTimer = null
  }
}

watch(
  isActive,
  (active, wasActive) => {
    clearFadeTailTimer()
    if (active) {
      internalFlowing.value = true
      return
    }
    if (wasActive) {
      internalFlowing.value = true
      fadeTailTimer = setTimeout(() => {
        fadeTailTimer = null
        internalFlowing.value = false
      }, LOADING_FADE_TAIL_MS)
    } else {
      internalFlowing.value = false
    }
  },
  { flush: 'sync' },
)

onBeforeUnmount(() => {
  clearFadeTailTimer()
})

const isFlowRunning = computed(() =>
  props.flowing !== undefined ? Boolean(props.flowing || isActive.value) : internalFlowing.value,
)

const barStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {
    '--_progress': String(clampedProgress.value),
  }
  if (props.zIndex !== undefined) {
    style.zIndex = String(props.zIndex)
  }
  return style
})

defineExpose({ element })
</script>

<template>
  <div
    ref="element"
    class="akari-loading-bar"
    :class="`akari-loading-bar--${resolvedType}`"
    role="progressbar"
    :aria-label="ariaLabel"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent"
    :aria-hidden="isActive ? undefined : 'true'"
    :data-type="resolvedType"
    :data-scope="props.scope"
    :data-laser-field="resolvedLaserField ? '' : undefined"
    :data-visible="props.visible ? '' : undefined"
    :data-booting="props.booting ? '' : undefined"
    :data-flowing="isFlowRunning ? '' : undefined"
    :style="barStyle"
  >
    <!-- Keep indicator as firstElementChild so host boot-handoff scale inspection remains compatible. -->
    <div
      class="akari-loading-bar__indicator"
      :style="{ transform: `scaleX(${clampedProgress})` }"
    ></div>

    <div
      v-if="resolvedType === 'luminous' || resolvedLaserField"
      class="akari-loading-bar__track"
      aria-hidden="true"
    ></div>

    <div
      v-if="resolvedType === 'luminous' || resolvedLaserField"
      class="akari-loading-bar__comet-rail"
      aria-hidden="true"
    >
      <span class="akari-loading-bar__comet"></span>
    </div>

    <div
      v-if="resolvedLaserField"
      class="akari-loading-bar__field"
      aria-hidden="true"
    >
      <div class="akari-loading-bar__aura-stage">
        <span class="akari-loading-bar__aura-glow akari-loading-bar__aura-glow--near"></span>
        <span class="akari-loading-bar__aura-glow akari-loading-bar__aura-glow--far"></span>
      </div>
      <div class="akari-loading-bar__dot-mask">
        <div class="akari-loading-bar__dot-stage">
          <span class="akari-loading-bar__laser akari-loading-bar__laser--a"></span>
          <span class="akari-loading-bar__laser akari-loading-bar__laser--b"></span>
          <span class="akari-loading-bar__laser akari-loading-bar__laser--c"></span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/*
 * Top-edge page loading progress bar paired with an optional fullscreen
 * GPU-composited prismatic laser field + stationary Retina halftone dot stage.
 *
 * NOTE: Keep `.akari-loading-bar` free of `transform`, `filter`, and `contain`
 * so `.akari-loading-bar__field` (`position: fixed; inset: 0`) anchors directly
 * to the full browser viewport when `data-scope="fullscreen"`.
 */
.akari-loading-bar {
  position: fixed;
  inset-block-start: 0;
  inset-inline: 0;
  z-index: var(--akari-ui-loading-bar-z, 120);
  height: var(--akari-loading-bar-height, 4px);
  overflow: visible;
  pointer-events: none;
  opacity: 0;
  transition: opacity 260ms cubic-bezier(0.2, 0, 0, 1);
}

.akari-loading-bar[data-scope='contained'] {
  position: absolute;
  inset: 0;
  height: auto;
  overflow: hidden;
}

.akari-loading-bar[data-type='luminous'],
.akari-loading-bar[data-laser-field] {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --_prism-cyan: var(
    --akari-prism-cyan,
    var(--akari-energy-cyan, var(--md-sys-color-primary, #6750a4))
  );
  --_prism-violet: var(
    --akari-prism-violet,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4))
  );
  --_prism-magenta: var(
    --akari-prism-magenta,
    var(--akari-energy-spark, var(--md-sys-color-tertiary, #7d5260))
  );
  --_prism-gold: var(
    --akari-prism-gold,
    var(--akari-energy-shift, var(--md-sys-color-tertiary, #7d5260))
  );
  --_prism-mint: var(
    --akari-prism-mint,
    var(--akari-energy-cyan, var(--md-sys-color-secondary, #625b71))
  );
  --_laser-cyan: var(--_prism-cyan);
  --_laser-violet: var(--_prism-violet);
  --_laser-magenta: var(--_prism-magenta);
  --_laser-gold: var(--_prism-gold);
  --_laser-mint: var(--_prism-mint);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-loading-bar[data-type='luminous'],
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-loading-bar[data-laser-field] {
  --akari-energy-source: var(--md-sys-color-primary, #d0bcff);
}

@supports (color: oklch(from red l c h)) {
  .akari-loading-bar[data-type='luminous'],
  .akari-loading-bar[data-laser-field] {
    --_laser-violet: oklch(
      from var(--_prism-violet) clamp(0.56, l, 0.68) clamp(0.14, calc(c * 1.65), 0.22) h
    );
    --_laser-cyan: oklch(
      from var(--_prism-cyan) clamp(0.6, l, 0.72) clamp(0.13, calc(c * 1.7), 0.2) calc(h - 42)
    );
    --_laser-mint: oklch(
      from var(--_prism-mint) clamp(0.62, l, 0.74) clamp(0.12, calc(c * 1.6), 0.19) calc(h - 78)
    );
    --_laser-magenta: oklch(
      from var(--_prism-magenta) clamp(0.58, l, 0.7) clamp(0.14, calc(c * 1.65), 0.22) calc(h + 32)
    );
    --_laser-gold: oklch(
      from var(--_prism-gold) clamp(0.66, l, 0.78) clamp(0.13, calc(c * 1.6), 0.2) calc(h + 68)
    );
  }

  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-loading-bar[data-type='luminous'],
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-loading-bar[data-laser-field] {
    --_laser-violet: oklch(
      from var(--_prism-violet) clamp(0.62, calc(l - 0.1), 0.72) clamp(0.15, calc(c * 1.85), 0.23) h
    );
    --_laser-cyan: oklch(
      from var(--_prism-cyan) clamp(0.66, calc(l - 0.08), 0.76) clamp(0.14, calc(c * 1.85), 0.21) calc(h - 46)
    );
    --_laser-mint: oklch(
      from var(--_prism-mint) clamp(0.68, calc(l - 0.08), 0.78) clamp(0.13, calc(c * 1.75), 0.2) calc(h - 82)
    );
    --_laser-magenta: oklch(
      from var(--_prism-magenta) clamp(0.64, calc(l - 0.09), 0.74) clamp(0.15, calc(c * 1.85), 0.23) calc(h + 34)
    );
    --_laser-gold: oklch(
      from var(--_prism-gold) clamp(0.7, calc(l - 0.06), 0.8) clamp(0.14, calc(c * 1.75), 0.21) calc(h + 72)
    );
  }
}

/* Never bake the transient loading overlay into a View Transition snapshot. */
:root[data-akari-vt-capturing] .akari-loading-bar {
  opacity: 0 !important;
  transition: none !important;
}

.akari-loading-bar[data-visible] {
  opacity: 1;
  transition: opacity 180ms cubic-bezier(0.2, 0, 0, 1);
}

.akari-loading-bar[data-flowing]:not([data-visible]):not([data-booting]) {
  opacity: 0;
  transition: opacity 680ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

.akari-loading-bar__indicator {
  position: relative;
  z-index: 2;
  height: var(--akari-loading-bar-height, 4px);
  border-start-end-radius: var(--md-sys-shape-corner-full, 9999px);
  border-end-end-radius: var(--md-sys-shape-corner-full, 9999px);
  background-color: var(
    --akari-loading-bar-color,
    var(--md-sys-color-primary, #6750a4)
  );
  transform-origin: left center;
  will-change: transform;
  transition: transform 280ms cubic-bezier(0.16, 1, 0.3, 1);
}

/* Luminous prismatic top bar + downward aurora horizon bloom */
.akari-loading-bar[data-type='luminous'] .akari-loading-bar__indicator,
.akari-loading-bar[data-laser-field] .akari-loading-bar__indicator {
  height: var(--akari-loading-bar-height, 3.5px);
  border-radius: 0;
  background-color: transparent;
  background-image: linear-gradient(
    90deg var(--akari-in-oklab),
    var(--_laser-cyan) 0%,
    var(--_laser-mint) 22%,
    var(--_laser-violet) 48%,
    var(--_laser-magenta) 74%,
    var(--_laser-gold) 92%,
    color-mix(in oklab, #ffffff 58%, var(--_laser-cyan)) 100%
  );
  box-shadow:
    0 1px 6px color-mix(in oklab, var(--_laser-cyan) 36%, transparent),
    0 3px 16px color-mix(in oklab, var(--_laser-violet) 28%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-loading-bar[data-type='luminous']
  .akari-loading-bar__indicator,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-loading-bar[data-laser-field]
  .akari-loading-bar__indicator {
  background-image: linear-gradient(
    90deg var(--akari-in-oklab),
    var(--_laser-cyan) 0%,
    var(--_laser-mint) 22%,
    var(--_laser-violet) 48%,
    var(--_laser-magenta) 74%,
    var(--_laser-gold) 92%,
    color-mix(in oklab, #ffffff 74%, var(--_laser-cyan)) 100%
  );
  box-shadow:
    0 1px 10px color-mix(in oklab, var(--_laser-cyan) 62%, transparent),
    0 4px 24px color-mix(in oklab, var(--_laser-violet) 48%, transparent),
    0 8px 36px color-mix(in oklab, var(--_laser-magenta) 30%, transparent);
}

.akari-loading-bar__track {
  position: absolute;
  inset-block-start: 0;
  inset-inline: 0;
  z-index: 1;
  height: 2px;
  pointer-events: none;
  background: linear-gradient(
    90deg var(--akari-in-oklab),
    color-mix(in oklab, var(--_laser-cyan) 14%, transparent) 0%,
    color-mix(in oklab, var(--_laser-violet) 18%, transparent) 50%,
    color-mix(in oklab, var(--_laser-magenta) 14%, transparent) 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-loading-bar__track {
  background: linear-gradient(
    90deg var(--akari-in-oklab),
    color-mix(in oklab, var(--_laser-cyan) 22%, transparent) 0%,
    color-mix(in oklab, var(--_laser-violet) 26%, transparent) 50%,
    color-mix(in oklab, var(--_laser-magenta) 22%, transparent) 100%
  );
}

/* Unscaled compositor-driven leading-edge comet spark (zero scaleX distortion) */
.akari-loading-bar__comet-rail {
  position: absolute;
  inset-block-start: 0;
  inset-inline: 0;
  z-index: 3;
  height: var(--akari-loading-bar-height, 3.5px);
  pointer-events: none;
  will-change: transform;
  transform: translate3d(calc(var(--_progress, 0) * 100%), 0, 0);
  transition: transform 280ms cubic-bezier(0.16, 1, 0.3, 1);
}

.akari-loading-bar__comet {
  position: absolute;
  inset-block-start: -2px;
  inset-inline-start: -108px;
  width: 118px;
  height: 11px;
  pointer-events: none;
  background:
    radial-gradient(
      20px 5px at 92% 34%,
      color-mix(in oklab, #ffffff 88%, var(--_laser-cyan)) 0%,
      color-mix(in oklab, #ffffff 42%, var(--_laser-cyan)) 48%,
      transparent 100%
    ),
    radial-gradient(
      58% 68% at 86% 28%,
      color-mix(in oklab, var(--_laser-gold) 28%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 16%, transparent) 50%,
      transparent 100%
    );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-loading-bar__comet {
  inset-block-start: -4px;
  height: 18px;
  background:
    radial-gradient(
      24px 7px at 92% 32%,
      color-mix(in oklab, #ffffff 88%, var(--_laser-cyan)) 0%,
      color-mix(in oklab, var(--_laser-cyan) 56%, transparent) 52%,
      transparent 100%
    ),
    radial-gradient(
      64% 74% at 86% 24%,
      color-mix(in oklab, var(--_laser-gold) 44%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 26%, transparent) 50%,
      transparent 100%
    );
}

/* Right to left, also when the reader chose it explicitly. */
:root[dir='rtl'] .akari-loading-bar__indicator,
:dir(rtl) .akari-loading-bar__indicator {
  transform-origin: right center;
}

:root[dir='rtl'] .akari-loading-bar__comet-rail,
:dir(rtl) .akari-loading-bar__comet-rail {
  transform: translate3d(calc(var(--_progress, 0) * -100%), 0, 0);
}

:root[dir='rtl'] .akari-loading-bar__comet,
:dir(rtl) .akari-loading-bar__comet {
  transform: scaleX(-1);
}

/*
 * Fullscreen GPU-composited laser field + stationary Retina 12x12 radial-bell
 * halftone dot stencil. Collapses to `display: none` (0 GPU layers) when idle.
 */
.akari-loading-bar__field {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  contain: layout style paint;
}

.akari-loading-bar[data-scope='contained'] .akari-loading-bar__field {
  position: absolute;
}

.akari-loading-bar:not([data-visible]):not([data-booting]):not([data-flowing])
  .akari-loading-bar__field,
.akari-loading-bar:not([data-visible]):not([data-booting]):not([data-flowing])
  .akari-loading-bar__aura-glow,
.akari-loading-bar:not([data-visible]):not([data-booting]):not([data-flowing])
  .akari-loading-bar__dot-mask {
  display: none;
}

/* Half-resolution (50%x50%, scaled 2x) stages cut raster/VRAM cost by ~75% */
.akari-loading-bar__aura-stage,
.akari-loading-bar__dot-stage {
  position: absolute;
  left: 25%;
  top: 25%;
  width: 50%;
  height: 50%;
  pointer-events: none;
  transform-origin: 50% 34%;
  transform: scale(1.22, 1.1);
  opacity: 0;
}

.akari-loading-bar[data-visible] .akari-loading-bar__aura-stage,
.akari-loading-bar[data-visible] .akari-loading-bar__dot-stage,
.akari-loading-bar[data-booting] .akari-loading-bar__aura-stage,
.akari-loading-bar[data-booting] .akari-loading-bar__dot-stage {
  transform: scale(2, 2);
  opacity: 1;
  will-change: transform, opacity;
  transition:
    transform 480ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 240ms cubic-bezier(0.2, 0, 0, 1);
}

.akari-loading-bar[data-flowing]:not([data-visible]):not([data-booting])
  .akari-loading-bar__aura-stage,
.akari-loading-bar[data-flowing]:not([data-visible]):not([data-booting])
  .akari-loading-bar__dot-stage {
  transform: scale(2.1, 2.06);
  opacity: 0;
  will-change: transform, opacity;
  transition:
    transform 680ms cubic-bezier(0.22, 0.61, 0.36, 1),
    opacity 680ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

/* Breathable fullscreen envelope: rich perimeter & canopy waves, clear central text contrast */
.akari-loading-bar__aura-stage {
  overflow: hidden;
  -webkit-mask-image: radial-gradient(
    56% 52% at 50% 56%,
    rgb(0 0 0 / 0.22) 0%,
    rgb(0 0 0 / 0.44) 46%,
    rgb(0 0 0 / 0.82) 78%,
    #000 100%
  );
  mask-image: radial-gradient(
    56% 52% at 50% 56%,
    rgb(0 0 0 / 0.22) 0%,
    rgb(0 0 0 / 0.44) 46%,
    rgb(0 0 0 / 0.82) 78%,
    #000 100%
  );
}

.akari-loading-bar__aura-glow {
  display: block;
  position: absolute;
  pointer-events: none;
  will-change: transform, opacity;
}

/* Sweeping aurora plumes with transparent valleys so dark backgrounds stay deep & crisp */
.akari-loading-bar__aura-glow--near {
  inset: -36%;
  background:
    radial-gradient(
      76% 28% at 50% 6%,
      color-mix(in oklab, var(--_laser-cyan) 24%, transparent) 0%,
      color-mix(in oklab, var(--_laser-violet) 15%, transparent) 48%,
      transparent 82%
    ),
    radial-gradient(
      42% 48% at 14% 38%,
      color-mix(in oklab, var(--_laser-mint) 18%, transparent) 0%,
      color-mix(in oklab, var(--_laser-cyan) 10%, transparent) 52%,
      transparent 82%
    ),
    radial-gradient(
      44% 50% at 86% 62%,
      color-mix(in oklab, var(--_laser-magenta) 18%, transparent) 0%,
      color-mix(in oklab, var(--_laser-gold) 11%, transparent) 52%,
      transparent 82%
    ),
    linear-gradient(
      124deg var(--akari-in-oklab),
      transparent 4%,
      color-mix(in oklab, var(--_laser-cyan) 16%, transparent) 18%,
      color-mix(in oklab, var(--_laser-violet) 18%, transparent) 34%,
      transparent 50%,
      color-mix(in oklab, var(--_laser-magenta) 17%, transparent) 66%,
      color-mix(in oklab, var(--_laser-gold) 15%, transparent) 82%,
      transparent 96%
    );
  animation: akari-loading-radiate-near 3.8s ease-in-out infinite;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-loading-bar__aura-glow--near {
  background:
    radial-gradient(
      76% 28% at 50% 6%,
      color-mix(in oklab, var(--_laser-cyan) 30%, transparent) 0%,
      color-mix(in oklab, var(--_laser-violet) 18%, transparent) 48%,
      transparent 82%
    ),
    radial-gradient(
      42% 48% at 14% 38%,
      color-mix(in oklab, var(--_laser-mint) 22%, transparent) 0%,
      color-mix(in oklab, var(--_laser-cyan) 12%, transparent) 52%,
      transparent 82%
    ),
    radial-gradient(
      44% 50% at 86% 62%,
      color-mix(in oklab, var(--_laser-magenta) 22%, transparent) 0%,
      color-mix(in oklab, var(--_laser-gold) 14%, transparent) 52%,
      transparent 82%
    ),
    linear-gradient(
      124deg var(--akari-in-oklab),
      transparent 4%,
      color-mix(in oklab, var(--_laser-cyan) 20%, transparent) 18%,
      color-mix(in oklab, var(--_laser-violet) 22%, transparent) 34%,
      transparent 50%,
      color-mix(in oklab, var(--_laser-magenta) 20%, transparent) 66%,
      color-mix(in oklab, var(--_laser-gold) 18%, transparent) 82%,
      transparent 96%
    );
}

.akari-loading-bar__aura-glow--far {
  inset: -42%;
  background:
    radial-gradient(
      52% 34% at 46% 22%,
      color-mix(in oklab, var(--_laser-gold) 18%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 11%, transparent) 48%,
      transparent 78%
    ),
    linear-gradient(
      108deg var(--akari-in-oklab),
      transparent 14%,
      color-mix(in oklab, var(--_laser-violet) 18%, transparent) 30%,
      color-mix(in oklab, var(--_laser-cyan) 24%, transparent) 46%,
      color-mix(in oklab, var(--_laser-magenta) 22%, transparent) 62%,
      color-mix(in oklab, var(--_laser-gold) 16%, transparent) 76%,
      transparent 90%
    );
  animation: akari-loading-radiate-far 2.9s cubic-bezier(0.36, 0.04, 0.3, 1) infinite;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-loading-bar__aura-glow--far {
  background:
    radial-gradient(
      52% 34% at 46% 22%,
      color-mix(in oklab, var(--_laser-gold) 22%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 14%, transparent) 48%,
      transparent 78%
    ),
    linear-gradient(
      108deg var(--akari-in-oklab),
      transparent 14%,
      color-mix(in oklab, var(--_laser-violet) 22%, transparent) 30%,
      color-mix(in oklab, var(--_laser-cyan) 30%, transparent) 46%,
      color-mix(in oklab, var(--_laser-magenta) 26%, transparent) 62%,
      color-mix(in oklab, var(--_laser-gold) 20%, transparent) 76%,
      transparent 90%
    );
}

/* Stationary native-Retina 12x12 intact radial-bell halftone dot stencil (zero transform/animation) */
.akari-loading-bar__dot-mask {
  --_dot-tile: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='12'%20height='12'%3E%3Cdefs%3E%3CradialGradient%20id='d'%3E%3Cstop%20offset='0%25'%20stop-color='%23000'/%3E%3Cstop%20offset='34%25'%20stop-color='%23000'/%3E%3Cstop%20offset='54%25'%20stop-color='%23000'%20stop-opacity='.58'/%3E%3Cstop%20offset='76%25'%20stop-color='%23000'%20stop-opacity='.18'/%3E%3Cstop%20offset='100%25'%20stop-color='%23000'%20stop-opacity='0'/%3E%3C/radialGradient%3E%3C/defs%3E%3Cg%20fill='url(%23d)'%3E%3Ccircle%20cx='3'%20cy='3'%20r='2.45'/%3E%3Ccircle%20cx='9'%20cy='9'%20r='2.45'/%3E%3C/g%3E%3C/svg%3E");
  display: block;
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  -webkit-mask-image: var(--_dot-tile);
  mask-image: var(--_dot-tile);
  -webkit-mask-position: 0 0;
  mask-position: 0 0;
  -webkit-mask-size: 12px 12px;
  mask-size: 12px 12px;
  -webkit-mask-repeat: repeat;
  mask-repeat: repeat;
}

/* Organic multi-lobe cluster clouds revealing prismatic halftone dot patches (zero whitewashed circles) */
.akari-loading-bar__laser {
  display: block;
  position: absolute;
  inset: 0;
  pointer-events: none;
  will-change: transform, opacity;
}

.akari-loading-bar__laser--a {
  background:
    radial-gradient(
      24% 14% at 15% 12%,
      color-mix(in oklab, var(--_laser-cyan) 62%, transparent) 0%,
      color-mix(in oklab, var(--_laser-mint) 40%, transparent) 38%,
      transparent 78%
    ),
    radial-gradient(
      14% 20% at 22% 20%,
      color-mix(in oklab, var(--_laser-mint) 48%, transparent) 0%,
      transparent 74%
    ),
    radial-gradient(
      22% 16% at 86% 22%,
      color-mix(in oklab, var(--_laser-violet) 58%, transparent) 0%,
      color-mix(in oklab, var(--_laser-cyan) 36%, transparent) 40%,
      transparent 78%
    ),
    radial-gradient(
      24% 16% at 20% 84%,
      color-mix(in oklab, var(--_laser-mint) 54%, transparent) 0%,
      color-mix(in oklab, var(--_laser-cyan) 32%, transparent) 42%,
      transparent 78%
    ),
    radial-gradient(
      20% 18% at 82% 78%,
      color-mix(in oklab, var(--_laser-violet) 56%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 34%, transparent) 42%,
      transparent 78%
    );
  animation: akari-loading-laser-a 3.4s cubic-bezier(0.22, 0.61, 0.36, 1) -0.38s infinite;
}

.akari-loading-bar__laser--b {
  background:
    radial-gradient(
      28% 12% at 48% 8%,
      color-mix(in oklab, var(--_laser-gold) 58%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 36%, transparent) 42%,
      transparent 78%
    ),
    radial-gradient(
      16% 24% at 10% 52%,
      color-mix(in oklab, var(--_laser-magenta) 58%, transparent) 0%,
      color-mix(in oklab, var(--_laser-violet) 36%, transparent) 42%,
      transparent 78%
    ),
    radial-gradient(
      17% 22% at 90% 56%,
      color-mix(in oklab, var(--_laser-cyan) 56%, transparent) 0%,
      color-mix(in oklab, var(--_laser-mint) 34%, transparent) 42%,
      transparent 78%
    ),
    radial-gradient(
      24% 14% at 60% 88%,
      color-mix(in oklab, var(--_laser-gold) 54%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 32%, transparent) 42%,
      transparent 78%
    );
  animation: akari-loading-laser-b 4.2s cubic-bezier(0.22, 0.61, 0.36, 1) -1.65s infinite;
}

.akari-loading-bar__laser--c {
  background:
    radial-gradient(
      22% 13% at 32% 16%,
      color-mix(in oklab, var(--_laser-cyan) 50%, transparent) 0%,
      color-mix(in oklab, var(--_laser-violet) 30%, transparent) 44%,
      transparent 78%
    ),
    radial-gradient(
      22% 13% at 72% 14%,
      color-mix(in oklab, var(--_laser-magenta) 50%, transparent) 0%,
      color-mix(in oklab, var(--_laser-gold) 30%, transparent) 44%,
      transparent 78%
    ),
    radial-gradient(
      18% 20% at 76% 48%,
      color-mix(in oklab, var(--_laser-mint) 44%, transparent) 0%,
      color-mix(in oklab, var(--_laser-cyan) 26%, transparent) 44%,
      transparent 76%
    );
  animation: akari-loading-laser-a 3.9s cubic-bezier(0.22, 0.61, 0.36, 1) -2.45s infinite;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-loading-bar__laser--a {
  background:
    radial-gradient(
      24% 14% at 15% 12%,
      color-mix(in oklab, var(--_laser-cyan) 72%, transparent) 0%,
      color-mix(in oklab, var(--_laser-mint) 46%, transparent) 38%,
      transparent 78%
    ),
    radial-gradient(
      14% 20% at 22% 20%,
      color-mix(in oklab, var(--_laser-mint) 56%, transparent) 0%,
      transparent 74%
    ),
    radial-gradient(
      22% 16% at 86% 22%,
      color-mix(in oklab, var(--_laser-violet) 68%, transparent) 0%,
      color-mix(in oklab, var(--_laser-cyan) 44%, transparent) 40%,
      transparent 78%
    ),
    radial-gradient(
      24% 16% at 20% 84%,
      color-mix(in oklab, var(--_laser-mint) 64%, transparent) 0%,
      color-mix(in oklab, var(--_laser-cyan) 38%, transparent) 42%,
      transparent 78%
    ),
    radial-gradient(
      20% 18% at 82% 78%,
      color-mix(in oklab, var(--_laser-violet) 66%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 42%, transparent) 42%,
      transparent 78%
    );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-loading-bar__laser--b {
  background:
    radial-gradient(
      28% 12% at 48% 8%,
      color-mix(in oklab, var(--_laser-gold) 68%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 44%, transparent) 42%,
      transparent 78%
    ),
    radial-gradient(
      16% 24% at 10% 52%,
      color-mix(in oklab, var(--_laser-magenta) 68%, transparent) 0%,
      color-mix(in oklab, var(--_laser-violet) 44%, transparent) 42%,
      transparent 78%
    ),
    radial-gradient(
      17% 22% at 90% 56%,
      color-mix(in oklab, var(--_laser-cyan) 66%, transparent) 0%,
      color-mix(in oklab, var(--_laser-mint) 42%, transparent) 42%,
      transparent 78%
    ),
    radial-gradient(
      24% 14% at 60% 88%,
      color-mix(in oklab, var(--_laser-gold) 64%, transparent) 0%,
      color-mix(in oklab, var(--_laser-magenta) 40%, transparent) 42%,
      transparent 78%
    );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-loading-bar__laser--c {
  background:
    radial-gradient(
      22% 13% at 32% 16%,
      color-mix(in oklab, var(--_laser-cyan) 60%, transparent) 0%,
      color-mix(in oklab, var(--_laser-violet) 38%, transparent) 44%,
      transparent 78%
    ),
    radial-gradient(
      22% 13% at 72% 14%,
      color-mix(in oklab, var(--_laser-magenta) 60%, transparent) 0%,
      color-mix(in oklab, var(--_laser-gold) 38%, transparent) 44%,
      transparent 78%
    ),
    radial-gradient(
      18% 20% at 76% 48%,
      color-mix(in oklab, var(--_laser-mint) 52%, transparent) 0%,
      color-mix(in oklab, var(--_laser-cyan) 32%, transparent) 44%,
      transparent 76%
    );
}

/*
 * Before host scripts run, nothing drives the bar: when rendered on the
 * server with `booting`, it shows after a short delay and creeps forward.
 */
.akari-loading-bar[data-booting] {
  animation: akari-loading-bar-show 1ms 120ms forwards;
}

.akari-loading-bar[data-booting] .akari-loading-bar__indicator {
  animation: akari-loading-bar-boot 12s cubic-bezier(0.1, 0.6, 0.3, 1) forwards;
}

.akari-loading-bar[data-booting] .akari-loading-bar__comet-rail {
  animation: akari-loading-bar-boot-comet 12s cubic-bezier(0.1, 0.6, 0.3, 1) forwards;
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

@keyframes akari-loading-bar-boot-comet {
  from {
    transform: translate3d(5%, 0, 0);
  }
  to {
    transform: translate3d(60%, 0, 0);
  }
}

@keyframes akari-loading-bar-still {
  to {
    transform: scaleX(0.3);
  }
}

@keyframes akari-loading-radiate-near {
  0%,
  100% {
    transform: translate3d(-12%, 6%, 0) scale(0.98);
    opacity: 0.56;
  }
  36% {
    transform: translate3d(12%, -8%, 0) scale(1.04);
    opacity: 0.94;
  }
  70% {
    transform: translate3d(-7%, -10%, 0) scale(1.01);
    opacity: 0.7;
  }
}

@keyframes akari-loading-radiate-far {
  0% {
    transform: translate3d(-22%, 12%, 0) scale(0.92, 0.9);
    opacity: 0.16;
  }
  26% {
    transform: translate3d(-7%, 3%, 0) scale(0.99, 0.99);
    opacity: 0.8;
  }
  58% {
    transform: translate3d(9%, -7%, 0) scale(1.06, 1.08);
    opacity: 0.7;
  }
  86% {
    transform: translate3d(20%, -14%, 0) scale(1.11, 1.13);
    opacity: 0.18;
  }
  100% {
    transform: translate3d(24%, -17%, 0) scale(1.13, 1.15);
    opacity: 0.12;
  }
}

@keyframes akari-loading-laser-a {
  0% {
    transform: translate3d(0, 4px, 0) scale(0.86, 0.84);
    opacity: 0;
  }
  16% {
    transform: translate3d(-3px, -1px, 0) scale(0.98, 0.98);
    opacity: 0.98;
  }
  34% {
    transform: translate3d(3px, -4px, 0) scale(1.03, 1.04);
    opacity: 0.72;
  }
  47% {
    transform: translate3d(0, -6px, 0) scale(1.05, 1.06);
    opacity: 0;
  }
  49% {
    transform: translate3d(0, 4px, 0) scale(-0.86, 0.84);
    opacity: 0;
  }
  65% {
    transform: translate3d(3px, -1px, 0) scale(-0.98, 0.98);
    opacity: 0.98;
  }
  83% {
    transform: translate3d(-3px, -4px, 0) scale(-1.03, 1.04);
    opacity: 0.72;
  }
  97%,
  100% {
    transform: translate3d(0, -6px, 0) scale(-1.05, 1.06);
    opacity: 0;
  }
}

@keyframes akari-loading-laser-b {
  0% {
    transform: translate3d(0, 4px, 0) scale(0.86, 0.84);
    opacity: 0;
  }
  17% {
    transform: translate3d(3px, -1px, 0) scale(0.98, 0.98);
    opacity: 0.94;
  }
  35% {
    transform: translate3d(-3px, -4px, 0) scale(1.03, 1.04);
    opacity: 0.68;
  }
  47% {
    transform: translate3d(0, -6px, 0) scale(1.05, 1.06);
    opacity: 0;
  }
  49% {
    transform: translate3d(0, 4px, 0) scale(-0.86, -0.84);
    opacity: 0;
  }
  66% {
    transform: translate3d(-3px, -1px, 0) scale(-0.98, -0.98);
    opacity: 0.94;
  }
  84% {
    transform: translate3d(3px, -4px, 0) scale(-1.03, -1.04);
    opacity: 0.68;
  }
  97%,
  100% {
    transform: translate3d(0, -6px, 0) scale(-1.05, -1.06);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-loading-bar,
  .akari-loading-bar[data-visible],
  .akari-loading-bar[data-flowing]:not([data-visible]):not([data-booting]),
  .akari-loading-bar__indicator,
  .akari-loading-bar__comet-rail,
  .akari-loading-bar__aura-stage,
  .akari-loading-bar__dot-stage {
    transition: none;
  }

  .akari-loading-bar[data-booting] .akari-loading-bar__indicator {
    animation: akari-loading-bar-still 1ms forwards;
  }

  .akari-loading-bar[data-booting] .akari-loading-bar__comet-rail,
  .akari-loading-bar__aura-glow--near,
  .akari-loading-bar__aura-glow--far,
  .akari-loading-bar__laser--a,
  .akari-loading-bar__laser--b,
  .akari-loading-bar__laser--c {
    animation: none;
  }

  .akari-loading-bar__dot-mask,
  .akari-loading-bar__aura-glow--far {
    display: none;
  }

  .akari-loading-bar__aura-glow--near {
    opacity: 0.32;
  }
}

@media (forced-colors: active) {
  .akari-loading-bar__indicator,
  .akari-loading-bar[data-type='luminous'] .akari-loading-bar__indicator,
  .akari-loading-bar[data-laser-field] .akari-loading-bar__indicator {
    background: Highlight;
    box-shadow: none;
  }

  .akari-loading-bar__track,
  .akari-loading-bar__comet-rail,
  .akari-loading-bar__field {
    display: none;
  }
}
</style>
