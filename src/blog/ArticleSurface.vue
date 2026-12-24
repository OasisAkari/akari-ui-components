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
    :style="accentStyle"
  >
    <div v-if="showAmbient" class="akari-article-surface__ambient" aria-hidden="true"></div>
    <div
      :ref="(el) => setAnchor(surfaceAnchor, el)"
      class="akari-article-surface__plate"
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
  inset: -24px;
  z-index: 0;
  border-radius: 36px;
  pointer-events: none;
  background: radial-gradient(
    ellipse 80% 65% at 50% 18%,
    color-mix(in srgb, var(--_surface-accent) 16%, transparent) 0%,
    transparent 74%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-article-surface__ambient {
  background: radial-gradient(
    ellipse 80% 65% at 50% 18%,
    color-mix(in srgb, var(--_surface-accent) 22%, transparent) 0%,
    transparent 76%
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

/* Variant: luminous (AI-era multi-lobed aurora halo & prism rim) */
.akari-article-surface--type-luminous {
  --akari-energy-source: var(--_surface-accent);
}

.akari-article-surface--type-luminous .akari-article-surface__ambient {
  inset: -32px;
  border-radius: 44px;
  background:
    radial-gradient(
      ellipse 56% 52% at 16% 14%,
      color-mix(in oklab, var(--akari-energy-base) 24%, transparent) 0%,
      transparent 72%
    ),
    radial-gradient(
      ellipse 54% 48% at 86% 18%,
      color-mix(in oklab, var(--akari-energy-shift) 24%, transparent) 0%,
      transparent 72%
    ),
    radial-gradient(
      ellipse 48% 42% at 50% 6%,
      color-mix(in oklab, var(--akari-energy-spark) 18%, transparent) 0%,
      transparent 70%
    );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-luminous
  .akari-article-surface__ambient {
  background:
    radial-gradient(
      ellipse 56% 52% at 16% 14%,
      color-mix(in oklab, var(--akari-energy-base) 30%, transparent) 0%,
      transparent 72%
    ),
    radial-gradient(
      ellipse 54% 48% at 86% 18%,
      color-mix(in oklab, var(--akari-energy-shift) 28%, transparent) 0%,
      transparent 72%
    ),
    radial-gradient(
      ellipse 48% 42% at 50% 6%,
      color-mix(in oklab, var(--akari-energy-spark) 24%, transparent) 0%,
      transparent 70%
    );
}

.akari-article-surface--type-luminous .akari-article-surface__plate {
  border: 1.5px solid transparent;
  background:
    radial-gradient(
      ellipse 70% 30% at 12% 0%,
      color-mix(in oklab, var(--akari-energy-base) 10%, transparent) 0%,
      transparent 70%
    ) padding-box,
    radial-gradient(
      ellipse 64% 28% at 88% 0%,
      color-mix(in oklab, var(--akari-energy-shift) 10%, transparent) 0%,
      transparent 70%
    ) padding-box,
    linear-gradient(
      var(--md-sys-color-surface-container-low, #f7f2fa),
      var(--md-sys-color-surface-container-low, #f7f2fa)
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 64%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 58%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 46%, transparent),
      color-mix(in oklab, var(--akari-energy-cyan) 42%, transparent)
    ) border-box;
  box-shadow:
    0 12px 34px -12px color-mix(in oklab, var(--akari-energy-base) 22%, transparent),
    0 4px 16px -6px color-mix(in oklab, var(--akari-energy-shift) 16%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-article-surface--type-luminous
  .akari-article-surface__plate {
  background:
    radial-gradient(
      ellipse 70% 30% at 12% 0%,
      color-mix(in oklab, var(--akari-energy-base) 16%, transparent) 0%,
      transparent 70%
    ) padding-box,
    radial-gradient(
      ellipse 64% 28% at 88% 0%,
      color-mix(in oklab, var(--akari-energy-shift) 15%, transparent) 0%,
      transparent 70%
    ) padding-box,
    linear-gradient(
      var(--md-sys-color-surface-container-low, #1d1b20),
      var(--md-sys-color-surface-container-low, #1d1b20)
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 74%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 68%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 56%, transparent),
      color-mix(in oklab, var(--akari-energy-cyan) 50%, transparent)
    ) border-box;
  box-shadow:
    0 16px 40px -12px color-mix(in oklab, var(--md-sys-color-shadow, #000) 54%, transparent),
    0 6px 20px -6px color-mix(in oklab, var(--akari-energy-shift) 24%, transparent);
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
    inset: -14px;
  }

  .akari-article-surface__content {
    padding: 16px 20px 20px;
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
