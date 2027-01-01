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
      :data-akari-energy-surface="resolvedVariant.type === 'luminous' ? '' : undefined"
      :data-akari-energy-composited="resolvedVariant.type === 'luminous' ? '' : undefined"
      :data-akari-lit="resolvedVariant.type === 'luminous' ? 'custom' : undefined"
      :data-akari-light-rig="resolvedVariant.type === 'luminous' ? '' : undefined"
      actionable
      :href="prevHref"
      @click="onLinkClick(prevHref, $event)"
    >
      <span
        v-if="resolvedVariant.type === 'luminous'"
        class="akari-page-pager__halo"
        data-akari-halo-shell
        aria-hidden="true"
      >
        <span
          class="akari-page-pager__halo-spot"
          data-akari-light-halo
          data-akari-halo-inset="14"
        ></span>
      </span>
      <span
        v-if="resolvedVariant.type === 'luminous'"
        class="akari-page-pager__rim"
        aria-hidden="true"
      >
        <span class="akari-page-pager__rim-spot" data-akari-light-rim></span>
      </span>
      <span
        v-if="resolvedVariant.type === 'luminous'"
        class="akari-page-pager__sheen"
        data-akari-light-sheen-layer
        aria-hidden="true"
      >
        <span
          class="akari-page-pager__sheen-spot"
          data-akari-light-sheen
          data-akari-sheen-scale="4"
        ></span>
      </span>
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
      :data-akari-energy-surface="resolvedVariant.type === 'luminous' ? '' : undefined"
      :data-akari-energy-composited="resolvedVariant.type === 'luminous' ? '' : undefined"
      :data-akari-lit="resolvedVariant.type === 'luminous' ? 'custom' : undefined"
      :data-akari-light-rig="resolvedVariant.type === 'luminous' ? '' : undefined"
      actionable
      :href="nextHref"
      @click="onLinkClick(nextHref, $event)"
    >
      <span
        v-if="resolvedVariant.type === 'luminous'"
        class="akari-page-pager__halo"
        data-akari-halo-shell
        aria-hidden="true"
      >
        <span
          class="akari-page-pager__halo-spot"
          data-akari-light-halo
          data-akari-halo-inset="14"
        ></span>
      </span>
      <span
        v-if="resolvedVariant.type === 'luminous'"
        class="akari-page-pager__rim"
        aria-hidden="true"
      >
        <span class="akari-page-pager__rim-spot" data-akari-light-rim></span>
      </span>
      <span
        v-if="resolvedVariant.type === 'luminous'"
        class="akari-page-pager__sheen"
        data-akari-light-sheen-layer
        aria-hidden="true"
      >
        <span
          class="akari-page-pager__sheen-spot"
          data-akari-light-sheen
          data-akari-sheen-scale="4"
        ></span>
      </span>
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
    --md-sys-color-surface-container,
    #f3edf7
  );
  --m3e-outlined-card-outline-color: transparent;
  --m3e-outlined-card-outline-thickness: 0px;
  --m3e-card-shape: var(--md-sys-shape-corner-large-increased, 20px);
  border-radius: var(--m3e-card-shape, var(--md-sys-shape-corner-large-increased, 20px));
  outline: 3px solid transparent;
  outline-offset: 0px;
  transition:
    transform var(--md-sys-motion-spring-fast-spatial, 320ms cubic-bezier(0.38, 1.21, 0.22, 1)),
    outline-color var(--md-sys-motion-duration-short-4, 180ms)
      var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)),
    outline-offset var(--md-sys-motion-spring-fast-spatial, 260ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

.akari-page-pager[data-type='minimal'] .akari-page-pager__card {
  --m3e-outlined-card-container-color: var(
    --md-sys-color-surface-container,
    #f3edf7
  );
  --m3e-outlined-card-outline-color: transparent;
  --m3e-outlined-card-outline-thickness: 0px;
  --m3e-card-shape: var(--md-sys-shape-corner-medium, 12px);
}

.akari-page-pager[data-type='minimal'] .akari-page-pager__body {
  padding: 14px 18px;
}

.akari-page-pager[data-type='luminous'] .akari-page-pager__card {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--md-sys-shape-corner-large-increased, 20px);
  --m3e-filled-card-container-color: transparent;
  --m3e-card-container-color: transparent;
  --m3e-card-container-elevation: none;
  --m3e-card-hover-container-elevation: none;
  --m3e-card-focus-container-elevation: none;
  --m3e-card-pressed-container-elevation: none;
  --m3e-filled-card-container-elevation: none;
  --m3e-filled-card-hover-container-elevation: none;
  --m3e-filled-card-focus-container-elevation: none;
  --m3e-filled-card-pressed-container-elevation: none;
  --m3e-outlined-card-container-elevation: none;
  --m3e-outlined-card-hover-container-elevation: none;
  --m3e-outlined-card-focus-container-elevation: none;
  --m3e-outlined-card-pressed-container-elevation: none;
  --m3e-card-shape: var(--md-sys-shape-corner-large-increased, 20px);
  border: none;
  border-radius: var(--md-sys-shape-corner-large-increased, 20px);
  background: transparent;
  overflow: visible;
  box-shadow: none;
}

.akari-page-pager[data-type='luminous'] .akari-page-pager__card::after {
  transition: box-shadow var(--md-sys-motion-duration-medium-1, 250ms)
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1));
}

:root[data-akari-vt-capturing]
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card::after,
:root[data-akari-light-settling='flight']
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card::after,
:root[data-akari-light-settling='hold']
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card::after {
  transition: none;
}

.akari-page-pager[data-type='luminous']
  .akari-page-pager__card:is(:hover, :focus-visible) {
  transform: none;
}

.akari-page-pager[data-type='luminous']
  .akari-page-pager__card:is(:hover, :focus-visible)::after {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 82%, transparent),
    inset 0 -1.5px 1.5px
      color-mix(
        in oklab,
        var(--md-sys-color-shadow, #000) 7%,
        var(--akari-energy-base, var(--md-sys-color-primary)) 2.5%
      ),
    0 12px 30px -12px
      color-mix(
        in oklab,
        var(--akari-energy-base, var(--md-sys-color-primary)) 10%,
        color-mix(in oklab, var(--md-sys-color-shadow, #000) 9%, transparent)
      ),
    0 4px 14px -8px
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 7%,
        transparent
      );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card:is(:hover, :focus-visible)::after {
  box-shadow:
    inset 0 1px 0.5px
      color-mix(
        in oklab,
        #ffffff 22%,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 6%
      ),
    inset 0 -1px 1.5px color-mix(in oklab, #000000 32%, transparent),
    0 14px 32px -12px
      color-mix(
        in oklab,
        #000000 50%,
        var(--akari-energy-base, var(--md-sys-color-primary)) 12%
      ),
    0 4px 16px -8px
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 10%,
        transparent
      );
}

.akari-page-pager .akari-page-pager__card:active,
.akari-page-pager[data-type='luminous'] .akari-page-pager__card:active {
  transform: scale(0.992);
  outline: 3px solid
    color-mix(in oklab, var(--md-sys-color-primary, #6750a4) 84%, transparent);
  outline-offset: 3px;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-pager
  .akari-page-pager__card:active,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card:active {
  outline-color: color-mix(
    in oklab,
    var(--md-sys-color-primary, #d0bcff) 88%,
    transparent
  );
}

[data-akari-energy] .akari-page-pager .akari-page-pager__card:active,
.akari-page-pager[data-type='luminous'] .akari-page-pager__card:active {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary, #6750a4)) 84%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  [data-akari-energy]
  .akari-page-pager
  .akari-page-pager__card:active,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card:active {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary, #d0bcff)) 88%,
    transparent
  );
}

.akari-page-pager__halo {
  --_hr: var(--akari-energy-radius, 20px);
}

.akari-page-pager__halo-spot {
  --_lit-bleed-light: color-mix(
    in oklab,
    #ffffff 40%,
    var(--akari-light-bleed, var(--akari-energy-shift))
  );
  --_lit-halo-core: color-mix(
    in oklab,
    var(--akari-light-halo-core),
    var(--_lit-bleed-light) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-halo-tail: color-mix(
    in oklab,
    var(--akari-light-halo-tail),
    var(--_lit-bleed-light) calc(var(--akari-light-bleed-mix, 0%) * 0.8)
  );
  position: absolute;
  top: 0;
  left: 0;
  width: 104px;
  height: 104px;
  pointer-events: none;
  opacity: 0;
  transform-origin: 50% 50%;
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-halo-core) 24%, transparent) 0%,
    color-mix(in oklab, var(--_lit-halo-core) 18%, transparent) 24%,
    color-mix(in oklab, var(--_lit-halo-tail) 10%, transparent) 52%,
    color-mix(in oklab, var(--_lit-halo-tail) 3%, transparent) 78%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__halo-spot {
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
  background: radial-gradient(
    ellipse closest-side,
    color-mix(in oklab, var(--_lit-shift) 31%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 27.5%, transparent) 22%,
    color-mix(in oklab, var(--_lit-spark) 16%, transparent) 50%,
    color-mix(in oklab, var(--akari-energy-base) 5.5%, transparent) 76%,
    transparent 100%
  );
}

.akari-page-pager__rim {
  position: absolute;
  inset: 0;
  z-index: -2;
  border-radius: var(--akari-energy-radius, 20px);
  overflow: hidden;
  pointer-events: none;
  opacity: 1;
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 74%, transparent) 0%,
    color-mix(in oklab, #ffffff 20%, transparent) 42%,
    color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent) 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__rim {
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 16%, transparent) 0%,
    color-mix(in oklab, #ffffff 4%, transparent) 42%,
    color-mix(in oklab, #000000 24%, transparent) 100%
  );
}

.akari-page-pager__rim-spot {
  --_lit-bleed-light: color-mix(
    in oklab,
    #ffffff 34%,
    var(--akari-light-bleed, var(--akari-energy-shift))
  );
  --_lit-rim-vivid: color-mix(
    in oklab,
    var(--akari-light-rim-vivid),
    var(--_lit-bleed-light) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-rim-core: color-mix(
    in oklab,
    #ffffff 42%,
    var(--_lit-rim-vivid)
  );
  --_lit-rim-tail: color-mix(
    in oklab,
    var(--akari-light-rim-tail),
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
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__rim-spot {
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

.akari-page-pager__sheen {
  position: absolute;
  inset: 1.5px;
  z-index: 0;
  border-radius: calc(var(--akari-energy-radius, 20px) - 1.5px);
  overflow: hidden;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
}

.akari-page-pager__sheen-spot {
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
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__sheen-spot {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 8.0%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 6.6%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 3.8%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.4%, transparent) 80%,
    transparent 100%
  );
}

.akari-page-pager[data-type='luminous']
  .akari-page-pager__card[data-akari-lit-active]
  > .akari-page-pager__halo {
  visibility: visible;
}

.akari-page-pager[data-type='luminous']
  .akari-page-pager__card[data-akari-lit-active]
  > .akari-page-pager__halo
  > .akari-page-pager__halo-spot {
  will-change: transform, opacity;
}

.akari-page-pager[data-type='luminous']
  .akari-page-pager__card[data-akari-lit-active]
  > .akari-page-pager__rim
  > .akari-page-pager__rim-spot {
  visibility: visible;
  will-change: transform, opacity;
}

.akari-page-pager[data-type='luminous']
  .akari-page-pager__card[data-akari-lit-hover]
  > .akari-page-pager__sheen {
  visibility: visible;
  will-change: opacity;
}

.akari-page-pager[data-type='luminous']
  .akari-page-pager__card[data-akari-lit-hover]
  > .akari-page-pager__sheen
  > .akari-page-pager__sheen-spot {
  will-change: transform;
}

[data-akari-vt-capturing] .akari-page-pager__halo,
[data-akari-vt-capturing] .akari-page-pager__rim,
[data-akari-vt-capturing] .akari-page-pager__sheen,
:root[data-akari-light-settling='flight'] .akari-page-pager__halo,
:root[data-akari-light-settling='flight'] .akari-page-pager__rim,
:root[data-akari-light-settling='flight'] .akari-page-pager__sheen,
:root[data-akari-light-settling='hold'] .akari-page-pager__halo,
:root[data-akari-light-settling='hold'] .akari-page-pager__rim,
:root[data-akari-light-settling='hold'] .akari-page-pager__sheen {
  visibility: hidden;
  opacity: 0;
  will-change: auto;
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

html[data-akari-gpu-tier='bad'] .akari-page-pager .akari-page-pager__card,
html[data-akari-gpu-tier='bad']
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card::after {
  transition: none;
  will-change: auto;
}

html[data-akari-gpu-tier='bad']
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card::after {
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 78%, transparent),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-base, var(--md-sys-color-primary)) 14%, transparent),
    0 1px 2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent);
}

html[data-akari-gpu-tier='bad']
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card:is(:hover, :focus-visible)::after {
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 82%, transparent),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary)) 26%, transparent),
    0 1px 2px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent);
}

html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card::after {
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 16%, var(--akari-energy-shift, var(--md-sys-color-primary)) 8%),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary)) 20%, transparent),
    0 1px 2px color-mix(in oklab, #000000 32%, transparent);
}

html[data-akari-gpu-tier='bad']:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-page-pager[data-type='luminous']
  .akari-page-pager__card:is(:hover, :focus-visible)::after {
  box-shadow:
    inset 0 1px 0 color-mix(in oklab, #ffffff 22%, var(--akari-energy-shift, var(--md-sys-color-primary)) 10%),
    0 0 0 1px color-mix(in oklab, var(--akari-energy-shift, var(--md-sys-color-primary)) 34%, transparent),
    0 1px 2px color-mix(in oklab, #000000 36%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .akari-page-pager .akari-page-pager__card,
  .akari-page-pager[data-type='luminous'] .akari-page-pager__card,
  .akari-page-pager[data-type='luminous'] .akari-page-pager__card::after,
  .akari-page-pager__halo-spot,
  .akari-page-pager__rim-spot,
  .akari-page-pager__sheen,
  .akari-page-pager__sheen-spot {
    transition: none;
    will-change: auto;
  }

  .akari-page-pager .akari-page-pager__card:active,
  .akari-page-pager[data-type='luminous']
    .akari-page-pager__card:is(:hover, :focus-visible, :active) {
    transform: none;
  }
}

@media (forced-colors: active) {
  .akari-page-pager[data-type='minimal'] .akari-page-pager__card {
    --m3e-outlined-card-outline-color: CanvasText;
    --m3e-outlined-card-outline-thickness: 1px;
  }

  .akari-page-pager .akari-page-pager__card:active,
  .akari-page-pager[data-type='luminous'] .akari-page-pager__card:active {
    outline: 3px solid Highlight;
    outline-offset: 3px;
  }

  .akari-page-pager[data-type='luminous']
    .akari-page-pager__card:is(:hover, :focus-visible)::after,
  :is([scheme='dark'], [data-theme='dark'], .dark)
    .akari-page-pager[data-type='luminous']
    .akari-page-pager__card:is(:hover, :focus-visible)::after {
    box-shadow: none;
  }

  .akari-page-pager__halo,
  .akari-page-pager__rim,
  .akari-page-pager__sheen {
    display: none;
  }
}
</style>
