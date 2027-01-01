<script lang="ts">
import type { AkariSearchDockVariant, AkariSearchTriggerRole } from './types'

export interface SearchTriggerProps {
  role?: AkariSearchTriggerRole
  placeholder?: string
  showShortcut?: boolean
  lit?: boolean
}
</script>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import '@m3e/web/icon'
import '@m3e/icons/outlined/search'

import { useComponentI18n, useUiVariant } from '../core'
import { SEARCH_DOCK_VARIANTS } from './dock'
import { SEARCH_LOCALES } from './i18n'
import { useSearch } from './useSearch'

const props = withDefaults(defineProps<SearchTriggerProps>(), {
  role: 'home',
  showShortcut: true,
})

const { t } = useComponentI18n('search', SEARCH_LOCALES)
const search = useSearch()
const dockVariant = useUiVariant(
  'SearchDock',
  {} as { variant?: AkariSearchDockVariant },
  { variant: 'bar' as AkariSearchDockVariant },
  { variant: SEARCH_DOCK_VARIANTS },
)
const presetVariant = computed(() =>
  props.role === 'home' ? dockVariant.value.variant : undefined,
)
const isLuminous = computed(() => props.lit || presetVariant.value === 'luminous')
const { isOpen, openSearch, setActiveTrigger, setTrigger } = search
const trigger = ref<HTMLButtonElement | null>(null)

const shortcutLabel = ref('⌘K')

const label = computed(
  () => props.placeholder?.trim() || search.placeholder.value?.trim() || t('placeholder'),
)

const shortcut = computed(() => search.shortcut.value)

const shortcutKeys = computed(() =>
  shortcut.value
    ? `Meta+${shortcut.value.toUpperCase()} Control+${shortcut.value.toUpperCase()}`
    : undefined,
)

const ariaLabel = computed(() =>
  shortcut.value
    ? t('shortcutLabel', {
        label: label.value,
        shortcut: shortcutLabel.value,
      })
    : label.value,
)

function onClick(): void {
  setActiveTrigger(props.role)
  openSearch()
}

onMounted(() => {
  setTrigger(trigger.value, props.role)

  if (typeof navigator !== 'undefined' && !/(Mac|iPhone|iPad)/.test(navigator.userAgent)) {
    shortcutLabel.value = 'Ctrl K'
  }
})

onUnmounted(() => setTrigger(null, props.role))
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="akari-search-trigger"
    :data-role="props.role"
    :data-preset-variant="presetVariant"
    :data-akari-energy="isLuminous ? '' : undefined"
    :data-akari-lit="isLuminous ? 'custom' : undefined"
    :aria-label="ariaLabel"
    :aria-keyshortcuts="shortcutKeys"
    :aria-expanded="isOpen"
    aria-haspopup="dialog"
    @click="onClick"
  >
    <span
      v-if="isLuminous"
      class="akari-search-trigger__field"
      data-akari-ghost-skip
      aria-hidden="true"
    >
      <span class="akari-search-trigger__field-mask">
        <span class="akari-search-trigger__field-glow"></span>
      </span>
    </span>
    <span
      v-if="isLuminous"
      class="akari-search-trigger__laser"
      data-akari-ghost-skip
      aria-hidden="true"
    >
      <span class="akari-search-trigger__laser-glow"></span>
    </span>
    <m3e-icon name="search"></m3e-icon>
    <span class="akari-search-trigger__label">
      {{ label }}
    </span>
    <!--
      Kept mounted and folded instead of removed: the dock drops the shortcut
      when it lands, and a freshly mounted badge would pop in at full width and
      shove the row sideways on the way home.
    -->
    <kbd
      v-if="shortcut"
      class="akari-search-trigger__kbd"
      :data-off="props.showShortcut ? undefined : ''"
      :aria-hidden="props.showShortcut ? undefined : 'true'"
    >
      {{ shortcutLabel }}
    </kbd>
  </button>
</template>

<style scoped>
.akari-search-trigger {
  display: inline-flex;
  /*
   * Its width is its own, never taken by the title: the app bar measures
   * the title's room against the actions, and a search field giving way
   * to the title would hand that room back and forth with it.
   */
  flex: none;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  width: clamp(180px, 22vw, 300px);
  height: 40px;
  padding-inline: var(--md-sys-measurement-space150, 12px);
  border: 1px solid transparent;
  border-radius: var(--md-sys-shape-corner-full);
  background-color: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  font: inherit;
  font-size: 0.875rem;
  text-align: start;
  overflow: hidden;
  cursor: pointer;
  /*
   * Every size below is a length, so moving between breakpoints, down to
   * the round icon button, eases instead of jumping.
   */
  transition:
    background-color var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    border-color var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    color var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    --akari-prismatic-angle var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    --akari-prismatic-boost 220ms cubic-bezier(0.22, 1, 0.36, 1),
    transform var(--md-sys-motion-spring-fast-spatial, 320ms cubic-bezier(0.38, 1.21, 0.22, 1)),
    font-size var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    width var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    padding var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    padding-inline var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    border-width var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    margin-inline var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    gap var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

/*
 * The docked copy lives on the page, so the app bar can hand this field's
 * width back to the title and tabs. Its box stays in the actions row while
 * it collapses (the negative margin absorbs the row's gap); the box eases
 * open again while the copy flies home.
 */
.akari-search-trigger[data-dock-slot-away] {
  width: 0 !important;
  min-width: 0;
  padding-inline: 0;
  border-width: 0;
  margin-inline-end: calc(-1 * var(--_gap, 8px));
  overflow: hidden;
  opacity: 0;
}

.akari-search-trigger[data-dock-slot-away] .akari-search-trigger__field,
.akari-search-trigger[data-dock-slot-away] .akari-search-trigger__laser {
  display: none;
}

.akari-search-trigger[data-dock-slot-instant] {
  transition: none;
}

/*
 * While the copy is away this button keeps only its measured slot; visibility
 * keeps it out of the tab order until the copy lands and the slot is restored.
 */
.akari-search-trigger[data-dock-hidden] {
  visibility: hidden;
}

.akari-search-trigger:hover {
  border-color: transparent;
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-on-surface) 8%,
    var(--md-sys-color-surface-container-high)
  );
  color: var(--md-sys-color-on-surface);
}

.akari-search-trigger:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away]) {
  position: relative;
  isolation: isolate;
  overflow: visible;
}

.akari-search-trigger:is([data-preset-variant='luminous'], [data-role='dock'][data-akari-lit='custom']) {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --_prism-cyan: var(--akari-prism-cyan, var(--akari-energy-cyan, var(--md-sys-color-primary, #6750a4)));
  --_prism-violet: var(--akari-prism-violet, var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)));
  --_prism-magenta: var(--akari-prism-magenta, var(--akari-energy-spark, var(--md-sys-color-tertiary, #7d5260)));
  --_prism-gold: var(--akari-prism-gold, var(--akari-energy-shift, var(--md-sys-color-tertiary, #7d5260)));
  --_prism-mint: var(--akari-prism-mint, var(--akari-energy-cyan, var(--md-sys-color-secondary, #625b71)));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger:is([data-preset-variant='luminous'], [data-role='dock'][data-akari-lit='custom']) {
  --akari-energy-source: var(--md-sys-color-primary, #d0bcff);
}

.akari-search-trigger[data-preset-variant='luminous'] {
  --akari-prismatic-angle: 132deg;
  --akari-prismatic-boost: 0;
  border-width: 1.5px;
  border-color: transparent;
  padding-inline: calc(var(--md-sys-measurement-space150, 12px) - 0.5px);
  background-color: transparent;
  background-image:
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 4.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 3.5%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 4%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 56%, var(--_prism-cyan) 14%) 0%,
      color-mix(in oklab, var(--_prism-violet) 16%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  color: var(--md-sys-color-on-surface);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 78%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-violet) 4%, var(--md-sys-color-shadow, #000) 6%),
    0 4px 14px -6px color-mix(in oklab, var(--_prism-violet) 12%, transparent),
    0 2px 10px -5px color-mix(in oklab, var(--_prism-cyan) 10%, transparent);
}

.akari-search-trigger[data-preset-variant='luminous'][data-akari-lit-hover] {
  --_lit-shift: color-mix(
    in oklab,
    var(--_prism-cyan),
    var(--akari-light-bleed, var(--akari-energy-shift)) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-spark: color-mix(
    in oklab,
    var(--_prism-magenta),
    var(--akari-light-bleed, var(--akari-energy-spark)) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 7.5%), transparent) 0%,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 6.3%), transparent) 28%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 3.8%), transparent) 56%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 1.4%), transparent) 80%,
      transparent 100%
    ),
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 4.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 3.5%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 4%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 56%, var(--_prism-cyan) 14%) 0%,
      color-mix(in oklab, var(--_prism-violet) 16%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 260px) calc(var(--akari-light-y, -999px) - 260px),
    0 0,
    0 0;
  background-size:
    520px 520px,
    100% 100%,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, border-box;
  background-clip: padding-box, padding-box, border-box;
}

.akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible):not([data-dock-slot-away]) {
  --akari-prismatic-angle: 168deg;
  --akari-prismatic-boost: 1;
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.75px color-mix(in oklab, #ffffff 92%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-magenta) 7%, var(--md-sys-color-shadow, #000) 6%),
    0 10px 26px -6px color-mix(in oklab, var(--_prism-violet) 16%, var(--md-sys-color-shadow, #000) 10%),
    0 4px 16px -4px color-mix(in oklab, var(--_prism-cyan) 14%, transparent);
}

.akari-search-trigger[data-preset-variant='luminous']:focus-visible:not([data-akari-lit-hover]) {
  background-image:
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 4.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 3.5%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 4%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      var(--akari-prismatic-angle, 168deg) var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 78%, transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) 84%, transparent) 30%,
      color-mix(in oklab, var(--_prism-mint) 78%, transparent) 52%,
      color-mix(in oklab, var(--_prism-gold) 82%, transparent) 74%,
      color-mix(in oklab, var(--_prism-magenta) 80%, transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
}

.akari-search-trigger[data-preset-variant='luminous']:active:not([data-dock-slot-away]) {
  --akari-prismatic-angle: 152deg;
  --akari-prismatic-boost: 0.78;
  transform: scale(0.992);
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--_prism-violet) 10%, var(--md-sys-color-shadow, #000) 9%),
    0 3px 10px -4px color-mix(in oklab, var(--_prism-violet) 22%, transparent),
    0 1px 8px -4px color-mix(in oklab, var(--_prism-magenta) 18%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous'] {
  background-color: transparent;
  background-image:
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 8.5%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 7%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 28%, var(--_prism-cyan) 16%) 0%,
      color-mix(in oklab, var(--_prism-violet) 18%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 44%, transparent),
    0 4px 16px -6px color-mix(in oklab, var(--_prism-violet) 14%, #000000 18%),
    0 2px 10px -5px color-mix(in oklab, var(--_prism-cyan) 12%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous'][data-akari-lit-hover] {
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 10%), transparent) 0%,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 8.4%), transparent) 28%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 5%), transparent) 56%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 1.8%), transparent) 80%,
      transparent 100%
    ),
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 8.5%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 7%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 28%, var(--_prism-cyan) 16%) 0%,
      color-mix(in oklab, var(--_prism-violet) 18%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 260px) calc(var(--akari-light-y, -999px) - 260px),
    0 0,
    0 0;
  background-size:
    520px 520px,
    100% 100%,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, border-box;
  background-clip: padding-box, padding-box, border-box;
}

/* Cursor-directional soft pearlescent rim light + outward volumetric bloom on luminous hover/focus */
.akari-search-trigger:is([data-preset-variant='luminous'], [data-role='dock'][data-akari-lit='custom'])
  :is(m3e-icon, .akari-search-trigger__label, .akari-search-trigger__kbd) {
  position: relative;
  z-index: 1;
}

.akari-search-trigger__laser {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-edge-x: inherit;
  --akari-light-edge-y: inherit;
  --akari-light-soft: inherit;
  position: absolute;
  inset: -1.5px;
  z-index: 2;
  border-radius: inherit;
  padding: 1.5px;
  container-type: size;
  pointer-events: none;
  overflow: hidden;
  opacity: 0;
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  transition: opacity 240ms cubic-bezier(0.2, 0, 0, 1);
}

.akari-search-trigger__laser-glow {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-edge-x: inherit;
  --akari-light-edge-y: inherit;
  --akari-light-soft: inherit;
  position: absolute;
  left: 50%;
  top: 50%;
  width: 312px;
  height: 112cqh;
  transform: translate3d(-50%, -50%, 0);
  pointer-events: none;
  background-image:
    radial-gradient(
      ellipse closest-side at 30% 50%,
      color-mix(in oklab, color-mix(in oklab, #ffffff 14%, var(--_prism-cyan)) 46%, transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) 32%, transparent) 40%,
      color-mix(in oklab, var(--_prism-mint) 16%, transparent) 74%,
      transparent 96%
    ),
    radial-gradient(
      ellipse closest-side at 50% 50%,
      color-mix(in oklab, var(--_prism-violet) 34%, transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) 22%, transparent) 54%,
      transparent 96%
    ),
    radial-gradient(
      ellipse closest-side at 70% 50%,
      color-mix(in oklab, var(--_prism-gold) 26%, transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) 18%, transparent) 52%,
      transparent 96%
    );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger:is([data-preset-variant='luminous'], [data-role='dock'][data-akari-lit='custom'])
  .akari-search-trigger__laser-glow {
  background-image:
    radial-gradient(
      ellipse closest-side at 30% 50%,
      color-mix(in oklab, color-mix(in oklab, #ffffff 18%, var(--_prism-cyan)) 52%, transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) 36%, transparent) 40%,
      color-mix(in oklab, var(--_prism-mint) 20%, transparent) 74%,
      transparent 96%
    ),
    radial-gradient(
      ellipse closest-side at 50% 50%,
      color-mix(in oklab, var(--_prism-violet) 38%, transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) 24%, transparent) 54%,
      transparent 96%
    ),
    radial-gradient(
      ellipse closest-side at 70% 50%,
      color-mix(in oklab, var(--_prism-gold) 30%, transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) 20%, transparent) 52%,
      transparent 96%
    );
}

.akari-search-trigger:is(:hover, :focus-visible)[data-akari-lit-hover] .akari-search-trigger__laser-glow {
  will-change: transform;
}

.akari-search-trigger[data-akari-lit-hover] .akari-search-trigger__laser-glow {
  left: 1.5px;
  top: 0;
  transform: translate3d(
    calc(var(--akari-light-x, 0px) - 50%),
    calc(
      clamp(
        1.5px,
        50cqh + (var(--akari-light-y, 20px) + 1.5px - 50cqh) * 2,
        100cqh - 1.5px
      ) - 50%
    ),
    0
  );
}

.akari-search-trigger__field {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-edge-x: inherit;
  --akari-light-edge-y: inherit;
  --akari-light-soft: inherit;
  position: absolute;
  inset: -19.5px;
  z-index: 0;
  border-radius: 9999px;
  container-type: size;
  pointer-events: none;
  opacity: 0;
  transition: opacity 260ms cubic-bezier(0.2, 0, 0, 1);
}

.akari-search-trigger__field-mask {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-edge-x: inherit;
  --akari-light-edge-y: inherit;
  --akari-light-soft: inherit;
  position: absolute;
  inset: 0;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
  mask-image:
    radial-gradient(
      circle 50cqh at 100% 50%,
      transparent 0,
      transparent calc(50cqh - 18.75px),
      #000 calc(50cqh - 18px),
      rgb(0 0 0 / 0.68) calc(50cqh - 14px),
      rgb(0 0 0 / 0.30) calc(50cqh - 9px),
      rgb(0 0 0 / 0.08) calc(50cqh - 4px),
      transparent 50cqh
    ),
    linear-gradient(
      to bottom,
      transparent 0,
      rgb(0 0 0 / 0.08) 4px,
      rgb(0 0 0 / 0.30) 9px,
      rgb(0 0 0 / 0.68) 14px,
      #000 18px,
      transparent 18.75px,
      transparent calc(100% - 18.75px),
      #000 calc(100% - 18px),
      rgb(0 0 0 / 0.68) calc(100% - 14px),
      rgb(0 0 0 / 0.30) calc(100% - 9px),
      rgb(0 0 0 / 0.08) calc(100% - 4px),
      transparent 100%
    ),
    radial-gradient(
      circle 50cqh at 0% 50%,
      transparent 0,
      transparent calc(50cqh - 18.75px),
      #000 calc(50cqh - 18px),
      rgb(0 0 0 / 0.68) calc(50cqh - 14px),
      rgb(0 0 0 / 0.30) calc(50cqh - 9px),
      rgb(0 0 0 / 0.08) calc(50cqh - 4px),
      transparent 50cqh
    );
  mask-position: left top, 50cqh top, right top;
  mask-size: 50cqh 100%, calc(100% - 100cqh) 100%, 50cqh 100%;
  mask-repeat: no-repeat;
}

.akari-search-trigger__field-glow {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-edge-x: inherit;
  --akari-light-edge-y: inherit;
  --akari-light-soft: inherit;
  position: absolute;
  left: 50%;
  top: 50%;
  width: 288px;
  height: calc(100cqh - 12px);
  transform: translate3d(-50%, -50%, 0);
  pointer-events: none;
  background-image:
    radial-gradient(
      ellipse closest-side at 30% 50%,
      color-mix(in oklab, var(--_prism-cyan) 30%, transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) 18%, transparent) 40%,
      color-mix(in oklab, var(--_prism-mint) 9%, transparent) 74%,
      transparent 96%
    ),
    radial-gradient(
      ellipse closest-side at 50% 50%,
      color-mix(in oklab, var(--_prism-violet) 26%, transparent) 0%,
      color-mix(in oklab, var(--_prism-violet) 16%, transparent) 38%,
      color-mix(in oklab, var(--_prism-magenta) 8%, transparent) 76%,
      transparent 96%
    ),
    radial-gradient(
      ellipse closest-side at 70% 50%,
      color-mix(in oklab, var(--_prism-gold) 22%, transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 38%,
      color-mix(in oklab, var(--_prism-violet) 5%, transparent) 78%,
      transparent 96%
    );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger:is([data-preset-variant='luminous'], [data-role='dock'][data-akari-lit='custom'])
  .akari-search-trigger__field-glow {
  background-image:
    radial-gradient(
      ellipse closest-side at 30% 50%,
      color-mix(in oklab, var(--_prism-cyan) 34%, transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) 22%, transparent) 40%,
      color-mix(in oklab, var(--_prism-mint) 11%, transparent) 74%,
      transparent 96%
    ),
    radial-gradient(
      ellipse closest-side at 50% 50%,
      color-mix(in oklab, var(--_prism-violet) 30%, transparent) 0%,
      color-mix(in oklab, var(--_prism-violet) 19%, transparent) 38%,
      color-mix(in oklab, var(--_prism-magenta) 10%, transparent) 76%,
      transparent 96%
    ),
    radial-gradient(
      ellipse closest-side at 70% 50%,
      color-mix(in oklab, var(--_prism-gold) 26%, transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) 16%, transparent) 38%,
      color-mix(in oklab, var(--_prism-violet) 6%, transparent) 78%,
      transparent 96%
    );
}

.akari-search-trigger:is(:hover, :focus-visible)[data-akari-lit-hover] .akari-search-trigger__field-glow {
  will-change: transform;
}

.akari-search-trigger[data-akari-lit-hover] .akari-search-trigger__field-glow {
  left: 19.5px;
  top: 0;
  transform: translate3d(
    calc(var(--akari-light-x, 0px) - 50%),
    calc(
      clamp(
        19.5px,
        50cqh + (var(--akari-light-y, 20px) + 19.5px - 50cqh) * 2,
        100cqh - 19.5px
      ) - 50%
    ),
    0
  );
}

.akari-search-trigger:is([data-preset-variant='luminous'], [data-role='dock'][data-akari-lit='custom']):is(:hover, :focus-visible)
  .akari-search-trigger__laser {
  opacity: 0.66;
  transition: opacity 160ms cubic-bezier(0.2, 0, 0, 1);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger:is([data-preset-variant='luminous'], [data-role='dock'][data-akari-lit='custom']):is(:hover, :focus-visible)
  .akari-search-trigger__laser {
  opacity: 0.72;
}

.akari-search-trigger:is([data-preset-variant='luminous'], [data-role='dock'][data-akari-lit='custom']):is(:hover, :focus-visible)
  .akari-search-trigger__field {
  opacity: 0.56;
  transition: opacity 180ms cubic-bezier(0.2, 0, 0, 1);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger:is([data-preset-variant='luminous'], [data-role='dock'][data-akari-lit='custom']):is(:hover, :focus-visible)
  .akari-search-trigger__field {
  opacity: 0.64;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible):not([data-dock-slot-away]) {
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.75px color-mix(in oklab, #ffffff 32%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 54%, transparent),
    0 12px 30px -6px color-mix(in oklab, var(--_prism-violet) 22%, #000000 42%),
    0 4px 18px -4px color-mix(in oklab, var(--_prism-cyan) 18%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous']:focus-visible:not([data-akari-lit-hover]) {
  background-image:
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 8.5%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 7%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    linear-gradient(
      var(--akari-prismatic-angle, 168deg) var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 86%, transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) 90%, transparent) 30%,
      color-mix(in oklab, var(--_prism-mint) 84%, transparent) 52%,
      color-mix(in oklab, var(--_prism-gold) 86%, transparent) 74%,
      color-mix(in oklab, var(--_prism-magenta) 86%, transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous']:active {
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1px 1.5px color-mix(in oklab, #000000 54%, transparent),
    0 3px 12px -4px color-mix(in oklab, var(--_prism-violet) 26%, transparent),
    0 1px 8px -4px color-mix(in oklab, var(--_prism-magenta) 20%, transparent);
}

.akari-search-trigger[data-preset-variant='luminous'] m3e-icon {
  color: color-mix(in oklab, var(--_prism-violet) 72%, var(--md-sys-color-on-surface));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous'] m3e-icon {
  color: color-mix(in oklab, var(--_prism-cyan) 62%, var(--md-sys-color-on-surface));
}

.akari-search-trigger[data-preset-variant='luminous'] .akari-search-trigger__kbd {
  border-color: color-mix(in oklab, var(--_prism-violet) 22%, transparent);
  background: color-mix(in oklab, var(--_prism-violet) 10%, var(--md-sys-color-surface-container-lowest, #fff) 40%);
  color: color-mix(in oklab, var(--_prism-violet) 42%, var(--md-sys-color-on-surface-variant));
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 60%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous'] .akari-search-trigger__kbd {
  border-color: color-mix(in oklab, var(--_prism-cyan) 24%, transparent);
  background: color-mix(in oklab, var(--_prism-violet) 18%, transparent);
  color: color-mix(in oklab, var(--_prism-cyan) 36%, var(--md-sys-color-on-surface));
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 20%, transparent);
}

.akari-search-trigger m3e-icon {
  flex: none;
  --m3e-icon-size: 20px;
}

.akari-search-trigger__label {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition:
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    max-width var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-search-trigger__kbd {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-inline-size: var(--md-sys-measurement-space350, 28px);
  max-inline-size: 6em;
  min-block-size: var(--md-sys-measurement-space250, 20px);
  padding-inline: var(--md-sys-measurement-space100, 8px);
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: var(--md-sys-shape-corner-full);
  background-color: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface-variant);
  font-family: inherit;
  font-size: var(--md-sys-typescale-label-small-font-size);
  font-weight: var(--md-sys-typescale-label-small-font-weight);
  line-height: var(--md-sys-typescale-label-small-line-height);
  letter-spacing: 0.5px;
  direction: ltr;
  unicode-bidi: isolate;
  white-space: nowrap;
  transition:
    color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    min-inline-size var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    max-inline-size var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    padding var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    border-width var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

.akari-search-trigger:hover .akari-search-trigger__kbd {
  color: var(--md-sys-color-on-surface);
}

/*
 * Folded, not removed: `showShortcut` can flip while the trigger is alive (the
 * dock hands the tag back to the bar, which always shows the badge), and the
 * width/opacity springs above need both states present to run.
 */
.akari-search-trigger__kbd[data-off] {
  min-inline-size: 0;
  max-inline-size: 0;
  padding-inline: 0;
  border-width: 0;
  opacity: 0;
}

@media (max-width: 1199px) {
  .akari-search-trigger {
    width: clamp(200px, 20vw, 260px);
  }
}

@media (max-width: 960px) {
  .akari-search-trigger {
    width: clamp(150px, 20vw, 200px);
  }

  .akari-search-trigger__kbd {
    min-inline-size: var(--md-sys-measurement-space300, 24px);
    padding-inline: var(--md-sys-measurement-space75, 6px);
  }
}

/*
 * A round icon button: the field narrows around its icon, the placeholder
 * fades and the shortcut folds away. The padding centres the 20px icon in
 * the 40px circle (inside its 1px border).
 */
@media (max-width: 767px) {
  .akari-search-trigger {
    width: 40px;
    gap: 0;
    padding-inline: 9px;
  }

  .akari-search-trigger[data-preset-variant='luminous'] {
    padding-inline: 8.5px;
  }

  /* Compact circular luminous trigger: elevated luminous shadow + 360° mouse-direction tracking. */
  .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away]) {
    box-shadow:
      inset 0 1px 0.75px color-mix(in oklab, #ffffff 88%, transparent),
      inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-violet) 6%, var(--md-sys-color-shadow, #000) 6%),
      0 8px 22px -6px color-mix(in oklab, var(--_prism-violet) 18%, var(--md-sys-color-shadow, #000) 10%),
      0 3px 12px -4px color-mix(in oklab, var(--_prism-cyan) 16%, transparent);
  }

  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away]) {
    box-shadow:
      inset 0 1px 0.75px color-mix(in oklab, #ffffff 28%, transparent),
      inset 0 -1.5px 2px color-mix(in oklab, #000000 50%, transparent),
      0 10px 26px -6px color-mix(in oklab, var(--_prism-violet) 22%, #000000 40%),
      0 4px 16px -4px color-mix(in oklab, var(--_prism-cyan) 18%, transparent);
  }

  .akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible):not([data-dock-slot-away]) {
    box-shadow:
      inset 0 1px 0.75px color-mix(in oklab, #ffffff 94%, transparent),
      inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-shadow, #000) 7%),
      0 12px 28px -6px color-mix(in oklab, var(--_prism-violet) 22%, var(--md-sys-color-shadow, #000) 12%),
      0 5px 18px -4px color-mix(in oklab, var(--_prism-cyan) 20%, transparent);
  }

  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible):not([data-dock-slot-away]) {
    box-shadow:
      inset 0 1px 0.75px color-mix(in oklab, #ffffff 34%, transparent),
      inset 0 -1.5px 2px color-mix(in oklab, #000000 56%, transparent),
      0 14px 32px -6px color-mix(in oklab, var(--_prism-violet) 26%, #000000 44%),
      0 5px 20px -4px color-mix(in oklab, var(--_prism-cyan) 24%, transparent);
  }

  .akari-search-trigger[data-preset-variant='luminous']:active:not([data-dock-slot-away]) {
    transform: scale(0.95);
  }

  .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away])
    .akari-search-trigger__laser {
    opacity: 0.48;
  }

  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away])
    .akari-search-trigger__laser {
    opacity: 0.58;
  }

  .akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible, [data-akari-lit-active]):not([data-dock-slot-away])
    .akari-search-trigger__laser {
    opacity: 0.78;
  }

  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible, [data-akari-lit-active]):not([data-dock-slot-away])
    .akari-search-trigger__laser {
    opacity: 0.86;
  }

  .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away])
    .akari-search-trigger__laser-glow,
  .akari-search-trigger[data-preset-variant='luminous'][data-akari-lit-hover]:not([data-dock-slot-away])
    .akari-search-trigger__laser-glow {
    left: 1.5px;
    top: 1.5px;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    transform: translate3d(
      calc(var(--akari-light-edge-x, 20px) - 50%),
      calc(var(--akari-light-edge-y, 4px) - 50%),
      0
    );
    background-image: radial-gradient(
      circle closest-side,
      color-mix(in oklab, color-mix(in oklab, #ffffff 18%, var(--_prism-cyan)) 58%, transparent) 0%,
      color-mix(in oklab, var(--_prism-violet) 42%, transparent) 38%,
      color-mix(in oklab, var(--_prism-magenta) 24%, transparent) 66%,
      color-mix(in oklab, var(--_prism-gold) 12%, transparent) 84%,
      transparent 100%
    );
  }

  .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away])
    .akari-search-trigger__field {
    inset: -14px;
    border-radius: 50%;
    opacity: 0.36;
  }

  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away])
    .akari-search-trigger__field {
    opacity: 0.46;
  }

  .akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible, [data-akari-lit-active]):not([data-dock-slot-away])
    .akari-search-trigger__field {
    opacity: 0.62;
  }

  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible, [data-akari-lit-active]):not([data-dock-slot-away])
    .akari-search-trigger__field {
    opacity: 0.72;
  }

  .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away])
    .akari-search-trigger__field-mask {
    mask-image: radial-gradient(
      circle closest-side at 50% 50%,
      transparent 0,
      transparent calc(50% - 14.75px),
      #000 calc(50% - 14px),
      rgb(0 0 0 / 0.58) calc(50% - 9px),
      rgb(0 0 0 / 0.2) calc(50% - 4px),
      transparent 100%
    );
    mask-position: center;
    mask-size: 100% 100%;
    mask-repeat: no-repeat;
  }

  .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away])
    .akari-search-trigger__field-glow,
  .akari-search-trigger[data-preset-variant='luminous'][data-akari-lit-hover]:not([data-dock-slot-away])
    .akari-search-trigger__field-glow {
    left: 14px;
    top: 14px;
    width: 68px;
    height: 68px;
    border-radius: 50%;
    transform: translate3d(
      calc(var(--akari-light-edge-x, 20px) - 50%),
      calc(var(--akari-light-edge-y, 4px) - 50%),
      0
    );
    background-image: radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-cyan) 40%, transparent) 0%,
      color-mix(in oklab, var(--_prism-violet) 28%, transparent) 44%,
      color-mix(in oklab, var(--_prism-magenta) 14%, transparent) 74%,
      transparent 100%
    );
  }

  .akari-search-trigger__label {
    opacity: 0;
  }

  .akari-search-trigger__kbd {
    min-inline-size: 0;
    max-inline-size: 0;
    padding-inline: 0;
    border-width: 0;
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-search-trigger,
  .akari-search-trigger__label,
  .akari-search-trigger__kbd,
  .akari-search-trigger__laser,
  .akari-search-trigger__field {
    transition: none;
  }

  .akari-search-trigger[data-preset-variant='luminous']:not([data-dock-slot-away]),
  .akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible, :active):not([data-dock-slot-away]) {
    transform: none;
  }

  .akari-search-trigger__laser-glow,
  .akari-search-trigger__field-glow,
  .akari-search-trigger[data-preset-variant='luminous'][data-akari-lit-hover]:not([data-dock-slot-away]) .akari-search-trigger__laser-glow,
  .akari-search-trigger[data-preset-variant='luminous'][data-akari-lit-hover]:not([data-dock-slot-away]) .akari-search-trigger__field-glow {
    transform: translate3d(-50%, -50%, 0);
  }
}

html[data-akari-gpu-tier='bad'] .akari-search-trigger .akari-search-trigger__laser,
html[data-akari-gpu-tier='bad'] .akari-search-trigger .akari-search-trigger__field {
  display: none;
  animation: none;
  will-change: auto;
}

@media (forced-colors: active) {
  .akari-search-trigger__field,
  .akari-search-trigger__laser {
    display: none;
  }

  .akari-search-trigger {
    border-color: ButtonBorder;
  }

  .akari-search-trigger__kbd {
    border-color: ButtonBorder;
  }

  .akari-search-trigger[data-preset-variant='luminous'] {
    border-color: ButtonBorder;
    background-image: none;
    background-color: ButtonFace;
    color: ButtonText;
    box-shadow: none;
  }
}
</style>
