<script lang="ts">
import type { MotionCurve } from '../motion'
import type { AkariHeroPatternName } from '../reading'

export type SiteNoticeType = 'inline' | 'floating' | 'pill' | 'spotlight' | 'aurora'
export type SiteNoticeKind = 'announcement' | 'release' | 'tip' | 'warning'

export interface SiteNoticeItem {
  id?: string
  kind?: SiteNoticeKind
  badge?: string
  title?: string
  icon?: string
  accentColor?: string
  accentColorDark?: string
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
  accentColor?: string
  accentColorDark?: string
  pattern?: AkariHeroPatternName | null
  showProgressBar?: boolean
  type?: SiteNoticeType
}

const SITE_NOTICE_TYPES = ['inline', 'floating', 'pill', 'spotlight', 'aurora'] as const
const ROUNDED_NOTICE_ICONS = new Set([
  'campaign',
  'rocket_launch',
  'bolt',
  'lightbulb',
  'warning',
])
const DEFAULT_KIND_ICONS: Record<SiteNoticeKind, string> = {
  announcement: 'campaign',
  release: 'rocket_launch',
  tip: 'bolt',
  warning: 'warning',
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/web/icon-button'
import '@m3e/icons/outlined/campaign'
import '@m3e/icons/outlined/rocket_launch'
import '@m3e/icons/outlined/bolt'
import '@m3e/icons/outlined/warning'
import '@m3e/icons/rounded/campaign'
import '@m3e/icons/rounded/rocket_launch'
import '@m3e/icons/rounded/bolt'
import '@m3e/icons/rounded/lightbulb'
import '@m3e/icons/rounded/warning'
import '@m3e/icons/outlined/arrow_forward'
import '@m3e/icons/outlined/chevron_left'
import '@m3e/icons/outlined/chevron_right'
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
  accentColor: '',
  accentColorDark: '',
  pattern: undefined,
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
    get showProgressBar() {
      return props.showProgressBar
    },
  },
  { type: 'inline' as SiteNoticeType, showProgressBar: true },
  { type: SITE_NOTICE_TYPES },
)
const resolvedType = computed<SiteNoticeType>(() => variant.value.type)
const resolvedShowProgressBar = computed<boolean>(() => Boolean(variant.value.showProgressBar))
const { t } = useComponentI18n('blogNotice', BLOG_NOTICE_LOCALES)

interface NormalizedNotice {
  id: string
  kind: SiteNoticeKind
  badge: string
  title: string
  icon: string
  accentColor: string
  accentColorDark: string
  text: string
  link: { href: string; external: boolean; label: string } | null
}

const normalizedNotices = computed<NormalizedNotice[]>(() =>
  props.notices
    .map((entry, idx) => {
      const item: SiteNoticeItem = typeof entry === 'string' ? { text: entry } : entry
      const text = item.text?.trim() ?? ''
      if (!text) return null
      const kind: SiteNoticeKind = item.kind ?? 'announcement'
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
        kind,
        badge: item.badge?.trim() ?? '',
        title: item.title?.trim() ?? '',
        icon: item.icon?.trim() || DEFAULT_KIND_ICONS[kind],
        accentColor: item.accentColor?.trim() || props.accentColor.trim(),
        accentColorDark: item.accentColorDark?.trim() || props.accentColorDark.trim(),
        text,
        link,
      }
    })
    .filter((entry): entry is NormalizedNotice => entry !== null),
)

const rootEl = ref<HTMLElement | null>(null)
const internalOpen = ref(props.open)
const activeIndex = ref(0)
const progressEpoch = ref(0)
const manuallyPaused = ref(false)
const hoverPaused = ref(false)
const focusPaused = ref(false)

let timer: number | null = null
let timerStartedAt: number | null = null
let remainingMs = props.intervalMs > 0 ? props.intervalMs : 0

const isVisible = computed(() => internalOpen.value && normalizedNotices.value.length > 0)
const canRotate = computed(() => normalizedNotices.value.length > 1)
const isPaused = computed(() => manuallyPaused.value || hoverPaused.value || focusPaused.value)

const safeActiveIndex = computed(() => {
  const count = normalizedNotices.value.length
  if (count === 0) return 0
  return ((activeIndex.value % count) + count) % count
})

const activeNotice = computed<NormalizedNotice | null>(() => {
  const list = normalizedNotices.value
  if (list.length === 0) return null
  return list[safeActiveIndex.value] ?? null
})

const isRoundedEmblemIcon = computed<boolean>(() =>
  Boolean(activeNotice.value && ROUNDED_NOTICE_ICONS.has(activeNotice.value.icon)),
)

const activeNodes = computed(() =>
  activeNotice.value
    ? parseInlineNodes(activeNotice.value.text, {
        resolveUrl: uiContext.value.resolveUrl,
        allowRelativeMdNormalize: true,
      })
    : [],
)

const effectivePattern = computed<AkariHeroPatternName | null>(() => {
  if (props.pattern === null) return null
  if (props.pattern !== undefined) return props.pattern
  if (resolvedType.value === 'spotlight') return 'dots'
  if (resolvedType.value === 'aurora') return 'waves'
  return null
})

const hasHeaderRow = computed(() =>
  Boolean(activeNotice.value?.badge || activeNotice.value?.title),
)

const rootStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {
    '--_notice-interval': `${Math.max(0, props.intervalMs)}ms`,
  }
  if (activeNotice.value?.accentColor) {
    style['--akari-notice-accent'] = activeNotice.value.accentColor
  }
  if (activeNotice.value?.accentColorDark) {
    style['--akari-notice-accent-dark'] = activeNotice.value.accentColorDark
  }
  return style
})

const positionLabel = computed(() =>
  canRotate.value
    ? t('position', {
        current: safeActiveIndex.value + 1,
        total: normalizedNotices.value.length,
      })
    : '',
)

function resetRemaining(): void {
  remainingMs = props.intervalMs > 0 ? props.intervalMs : 0
  timerStartedAt = null
}

function clearRotationTimer(recordElapsed = false): void {
  if (recordElapsed && timerStartedAt !== null) {
    const elapsed = Date.now() - timerStartedAt
    remainingMs = Math.max(0, remainingMs - elapsed)
  }
  timerStartedAt = null
  if (timer !== null) {
    window.clearTimeout(timer)
    timer = null
  }
}

function scheduleRotation(): void {
  clearRotationTimer(false)
  if (typeof window === 'undefined') return
  if (!isVisible.value || !canRotate.value || isPaused.value) return
  if (!(props.intervalMs > 0)) return
  const delay = Math.max(0, remainingMs > 0 ? remainingMs : props.intervalMs)
  timerStartedAt = Date.now()
  timer = window.setTimeout(() => {
    timer = null
    timerStartedAt = null
    advance()
  }, delay)
}

function goTo(index: number): void {
  const count = normalizedNotices.value.length
  if (count === 0) return
  const next = ((index % count) + count) % count
  if (next === safeActiveIndex.value) return
  activeIndex.value = next
  progressEpoch.value += 1
  resetRemaining()
  emit('change', next)
  scheduleRotation()
}

function advance(): void {
  const count = normalizedNotices.value.length
  if (count <= 1) return
  const next = (safeActiveIndex.value + 1) % count
  activeIndex.value = next
  progressEpoch.value += 1
  resetRemaining()
  emit('change', next)
  scheduleRotation()
}

function stepPrev(): void {
  goTo(safeActiveIndex.value - 1)
}

function stepNext(): void {
  goTo(safeActiveIndex.value + 1)
}

function onKeyDown(event: KeyboardEvent): void {
  if (!canRotate.value) return
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    stepNext()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    stepPrev()
  }
}

function onTogglePause(): void {
  manuallyPaused.value = !manuallyPaused.value
}

function onDismiss(): void {
  internalOpen.value = false
  clearRotationTimer(false)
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
    progressEpoch.value += 1
    resetRemaining()
    scheduleRotation()
  },
)

watch(
  () => props.intervalMs,
  () => {
    progressEpoch.value += 1
    resetRemaining()
    scheduleRotation()
  },
)

watch(isPaused, (paused) => {
  if (paused) {
    clearRotationTimer(true)
  } else {
    scheduleRotation()
  }
})

watch([isVisible, canRotate], () => {
  if (!isVisible.value || !canRotate.value) {
    clearRotationTimer(false)
    resetRemaining()
  } else if (!isPaused.value) {
    scheduleRotation()
  }
})

onMounted(() => {
  resetRemaining()
  scheduleRotation()
})
onBeforeUnmount(() => clearRotationTimer(false))
</script>

<template>
  <aside
    v-if="isVisible && activeNotice"
    ref="rootEl"
    class="akari-site-notice"
    :class="[
      `akari-site-notice--type-${resolvedType}`,
      `akari-site-notice--kind-${activeNotice.kind}`,
      {
        'akari-site-notice--stacked':
          (resolvedType === 'spotlight' || resolvedType === 'aurora') && hasHeaderRow,
      },
    ]"
    :style="rootStyle"
    :data-type="resolvedType"
    :data-kind="activeNotice.kind"
    :data-paused="isPaused ? '' : undefined"
    :data-akari-energy="resolvedType === 'aurora' ? '' : undefined"
    :data-akari-energy-surface="resolvedType === 'aurora' ? 'aurora' : undefined"
    :data-akari-energy-composited="resolvedType === 'aurora' ? '' : undefined"
    :data-akari-lit="resolvedType === 'aurora' ? 'custom' : undefined"
    :data-akari-light-rig="resolvedType === 'aurora' ? '' : undefined"
    :data-akari-pattern="effectivePattern ?? undefined"
    role="region"
    :aria-label="t('regionLabel')"
    @keydown="onKeyDown"
    @pointerenter="onMouseEnter"
    @pointerleave="onMouseLeave"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
  >
    <span
      v-if="resolvedType === 'aurora'"
      class="akari-site-notice__halo"
      data-akari-halo-shell
      aria-hidden="true"
    >
      <span
        class="akari-site-notice__halo-spot"
        data-akari-light-halo
        data-akari-halo-inset="14"
      ></span>
    </span>
    <span
      v-if="resolvedType === 'aurora'"
      class="akari-site-notice__rim"
      aria-hidden="true"
    >
      <span class="akari-site-notice__rim-spot" data-akari-light-rim></span>
    </span>
    <span
      v-if="resolvedType === 'aurora'"
      class="akari-site-notice__sheen"
      data-akari-light-sheen-layer
      aria-hidden="true"
    >
      <span
        class="akari-site-notice__sheen-spot"
        data-akari-light-sheen
        data-akari-sheen-scale="4.125"
      ></span>
    </span>
    <span class="akari-site-notice__glow" aria-hidden="true"></span>
    <span
      v-if="effectivePattern"
      class="akari-site-notice__pattern"
      data-akari-pattern-layer
      aria-hidden="true"
    ></span>

    <span :key="`${activeNotice.id}-${safeActiveIndex}`" class="akari-site-notice__emblem" aria-hidden="true">
      <m3e-icon
        class="akari-site-notice__icon"
        :name="activeNotice.icon"
        :variant="isRoundedEmblemIcon ? 'rounded' : undefined"
        filled=""
        aria-hidden="true"
      ></m3e-icon>
    </span>

    <StateMorph class="akari-site-notice__morph" :state="safeActiveIndex" :curve="props.curve">
      <div class="akari-site-notice__content" aria-live="polite" aria-atomic="true">
        <div
          v-if="hasHeaderRow"
          class="akari-site-notice__header"
        >
          <span v-if="activeNotice.badge" class="akari-site-notice__badge">
            {{ activeNotice.badge }}
          </span>
          <strong v-if="activeNotice.title" class="akari-site-notice__title">
            {{ activeNotice.title }}
          </strong>
        </div>

        <div class="akari-site-notice__body">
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
              class="akari-site-notice__cta-icon"
              :name="activeNotice.link.external ? 'open_in_new' : 'arrow_forward'"
              aria-hidden="true"
            ></m3e-icon>
          </a>
        </div>
      </div>
    </StateMorph>

    <div class="akari-site-notice__trailing">
      <div v-if="canRotate" class="akari-site-notice__stepper">
        <button
          v-if="resolvedType === 'spotlight' || resolvedType === 'aurora'"
          type="button"
          class="akari-site-notice__step-arrow"
          :aria-label="t('prev')"
          :title="t('prev')"
          @click="stepPrev"
        >
          <m3e-icon name="chevron_left" aria-hidden="true"></m3e-icon>
        </button>

        <div class="akari-site-notice__dots" role="tablist" :aria-label="t('regionLabel')">
          <button
            v-for="(item, idx) in normalizedNotices"
            :key="item.id"
            type="button"
            role="tab"
            class="akari-site-notice__dot"
            :class="{ 'akari-site-notice__dot--active': idx === safeActiveIndex }"
            :aria-selected="idx === safeActiveIndex ? 'true' : 'false'"
            :aria-label="t('goTo', { index: idx + 1, total: normalizedNotices.length })"
            :title="t('goTo', { index: idx + 1, total: normalizedNotices.length })"
            @click="goTo(idx)"
          >
            <span
              v-if="idx === safeActiveIndex && props.intervalMs > 0"
              :key="`fill-${safeActiveIndex}-${progressEpoch}`"
              class="akari-site-notice__dot-fill"
              aria-hidden="true"
            ></span>
          </button>
        </div>

        <button
          v-if="resolvedType === 'spotlight' || resolvedType === 'aurora'"
          type="button"
          class="akari-site-notice__step-arrow"
          :aria-label="t('next')"
          :title="t('next')"
          @click="stepNext"
        >
          <m3e-icon name="chevron_right" aria-hidden="true"></m3e-icon>
        </button>
      </div>

      <span
        v-if="positionLabel && (resolvedType === 'spotlight' || resolvedType === 'aurora')"
        class="akari-site-notice__position"
      >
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
    </div>

    <span
      v-if="resolvedShowProgressBar && resolvedType === 'floating' && canRotate && props.intervalMs > 0"
      :key="`bar-${safeActiveIndex}-${progressEpoch}`"
      class="akari-site-notice__progress-bar"
      aria-hidden="true"
    ></span>
  </aside>
</template>

<style scoped>
.akari-site-notice {
  --_notice-accent: var(--akari-notice-accent, var(--md-sys-color-primary, #6750a4));
  --_notice-bg: color-mix(
    in oklab,
    var(--_notice-accent) 9%,
    var(--md-sys-color-surface-container, #f3edf7)
  );
  position: relative;
  isolation: isolate;
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 10px 12px 10px 14px;
  border-radius: var(--akari-ui-surface-radius, var(--md-sys-shape-corner-large-increased, 20px));
  background: var(--_notice-bg);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 13.5px;
  line-height: 1.5;
  overflow: hidden;
  transition:
    background-color var(--md-sys-motion-spring-slow-effects, 360ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    box-shadow var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.8, 0.34, 1));
}

.akari-site-notice--kind-release {
  --_notice-accent: var(--akari-notice-accent, var(--md-sys-color-tertiary, #7d5260));
}

.akari-site-notice--kind-tip {
  --_notice-accent: var(
    --akari-notice-accent,
    color-mix(in oklab, #006874 78%, var(--md-sys-color-primary, #6750a4))
  );
}

.akari-site-notice--kind-warning {
  --_notice-accent: var(
    --akari-notice-accent,
    color-mix(in oklab, #b35900 78%, var(--md-sys-color-primary, #6750a4))
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-site-notice {
  --_notice-accent: var(
    --akari-notice-accent-dark,
    var(--akari-notice-accent, var(--md-sys-color-primary, #d0bcff))
  );
  --_notice-bg: color-mix(
    in oklab,
    var(--_notice-accent) 13%,
    var(--md-sys-color-surface-container, #211f26)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-site-notice--kind-release {
  --_notice-accent: var(
    --akari-notice-accent-dark,
    var(--akari-notice-accent, var(--md-sys-color-tertiary, #efb8c8))
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-site-notice--kind-tip {
  --_notice-accent: var(
    --akari-notice-accent-dark,
    var(
      --akari-notice-accent,
      color-mix(in oklab, #4fd8eb 80%, var(--md-sys-color-primary, #d0bcff))
    )
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-site-notice--kind-warning {
  --_notice-accent: var(
    --akari-notice-accent-dark,
    var(
      --akari-notice-accent,
      color-mix(in oklab, #ffb870 80%, var(--md-sys-color-primary, #d0bcff))
    )
  );
}

/* Variant: floating */
.akari-site-notice--type-floating {
  --_notice-bg: color-mix(
    in oklab,
    var(--_notice-accent) 11%,
    color-mix(in oklab, var(--md-sys-color-surface-container-low, #f7f2fa) 86%, transparent)
  );
  padding-inline-start: 12px;
  border-radius: 22px;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow:
    0 14px 32px -10px color-mix(
      in oklab,
      var(--_notice-accent) 24%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 16%, transparent)
    ),
    0 4px 12px -4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 10%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-site-notice--type-floating {
  --_notice-bg: color-mix(
    in oklab,
    var(--_notice-accent) 16%,
    color-mix(in oklab, var(--md-sys-color-surface-container-high, #2b2930) 84%, transparent)
  );
  box-shadow:
    0 16px 36px -10px color-mix(in oklab, var(--md-sys-color-shadow, #000) 56%, transparent),
    0 6px 16px -4px color-mix(
      in oklab,
      var(--_notice-accent) 26%,
      color-mix(in oklab, var(--md-sys-color-shadow, #000) 32%, transparent)
    );
}

/* Variant: pill */
.akari-site-notice--type-pill {
  inline-size: fit-content;
  max-inline-size: 100%;
  margin-inline: auto;
  gap: 10px;
  padding: 6px 10px 6px 8px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  box-shadow:
    0 2px 10px -2px color-mix(in oklab, var(--_notice-accent) 14%, transparent),
    0 1px 3px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-site-notice--type-pill {
  box-shadow:
    0 4px 14px -4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 42%, transparent),
    0 1px 4px color-mix(in oklab, var(--_notice-accent) 16%, transparent);
}

/* Variant: spotlight */
.akari-site-notice--type-spotlight {
  gap: 14px;
  padding: 14px 16px 14px 18px;
  border-radius: var(--md-sys-shape-corner-extra-large, 24px);
  box-shadow:
    0 4px 18px -6px color-mix(in oklab, var(--_notice-accent) 16%, transparent),
    0 1px 4px color-mix(in oklab, var(--md-sys-color-shadow, #000) 6%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-site-notice--type-spotlight {
  box-shadow:
    0 8px 24px -6px color-mix(in oklab, var(--md-sys-color-shadow, #000) 42%, transparent),
    0 2px 6px color-mix(in oklab, var(--_notice-accent) 18%, transparent);
}

/* Variant: aurora (borderless outward aurora energy + cursor 3D emboss) */
.akari-site-notice--type-aurora {
  --akari-energy-source: var(--_notice-accent);
  --akari-site-notice-radius: var(--md-sys-shape-corner-extra-large, 24px);
  --akari-energy-radius: var(--akari-site-notice-radius);
  gap: 14px;
  padding: 14px 16px 14px 18px;
  border-radius: var(--akari-site-notice-radius);
  overflow: visible;
}

.akari-site-notice--type-aurora .akari-site-notice__glow,
.akari-site-notice--type-aurora .akari-site-notice__pattern {
  inset: 1.5px;
  z-index: 0;
  border-radius: calc(var(--akari-site-notice-radius, 24px) - 1.5px);
}

.akari-site-notice--type-aurora .akari-site-notice__emblem,
.akari-site-notice--type-aurora .akari-site-notice__morph,
.akari-site-notice--type-aurora .akari-site-notice__trailing {
  position: relative;
  z-index: 1;
}

/* Static ambient glow under aurora; compositor __sheen handles cursor tracking with zero repaints */
.akari-site-notice--type-aurora .akari-site-notice__glow {
  background: radial-gradient(
    circle 420px at 16% 50%,
    color-mix(in oklab, var(--akari-energy-shift) 8%, transparent) 0%,
    color-mix(in oklab, var(--akari-energy-shift) 6.5%, transparent) 28%,
    color-mix(in oklab, var(--akari-energy-spark) 3.5%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.2%, transparent) 82%,
    transparent 100%
  );
  opacity: 0.45;
  transition: opacity var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:root[data-akari-hover] .akari-site-notice--type-aurora:hover .akari-site-notice__glow {
  opacity: 0.85;
}

/* Exact 8-gradient concentric SDF outward halo (zero mask-composite, zero filter: blur). */
.akari-site-notice__halo {
  --_hr: var(--akari-site-notice-radius, 24px);
}

.akari-site-notice__halo-spot {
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
  transform: translate3d(
      calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) + 14px - 52px),
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) + 14px - 52px),
      0
    )
    scale(calc(var(--akari-light-sx, 1) * 2.8), calc(var(--akari-light-sy, 1) * 2.8));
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
  .akari-site-notice--type-aurora
  .akari-site-notice__halo-spot {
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
    color-mix(in oklab, var(--_lit-shift) 35%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 31%, transparent) 22%,
    color-mix(in oklab, var(--_lit-spark) 18%, transparent) 50%,
    color-mix(in oklab, var(--akari-energy-base) 6%, transparent) 76%,
    transparent 100%
  );
}

.akari-site-notice__sheen {
  position: absolute;
  inset: 1.5px;
  z-index: 0;
  border-radius: calc(var(--akari-site-notice-radius, 24px) - 1.5px);
  overflow: hidden;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  will-change: opacity;
}

.akari-site-notice__sheen-spot {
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
  transform: translate3d(
      calc(var(--akari-light-x, -999px) - 80px),
      calc(var(--akari-light-y, -999px) - 80px),
      0
    )
    scale(4.125);
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 7.2%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 6.0%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 3.5%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.3%, transparent) 80%,
    transparent 100%
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-site-notice--type-aurora
  .akari-site-notice__sheen-spot {
  background: radial-gradient(
    circle closest-side,
    color-mix(in oklab, var(--_lit-shift) 9.2%, transparent) 0%,
    color-mix(in oklab, var(--_lit-shift) 7.6%, transparent) 28%,
    color-mix(in oklab, var(--_lit-spark) 4.4%, transparent) 56%,
    color-mix(in oklab, var(--akari-energy-base) 1.6%, transparent) 80%,
    transparent 100%
  );
}

.akari-site-notice__rim {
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
  .akari-site-notice--type-aurora
  .akari-site-notice__rim {
  background: linear-gradient(
    175deg,
    color-mix(in oklab, #ffffff 16%, transparent) 0%,
    color-mix(in oklab, #ffffff 4%, transparent) 42%,
    color-mix(in oklab, #000000 24%, transparent) 100%
  );
}

.akari-site-notice__rim-spot {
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
  transform: translate3d(
      calc(var(--akari-light-rim-x, var(--akari-light-x, -999px)) - 52px),
      calc(var(--akari-light-rim-y, var(--akari-light-y, -999px)) - 52px),
      0
    )
    scale(calc(var(--akari-light-sx, 1) * 3), calc(var(--akari-light-sy, 1) * 3));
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
  .akari-site-notice--type-aurora
  .akari-site-notice__rim-spot {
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

.akari-site-notice--type-aurora[data-akari-lit-hover] > .akari-site-notice__sheen {
  visibility: visible;
}

.akari-site-notice--type-aurora[data-akari-lit-active] > .akari-site-notice__halo {
  visibility: visible;
}

.akari-site-notice--type-aurora[data-akari-lit-active] > .akari-site-notice__rim > .akari-site-notice__rim-spot {
  visibility: visible;
}

[data-akari-vt-capturing] .akari-site-notice--type-aurora > .akari-site-notice__halo,
[data-akari-vt-capturing] .akari-site-notice--type-aurora > .akari-site-notice__sheen,
[data-akari-vt-capturing] .akari-site-notice--type-aurora > .akari-site-notice__rim {
  visibility: hidden;
  opacity: 0;
  will-change: auto;
}

:root[data-akari-light-settling='flight'] .akari-site-notice--type-aurora > .akari-site-notice__halo,
:root[data-akari-light-settling='flight'] .akari-site-notice--type-aurora > .akari-site-notice__sheen,
:root[data-akari-light-settling='flight'] .akari-site-notice--type-aurora > .akari-site-notice__rim,
:root[data-akari-light-settling='hold'] .akari-site-notice--type-aurora > .akari-site-notice__halo,
:root[data-akari-light-settling='hold'] .akari-site-notice--type-aurora > .akari-site-notice__sheen,
:root[data-akari-light-settling='hold'] .akari-site-notice--type-aurora > .akari-site-notice__rim {
  opacity: 0;
  transition: none;
}

.akari-site-notice--type-aurora .akari-site-notice__emblem {
  inline-size: 40px;
  block-size: 40px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: linear-gradient(
    135deg var(--akari-in-oklch),
    var(--akari-energy-base),
    var(--akari-energy-shift)
  );
  color: #fff;
  box-shadow:
    0 8px 18px -6px color-mix(in oklab, var(--akari-energy-base) 44%, transparent),
    inset 0 1px 0 color-mix(in oklab, #fff 36%, transparent);
}

.akari-site-notice--type-aurora .akari-site-notice__icon {
  --m3e-icon-size: 22px;
}

.akari-site-notice--type-aurora .akari-site-notice__badge {
  background: linear-gradient(
    120deg var(--akari-in-oklch),
    var(--akari-energy-base),
    var(--akari-energy-shift)
  );
  color: #fff;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-site-notice--type-aurora
  .akari-site-notice__badge,
:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-site-notice--type-aurora
  .akari-site-notice__emblem {
  color: #141218;
}

.akari-site-notice--type-aurora .akari-site-notice__dot-fill {
  background: linear-gradient(
    90deg var(--akari-in-oklch),
    var(--akari-energy-base),
    var(--akari-energy-shift),
    var(--akari-energy-spark)
  );
}

/* Ambient radial glow & pattern texture */
.akari-site-notice__glow {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: radial-gradient(
    circle 220px at 0% 50%,
    color-mix(in oklab, var(--_notice-accent) 18%, transparent) 0%,
    transparent 74%
  );
  transition:
    background var(--md-sys-motion-spring-slow-effects, 360ms cubic-bezier(0.34, 0.88, 0.34, 1)),
    opacity var(--md-sys-motion-spring-default-effects, 220ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:dir(rtl) .akari-site-notice__glow,
[dir='rtl'] .akari-site-notice__glow {
  background: radial-gradient(
    circle 220px at 100% 50%,
    color-mix(in oklab, var(--_notice-accent) 18%, transparent) 0%,
    transparent 74%
  );
}

.akari-site-notice__pattern {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background-image: var(--akari-pattern-bg, var(--akari-pattern-tile));
  background-size: var(--akari-pattern-size);
  background-repeat: repeat;
  opacity: 0.085;
  mask-image: radial-gradient(circle at 100% 50%, #000, transparent 68%);
  mask-size: 100% 100%;
  mask-repeat: no-repeat;
}

:dir(rtl) .akari-site-notice__pattern,
[dir='rtl'] .akari-site-notice__pattern {
  mask-image: radial-gradient(circle at 0% 50%, #000, transparent 68%);
}

/* Circular M3E tonal medallion emblem paired with filled rounded icons across all variants. */
.akari-site-notice__emblem {
  flex: none;
  display: grid;
  place-items: center;
  inline-size: 36px;
  block-size: 36px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  background: color-mix(
    in oklab,
    var(--_notice-accent) 6%,
    var(--md-sys-color-surface-container-lowest, #ffffff)
  );
  color: var(--_notice-accent);
  box-shadow:
    0 1px 3px color-mix(in oklab, var(--md-sys-color-shadow, #000) 8%, transparent),
    0 1px 2px color-mix(in oklab, var(--_notice-accent) 10%, transparent);
  animation: akari-notice-emblem-pop var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9)) both;
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-site-notice:not(.akari-site-notice--type-aurora)
  .akari-site-notice__emblem {
  background: color-mix(
    in oklab,
    var(--_notice-accent) 16%,
    var(--md-sys-color-surface-container-lowest, #0f0d13)
  );
  color: var(--_notice-accent);
  box-shadow: 0 1px 3px color-mix(in oklab, #000000 32%, transparent);
}

.akari-site-notice--type-pill .akari-site-notice__emblem {
  inline-size: 32px;
  block-size: 32px;
}

.akari-site-notice--type-spotlight .akari-site-notice__emblem {
  inline-size: 40px;
  block-size: 40px;
}

.akari-site-notice__icon {
  --m3e-icon-size: 20px;
}

.akari-site-notice--type-pill .akari-site-notice__icon {
  --m3e-icon-size: 18px;
}

.akari-site-notice--type-spotlight .akari-site-notice__icon {
  --m3e-icon-size: 22px;
}

@keyframes akari-notice-emblem-pop {
  from {
    opacity: 0.4;
    transform: scale(0.78) rotate(-8deg);
  }
  to {
    opacity: 1;
    transform: scale(1) rotate(0deg);
  }
}

/* Content */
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

.akari-site-notice--stacked .akari-site-notice__content {
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.akari-site-notice__header {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.akari-site-notice__badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 9999px;
  background: var(--_notice-accent);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 16px;
  letter-spacing: 0.02em;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-site-notice__badge {
  color: #141218;
}

.akari-site-notice__title {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-site-notice__body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  min-inline-size: 0;
}

.akari-site-notice__text {
  min-inline-size: 0;
  color: color-mix(in oklab, var(--md-sys-color-on-surface, #1d1b20) 88%, transparent);
}

.akari-site-notice__code {
  padding: 1px 6px;
  border-radius: 6px;
  background: color-mix(in oklab, var(--_notice-accent) 12%, transparent);
  color: var(--_notice-accent);
  font-size: 0.88em;
  font-weight: 600;
}

.akari-site-notice__link {
  color: var(--_notice-accent);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.akari-site-notice__cta {
  display: inline-flex;
  flex: none;
  gap: 4px;
  align-items: center;
  padding: 3px 10px 3px 11px;
  border-radius: 9999px;
  background: color-mix(in oklab, var(--_notice-accent) 14%, transparent);
  color: var(--_notice-accent);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 18px;
  text-decoration: none;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-site-notice__cta:hover {
  background: color-mix(in oklab, var(--_notice-accent) 22%, transparent);
}

.akari-site-notice__cta:focus-visible {
  outline: 2px solid var(--_notice-accent);
  outline-offset: 2px;
}

.akari-site-notice__cta-icon {
  --m3e-icon-size: 14px;
  transition: transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9));
}

.akari-site-notice__cta:hover .akari-site-notice__cta-icon {
  transform: translateX(2px);
}

:dir(rtl) .akari-site-notice__cta:hover .akari-site-notice__cta-icon,
[dir='rtl'] .akari-site-notice__cta:hover .akari-site-notice__cta-icon {
  transform: translateX(-2px);
}

/* Trailing controls & expanding-capsule progress stepper */
.akari-site-notice__trailing {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 8px;
}

.akari-site-notice__stepper {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.akari-site-notice__step-arrow {
  display: grid;
  place-items: center;
  inline-size: 26px;
  block-size: 26px;
  padding: 0;
  border: none;
  border-radius: 9999px;
  background: transparent;
  color: color-mix(in oklab, var(--md-sys-color-on-surface, #1d1b20) 72%, transparent);
  cursor: pointer;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-site-notice__step-arrow:hover {
  background: color-mix(in oklab, var(--_notice-accent) 14%, transparent);
  color: var(--_notice-accent);
}

.akari-site-notice__step-arrow:focus-visible {
  outline: 2px solid var(--_notice-accent);
  outline-offset: 2px;
}

.akari-site-notice__step-arrow m3e-icon {
  --m3e-icon-size: 16px;
}

.akari-site-notice__dots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.akari-site-notice__dot {
  position: relative;
  inline-size: 7px;
  block-size: 7px;
  padding: 0;
  border: none;
  border-radius: 9999px;
  background: color-mix(in oklab, var(--_notice-accent) 26%, transparent);
  cursor: pointer;
  overflow: hidden;
  transition:
    inline-size var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-site-notice__dot:hover {
  background: color-mix(in oklab, var(--_notice-accent) 44%, transparent);
}

.akari-site-notice__dot:focus-visible {
  outline: 2px solid var(--_notice-accent);
  outline-offset: 2px;
}

.akari-site-notice__dot--active {
  inline-size: 26px;
  background: color-mix(in oklab, var(--_notice-accent) 22%, transparent);
}

.akari-site-notice__dot-fill {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--_notice-accent);
  transform-origin: left center;
  animation: akari-notice-progress var(--_notice-interval, 6000ms) linear both;
}

:dir(rtl) .akari-site-notice__dot-fill,
[dir='rtl'] .akari-site-notice__dot-fill {
  transform-origin: right center;
}

.akari-site-notice[data-paused] .akari-site-notice__dot-fill,
.akari-site-notice[data-paused] .akari-site-notice__progress-bar {
  animation-play-state: paused;
}

@keyframes akari-notice-progress {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

.akari-site-notice__progress-bar {
  position: absolute;
  inset-block-end: 0;
  inset-inline: 0;
  block-size: 2px;
  background: var(--_notice-accent);
  opacity: 0.72;
  transform-origin: left center;
  animation: akari-notice-progress var(--_notice-interval, 6000ms) linear both;
}

:dir(rtl) .akari-site-notice__progress-bar,
[dir='rtl'] .akari-site-notice__progress-bar {
  transform-origin: right center;
}

.akari-site-notice__position {
  flex: none;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: color-mix(in oklab, var(--md-sys-color-on-surface, #1d1b20) 70%, transparent);
}

.akari-site-notice__actions {
  display: inline-flex;
  flex: none;
  align-items: center;
}

.akari-site-notice__btn {
  --m3e-icon-button-size: 30px;
  color: inherit;
}

@media (max-width: 640px) {
  .akari-site-notice {
    flex-wrap: wrap;
    padding: 10px 12px;
  }

  .akari-site-notice--type-pill {
    border-radius: 20px;
  }

  .akari-site-notice__trailing {
    inline-size: 100%;
    justify-content: space-between;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-site-notice,
  .akari-site-notice__glow,
  .akari-site-notice__emblem,
  .akari-site-notice__cta,
  .akari-site-notice__cta-icon,
  .akari-site-notice__dot,
  .akari-site-notice__step-arrow,
  .akari-site-notice__dot-fill,
  .akari-site-notice__progress-bar {
    transition: none;
    animation: none;
  }

  .akari-site-notice__dot-fill,
  .akari-site-notice__progress-bar {
    transform: scaleX(1);
  }
}

@media (forced-colors: active) {
  .akari-site-notice__halo,
  .akari-site-notice__sheen,
  .akari-site-notice__rim {
    display: none;
  }

  .akari-site-notice__emblem {
    border: 1px solid CanvasText;
    background: Canvas;
    color: CanvasText;
    box-shadow: none;
  }
}
</style>
