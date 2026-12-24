<script lang="ts">
export interface PagePagerItem {
  text: string
  link: string
}

export type PagePagerType = 'cards' | 'minimal' | 'luminous'

export interface PagePagerProps {
  prev?: PagePagerItem | null
  next?: PagePagerItem | null
  navigate?: (href: string, event: Event) => void
  type?: PagePagerType
  label?: string
  prevLabel?: string
  nextLabel?: string
}
</script>

<script setup lang="ts">
import { computed, getCurrentInstance } from 'vue'
import '@m3e/web/card'
import '@m3e/web/icon'
import '@m3e/icons/outlined/arrow_back'
import '@m3e/icons/outlined/arrow_forward'

import {
  isExternalUrl,
  isSafeUrl,
  useComponentI18n,
  useUiContext,
  useUiVariant,
} from '../core'
import { READING_LOCALES } from './i18n'

const PAGE_PAGER_TYPES: readonly PagePagerType[] = ['cards', 'minimal', 'luminous']

const props = defineProps<PagePagerProps>()

const emit = defineEmits<{
  navigate: [href: string, event: Event]
}>()

const instance = getCurrentInstance()
const uiContext = useUiContext()
const { t } = useComponentI18n('reading', READING_LOCALES)

const resolvedVariant = useUiVariant(
  'PagePager',
  {
    get type() {
      return props.type
    },
  },
  { type: 'cards' },
  { type: PAGE_PAGER_TYPES },
)

function resolveLink(raw?: string): string | undefined {
  if (!raw || !isSafeUrl(raw)) return undefined
  return isExternalUrl(raw) ? raw : uiContext.value.resolveUrl(raw)
}

const prevHref = computed(() => resolveLink(props.prev?.link))
const nextHref = computed(() => resolveLink(props.next?.link))
const showPrevNext = computed(() => !!(prevHref.value || nextHref.value))
const hasNavigateListener = computed(() => {
  if (props.navigate) return true
  const vnodeProps = instance?.vnode.props as Record<string, unknown> | null | undefined
  return typeof vnodeProps?.onNavigate === 'function'
})

function onLinkClick(href: string | undefined, event: Event): void {
  if (!href) return
  if (isExternalUrl(href)) return
  if (!hasNavigateListener.value) return

  if (event instanceof MouseEvent) {
    const modified =
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    if (modified) return
  }

  event.preventDefault()
  props.navigate?.(href, event)
  emit('navigate', href, event)
}
</script>

<template>
  <nav
    v-if="showPrevNext"
    class="akari-page-pager"
    :data-type="resolvedVariant.type"
    :aria-label="label || t('pagerLabel')"
  >
    <m3e-card
      v-if="prev && prevHref"
      class="akari-page-pager__card akari-page-pager__card--prev"
      :variant="resolvedVariant.type === 'minimal' ? 'outlined' : 'filled'"
      :data-akari-energy="resolvedVariant.type === 'luminous' ? '' : undefined"
      :data-akari-lit="resolvedVariant.type === 'luminous' ? 'custom' : undefined"
      actionable
      :href="prevHref"
      @click="onLinkClick(prevHref, $event)"
    >
      <span class="akari-page-pager__body">
        <span class="akari-page-pager__label">
          <m3e-icon name="arrow_back" aria-hidden="true"></m3e-icon>
          {{ prevLabel || t('previousPage') }}
        </span>
        <span class="akari-page-pager__title">{{ prev.text }}</span>
      </span>
    </m3e-card>

    <m3e-card
      v-if="next && nextHref"
      class="akari-page-pager__card akari-page-pager__card--next"
      :variant="resolvedVariant.type === 'minimal' ? 'outlined' : 'filled'"
      :data-akari-energy="resolvedVariant.type === 'luminous' ? '' : undefined"
      :data-akari-lit="resolvedVariant.type === 'luminous' ? 'custom' : undefined"
      actionable
      :href="nextHref"
      @click="onLinkClick(nextHref, $event)"
    >
      <span class="akari-page-pager__body">
        <span class="akari-page-pager__label">
          {{ nextLabel || t('nextPage') }}
          <m3e-icon name="arrow_forward" aria-hidden="true"></m3e-icon>
        </span>
        <span class="akari-page-pager__title">{{ next.text }}</span>
      </span>
    </m3e-card>
  </nav>
</template>

<style scoped>
.akari-page-pager {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-block-start: 64px;
}

.akari-page-pager__card {
  min-width: 0;
  --m3e-filled-card-container-color: var(
    --md-sys-color-surface-container-low,
    #f7f2fa
  );
  --m3e-card-shape: var(--md-sys-shape-corner-large-increased, 20px);
}

.akari-page-pager[data-type='minimal'] .akari-page-pager__card {
  --m3e-outlined-card-outline-color: var(
    --md-sys-color-outline-variant,
    #cac4d0
  );
  --m3e-card-shape: var(--md-sys-shape-corner-medium, 12px);
}

.akari-page-pager[data-type='minimal'] .akari-page-pager__body {
  padding: 14px 18px;
}

.akari-page-pager[data-type='luminous'] .akari-page-pager__card {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-light-x: 50%;
  --akari-light-y: 50%;
  --m3e-filled-card-container-color: transparent;
  --m3e-card-shape: var(--md-sys-shape-corner-large-increased, 20px);
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border: 1.5px solid transparent;
  border-radius: var(--md-sys-shape-corner-large-increased, 20px);
  background:
    radial-gradient(
      ellipse 72% 90% at 10% 0%,
      color-mix(in oklab, var(--akari-energy-base) 14%, transparent) 0%,
      transparent 68%
    ) padding-box,
    radial-gradient(
      ellipse 64% 80% at 96% 100%,
      color-mix(in oklab, var(--akari-energy-shift) 14%, transparent) 0%,
      transparent 68%
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklab),
      var(--md-sys-color-surface-container-low, #f7f2fa),
      color-mix(in oklab, var(--akari-energy-base) 5%, var(--md-sys-color-surface-container, #f3edf7))
    ) padding-box,
    linear-gradient(
      135deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 58%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 56%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 46%, transparent)
    ) border-box;
  box-shadow:
    0 2px 10px -4px color-mix(in oklab, var(--akari-energy-base) 14%, transparent);
  transition:
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9)),
    box-shadow var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card {
  background:
    radial-gradient(
      ellipse 72% 90% at 10% 0%,
      color-mix(in oklab, var(--akari-energy-base) 20%, transparent) 0%,
      transparent 68%
    ) padding-box,
    radial-gradient(
      ellipse 64% 80% at 96% 100%,
      color-mix(in oklab, var(--akari-energy-shift) 20%, transparent) 0%,
      transparent 68%
    ) padding-box,
    linear-gradient(
      140deg var(--akari-in-oklab),
      var(--md-sys-color-surface-container-low, #1d1b20),
      color-mix(in oklab, var(--akari-energy-base) 8%, var(--md-sys-color-surface-container, #211f26))
    ) padding-box,
    linear-gradient(
      135deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 68%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 64%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 56%, transparent)
    ) border-box;
  box-shadow:
    0 6px 18px -6px color-mix(in oklab, var(--md-sys-color-shadow, #000) 44%, transparent);
}

.akari-page-pager[data-type='luminous'] .akari-page-pager__card::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  background: radial-gradient(
    circle 240px at var(--akari-light-x) var(--akari-light-y),
    color-mix(in oklab, var(--akari-energy-shift) 18%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-spark) 8%, transparent) 42%,
    transparent 74%
  );
  transition: opacity var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

:root[data-akari-hover]
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card:hover::after,
.akari-page-pager[data-type='luminous']
  .akari-page-pager__card:focus-visible::after {
  opacity: 1;
}

.akari-page-pager[data-type='luminous']
  .akari-page-pager__card:is(:hover, :focus-visible) {
  transform: translateY(-2px);
  box-shadow:
    0 14px 30px -10px color-mix(in oklab, var(--akari-energy-base) 26%, transparent),
    0 6px 14px -6px color-mix(in oklab, var(--akari-energy-shift) 20%, transparent);
}

.akari-page-pager[data-type='luminous'] .akari-page-pager__body {
  position: relative;
  z-index: 1;
}

.akari-page-pager[data-type='luminous'] .akari-page-pager__label {
  color: var(--akari-energy-base);
}

.akari-page-pager__card--next {
  grid-column: 2;
}

.akari-page-pager__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px 24px;
}

.akari-page-pager__card--next .akari-page-pager__body {
  align-items: flex-end;
  text-align: end;
}

.akari-page-pager__label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: var(--md-sys-typescale-label-large-font-size, 0.875rem);
  font-weight: var(--md-sys-typescale-label-large-font-weight, 500);
  line-height: var(--md-sys-typescale-label-large-line-height, 1.25rem);
}

.akari-page-pager__label m3e-icon {
  --m3e-icon-size: 18px;
}

/* The arrows point the way the pages run. */
:dir(rtl) .akari-page-pager__label m3e-icon,
[dir='rtl'] .akari-page-pager__label m3e-icon {
  transform: scaleX(-1);
}

.akari-page-pager__title {
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: var(--md-sys-typescale-title-large-font-size, 1.375rem);
  font-weight: var(--md-sys-typescale-title-large-font-weight, 400);
  line-height: var(--md-sys-typescale-title-large-line-height, 1.75rem);
  overflow-wrap: anywhere;
}

.akari-page-pager[data-type='minimal'] .akari-page-pager__title {
  font-size: var(--md-sys-typescale-title-medium-font-size, 1rem);
  font-weight: var(--md-sys-typescale-title-medium-font-weight, 500);
  line-height: var(--md-sys-typescale-title-medium-line-height, 1.5rem);
}

@media (max-width: 600px) {
  .akari-page-pager {
    grid-template-columns: minmax(0, 1fr);
  }

  .akari-page-pager__card--next {
    grid-column: auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-page-pager[data-type='luminous'] .akari-page-pager__card,
  .akari-page-pager[data-type='luminous'] .akari-page-pager__card::after {
    transition: none;
  }

  .akari-page-pager[data-type='luminous']
    .akari-page-pager__card:is(:hover, :focus-visible) {
    transform: none;
  }
}

@media (forced-colors: active) {
  .akari-page-pager[data-type='luminous'] .akari-page-pager__card {
    border-color: CanvasText;
    background: Canvas;
    box-shadow: none;
  }

  .akari-page-pager[data-type='luminous'] .akari-page-pager__card::after {
    display: none;
  }
}
</style>
