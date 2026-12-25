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
    :data-akari-energy="presetVariant === 'luminous' ? '' : undefined"
    :data-akari-lit="isLuminous ? 'custom' : undefined"
    :aria-label="ariaLabel"
    :aria-keyshortcuts="shortcutKeys"
    :aria-expanded="isOpen"
    aria-haspopup="dialog"
    @click="onClick"
  >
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
  border: 1px solid var(--md-sys-color-outline-variant);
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
    --akari-prismatic-boost var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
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
  opacity: 0;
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
  border-color: var(--md-sys-color-outline);
  background-color: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
}

.akari-search-trigger:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.akari-search-trigger[data-preset-variant='luminous'] {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-prismatic-angle: 132deg;
  --akari-prismatic-boost: 0;
  --_prism-violet: var(--akari-prism-violet, #8b5cf6);
  --_prism-cyan: var(--akari-prism-cyan, #22d3ee);
  --_prism-magenta: var(--akari-prism-magenta, #e879f9);
  --_prism-gold: var(--akari-prism-gold, #fbbf24);
  border-color: transparent;
  background-color: transparent;
  background-image:
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 8%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 7%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      var(--akari-prismatic-angle, 132deg) var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) calc(34% + var(--akari-prismatic-boost, 0) * 38%), transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) calc(32% + var(--akari-prismatic-boost, 0) * 40%), transparent) 34%,
      color-mix(in oklab, var(--_prism-magenta) calc(34% + var(--akari-prismatic-boost, 0) * 38%), transparent) 68%,
      color-mix(in oklab, var(--_prism-gold) calc(26% + var(--akari-prismatic-boost, 0) * 38%), transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  color: var(--md-sys-color-on-surface);
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 82%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-violet) 8%, var(--md-sys-color-shadow, #000) 6%),
    0 5px 16px -6px color-mix(in oklab, var(--_prism-violet) 20%, transparent),
    0 2px 12px -5px color-mix(in oklab, var(--_prism-cyan) 16%, transparent);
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
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 26%), transparent) 0%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 17%), transparent) 38%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 8%), transparent) 70%,
      transparent 100%
    ),
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 8%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 7%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      var(--akari-prismatic-angle, 132deg) var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) calc(34% + var(--akari-prismatic-boost, 0) * 38%), transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) calc(32% + var(--akari-prismatic-boost, 0) * 40%), transparent) 34%,
      color-mix(in oklab, var(--_prism-magenta) calc(34% + var(--akari-prismatic-boost, 0) * 38%), transparent) 68%,
      color-mix(in oklab, var(--_prism-gold) calc(26% + var(--akari-prismatic-boost, 0) * 38%), transparent) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 180px) calc(var(--akari-light-y, -999px) - 180px),
    0 0,
    0 0;
  background-size:
    360px 360px,
    100% 100%,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, border-box;
  background-clip: padding-box, padding-box, border-box;
}

.akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible) {
  --akari-prismatic-angle: 168deg;
  --akari-prismatic-boost: 1;
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 90%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-magenta) 10%, var(--md-sys-color-shadow, #000) 6%),
    0 8px 22px -6px color-mix(in oklab, var(--_prism-violet) 32%, transparent),
    0 3px 16px -5px color-mix(in oklab, var(--_prism-cyan) 28%, transparent);
}

.akari-search-trigger[data-preset-variant='luminous']:active {
  --akari-prismatic-angle: 152deg;
  --akari-prismatic-boost: 0.72;
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--_prism-violet) 12%, var(--md-sys-color-shadow, #000) 10%),
    0 3px 10px -4px color-mix(in oklab, var(--_prism-violet) 26%, transparent),
    0 1px 8px -4px color-mix(in oklab, var(--_prism-magenta) 20%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous'] {
  background-color: transparent;
  background-image:
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 14%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 12%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 13%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    linear-gradient(
      var(--akari-prismatic-angle, 132deg) var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) calc(42% + var(--akari-prismatic-boost, 0) * 40%), transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) calc(40% + var(--akari-prismatic-boost, 0) * 42%), transparent) 34%,
      color-mix(in oklab, var(--_prism-magenta) calc(42% + var(--akari-prismatic-boost, 0) * 40%), transparent) 68%,
      color-mix(in oklab, var(--_prism-gold) calc(30% + var(--akari-prismatic-boost, 0) * 38%), transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 22%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 46%, transparent),
    0 5px 18px -6px color-mix(in oklab, var(--_prism-violet) 26%, transparent),
    0 2px 12px -5px color-mix(in oklab, var(--_prism-cyan) 20%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous'][data-akari-lit-hover] {
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 32%), transparent) 0%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 21%), transparent) 38%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 10%), transparent) 70%,
      transparent 100%
    ),
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 14%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 12%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 13%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    linear-gradient(
      var(--akari-prismatic-angle, 132deg) var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) calc(42% + var(--akari-prismatic-boost, 0) * 40%), transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) calc(40% + var(--akari-prismatic-boost, 0) * 42%), transparent) 34%,
      color-mix(in oklab, var(--_prism-magenta) calc(42% + var(--akari-prismatic-boost, 0) * 40%), transparent) 68%,
      color-mix(in oklab, var(--_prism-gold) calc(30% + var(--akari-prismatic-boost, 0) * 38%), transparent) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 180px) calc(var(--akari-light-y, -999px) - 180px),
    0 0,
    0 0;
  background-size:
    360px 360px,
    100% 100%,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, border-box;
  background-clip: padding-box, padding-box, border-box;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous']:is(:hover, :focus-visible) {
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 30%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 50%, transparent),
    0 8px 24px -6px color-mix(in oklab, var(--_prism-violet) 38%, transparent),
    0 3px 16px -5px color-mix(in oklab, var(--_prism-cyan) 30%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-trigger[data-preset-variant='luminous']:active {
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1px 1.5px color-mix(in oklab, #000000 54%, transparent),
    0 3px 12px -4px color-mix(in oklab, var(--_prism-violet) 30%, transparent),
    0 1px 8px -4px color-mix(in oklab, var(--_prism-magenta) 22%, transparent);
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
  border: 1px solid var(--md-sys-color-outline);
  border-radius: var(--md-sys-shape-corner-full);
  background-color: transparent;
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
  .akari-search-trigger__kbd {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-search-trigger[data-preset-variant='luminous'] {
    border-color: ButtonBorder;
    background-image: none;
    background-color: ButtonFace;
    color: ButtonText;
    box-shadow: none;
  }
}
</style>
