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
  >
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
  border-radius: var(--md-sys-shape-corner-large-increased, 20px);
  color: var(--md-sys-color-on-surface, #1d1b20);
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

/* Variant: luminous (AI-era hue-shifted energy) */
.akari-license-card--type-luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  border: 1.5px solid transparent;
  background:
    radial-gradient(
      ellipse 68% 80% at 6% 0%,
      color-mix(in oklab, var(--akari-energy-base) 13%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 56% 72% at 96% 100%,
      color-mix(in oklab, var(--akari-energy-shift) 12%, transparent) 0%,
      transparent 66%
    ) padding-box,
    linear-gradient(
      var(--md-sys-color-surface-container-low, #f7f2fa),
      var(--md-sys-color-surface-container-low, #f7f2fa)
    ) padding-box,
    linear-gradient(
      135deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 58%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 56%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 46%, transparent)
    ) border-box;
  box-shadow:
    0 8px 22px -12px color-mix(in oklab, var(--akari-energy-base) 20%, transparent),
    0 2px 8px -4px color-mix(in oklab, var(--akari-energy-shift) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-license-card--type-luminous {
  background:
    radial-gradient(
      ellipse 68% 80% at 6% 0%,
      color-mix(in oklab, var(--akari-energy-base) 20%, transparent) 0%,
      transparent 66%
    ) padding-box,
    radial-gradient(
      ellipse 56% 72% at 96% 100%,
      color-mix(in oklab, var(--akari-energy-shift) 18%, transparent) 0%,
      transparent 66%
    ) padding-box,
    linear-gradient(
      var(--md-sys-color-surface-container-low, #1d1b20),
      var(--md-sys-color-surface-container-low, #1d1b20)
    ) padding-box,
    linear-gradient(
      135deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 68%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 64%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 54%, transparent)
    ) border-box;
  box-shadow:
    0 12px 26px -12px color-mix(in oklab, var(--md-sys-color-shadow, #000) 48%, transparent),
    0 4px 12px -6px color-mix(in oklab, var(--akari-energy-shift) 20%, transparent);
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
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--akari-energy-base) 20%, transparent);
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

@media (forced-colors: active) {
  .akari-license-card--type-luminous {
    border-color: CanvasText;
    background: Canvas;
    box-shadow: none;
  }
}
</style>
