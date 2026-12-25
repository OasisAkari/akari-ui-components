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
    :style="accentStyle"
  >
    <div v-if="showAmbient" class="akari-article-surface__ambient" aria-hidden="true"></div>
    <div
      :ref="(el) => setAnchor(surfaceAnchor, el)"
      class="akari-article-surface__plate"
      :data-akari-energy-surface="resolvedType === 'luminous' ? 'quiet' : undefined"
      aria-hidden="true"
    ></div>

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
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant, #cac4d0) 55%, transparent);
  background: color-mix(
    in srgb,
    var(--_surface-accent) 3%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
  box-shadow:
    0 4px 18px -6px color-mix(in srgb, var(--md-sys-color-shadow, #000) 10%, transparent),
    0 1px 4px color-mix(in srgb, var(--md-sys-color-shadow, #000) 6%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-surface__plate {
  background: color-mix(
    in srgb,
    var(--_surface-accent) 5%,
    var(--md-sys-color-surface-container-low, #1d1b20)
  );
  box-shadow:
    0 6px 22px -6px color-mix(in srgb, var(--md-sys-color-shadow, #000) 36%, transparent),
    0 2px 6px color-mix(in srgb, var(--md-sys-color-shadow, #000) 24%, transparent);
}

.akari-article-surface--type-filled .akari-article-surface__plate {
  border-color: transparent;
  box-shadow: none;
  background: color-mix(
    in srgb,
    var(--_surface-accent) 7%,
    var(--md-sys-color-surface-container-high, #ece6f0)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-filled
  .akari-article-surface__plate {
  background: color-mix(
    in srgb,
    var(--_surface-accent) 10%,
    var(--md-sys-color-surface-container-high, #2b2930)
  );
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

:root[data-akari-vt-capturing] .akari-article-surface__ambient,
:root[data-akari-light-settling='flight'] .akari-article-surface__ambient,
:root[data-akari-light-settling='hold'] .akari-article-surface__ambient {
  opacity: 0;
  transition: none;
}

:root[data-akari-light-settling='fade'] .akari-article-surface__ambient {
  transition: opacity var(--akari-light-settle-fade-ms, 380ms) cubic-bezier(0.2, 0, 0, 1);
}

@media (prefers-reduced-motion: reduce) {
  :root[data-akari-light-settling='fade'] .akari-article-surface__ambient {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-article-surface--type-luminous .akari-article-surface__plate {
    border-color: CanvasText;
    background: Canvas;
    box-shadow: none;
  }

  .akari-article-surface--type-luminous .akari-article-surface__ambient {
    display: none;
  }
}
</style>
