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
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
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

/* Variant: luminous (borderless outward energy + cursor-driven 3D emboss) */
.akari-license-card--type-luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--md-sys-shape-corner-large-increased, 20px);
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
</style>
