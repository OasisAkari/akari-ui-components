<script lang="ts">
import type { MotionCurve } from '../motion'

export type SiteNoticeType = 'floating' | 'inline'

export interface SiteNoticeItem {
  id?: string
  text: string
  href?: string
  linkLabel?: string
}

export type SiteNoticeProps = {
  notices: ReadonlyArray<string | SiteNoticeItem>
  intervalMs?: number
  dismissible?: boolean
  open?: boolean
  curve?: MotionCurve
  type?: SiteNoticeType
}

const SITE_NOTICE_TYPES = ['floating', 'inline'] as const
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/web/icon-button'
import '@m3e/icons/outlined/campaign'
import '@m3e/icons/outlined/pause'
import '@m3e/icons/outlined/play_arrow'
import '@m3e/icons/outlined/close'
import '@m3e/icons/outlined/open_in_new'

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  isExternalUrl,
  isSafeUrl,
  parseInlineNodes,
  useComponentI18n,
  useUiContext,
  useUiVariant,
} from '../core'
import { StateMorph } from '../motion'
import { BLOG_NOTICE_LOCALES } from './i18n'

const props = withDefaults(defineProps<SiteNoticeProps>(), {
  intervalMs: 6000,
  dismissible: true,
  open: true,
  curve: 'm3-expressive',
})

const emit = defineEmits<{
  'update:open': [open: boolean]
  dismiss: []
  change: [index: number]
}>()

const uiContext = useUiContext()
const variant = useUiVariant(
  'SiteNotice',
  {
    get type() {
      return props.type
    },
  },
  { type: 'inline' },
  { type: SITE_NOTICE_TYPES },
)
const resolvedType = computed<SiteNoticeType>(() => variant.value.type)
const { t } = useComponentI18n('blogNotice', BLOG_NOTICE_LOCALES)

interface NormalizedNotice {
  id: string
  text: string
  link: { href: string; external: boolean; label: string } | null
}

const normalizedNotices = computed<NormalizedNotice[]>(() =>
  props.notices
    .map((entry, idx) => {
      const item: SiteNoticeItem = typeof entry === 'string' ? { text: entry } : entry
      const text = item.text?.trim() ?? ''
      if (!text) return null
      const rawHref = item.href?.trim() ?? ''
      let link: NormalizedNotice['link'] = null
      if (rawHref && isSafeUrl(rawHref)) {
        const external = isExternalUrl(rawHref)
        const href = external ? rawHref : uiContext.value.resolveUrl(rawHref)
        link = {
          href,
          external,
          label: item.linkLabel?.trim() || rawHref,
        }
      }
      return {
        id: item.id || `notice-${idx}`,
        text,
        link,
      }
    })
    .filter((entry): entry is NormalizedNotice => entry !== null),
)

const rootEl = ref<HTMLElement | null>(null)
const internalOpen = ref(props.open)
const activeIndex = ref(0)
const manuallyPaused = ref(false)
const hoverPaused = ref(false)
const focusPaused = ref(false)
let timer: number | null = null

const isVisible = computed(() => internalOpen.value && normalizedNotices.value.length > 0)
const canRotate = computed(() => normalizedNotices.value.length > 1)
const isPaused = computed(() => manuallyPaused.value || hoverPaused.value || focusPaused.value)

const activeNotice = computed<NormalizedNotice | null>(() => {
  const list = normalizedNotices.value
  if (list.length === 0) return null
  const safeIndex = ((activeIndex.value % list.length) + list.length) % list.length
  return list[safeIndex] ?? null
})

const activeNodes = computed(() =>
  activeNotice.value
    ? parseInlineNodes(activeNotice.value.text, {
        resolveUrl: uiContext.value.resolveUrl,
        allowRelativeMdNormalize: true,
      })
    : [],
)

const positionLabel = computed(() =>
  canRotate.value
    ? t('position', {
        current: (activeIndex.value % normalizedNotices.value.length) + 1,
        total: normalizedNotices.value.length,
      })
    : '',
)

function clearRotationTimer(): void {
  if (timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
}

function advance(): void {
  const count = normalizedNotices.value.length
  if (count <= 1) return
  const next = (activeIndex.value + 1) % count
  activeIndex.value = next
  emit('change', next)
}

function syncTimer(): void {
  clearRotationTimer()
  if (typeof window === 'undefined') return
  if (!isVisible.value || !canRotate.value || isPaused.value) return
  if (!(props.intervalMs > 0)) return
  timer = window.setInterval(advance, props.intervalMs)
}

function onTogglePause(): void {
  manuallyPaused.value = !manuallyPaused.value
}

function onDismiss(): void {
  internalOpen.value = false
  clearRotationTimer()
  emit('update:open', false)
  emit('dismiss')
}

function onMouseEnter(): void {
  hoverPaused.value = true
}

function onMouseLeave(): void {
  hoverPaused.value = false
}

function onFocusIn(): void {
  focusPaused.value = true
}

function onFocusOut(event: FocusEvent): void {
  const next = event.relatedTarget
  if (next instanceof Node && rootEl.value?.contains(next)) {
    return
  }
  focusPaused.value = false
}

watch(
  () => props.open,
  (val) => {
    internalOpen.value = val
  },
)

watch(
  () => normalizedNotices.value.length,
  (len) => {
    if (len === 0) {
      activeIndex.value = 0
    } else if (activeIndex.value >= len) {
      activeIndex.value = 0
    }
  },
)

watch([isVisible, canRotate, isPaused, () => props.intervalMs], syncTimer)

onMounted(syncTimer)
onBeforeUnmount(clearRotationTimer)
</script>

<template>
  <aside
    v-if="isVisible && activeNotice"
    ref="rootEl"
    class="akari-site-notice"
    :class="`akari-site-notice--type-${resolvedType}`"
    :data-type="resolvedType"
    :data-paused="isPaused ? '' : undefined"
    role="region"
    :aria-label="t('regionLabel')"
    @pointerenter="onMouseEnter"
    @pointerleave="onMouseLeave"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
  >
    <m3e-icon class="akari-site-notice__icon" name="campaign" aria-hidden="true"></m3e-icon>

    <StateMorph class="akari-site-notice__morph" :state="activeIndex" :curve="props.curve">
      <div class="akari-site-notice__content" aria-live="polite" aria-atomic="true">
        <span class="akari-site-notice__text">
          <template v-for="(node, idx) in activeNodes" :key="idx">
            <a
              v-if="'link' in node"
              class="akari-site-notice__link"
              :href="node.link.href"
              :target="node.link.external ? '_blank' : undefined"
              :rel="node.link.external ? 'noreferrer noopener' : undefined"
            >
              <template v-for="(child, cIdx) in node.link.children" :key="cIdx">
                <code v-if="'code' in child" class="akari-site-notice__code">{{ child.code }}</code>
                <template v-else>{{ child.text }}</template>
              </template>
            </a>
            <code v-else-if="'code' in node" class="akari-site-notice__code">{{ node.code }}</code>
            <template v-else>{{ node.text }}</template>
          </template>
        </span>
        <a
          v-if="activeNotice.link"
          class="akari-site-notice__cta"
          :href="activeNotice.link.href"
          :target="activeNotice.link.external ? '_blank' : undefined"
          :rel="activeNotice.link.external ? 'noreferrer noopener' : undefined"
        >
          <span>{{ activeNotice.link.label }}</span>
          <m3e-icon
            v-if="activeNotice.link.external"
            name="open_in_new"
            aria-hidden="true"
          ></m3e-icon>
        </a>
      </div>
    </StateMorph>

    <span v-if="positionLabel" class="akari-site-notice__position">
      {{ positionLabel }}
    </span>

    <div class="akari-site-notice__actions">
      <m3e-icon-button
        v-if="canRotate"
        class="akari-site-notice__btn"
        :aria-label="manuallyPaused ? t('resume') : t('pause')"
        :title="manuallyPaused ? t('resume') : t('pause')"
        :aria-pressed="manuallyPaused ? 'true' : 'false'"
        @click="onTogglePause"
      >
        <m3e-icon :name="manuallyPaused ? 'play_arrow' : 'pause'" aria-hidden="true"></m3e-icon>
      </m3e-icon-button>
      <m3e-icon-button
        v-if="props.dismissible"
        class="akari-site-notice__btn"
        :aria-label="t('dismiss')"
        :title="t('dismiss')"
        @click="onDismiss"
      >
        <m3e-icon name="close" aria-hidden="true"></m3e-icon>
      </m3e-icon-button>
    </div>
  </aside>
</template>

<style scoped>
.akari-site-notice {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 8px 10px 8px 14px;
  border-radius: var(--akari-ui-surface-radius, var(--md-sys-shape-corner-large, 16px));
  background: var(--md-sys-color-secondary-container, #e8def8);
  color: var(--md-sys-color-on-secondary-container, #1d192b);
  font-size: 13.5px;
  line-height: 1.5;
}

.akari-site-notice--type-floating {
  box-shadow:
    0 4px 14px -2px color-mix(in srgb, var(--md-sys-color-shadow, #000) 14%, transparent),
    0 1px 4px color-mix(in srgb, var(--md-sys-color-shadow, #000) 8%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-site-notice--type-floating {
  box-shadow:
    0 6px 18px -2px color-mix(in srgb, var(--md-sys-color-shadow, #000) 40%, transparent),
    0 2px 6px color-mix(in srgb, var(--md-sys-color-shadow, #000) 24%, transparent);
}

.akari-site-notice__icon {
  --m3e-icon-size: 18px;
  flex: none;
  color: var(--md-sys-color-primary, #6750a4);
}

.akari-site-notice__morph {
  flex: 1;
  min-inline-size: 0;
}

.akari-site-notice__content {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  align-items: center;
}

.akari-site-notice__text {
  min-inline-size: 0;
}

.akari-site-notice__code {
  padding: 1px 5px;
  border-radius: 5px;
  background: color-mix(in srgb, currentColor 10%, transparent);
  font-size: 0.9em;
}

.akari-site-notice__link,
.akari-site-notice__cta {
  display: inline-flex;
  gap: 3px;
  align-items: center;
  color: var(--md-sys-color-primary, #6750a4);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.akari-site-notice__cta m3e-icon {
  --m3e-icon-size: 14px;
}

.akari-site-notice__position {
  flex: none;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
}

.akari-site-notice__actions {
  display: inline-flex;
  flex: none;
  align-items: center;
}

.akari-site-notice__btn {
  --m3e-icon-button-size: 32px;
  color: inherit;
}

@media (prefers-reduced-motion: reduce) {
  .akari-site-notice,
  .akari-site-notice__morph {
    transition: none;
  }
}
</style>
