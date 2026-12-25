<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

import { useOptionalSearchDock } from './useSearchDock'
import SearchDockField from './SearchDockField.vue'
import SearchTrigger from './SearchTrigger.vue'

const dock = useOptionalSearchDock()
const root = ref<HTMLElement | null>(null)

const surface = computed(() => {
  const style: Record<string, string> = {}
  if (dock?.background.value) {
    style['--akari-search-dock-background'] = dock.background.value
  }
  if (dock?.borderColor.value) {
    style['--akari-search-dock-border'] = dock.borderColor.value
  }
  return style
})

onMounted(() => dock?.setDockElement(root.value))
onUnmounted(() => dock?.setDockElement(null))
</script>

<template>
  <div
    v-if="dock"
    ref="root"
    class="akari-search-dock"
    :data-variant="dock.variant.value"
    :data-akari-energy="dock.variant.value === 'luminous' ? '' : undefined"
    :data-align="dock.align.value"
    :data-active="dock.active.value ? '' : undefined"
    :data-immersive="dock.immersive.value ? '' : undefined"
    :data-custom-background="dock.background.value ? '' : undefined"
    :data-custom-border="dock.borderColor.value ? '' : undefined"
    :data-shadow="dock.shadow.value ? undefined : 'off'"
    :data-elevation="
      dock.elevation.value === null ? undefined : String(dock.elevation.value)
    "
    :style="surface"
    :inert="!dock.active.value || dock.leaving.value"
    :aria-hidden="!dock.active.value || dock.leaving.value"
  >
    <SearchDockField v-if="dock.active.value && dock.immersive.value" />
    <SearchTrigger
      v-else
      role="dock"
      :lit="dock.variant.value === 'luminous'"
      :placeholder="dock.placeholder.value ?? undefined"
      :show-shortcut="dock.showShortcut.value"
    />
  </div>
</template>

<style scoped>
/*
 * A fixed copy of the app bar's trigger. The controller owns left/top/
 * width/height, so its flight can start at the app bar, stop at any
 * element, and end back in the app bar. All timing comes from the MD3
 * spring tokens: the m3e theme rewrites them for Standard or Expressive.
 */
.akari-search-dock {
  position: fixed;
  /* Above the top bar (12) and the fade cap (10) while it flies. */
  z-index: var(--akari-ui-z-search-dock, 13);
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: none;
}

/* Only the flight writes geometry, so only the flight gets the hint. */
.akari-search-dock[data-flying] {
  will-change: left, top, width, height;
}

.akari-search-dock[data-active] {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}

/*
 * Two owners, one box. While the copy travels, the controller writes left/
 * top/width/height inline and the spring owns the frame. Once it lands, the
 * tag lends its `anchor-name` and the layout engine holds the box there —
 * a scroll then moves the copy at the engine's speed, not at the speed of
 * the main thread's next rAF callback.
 */
@supports (anchor-name: --akari-dock) and (left: anchor(--akari-dock left)) {
  .akari-search-dock[data-dock-anchored] {
    /*
     * `absolute`, not `fixed`. A fixed box is laid out against the viewport,
     * and Chrome does not re-resolve its `anchor()` when only the scroll
     * offset changes — the copy stays where the tag was last seen. An
     * absolute box lives in document space next to the tag, so the two can
     * only drift when the tag itself moves, and then the engine follows it.
     */
    position: absolute;
    left: anchor(--akari-dock left);
    top: anchor(--akari-dock top);
    width: anchor-size(--akari-dock width);
    height: anchor-size(--akari-dock height);
  }
}

/*
 * The fade starts only after the copy has landed on the app bar button,
 * with the real button already visible underneath. A short cross-fade
 * avoids both a mid-flight disappearance and a last-frame pop.
 */
.akari-search-dock[data-fading] {
  opacity: 0;
  transition: opacity
    var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-search-dock :deep(.akari-search-trigger) {
  width: 100%;
  height: 100%;
  min-width: 0;
}

/*
 * Mid-flight return: the controller flips the variant to `bar` partway
 * on take-off and adds this attribute, so colors, type, padding,
 * the label and the shortcut all morph while the box is still moving.
 */
.akari-search-dock[data-morphing] :deep(.akari-search-trigger) {
  transition:
    background-color var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    border-color var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    color var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-slow-effects, 280ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 320ms cubic-bezier(0.38, 1.21, 0.22, 1)),
    font-size var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    padding-inline var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    gap var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1));
}

.akari-search-dock[data-morphing] :deep(.akari-search-trigger__label) {
  transition:
    opacity var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    max-width var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    flex-grow var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

.akari-search-dock[data-morphing] :deep(.akari-search-trigger__kbd) {
  transition:
    color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    border-color var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    opacity var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    min-inline-size var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    max-inline-size var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    padding-inline var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    border-width var(--md-sys-motion-spring-slow-effects, 300ms cubic-bezier(0.34, 0.88, 0.34, 1));
}

/*
 * `align` places the icon + label + shortcut group. It is done with two
 * zero-basis spacers instead of `justify-content`, which cannot be
 * animated: switching it would slide the group across in a single frame,
 * at the very moment the copy takes off from the app bar. `flex-grow` is a
 * number, so the group travels to its place during the flight instead.
 *
 * The immersive field borrows the trigger's class but not this geometry:
 * it holds an input, which has to keep its whole box, so the spacers would
 * simply eat into the text area. There `align` only moves the placeholder,
 * through the mirror below.
 */
/* The row's gap, mirrored so the spacers below can cancel their own. */
.akari-search-dock :deep(.akari-search-trigger) {
  --_dock-gap: 8px;
}

.akari-search-dock[data-variant='icon'] :deep(.akari-search-trigger) {
  --_dock-gap: 0px;
}

.akari-search-dock :deep(.akari-search-trigger:not(.akari-search-field))::before,
.akari-search-dock :deep(.akari-search-trigger:not(.akari-search-field))::after {
  content: '';
  flex: 0 1 0;
  min-inline-size: 0;
  /*
   * Two flex items instead of none means two extra gaps in the row; the
   * negative margin takes them back, so the content group sits exactly
   * where it does in the app bar's own button. Handing the box back at the
   * end of the flight is then pixel-identical, not just close.
   */
  margin-inline: calc(-0.5 * var(--_dock-gap));
  transition: flex-grow
    var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

.akari-search-dock[data-align='center']
  :deep(.akari-search-trigger:not(.akari-search-field))::before,
.akari-search-dock[data-align='center']
  :deep(.akari-search-trigger:not(.akari-search-field))::after,
.akari-search-dock[data-variant='icon']
  :deep(.akari-search-trigger:not(.akari-search-field))::before,
.akari-search-dock[data-variant='icon']
  :deep(.akari-search-trigger:not(.akari-search-field))::after {
  flex-grow: 1;
}

.akari-search-dock[data-align='end']
  :deep(.akari-search-trigger:not(.akari-search-field))::before {
  flex-grow: 1;
}

/*
 * The immersive field's placeholder follows the same `align`, but through
 * the field's mirror: `left` and `transform` interpolate, and `left: 50%`
 * re-resolves against the box every frame, so the text keeps drifting
 * towards the middle while the copy grows instead of snapping once parked.
 */
.akari-search-dock[data-align='center'] :deep(.akari-search-field__mirror) {
  left: 50%;
  transform: translateX(-50%);
}

.akari-search-dock[data-align='end'] :deep(.akari-search-field__mirror) {
  left: 100%;
  transform: translateX(-100%);
}

/*
 * The label fills the row when it starts, and keeps its own width when the
 * group is centered. That difference is one number (`flex-grow`), so it can
 * be eased with the flight; swapping the `flex` shorthand would instead
 * snap the text's width, and the shortcut after it, in a single frame.
 */
.akari-search-dock :deep(.akari-search-trigger__label) {
  transition:
    flex-grow var(--md-sys-motion-spring-default-spatial, 500ms cubic-bezier(0.27, 1.06, 0.18, 1)),
    opacity var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    max-width var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

/*
 * Centered and ended groups keep the label at its own width; only the
 * spacers above move it. The label keeps the start alignment it has in the
 * app bar on purpose: `text-align` cannot be animated, so switching it here
 * would throw the text sideways for one frame while the label is still
 * wider than the words. At rest both alignments put the words in the same
 * place, since the label is exactly as wide as its text.
 */
.akari-search-dock[data-align='center'] :deep(.akari-search-trigger__label),
.akari-search-dock[data-align='end'] :deep(.akari-search-trigger__label) {
  flex-grow: 0;
}

/*
 * While the box itself is being written frame by frame, the row must not also
 * animate its own distribution: `flex-grow` resolves against a width that is
 * changing on the very same frame, so a growing label and a growing box
 * multiply, and the label balloons and then shrinks back. Freeze the
 * distribution at its target and let the growing box reveal it.
 */
.akari-search-dock[data-flying] :deep(.akari-search-trigger__label),
.akari-search-dock[data-flying] :deep(.akari-search-trigger__kbd),
.akari-search-dock[data-flying] :deep(.akari-search-trigger__label)::before,
.akari-search-dock[data-flying] :deep(.akari-search-trigger)::before,
.akari-search-dock[data-flying] :deep(.akari-search-trigger)::after,
.akari-search-dock[data-flying] :deep(.akari-search-field__mirror) {
  transition: none;
}

/* A raised bar: the same field as the app bar, now floating. */
.akari-search-dock[data-variant='bar'] :deep(.akari-search-trigger) {
  box-shadow: var(--akari-ui-elevation-level1);
}

/* A tonal, elevated search pill without the shortcut hint. */
.akari-search-dock[data-variant='pill'] :deep(.akari-search-trigger) {
  border-color: transparent;
  background-color: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
  box-shadow: var(--akari-ui-elevation-level2);
}

.akari-search-dock[data-variant='pill'] :deep(.akari-search-trigger__kbd) {
  min-inline-size: 0;
  max-inline-size: 0;
  padding-inline: 0;
  border-width: 0;
  opacity: 0;
}

.akari-search-dock[data-variant='pill'] :deep(.akari-search-trigger:hover) {
  border-color: transparent;
}

/* A compact search FAB: the icon centers in a circle. */
.akari-search-dock[data-variant='icon'] :deep(.akari-search-trigger) {
  gap: 0;
  padding-inline: 0;
  border-color: transparent;
  background-color: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  box-shadow: var(--akari-ui-elevation-level3);
}

.akari-search-dock[data-variant='icon'] :deep(.akari-search-trigger:hover) {
  border-color: transparent;
  background-color: color-mix(
    in srgb,
    var(--md-sys-color-primary) 88%,
    var(--md-sys-color-on-primary)
  );
  color: var(--md-sys-color-on-primary);
}

.akari-search-dock[data-variant='icon'] :deep(.akari-search-trigger__label) {
  flex: 0 0 0;
  max-width: 0;
  opacity: 0;
}

.akari-search-dock[data-variant='icon'] :deep(.akari-search-trigger__kbd) {
  min-inline-size: 0;
  max-inline-size: 0;
  padding-inline: 0;
  border-width: 0;
  opacity: 0;
}

/*
 * Immersive icon docks are fields, not FABs: the anchor widens so the input
 * has room, and the surface falls back to the quiet app-bar field.
 */
.akari-search-dock[data-immersive][data-variant='icon'] :deep(.akari-search-field) {
  justify-content: flex-start;
  gap: 8px;
  padding-inline: var(--md-sys-measurement-space150, 12px);
  border-color: var(--md-sys-color-outline-variant);
  background-color: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  box-shadow: var(--akari-ui-elevation-level2);
}

.akari-search-dock[data-immersive][data-variant='icon'] :deep(.akari-search-field:hover) {
  border-color: var(--md-sys-color-outline);
  background-color: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
}

.akari-search-dock[data-immersive][data-variant='icon'] :deep(.akari-search-field:focus-within) {
  border-color: var(--md-sys-color-primary);
  background-color: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
}

/* Match the compact variants: only bar and hero keep the shortcut hint. */
.akari-search-dock[data-variant='pill'] :deep(.akari-search-field__kbd),
.akari-search-dock[data-variant='icon'] :deep(.akari-search-field__kbd) {
  display: none;
}

/*
 * The placeholder is drawn by the mirror, so the input's own alignment is
 * free: it decides where typed text and the caret live. Left start-aligned
 * it would drop the query to the leading edge the moment the first
 * character lands, which reads as a jump — the mirror's slide is useless if
 * the text it hands over to ends up on the other side of the pill.
 */
.akari-search-dock[data-align='center'] :deep(.akari-search-field__input) {
  text-align: center;
}

.akari-search-dock[data-align='end'] :deep(.akari-search-field__input) {
  text-align: end;
}

/* When leaving, drop the floating elevation so the hand-off to the flat
   app-bar button has no shadow pop on the last frame. */
.akari-search-dock[data-leaving] :deep(.akari-search-trigger) {
  box-shadow: none;
}

/* A hero call to action: tall, tonal, roomy, with its shortcut hint. */
.akari-search-dock[data-variant='hero'] :deep(.akari-search-trigger) {
  gap: var(--md-sys-measurement-space150, 12px);
  padding-inline: var(--md-sys-measurement-space200, 16px);
  border-color: transparent;
  background-color: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  box-shadow: var(--akari-ui-elevation-level3);
  font-size: 1rem;
}

.akari-search-dock[data-variant='hero'] :deep(.akari-search-trigger:hover) {
  border-color: transparent;
  background-color: color-mix(
    in srgb,
    var(--md-sys-color-secondary-container) 88%,
    var(--md-sys-color-on-secondary-container)
  );
  color: var(--md-sys-color-on-secondary-container);
}

.akari-search-dock[data-variant='hero'] :deep(.akari-search-trigger__kbd) {
  border-color: color-mix(
    in srgb,
    var(--md-sys-color-on-secondary-container) 38%,
    transparent
  );
  color: var(--md-sys-color-on-secondary-container);
}

.akari-search-dock[data-variant='hero'] :deep(.akari-search-trigger:focus-visible) {
  outline-color: var(--md-sys-color-on-secondary-container);
}

/* Luminous: calm resting bevel with strong cursor-localized 5-hue rainbow edge sweep on hover. */
.akari-search-dock[data-variant='luminous'] {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --_prism-cyan: var(--akari-prism-cyan, #00d2ff);
  --_prism-violet: var(--akari-prism-violet, #7c4dff);
  --_prism-magenta: var(--akari-prism-magenta, #ff3d9a);
  --_prism-gold: var(--akari-prism-gold, #ffb300);
  --_prism-mint: var(--akari-prism-mint, #12df99);
}

.akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger) {
  --akari-prismatic-angle: 132deg;
  --akari-prismatic-boost: 0;
  gap: var(--md-sys-measurement-space150, 12px);
  border-width: 1.5px;
  border-color: transparent;
  padding-inline: calc(var(--md-sys-measurement-space200, 16px) - 0.5px);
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
      color-mix(in oklab, #ffffff 58%, var(--_prism-cyan) 14%) 0%,
      color-mix(in oklab, var(--_prism-violet) 18%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 15%, transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  color: var(--md-sys-color-on-surface);
  font-size: 1rem;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 80%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-violet) 4%, var(--md-sys-color-shadow, #000) 6%),
    0 6px 18px -8px color-mix(in oklab, var(--_prism-violet) 14%, transparent),
    0 2px 12px -5px color-mix(in oklab, var(--_prism-cyan) 12%, transparent);
}

.akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger[data-akari-lit-hover]) {
  --_sweep: calc(var(--akari-prismatic-boost, 0) * var(--akari-light-soft, 0));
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
      color-mix(in oklab, var(--_prism-cyan) calc(var(--_sweep) * 22%), transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 13%), transparent) 44%,
      color-mix(in oklab, var(--_prism-gold) calc(var(--_sweep) * 6%), transparent) 72%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 16%), transparent) 0%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 10%), transparent) 40%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 4%), transparent) 72%,
      transparent 100%
    ),
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 4.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 3.5%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 4%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, color-mix(in oklab, #ffffff 78%, var(--_prism-cyan)) calc(var(--_sweep) * 100%), transparent) 0%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-cyan) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-mint) calc(var(--_sweep) * 72%), transparent) 55%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--_sweep) * 84%), transparent) 55%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-gold) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 70%), transparent) 55%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-mint) calc(var(--_sweep) * 92%), transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) calc(var(--_sweep) * 60%), transparent) 55%,
      transparent 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 58%, var(--_prism-cyan) 14%) 0%,
      color-mix(in oklab, var(--_prism-violet) 18%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 15%, transparent) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 70px) calc(var(--akari-light-y, -999px) - 70px),
    calc(var(--akari-light-x, -999px) - 170px) calc(var(--akari-light-y, -999px) - 170px),
    0 0,
    calc(var(--akari-light-x, -999px) - 28px) calc(var(--akari-light-y, -999px) - 28px),
    calc(var(--akari-light-x, -999px) - 80px) calc(var(--akari-light-y, -999px) - 58px),
    calc(var(--akari-light-x, -999px) - 58px) calc(var(--akari-light-y, -999px) - 44px),
    calc(var(--akari-light-x, -999px) - 20px) calc(var(--akari-light-y, -999px) - 56px),
    calc(var(--akari-light-x, -999px) + 6px) calc(var(--akari-light-y, -999px) - 34px),
    0 0;
  background-size:
    140px 140px,
    340px 340px,
    100% 100%,
    56px 56px,
    96px 96px,
    104px 104px,
    96px 96px,
    88px 88px,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, padding-box, border-box, border-box, border-box, border-box, border-box, border-box;
  background-clip: padding-box, padding-box, padding-box, border-box, border-box, border-box, border-box, border-box, border-box;
}

.akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger:is(:hover, :focus-visible)) {
  --akari-prismatic-angle: 168deg;
  --akari-prismatic-boost: 1;
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 88%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-shadow, #000) 6%),
    0 10px 26px -8px color-mix(in oklab, var(--_prism-violet) 28%, transparent),
    0 4px 16px -5px color-mix(in oklab, var(--_prism-cyan) 24%, transparent);
}

.akari-search-dock[data-variant='luminous']
  :deep(.akari-search-trigger:focus-visible:not([data-akari-lit-hover])) {
  background-image:
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 4.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 3.5%, var(--md-sys-color-surface-container, #f3edf7)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 4%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      var(--akari-prismatic-angle, 168deg) var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 80%, transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) 86%, transparent) 30%,
      color-mix(in oklab, var(--_prism-mint) 80%, transparent) 52%,
      color-mix(in oklab, var(--_prism-gold) 84%, transparent) 74%,
      color-mix(in oklab, var(--_prism-magenta) 82%, transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
}

.akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger:active) {
  --akari-prismatic-angle: 152deg;
  --akari-prismatic-boost: 0.78;
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 74%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--_prism-violet) 10%, var(--md-sys-color-shadow, #000) 9%),
    0 4px 12px -6px color-mix(in oklab, var(--_prism-violet) 24%, transparent),
    0 2px 10px -4px color-mix(in oklab, var(--_prism-magenta) 18%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-trigger) {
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
      color-mix(in oklab, #ffffff 30%, var(--_prism-cyan) 16%) 0%,
      color-mix(in oklab, var(--_prism-violet) 18%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 15%, transparent) 100%
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 46%, transparent),
    0 6px 20px -8px color-mix(in oklab, var(--_prism-violet) 16%, #000000 22%),
    0 2px 12px -5px color-mix(in oklab, var(--_prism-cyan) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-trigger[data-akari-lit-hover]) {
  background-image:
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-cyan) calc(var(--_sweep) * 26%), transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 16%), transparent) 44%,
      color-mix(in oklab, var(--_prism-gold) calc(var(--_sweep) * 8%), transparent) 72%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_lit-shift) calc(var(--akari-light-soft, 0) * 22%), transparent) 0%,
      color-mix(in oklab, var(--_lit-spark) calc(var(--akari-light-soft, 0) * 14%), transparent) 40%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--akari-light-soft, 0) * 6%), transparent) 72%,
      transparent 100%
    ),
    linear-gradient(
      132deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 8.5%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 7%, var(--md-sys-color-surface-container-high, #2b2930)) 52%,
      color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-surface-container, #211f26)) 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, color-mix(in oklab, #ffffff 78%, var(--_prism-cyan)) calc(var(--_sweep) * 100%), transparent) 0%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-cyan) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-mint) calc(var(--_sweep) * 72%), transparent) 55%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-violet) calc(var(--_sweep) * 84%), transparent) 55%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-gold) calc(var(--_sweep) * 98%), transparent) 0%,
      color-mix(in oklab, var(--_prism-magenta) calc(var(--_sweep) * 70%), transparent) 55%,
      transparent 100%
    ),
    radial-gradient(
      circle closest-side,
      color-mix(in oklab, var(--_prism-mint) calc(var(--_sweep) * 92%), transparent) 0%,
      color-mix(in oklab, var(--_prism-cyan) calc(var(--_sweep) * 60%), transparent) 55%,
      transparent 100%
    ),
    linear-gradient(
      180deg var(--akari-in-oklab),
      color-mix(in oklab, #ffffff 30%, var(--_prism-cyan) 16%) 0%,
      color-mix(in oklab, var(--_prism-violet) 18%, transparent) 52%,
      color-mix(in oklab, var(--_prism-magenta) 15%, transparent) 100%
    );
  background-position:
    calc(var(--akari-light-x, -999px) - 70px) calc(var(--akari-light-y, -999px) - 70px),
    calc(var(--akari-light-x, -999px) - 170px) calc(var(--akari-light-y, -999px) - 170px),
    0 0,
    calc(var(--akari-light-x, -999px) - 28px) calc(var(--akari-light-y, -999px) - 28px),
    calc(var(--akari-light-x, -999px) - 80px) calc(var(--akari-light-y, -999px) - 58px),
    calc(var(--akari-light-x, -999px) - 58px) calc(var(--akari-light-y, -999px) - 44px),
    calc(var(--akari-light-x, -999px) - 20px) calc(var(--akari-light-y, -999px) - 56px),
    calc(var(--akari-light-x, -999px) + 6px) calc(var(--akari-light-y, -999px) - 34px),
    0 0;
  background-size:
    140px 140px,
    340px 340px,
    100% 100%,
    56px 56px,
    96px 96px,
    104px 104px,
    96px 96px,
    88px 88px,
    100% 100%;
  background-repeat: no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  background-origin: padding-box, padding-box, padding-box, border-box, border-box, border-box, border-box, border-box, border-box;
  background-clip: padding-box, padding-box, padding-box, border-box, border-box, border-box, border-box, border-box, border-box;
}

.akari-search-dock[data-variant='luminous'] :deep(.akari-search-field:focus-within) {
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 88%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-magenta) 8%, var(--md-sys-color-shadow, #000) 6%),
    0 10px 26px -8px color-mix(in oklab, var(--_prism-violet) 26%, transparent),
    0 4px 16px -5px color-mix(in oklab, var(--_prism-cyan) 22%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-field:focus-within) {
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 26%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 50%, transparent),
    0 10px 28px -8px color-mix(in oklab, var(--_prism-violet) 32%, #000000 28%),
    0 4px 16px -5px color-mix(in oklab, var(--_prism-cyan) 24%, transparent);
}

.akari-search-dock[data-variant='luminous'] :deep(.akari-search-field__panel) {
  border-color: transparent;
  background-color: transparent;
  background-image:
    linear-gradient(
      145deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 4.5%, var(--md-sys-color-surface-container, #f3edf7)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 3.5%, var(--md-sys-color-surface-container-low, #f7f2fa)) 100%
    ),
    linear-gradient(
      138deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 22%, transparent),
      color-mix(in oklab, var(--_prism-cyan) 20%, transparent),
      color-mix(in oklab, var(--_prism-magenta) 18%, transparent)
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 80%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent),
    0 12px 28px -10px color-mix(in oklab, var(--md-sys-color-shadow, #000) 14%, transparent),
    0 4px 16px -6px color-mix(in oklab, var(--_prism-violet) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-field__panel) {
  border-color: transparent;
  background-color: transparent;
  background-image:
    linear-gradient(
      145deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 8%, var(--md-sys-color-surface-container, #211f26)) 0%,
      color-mix(in oklab, var(--_prism-cyan) 6.5%, var(--md-sys-color-surface-container-high, #2b2930)) 100%
    ),
    linear-gradient(
      138deg var(--akari-in-oklab),
      color-mix(in oklab, var(--_prism-violet) 26%, transparent),
      color-mix(in oklab, var(--_prism-cyan) 24%, transparent),
      color-mix(in oklab, var(--_prism-magenta) 22%, transparent)
    );
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 20%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 46%, transparent),
    0 14px 32px -10px color-mix(in oklab, #000000 50%, transparent),
    0 4px 18px -6px color-mix(in oklab, var(--_prism-violet) 18%, transparent);
}

.akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger m3e-icon) {
  color: color-mix(in oklab, var(--_prism-violet) 64%, var(--md-sys-color-on-surface));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-trigger m3e-icon) {
  color: color-mix(in oklab, var(--_prism-cyan) 56%, var(--md-sys-color-on-surface));
}

.akari-search-dock[data-variant='luminous'] :deep(.akari-search-field__kbd),
.akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger__kbd) {
  border-color: color-mix(in oklab, var(--_prism-violet) 20%, transparent);
  background: color-mix(in oklab, var(--_prism-violet) 8%, var(--md-sys-color-surface-container-lowest, #fff) 44%);
  color: color-mix(in oklab, var(--_prism-violet) 38%, var(--md-sys-color-on-surface-variant));
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 60%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-field__kbd),
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-trigger__kbd) {
  border-color: color-mix(in oklab, var(--_prism-cyan) 22%, transparent);
  background: color-mix(in oklab, var(--_prism-violet) 16%, transparent);
  color: color-mix(in oklab, var(--_prism-cyan) 34%, var(--md-sys-color-on-surface));
  box-shadow: inset 0 1px 0.5px color-mix(in oklab, #ffffff 20%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-trigger:is(:hover, :focus-visible)) {
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 28%, transparent),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 50%, transparent),
    0 10px 28px -8px color-mix(in oklab, var(--_prism-violet) 36%, #000000 28%),
    0 4px 16px -5px color-mix(in oklab, var(--_prism-cyan) 26%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-trigger:focus-visible:not([data-akari-lit-hover])) {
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
  .akari-search-dock[data-variant='luminous']
  :deep(.akari-search-trigger:active) {
  border-color: transparent;
  background-color: transparent;
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 18%, transparent),
    inset 0 -1px 1.5px color-mix(in oklab, #000000 54%, transparent),
    0 4px 12px -6px color-mix(in oklab, var(--_prism-violet) 28%, #000000 32%),
    0 2px 10px -4px color-mix(in oklab, var(--_prism-magenta) 20%, transparent);
}

.akari-search-dock[data-variant='luminous'][data-leaving]:not([data-shadow='off']):not([data-elevation='0'])
  :deep(.akari-search-trigger) {
  gap: 8px;
  border-width: 1.5px;
  padding-inline: calc(var(--md-sys-measurement-space150, 12px) - 0.5px);
  font-size: 0.875rem;
  border-color: transparent;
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
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 78%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--_prism-violet) 4%, var(--md-sys-color-shadow, #000) 6%),
    0 4px 14px -6px color-mix(in oklab, var(--_prism-violet) 12%, transparent),
    0 2px 10px -5px color-mix(in oklab, var(--_prism-cyan) 10%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-search-dock[data-variant='luminous'][data-leaving]:not([data-shadow='off']):not([data-elevation='0'])
  :deep(.akari-search-trigger) {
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

@media (max-width: 767px) {
  /*
   * The app bar collapses to its round icon below this width; a docked
   * copy stays a field, so it keeps its label and drops the key hint.
   */
  .akari-search-dock :deep(.akari-search-trigger) {
    width: 100%;
    height: 100%;
    gap: 8px;
    /* The round bar button's own inset: the copy has to match it at both ends
       of the flight, or the icon is 3px off when the button takes over. */
    padding-inline: 9px;
  }

  .akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger) {
    padding-inline: 8.5px;
  }

  .akari-search-dock :deep(.akari-search-trigger__label) {
    opacity: 1;
  }

  .akari-search-dock :deep(.akari-search-trigger__kbd) {
    display: none;
  }

  .akari-search-dock[data-variant='icon'] :deep(.akari-search-trigger) {
    gap: 0;
    padding-inline: 0;
  }

  .akari-search-dock[data-variant='icon'] :deep(.akari-search-trigger__label) {
    max-width: 0;
    opacity: 0;
  }

  /*
   * On the way home the copy has to become the round bar button before it
   * lands: same 9px padding, no gap and no label. Otherwise the icon sits
   * 3px to the right in the last frames and jumps when the real button takes
   * over.
   */
  .akari-search-dock[data-leaving] :deep(.akari-search-trigger) {
    gap: 0;
    padding-inline: 9px;
    /* The row has no gaps left to pay for, so the spacers' negative
       margins would pull the group 8px off the round button's icon. */
    --_dock-gap: 0px;
  }

  .akari-search-dock[data-variant='luminous'][data-leaving]:not([data-shadow='off']):not([data-elevation='0'])
    :deep(.akari-search-trigger) {
    gap: 0;
    padding-inline: 8.5px;
    --_dock-gap: 0px;
  }

  .akari-search-dock[data-leaving] :deep(.akari-search-trigger__label) {
    flex: 0 0 0;
    max-width: 0;
    opacity: 0;
  }

  .akari-search-dock[data-leaving] :deep(.akari-search-trigger__kbd) {
    min-inline-size: 0;
    max-inline-size: 0;
    padding-inline: 0;
    border-width: 0;
    opacity: 0;
  }
}

/* Per-tag surface overrides. The attributes are only present when the
   page set the matching prop, so the variant defaults above still apply. */
.akari-search-dock[data-custom-background]:not([data-leaving])
  :deep(.akari-search-trigger),
.akari-search-dock[data-custom-background]:not([data-leaving])
  :deep(.akari-search-trigger:hover),
.akari-search-dock[data-custom-background]:not([data-leaving])
  :deep(.akari-search-trigger:focus-within) {
  background-color: var(--akari-search-dock-background);
}

.akari-search-dock[data-custom-border]:not([data-leaving])
  :deep(.akari-search-trigger),
.akari-search-dock[data-custom-border]:not([data-leaving])
  :deep(.akari-search-trigger:hover),
.akari-search-dock[data-custom-border]:not([data-leaving])
  :deep(.akari-search-trigger:focus-within) {
  border-color: var(--akari-search-dock-border);
}

.akari-search-dock[data-elevation='0']:not([data-leaving])
  :deep(.akari-search-trigger) {
  box-shadow: none;
}

.akari-search-dock[data-elevation='1']:not([data-leaving])
  :deep(.akari-search-trigger) {
  box-shadow: var(--akari-ui-elevation-level1);
}

.akari-search-dock[data-elevation='2']:not([data-leaving])
  :deep(.akari-search-trigger) {
  box-shadow: var(--akari-ui-elevation-level2);
}

.akari-search-dock[data-elevation='3']:not([data-leaving])
  :deep(.akari-search-trigger) {
  box-shadow: var(--akari-ui-elevation-level3);
}

.akari-search-dock[data-elevation='4']:not([data-leaving])
  :deep(.akari-search-trigger) {
  box-shadow: var(--akari-ui-elevation-level4);
}

.akari-search-dock[data-elevation='5']:not([data-leaving])
  :deep(.akari-search-trigger) {
  box-shadow: var(--akari-ui-elevation-level5);
}

.akari-search-dock[data-shadow='off']:not([data-leaving])
  :deep(.akari-search-trigger) {
  box-shadow: none;
}

@media (prefers-reduced-motion: reduce) {
  .akari-search-dock,
  .akari-search-dock[data-flying],
  .akari-search-dock[data-leaving],
  .akari-search-dock[data-fading] {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-search-dock[data-variant='luminous'] :deep(.akari-search-trigger),
  .akari-search-dock[data-variant='luminous'] :deep(.akari-search-field__panel) {
    border-color: ButtonBorder;
    background-image: none;
    background-color: ButtonFace;
    color: ButtonText;
    box-shadow: none;
  }
}
</style>
