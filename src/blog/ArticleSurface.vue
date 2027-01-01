<script lang="ts">
export type ArticleSurfaceType = 'elevated' | 'filled' | 'outlined' | 'luminous'

export interface ArticleSurfaceProps {
  type?: ArticleSurfaceType
  ambient?: boolean
  accentColor?: string
  accentColorDark?: string
  sharedId?: string
  sharedTransition?: boolean
}

const ARTICLE_SURFACE_TYPES: readonly ArticleSurfaceType[] = [
  'elevated',
  'filled',
  'outlined',
  'luminous',
]
</script>

<script setup lang="ts">
import { computed, provide } from 'vue'
import { useUiContext, useUiVariant } from '../core'
import { useSharedAnchor } from '../motion'
import { AKARI_ARTICLE_SURFACE_KEY } from './context'

const props = withDefaults(defineProps<ArticleSurfaceProps>(), {
  ambient: undefined,
  accentColor: '',
  accentColorDark: '',
  sharedId: '',
  sharedTransition: false,
})

const uiContext = useUiContext()
const variant = useUiVariant(
  'ArticleSurface',
  {
    get type() {
      return props.type
    },
    get ambient() {
      return props.ambient
    },
  },
  { type: 'elevated', ambient: true },
  { type: ARTICLE_SURFACE_TYPES },
)

const resolvedType = computed<ArticleSurfaceType>(() => variant.value.type)
const showAmbient = computed(() => Boolean(variant.value.ambient))

const resolvedSharedId = computed(() => props.sharedId || uiContext.value.pagePath || '')
const anchorsEnabled = computed(() => Boolean(props.sharedTransition && resolvedSharedId.value))

provide(
  AKARI_ARTICLE_SURFACE_KEY,
  computed(() => ({
    sharedId: resolvedSharedId.value,
    sharedTransition: props.sharedTransition,
  })),
)

const surfaceAnchor = useSharedAnchor({
  id: resolvedSharedId,
  slot: 'surface',
  kind: 'box',
  enabled: anchorsEnabled,
})
const contentAnchor = useSharedAnchor({
  id: resolvedSharedId,
  slot: 'content',
  kind: 'content',
  enabled: anchorsEnabled,
})

function setAnchor(anchor: { anchorRef: { value: HTMLElement | null } }, el: unknown): void {
  anchor.anchorRef.value = el instanceof HTMLElement ? el : null
}

const accentStyle = computed<Record<string, string> | undefined>(() => {
  const style: Record<string, string> = {}
  if (props.accentColor) style['--akari-article-surface-accent'] = props.accentColor
  if (props.accentColorDark) style['--akari-article-surface-accent-dark'] = props.accentColorDark
  return Object.keys(style).length ? style : undefined
})
</script>

<template>
  <article
    class="akari-article-surface"
    :class="`akari-article-surface--type-${resolvedType}`"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
    :data-akari-light-rig="resolvedType === 'luminous' ? '' : undefined"
    :style="accentStyle"
  >
    <div v-if="showAmbient" class="akari-article-surface__ambient" aria-hidden="true"></div>
    <span
      v-if="resolvedType === 'luminous'"
      class="akari-article-surface__rim"
      aria-hidden="true"
    >
      <span
        class="akari-article-surface__rim-spot"
        data-akari-light-rim
        data-akari-rim-opacity="0.65"
      ></span>
    </span>
    <div
      :ref="(el) => setAnchor(surfaceAnchor, el)"
      class="akari-article-surface__plate"
      :data-akari-energy-surface="resolvedType === 'luminous' ? 'quiet' : undefined"
      :data-akari-energy-composited="resolvedType === 'luminous' ? '' : undefined"
      aria-hidden="true"
    ></div>
    <span
      v-if="resolvedType === 'luminous'"
      class="akari-article-surface__sheen"
      data-akari-light-sheen-layer
      data-akari-sheen-opacity="0.52"
      aria-hidden="true"
    >
      <span
        class="akari-article-surface__sheen-spot"
        data-akari-light-sheen
        data-akari-sheen-scale="4"
      ></span>
    </span>

    <div v-if="$slots.header" class="akari-article-surface__header">
      <slot name="header" />
    </div>

    <div
      v-if="$slots.default || $slots.footer"
      :ref="(el) => setAnchor(contentAnchor, el)"
      class="akari-article-surface__content"
    >
      <div v-if="$slots.default" class="akari-article-surface__body">
        <slot />
      </div>
      <div v-if="$slots.footer" class="akari-article-surface__footer">
        <slot name="footer" />
      </div>
    </div>
  </article>
</template>

<style scoped>
.akari-article-surface {
  --_surface-accent: var(--akari-article-surface-accent, var(--md-sys-color-primary, #6750a4));
  --akari-article-surface-radius: var(--md-sys-shape-corner-extra-large, 28px);
  position: relative;
  border-radius: var(--akari-article-surface-radius);
  color: var(--md-sys-color-on-surface, #1d1b20);
  isolation: isolate;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-surface {
  --_surface-accent: var(
    --akari-article-surface-accent-dark,
    var(--akari-article-surface-accent, var(--md-sys-color-primary, #d0bcff))
  );
}

.akari-article-surface__ambient {
  position: absolute;
  inset: -10px;
  z-index: 0;
  border-radius: calc(var(--akari-article-surface-radius) + 10px);
  pointer-events: none;
  background: radial-gradient(
    ellipse 46% 34% at 50% 34%,
    color-mix(in oklab, var(--_surface-accent) 8%, transparent) 0%,
    color-mix(in oklab, var(--_surface-accent) 2.5%, transparent) 54%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-surface__ambient {
  background: radial-gradient(
    ellipse 46% 34% at 50% 34%,
    color-mix(in oklab, var(--_surface-accent) 11%, transparent) 0%,
    color-mix(in oklab, var(--_surface-accent) 3.5%, transparent) 54%,
    transparent 100%
  );
}

.akari-article-surface__plate {
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  pointer-events: none;
  border: 1px solid transparent;
  background: color-mix(
    in oklab,
    var(--_surface-accent) 4%,
    var(--md-sys-color-surface-container, #f3edf7)
  );
  box-shadow:
    0 4px 18px -6px color-mix(in oklab, var(--md-sys-color-shadow, #000) 10%, transparent),
    0 1px 4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-surface__plate {
  background: color-mix(
    in oklab,
    var(--_surface-accent) 6%,
    var(--md-sys-color-surface-container, #211f26)
  );
  box-shadow:
    0 6px 22px -6px color-mix(in oklab, var(--md-sys-color-shadow, #000) 36%, transparent),
    0 2px 6px color-mix(in oklab, var(--md-sys-color-shadow, #000) 24%, transparent);
}

.akari-article-surface--type-filled .akari-article-surface__plate {
  border-color: transparent;
  box-shadow: none;
  background: var(--md-sys-color-surface-container-high, #ece6f0);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-filled
  .akari-article-surface__plate {
  background: var(--md-sys-color-surface-container-high, #2b2930);
}

.akari-article-surface--type-filled :deep(.akari-license-card--type-tonal) {
  background-color: var(--md-sys-color-surface-container-low, #f7f2fa);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-filled
  :deep(.akari-license-card--type-tonal) {
  background-color: var(--md-sys-color-surface-container-low, #1d1b20);
}

.akari-article-surface--type-outlined .akari-article-surface__plate {
  border-color: var(--md-sys-color-outline-variant, #cac4d0);
  box-shadow: none;
  background: var(--md-sys-color-surface, #fef7ff);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-outlined
  .akari-article-surface__plate {
  background: var(--md-sys-color-surface, #141218);
}

/* Variant: luminous (borderless calm energy sheet + cursor 3D emboss) */
.akari-article-surface--type-luminous {
  --akari-energy-source: var(--_surface-accent);
  --akari-energy-radius: var(--akari-article-surface-radius);
}

.akari-article-surface--type-luminous .akari-article-surface__ambient {
  display: none;
}

.akari-article-surface__rim {
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
  opacity: 1;
  background:
    linear-gradient(
      to bottom,
      color-mix(in oklab, #ffffff 74%, transparent) 0px,
      color-mix(in oklab, #ffffff 18%, transparent) 160px,
      transparent 320px
    ),
    linear-gradient(
      to top,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent) 0px,
      transparent 160px
    );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-luminous
  .akari-article-surface__rim {
  background:
    linear-gradient(
      to bottom,
      color-mix(in oklab, #ffffff 16%, transparent) 0px,
      color-mix(in oklab, #ffffff 4%, transparent) 160px,
      transparent 320px
    ),
    linear-gradient(
      to top,
      color-mix(in oklab, #000000 24%, transparent) 0px,
      transparent 160px
    );
}

.akari-article-surface__rim-spot {
  --_lit-bleed-light: color-mix(
    in oklab,
    #ffffff 34%,
    var(--akari-light-bleed, var(--akari-energy-shift))
  );
  --_lit-rim-vivid: color-mix(
    in oklab,
    var(--akari-light-rim-vivid, color-mix(in oklab, #ffffff 30%, var(--akari-energy-shift))),
    var(--_lit-bleed-light) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-rim-core: color-mix(
    in oklab,
    #ffffff 42%,
    var(--_lit-rim-vivid)
  );
  --_lit-rim-tail: color-mix(
    in oklab,
    var(--akari-light-rim-tail, color-mix(in oklab, #ffffff 36%, var(--akari-energy-spark))),
    var(--_lit-bleed-light) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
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
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-rim-core) 76%, transparent) 0%,
    color-mix(in oklab, var(--_lit-rim-vivid) 66%, transparent) 24%,
    color-mix(in oklab, var(--_lit-rim-tail) 38%, transparent) 52%,
    color-mix(in oklab, var(--_lit-rim-tail) 12%, transparent) 78%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-luminous
  .akari-article-surface__rim-spot {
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
    #ffffff var(--akari-energy-bevel-white, 26%),
    var(--_lit-shift)
  );
  --_lit-bevel-shoulder: color-mix(
    in oklab,
    #ffffff var(--akari-energy-bevel-shoulder-white, 14%),
    var(--_lit-shift)
  );
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-bevel-hi) 38%, transparent) 0%,
    color-mix(in oklab, var(--_lit-bevel-shoulder) 34%, transparent) 22%,
    color-mix(in oklab, var(--_lit-shift) 24%, transparent) 48%,
    color-mix(in oklab, var(--_lit-spark) 10%, transparent) 74%,
    transparent 100%
  );
}

.akari-article-surface__sheen {
  position: absolute;
  inset: 1.5px;
  z-index: 1;
  border-radius: calc(var(--akari-article-surface-radius) - 1.5px);
  overflow: hidden;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
}

.akari-article-surface__sheen-spot {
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
  .akari-article-surface--type-luminous
  .akari-article-surface__sheen-spot {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 8.0%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 6.6%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 3.8%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.4%, transparent) 80%,
    transparent 100%
  );
}

.akari-article-surface--type-luminous[data-akari-lit-active] > .akari-article-surface__rim > .akari-article-surface__rim-spot {
  visibility: visible;
  will-change: transform, opacity;
}

.akari-article-surface--type-luminous[data-akari-lit-hover] > .akari-article-surface__sheen {
  visibility: visible;
  will-change: opacity;
}

.akari-article-surface--type-luminous[data-akari-lit-hover] > .akari-article-surface__sheen > .akari-article-surface__sheen-spot {
  will-change: transform;
}

.akari-article-surface--type-luminous .akari-article-surface__plate {
  --akari-light-x: inherit;
  --akari-light-y: inherit;
  --akari-light-rim-x: inherit;
  --akari-light-rim-y: inherit;
  --akari-light-rx: inherit;
  --akari-light-ry: inherit;
  --akari-light-soft: inherit;
  --akari-light-edge-x: inherit;
  --akari-light-edge-y: inherit;
  --akari-light-alpha: inherit;
  --akari-light-mid: inherit;
  --akari-light-sheen: inherit;
  --akari-light-opacity: inherit;
  --akari-light-bleed: inherit;
  --akari-light-bleed-mix: inherit;
  position: absolute;
  inset: 0;
  z-index: 1;
  border: none;
  background: transparent;
  box-shadow: none;
}

.akari-article-surface--type-luminous .akari-article-surface__header {
  overflow: visible;
}

.akari-article-surface__header {
  position: relative;
  z-index: 2;
  border-start-start-radius: inherit;
  border-start-end-radius: inherit;
  overflow: hidden;
}

.akari-article-surface__content {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 20px 28px 28px;
}

.akari-article-surface__body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--md-sys-color-on-surface, #1d1b20);
  line-height: 1.72;
}

.akari-article-surface__footer {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

@media (max-width: 640px) {
  .akari-article-surface__ambient {
    inset: -6px;
  }

  .akari-article-surface__content {
    padding: 16px 20px 20px;
  }
}

:root[data-akari-vt-clamp] .akari-article-surface__plate {
  bottom: auto;
  block-size: min(100%, 115dvh);
}

:root[data-akari-vt-clamp] .akari-article-surface__content {
  max-block-size: 100dvh;
  overflow: clip;
}

:root[data-akari-vt-capturing] .akari-article-surface__ambient,
:root[data-akari-light-settling='flight'] .akari-article-surface__ambient,
:root[data-akari-light-settling='hold'] .akari-article-surface__ambient {
  opacity: 0;
  transition: none;
}

:root[data-akari-vt-capturing] .akari-article-surface__rim,
:root[data-akari-vt-capturing] .akari-article-surface__sheen,
:root[data-akari-light-settling='flight'] .akari-article-surface__rim,
:root[data-akari-light-settling='flight'] .akari-article-surface__sheen,
:root[data-akari-light-settling='hold'] .akari-article-surface__sheen {
  visibility: hidden;
  opacity: 0;
  transition: none;
  will-change: auto;
}

/* Preserve static 1.5px inner relief on luminous ArticleSurface across VT capture and flight. */
:root[data-akari-vt-capturing]
  .akari-article-surface--type-luminous
  .akari-article-surface__plate[data-akari-energy-surface='quiet'][data-akari-energy-composited]::after,
:root[data-akari-light-settling='flight']
  .akari-article-surface--type-luminous
  .akari-article-surface__plate[data-akari-energy-surface='quiet'][data-akari-energy-composited]::after {
  background:
    radial-gradient(
        ellipse 520px 320px at 8% 0%,
        color-mix(in oklab, var(--akari-energy-base) 3%, transparent) 0%,
        transparent 65%
      )
      padding-box,
    linear-gradient(var(--_energy-bg), var(--_energy-bg)) padding-box,
    linear-gradient(
        to bottom,
        color-mix(in oklab, #ffffff 74%, transparent) 0px,
        color-mix(in oklab, #ffffff 18%, transparent) 160px,
        transparent 320px
      )
      border-box,
    linear-gradient(
        to top,
        color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent) 0px,
        transparent 160px
      )
      border-box;
}

:root[data-akari-vt-capturing]:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-luminous
  .akari-article-surface__plate[data-akari-energy-surface='quiet'][data-akari-energy-composited]::after,
:root[data-akari-light-settling='flight']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-luminous
  .akari-article-surface__plate[data-akari-energy-surface='quiet'][data-akari-energy-composited]::after {
  background:
    radial-gradient(
        ellipse 520px 320px at 8% 0%,
        color-mix(in oklab, var(--akari-energy-base) 4.5%, transparent) 0%,
        transparent 65%
      )
      padding-box,
    linear-gradient(var(--_energy-bg), var(--_energy-bg)) padding-box,
    linear-gradient(
        to bottom,
        color-mix(in oklab, #ffffff 16%, transparent) 0px,
        color-mix(in oklab, #ffffff 4%, transparent) 160px,
        transparent 320px
      )
      border-box,
    linear-gradient(
        to top,
        color-mix(in oklab, #000000 24%, transparent) 0px,
        transparent 160px
      )
      border-box;
}

:root[data-akari-vt-capturing]
  .akari-article-surface--type-luminous
  .akari-article-surface__plate[data-akari-vt-target][data-akari-energy-surface='quiet'][data-akari-energy-composited]::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 68%, transparent),
    inset 0 -1px 1px
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 5%, var(--akari-energy-base) 1.5%);
}

:root[data-akari-vt-capturing]:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-luminous
  .akari-article-surface__plate[data-akari-vt-target][data-akari-energy-surface='quiet'][data-akari-energy-composited]::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 12%, var(--akari-energy-shift) 4%),
    inset 0 -1px 1px color-mix(in oklab, #000000 20%, transparent);
}

:root[data-akari-light-settling='hold']
  .akari-article-surface--type-luminous
  > .akari-article-surface__rim {
  visibility: visible;
  opacity: 1;
}

:root[data-akari-vt-capturing]
  .akari-article-surface--type-luminous
  > .akari-article-surface__rim
  > .akari-article-surface__rim-spot,
:root[data-akari-light-settling='flight']
  .akari-article-surface--type-luminous
  > .akari-article-surface__rim
  > .akari-article-surface__rim-spot,
:root[data-akari-light-settling='hold']
  .akari-article-surface--type-luminous
  > .akari-article-surface__rim
  > .akari-article-surface__rim-spot {
  visibility: hidden;
  opacity: 0;
  will-change: auto;
}

:root[data-akari-light-settling='fade'] .akari-article-surface__ambient {
  transition: opacity var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

@media (prefers-reduced-motion: reduce) {
  .akari-article-surface__rim-spot,
  .akari-article-surface__sheen,
  .akari-article-surface__sheen-spot {
    will-change: auto;
  }

  :root[data-akari-light-settling='fade'] .akari-article-surface__ambient {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-article-surface__rim,
  .akari-article-surface__sheen {
    display: none;
  }

  .akari-article-surface--type-elevated .akari-article-surface__plate,
  .akari-article-surface--type-filled .akari-article-surface__plate {
    border-color: CanvasText;
  }

  .akari-article-surface--type-luminous .akari-article-surface__plate {
    border-color: CanvasText;
    background: Canvas;
    box-shadow: none;
  }

  :root[data-akari-vt-capturing]
    .akari-article-surface--type-luminous
    .akari-article-surface__plate[data-akari-energy-surface='quiet'][data-akari-energy-composited]::after,
  :root[data-akari-light-settling='flight']
    .akari-article-surface--type-luminous
    .akari-article-surface__plate[data-akari-energy-surface='quiet'][data-akari-energy-composited]::after,
  :root[data-akari-vt-capturing]:is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-article-surface--type-luminous
    .akari-article-surface__plate[data-akari-energy-surface='quiet'][data-akari-energy-composited]::after,
  :root[data-akari-light-settling='flight']:is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-article-surface--type-luminous
    .akari-article-surface__plate[data-akari-energy-surface='quiet'][data-akari-energy-composited]::after,
  :root[data-akari-vt-capturing]
    .akari-article-surface--type-luminous
    .akari-article-surface__plate[data-akari-vt-target][data-akari-energy-surface='quiet'][data-akari-energy-composited]::after,
  :root[data-akari-vt-capturing]:is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-article-surface--type-luminous
    .akari-article-surface__plate[data-akari-vt-target][data-akari-energy-surface='quiet'][data-akari-energy-composited]::after {
    background: Canvas;
    border-color: CanvasText;
    box-shadow: none;
  }

  :root[data-akari-light-settling='hold']
    .akari-article-surface--type-luminous
    > .akari-article-surface__rim {
    display: none;
  }

  .akari-article-surface--type-luminous .akari-article-surface__ambient {
    display: none;
  }
}
</style>
