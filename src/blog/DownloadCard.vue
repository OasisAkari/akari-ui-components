<script lang="ts">
export type DownloadCardType = 'tonal' | 'outlined' | 'luminous'

export interface DownloadSourceItem {
  label: string
  url: string
  badge?: string
  download?: boolean | string
}

export type DownloadSourcesInput =
  | Readonly<Record<string, string>>
  | ReadonlyArray<DownloadSourceItem>

export type DownloadCardProps = {
  filename: string
  sources: DownloadSourcesInput
  maxVisible?: number
  sortSources?: (sources: readonly DownloadSourceItem[]) => readonly DownloadSourceItem[]
  fileSize?: string
  checksum?: string
  type?: DownloadCardType
}

const DOWNLOAD_CARD_TYPES = ['tonal', 'outlined', 'luminous'] as const
</script>

<script setup lang="ts">
import '@m3e/web/button'
import '@m3e/web/menu'
import '@m3e/web/icon'
import '@m3e/icons/outlined/attach_file'
import '@m3e/icons/outlined/download'
import '@m3e/icons/outlined/arrow_drop_down'
import '@m3e/icons/outlined/open_in_new'

import { computed, useId } from 'vue'
import {
  isExternalUrl,
  isSafeUrl,
  useComponentI18n,
  useUiContext,
  useUiVariant,
} from '../core'
import { BLOG_DOWNLOAD_LOCALES } from './i18n'

interface ResolvedDownloadSource extends DownloadSourceItem {
  resolvedUrl: string
  external: boolean
}

const props = withDefaults(defineProps<DownloadCardProps>(), {
  maxVisible: 2,
  sortSources: undefined,
  fileSize: '',
  checksum: '',
})

const emit = defineEmits<{
  download: [source: DownloadSourceItem]
}>()

const uiContext = useUiContext()
const variant = useUiVariant(
  'DownloadCard',
  {
    get type() {
      return props.type
    },
  },
  { type: 'tonal' },
  { type: DOWNLOAD_CARD_TYPES },
)
const resolvedType = computed<DownloadCardType>(() => variant.value.type)
const { t } = useComponentI18n('blogDownload', BLOG_DOWNLOAD_LOCALES)
const menuId = `akari-download-menu-${useId()}`

const normalizedSources = computed<ResolvedDownloadSource[]>(() => {
  const rawList: DownloadSourceItem[] = Array.isArray(props.sources)
    ? props.sources.map((item) => ({ ...item }))
    : Object.entries(props.sources).map(([label, url]) => ({ label, url }))

  const safeList = rawList.filter((item) => {
    const label = item.label?.trim()
    const url = item.url?.trim()
    return Boolean(label && url && isSafeUrl(url))
  })

  const ordered = props.sortSources ? props.sortSources(safeList) : safeList

  return ordered
    .filter((item) => item.url?.trim() && isSafeUrl(item.url.trim()))
    .map((item) => {
      const trimmed = item.url.trim()
      const external = isExternalUrl(trimmed)
      return {
        ...item,
        label: item.label.trim(),
        url: trimmed,
        resolvedUrl: external ? trimmed : uiContext.value.resolveUrl(trimmed),
        external,
      }
    })
})

const visibleLimit = computed(() => Math.max(0, Math.floor(props.maxVisible)))
const inlineSources = computed(() => normalizedSources.value.slice(0, visibleLimit.value))
const overflowSources = computed(() => normalizedSources.value.slice(visibleLimit.value))

function downloadAttr(source: ResolvedDownloadSource): string | undefined {
  if (source.download === true) return props.filename
  if (typeof source.download === 'string' && source.download.trim()) {
    return source.download.trim()
  }
  return undefined
}

function onDownload(source: ResolvedDownloadSource): void {
  emit('download', {
    label: source.label,
    url: source.url,
    badge: source.badge,
    download: source.download,
  })
}
</script>

<template>
  <div
    class="akari-download-card"
    :class="`akari-download-card--type-${resolvedType}`"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-energy-surface="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-energy-composited="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
    :data-akari-light-rig="resolvedType === 'luminous' ? '' : undefined"
  >
    <span
      v-if="resolvedType === 'luminous'"
      class="akari-download-card__halo"
      data-akari-halo-shell
      aria-hidden="true"
    >
      <span
        class="akari-download-card__halo-spot"
        data-akari-light-halo
        data-akari-halo-inset="14"
      ></span>
    </span>
    <span
      v-if="resolvedType === 'luminous'"
      class="akari-download-card__rim"
      aria-hidden="true"
    >
      <span class="akari-download-card__rim-spot" data-akari-light-rim></span>
    </span>
    <span
      v-if="resolvedType === 'luminous'"
      class="akari-download-card__sheen"
      data-akari-light-sheen-layer
      aria-hidden="true"
    >
      <span
        class="akari-download-card__sheen-spot"
        data-akari-light-sheen
        data-akari-sheen-scale="4"
      ></span>
    </span>
    <div class="akari-download-card__info">
      <m3e-icon class="akari-download-card__icon" name="attach_file" aria-hidden="true"></m3e-icon>
      <div class="akari-download-card__meta">
        <span class="akari-download-card__filename">{{ props.filename }}</span>
        <span
          v-if="props.fileSize || props.checksum"
          class="akari-download-card__details"
        >
          <span v-if="props.fileSize" class="akari-download-card__detail">
            {{ t('fileSize') }}: {{ props.fileSize }}
          </span>
          <span v-if="props.checksum" class="akari-download-card__detail akari-download-card__checksum">
            {{ t('checksum') }}: <code>{{ props.checksum }}</code>
          </span>
        </span>
      </div>
    </div>

    <div v-if="normalizedSources.length > 0" class="akari-download-card__actions">
      <m3e-button
        v-for="(source, idx) in inlineSources"
        :key="`${source.label}-${idx}`"
        :variant="idx === 0 ? 'filled' : 'tonal'"
        class="akari-download-card__btn"
        :href="source.resolvedUrl"
        :target="source.external ? '_blank' : undefined"
        :rel="source.external ? 'noreferrer noopener' : undefined"
        :download="downloadAttr(source)"
        @click="onDownload(source)"
      >
        <m3e-icon
          slot="icon"
          :name="source.external ? 'open_in_new' : 'download'"
          aria-hidden="true"
        ></m3e-icon>
        <span>{{ source.label }}</span>
        <span v-if="source.badge" class="akari-download-card__badge">{{ source.badge }}</span>
      </m3e-button>

      <template v-if="overflowSources.length > 0">
        <m3e-button variant="outlined" class="akari-download-card__more">
          <m3e-menu-trigger :for="menuId">
            <span>{{ t('moreSources') }}</span>
            <m3e-icon slot="end" name="arrow_drop_down" aria-hidden="true"></m3e-icon>
          </m3e-menu-trigger>
        </m3e-button>
        <m3e-menu :id="menuId" position-x="before" position-y="below">
          <m3e-menu-item
            v-for="(source, idx) in overflowSources"
            :key="`${source.label}-${idx}`"
            :href="source.resolvedUrl"
            :target="source.external ? '_blank' : undefined"
            :rel="source.external ? 'noreferrer noopener' : undefined"
            :download="downloadAttr(source)"
            @click="onDownload(source)"
          >
            {{ source.label }}
            <span v-if="source.badge" slot="trailing">{{ source.badge }}</span>
          </m3e-menu-item>
        </m3e-menu>
      </template>
    </div>
  </div>
</template>

<style scoped>
.akari-download-card {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border: 1px solid transparent;
  border-radius: var(--akari-ui-surface-radius, var(--md-sys-shape-corner-large, 16px));
  background: var(--md-sys-color-surface-container-low, #f7f2fa);
  color: var(--md-sys-color-on-surface, #1d1b20);
  transition:
    background-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1)),
    border-color var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-download-card--type-outlined {
  background: var(--md-sys-color-surface, #fef7ff);
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
}

/* Variant: luminous (borderless outward energy + composited direct-drive rig) */
.akari-download-card--type-luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--akari-ui-surface-radius, var(--md-sys-shape-corner-large, 16px));
}

.akari-download-card--type-luminous .akari-download-card__info,
.akari-download-card--type-luminous .akari-download-card__actions {
  position: relative;
  z-index: 1;
}

.akari-download-card__halo {
  --_hr: var(--akari-energy-radius, 16px);
}

.akari-download-card__halo-spot {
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
  .akari-download-card--type-luminous
  .akari-download-card__halo-spot {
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

.akari-download-card__rim {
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
  .akari-download-card--type-luminous
  .akari-download-card__rim {
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 16%, transparent) 0%,
    color-mix(in oklab, #ffffff 4%, transparent) 42%,
    color-mix(in oklab, #000000 24%, transparent) 100%
  );
}

.akari-download-card__rim-spot {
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
  .akari-download-card--type-luminous
  .akari-download-card__rim-spot {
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

.akari-download-card__sheen {
  position: absolute;
  inset: 1.5px;
  z-index: 0;
  border-radius: calc(var(--akari-energy-radius, 16px) - 1.5px);
  overflow: hidden;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  will-change: opacity;
}

.akari-download-card__sheen-spot {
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
  .akari-download-card--type-luminous
  .akari-download-card__sheen-spot {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 8.0%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 6.6%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 3.8%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.4%, transparent) 80%,
    transparent 100%
  );
}

.akari-download-card--type-luminous[data-akari-lit-active] > .akari-download-card__halo {
  visibility: visible;
}

.akari-download-card--type-luminous[data-akari-lit-active] > .akari-download-card__rim > .akari-download-card__rim-spot {
  visibility: visible;
}

.akari-download-card--type-luminous[data-akari-lit-hover] > .akari-download-card__sheen {
  visibility: visible;
}

[data-akari-vt-capturing] .akari-download-card__halo,
[data-akari-vt-capturing] .akari-download-card__rim,
[data-akari-vt-capturing] .akari-download-card__sheen,
:root[data-akari-light-settling='flight'] .akari-download-card__halo,
:root[data-akari-light-settling='flight'] .akari-download-card__rim,
:root[data-akari-light-settling='flight'] .akari-download-card__sheen,
:root[data-akari-light-settling='hold'] .akari-download-card__halo,
:root[data-akari-light-settling='hold'] .akari-download-card__rim,
:root[data-akari-light-settling='hold'] .akari-download-card__sheen {
  visibility: hidden;
  opacity: 0;
  will-change: auto;
}

.akari-download-card--type-luminous .akari-download-card__icon {
  inline-size: 38px;
  block-size: 38px;
  padding: 8px;
  box-sizing: border-box;
  border-radius: 12px;
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    color-mix(in oklab, var(--akari-energy-base) 18%, transparent),
    color-mix(in oklab, var(--akari-energy-shift) 22%, transparent)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 60%, transparent),
    inset 0 -1px 1px color-mix(in oklab, var(--akari-energy-base) 14%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-download-card--type-luminous
  .akari-download-card__icon {
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 22%, transparent),
    inset 0 -1px 1px color-mix(in oklab, #000000 38%, transparent);
}

.akari-download-card__info {
  display: flex;
  gap: 12px;
  align-items: center;
  min-inline-size: 0;
  flex: 1 1 200px;
}

.akari-download-card__icon {
  --m3e-icon-size: 22px;
  flex: none;
  color: var(--md-sys-color-primary, #6750a4);
}

.akari-download-card__meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-inline-size: 0;
}

.akari-download-card__filename {
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.akari-download-card__details {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant, #49454f);
}

.akari-download-card__checksum code {
  padding: 1px 4px;
  border-radius: 4px;
  background: color-mix(in oklab, var(--md-sys-color-on-surface, #1d1b20) 8%, transparent);
  font-size: 11px;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-download-card__checksum code {
  background: color-mix(in oklab, var(--md-sys-color-on-surface, #e6e0e9) 14%, transparent);
}

.akari-download-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.akari-download-card__badge {
  margin-inline-start: 6px;
  padding: 1px 6px;
  border-radius: var(--md-sys-shape-corner-full, 999px);
  background: color-mix(in oklab, currentColor 14%, transparent);
  font-size: 11px;
  font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
  .akari-download-card,
  .akari-download-card__halo-spot,
  .akari-download-card__rim-spot,
  .akari-download-card__sheen,
  .akari-download-card__sheen-spot {
    transition: none;
    will-change: auto;
  }
}

@media (forced-colors: active) {
  .akari-download-card__halo,
  .akari-download-card__rim,
  .akari-download-card__sheen {
    display: none;
  }

  .akari-download-card--type-tonal {
    border-color: CanvasText;
  }
}
</style>
