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
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
  >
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

/* Variant: luminous (borderless outward energy + cursor-driven 3D emboss) */
.akari-download-card--type-luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--akari-ui-surface-radius, var(--md-sys-shape-corner-large, 16px));
}

.akari-download-card--type-luminous .akari-download-card__info,
.akari-download-card--type-luminous .akari-download-card__actions {
  position: relative;
  z-index: 1;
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
  background: color-mix(in srgb, var(--md-sys-color-on-surface, #1d1b20) 8%, transparent);
  font-size: 11px;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-download-card__checksum code {
  background: color-mix(in srgb, var(--md-sys-color-on-surface, #e6e0e9) 14%, transparent);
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
  background: color-mix(in srgb, currentColor 14%, transparent);
  font-size: 11px;
  font-weight: 600;
}
</style>
