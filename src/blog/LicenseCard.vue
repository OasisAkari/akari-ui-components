<script lang="ts">
export type LicenseCardType = 'tonal' | 'outlined' | 'luminous'

export interface LicenseCardProps {
  licenseName?: string
  licenseUrl?: string
  author?: string
  permalink?: string
  title?: string
  type?: LicenseCardType
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/copyright'
import '@m3e/icons/outlined/open_in_new'

import { computed } from 'vue'
import { isExternalUrl, isSafeUrl, useComponentI18n, useUiContext, useUiVariant } from '../core'
import { BLOG_LICENSE_LOCALES } from './i18n'

const props = withDefaults(defineProps<LicenseCardProps>(), {
  licenseName: '',
  licenseUrl: '',
  author: '',
  permalink: '',
  title: '',
})

const LICENSE_TYPES: readonly LicenseCardType[] = ['tonal', 'outlined', 'luminous']
const variant = useUiVariant(
  'LicenseCard',
  {
    get type() {
      return props.type
    },
  },
  { type: 'tonal' },
  { type: LICENSE_TYPES },
)
const resolvedType = computed<LicenseCardType>(() => variant.value.type)
const uiContext = useUiContext()
const { t } = useComponentI18n('blogLicense', BLOG_LICENSE_LOCALES)

function resolveSafeHref(raw: string): string {
  const value = raw.trim()
  if (!value || !isSafeUrl(value)) return ''
  return isExternalUrl(value) ? value : uiContext.value.resolveUrl(value)
}

const resolvedLicenseUrl = computed(() => resolveSafeHref(props.licenseUrl))
const licenseIsExternal = computed(
  () => Boolean(resolvedLicenseUrl.value) && isExternalUrl(resolvedLicenseUrl.value),
)
const resolvedPermalink = computed(() => resolveSafeHref(props.permalink))
const permalinkIsExternal = computed(
  () => Boolean(resolvedPermalink.value) && isExternalUrl(resolvedPermalink.value),
)
</script>

<template>
  <aside
    class="akari-license-card"
    :class="`akari-license-card--type-${resolvedType}`"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-energy-surface="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-energy-composited="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
    :data-akari-light-rig="resolvedType === 'luminous' ? '' : undefined"
  >
    <span
      v-if="resolvedType === 'luminous'"
      class="akari-license-card__halo"
      data-akari-halo-shell
      aria-hidden="true"
    >
      <span
        class="akari-license-card__halo-spot"
        data-akari-light-halo
        data-akari-halo-inset="14"
      ></span>
    </span>
    <span
      v-if="resolvedType === 'luminous'"
      class="akari-license-card__rim"
      aria-hidden="true"
    >
      <span class="akari-license-card__rim-spot" data-akari-light-rim></span>
    </span>
    <span
      v-if="resolvedType === 'luminous'"
      class="akari-license-card__sheen"
      data-akari-light-sheen-layer
      aria-hidden="true"
    >
      <span
        class="akari-license-card__sheen-spot"
        data-akari-light-sheen
        data-akari-sheen-scale="4"
      ></span>
    </span>
    <div class="akari-license-card__header">
      <m3e-icon class="akari-license-card__icon" name="copyright" aria-hidden="true"></m3e-icon>
      <span class="akari-license-card__heading">{{ t('heading') }}</span>
    </div>

    <p v-if="props.title" class="akari-license-card__title">{{ props.title }}</p>

    <dl class="akari-license-card__details">
      <div v-if="props.author" class="akari-license-card__row">
        <dt>{{ t('authorLabel') }}</dt>
        <dd>{{ props.author }}</dd>
      </div>

      <div v-if="props.licenseName || resolvedLicenseUrl" class="akari-license-card__row">
        <dt>{{ t('licensedUnder') }}</dt>
        <dd>
          <a
            v-if="resolvedLicenseUrl"
            class="akari-license-card__link"
            :href="resolvedLicenseUrl"
            :target="licenseIsExternal ? '_blank' : undefined"
            :rel="licenseIsExternal ? 'noopener noreferrer' : undefined"
          >
            <span>{{ props.licenseName || resolvedLicenseUrl }}</span>
            <m3e-icon v-if="licenseIsExternal" name="open_in_new" aria-hidden="true"></m3e-icon>
          </a>
          <span v-else>{{ props.licenseName }}</span>
        </dd>
      </div>

      <div v-if="resolvedPermalink" class="akari-license-card__row">
        <dt>{{ t('permalinkLabel') }}</dt>
        <dd>
          <a
            class="akari-license-card__link akari-license-card__permalink"
            :href="resolvedPermalink"
            :target="permalinkIsExternal ? '_blank' : undefined"
            :rel="permalinkIsExternal ? 'noopener noreferrer' : undefined"
          >
            <span>{{ resolvedPermalink }}</span>
            <m3e-icon v-if="permalinkIsExternal" name="open_in_new" aria-hidden="true"></m3e-icon>
          </a>
        </dd>
      </div>
    </dl>

    <p class="akari-license-card__notice">{{ t('copyNotice') }}</p>
  </aside>
</template>

<style scoped>
.akari-license-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-block: 24px;
  padding: 16px 20px;
  border: 1px solid transparent;
  border-radius: var(--md-sys-shape-corner-large-increased, 20px);
  color: var(--md-sys-color-on-surface, #1d1b20);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    border-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-license-card--type-tonal {
  border: 1px solid transparent;
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-license-card--type-tonal {
  background: var(--md-sys-color-surface-container-high, #2b2930);
}

.akari-license-card--type-outlined {
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  background: transparent;
}

/* Variant: luminous (borderless outward energy + composited direct-drive rig) */
.akari-license-card--type-luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--md-sys-shape-corner-large-increased, 20px);
}

.akari-license-card--type-luminous
  > :is(
    .akari-license-card__header,
    .akari-license-card__title,
    .akari-license-card__details,
    .akari-license-card__notice
  ) {
  position: relative;
  z-index: 1;
}

.akari-license-card__halo {
  --_hr: var(--akari-energy-radius, 20px);
}

.akari-license-card__halo-spot {
  --_lit-bleed-light: color-mix(
    in oklab,
    #ffffff 40%,
    var(--akari-light-bleed, var(--akari-energy-shift))
  );
  --_lit-halo-core: color-mix(
    in oklab,
    var(--akari-light-halo-core, color-mix(in oklab, #ffffff 44%, var(--akari-energy-shift))),
    var(--_lit-bleed-light) var(--akari-light-bleed-mix, 0%)
  );
  --_lit-halo-tail: color-mix(
    in oklab,
    var(--akari-light-halo-tail, color-mix(in oklab, #ffffff 50%, var(--akari-energy-spark))),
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
  will-change: transform, opacity;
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
  .akari-license-card--type-luminous
  .akari-license-card__halo-spot {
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

.akari-license-card__rim {
  position: absolute;
  inset: 0;
  z-index: -2;
  border-radius: inherit;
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
  .akari-license-card--type-luminous
  .akari-license-card__rim {
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 16%, transparent) 0%,
    color-mix(in oklab, #ffffff 4%, transparent) 42%,
    color-mix(in oklab, #000000 24%, transparent) 100%
  );
}

.akari-license-card__rim-spot {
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
  will-change: transform, opacity;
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
  .akari-license-card--type-luminous
  .akari-license-card__rim-spot {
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

.akari-license-card__sheen {
  position: absolute;
  inset: 1.5px;
  z-index: 0;
  border-radius: calc(var(--akari-energy-radius, 20px) - 1.5px);
  overflow: hidden;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  will-change: opacity;
}

.akari-license-card__sheen-spot {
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
  will-change: transform;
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
  .akari-license-card--type-luminous
  .akari-license-card__sheen-spot {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 8.0%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 6.6%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 3.8%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.4%, transparent) 80%,
    transparent 100%
  );
}

.akari-license-card--type-luminous[data-akari-lit-active] > .akari-license-card__halo {
  visibility: visible;
}

.akari-license-card--type-luminous[data-akari-lit-active] > .akari-license-card__rim > .akari-license-card__rim-spot {
  visibility: visible;
}

.akari-license-card--type-luminous[data-akari-lit-hover] > .akari-license-card__sheen {
  visibility: visible;
}

[data-akari-vt-capturing] .akari-license-card__halo,
[data-akari-vt-capturing] .akari-license-card__rim,
[data-akari-vt-capturing] .akari-license-card__sheen,
:root[data-akari-light-settling='flight'] .akari-license-card__halo,
:root[data-akari-light-settling='flight'] .akari-license-card__rim,
:root[data-akari-light-settling='flight'] .akari-license-card__sheen,
:root[data-akari-light-settling='hold'] .akari-license-card__halo,
:root[data-akari-light-settling='hold'] .akari-license-card__rim,
:root[data-akari-light-settling='hold'] .akari-license-card__sheen {
  visibility: hidden;
  opacity: 0;
  will-change: auto;
}

.akari-license-card--type-luminous .akari-license-card__icon {
  inline-size: 28px;
  block-size: 28px;
  padding: 5px;
  box-sizing: border-box;
  border-radius: 9px;
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 18%, transparent),
    color-mix(in oklab, var(--akari-energy-shift) 20%, transparent)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 60%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-license-card--type-luminous
  .akari-license-card__icon {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 22%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 38%, transparent);
}

.akari-license-card__header {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--md-sys-color-primary, #6750a4);
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
}

.akari-license-card__icon {
  --m3e-icon-size: 18px;
}

.akari-license-card__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 22px;
}

.akari-license-card__details {
  display: grid;
  gap: 6px;
  margin: 0;
  font-size: 13px;
  line-height: 20px;
}

.akari-license-card__row {
  display: grid;
  grid-template-columns: minmax(5.5rem, max-content) minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
}

.akari-license-card__row dt {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-weight: 500;
}

.akari-license-card__row dd {
  margin: 0;
  min-inline-size: 0;
  overflow-wrap: anywhere;
}

.akari-license-card__link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--md-sys-color-primary, #6750a4);
  text-decoration: none;
}

.akari-license-card__link:hover {
  text-decoration: underline;
}

.akari-license-card__link:focus-visible {
  outline: 2px solid var(--md-sys-color-primary, #6750a4);
  outline-offset: 2px;
  border-radius: 4px;
}

.akari-license-card__link m3e-icon {
  --m3e-icon-size: 14px;
  flex: none;
}

.akari-license-card__permalink {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
}

.akari-license-card__notice {
  margin: 2px 0 0;
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 12px;
  line-height: 18px;
}

@media (max-width: 560px) {
  .akari-license-card__row {
    grid-template-columns: minmax(0, 1fr);
    gap: 2px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-license-card,
  .akari-license-card__halo-spot,
  .akari-license-card__rim-spot,
  .akari-license-card__sheen,
  .akari-license-card__sheen-spot {
    transition: none;
    will-change: auto;
  }
}

@media (forced-colors: active) {
  .akari-license-card__halo,
  .akari-license-card__rim,
  .akari-license-card__sheen {
    display: none;
  }

  .akari-license-card--type-tonal {
    border-color: CanvasText;
  }
}
</style>
