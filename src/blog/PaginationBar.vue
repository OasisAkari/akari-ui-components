<script lang="ts">
import type { MotionCurve } from '../motion'

export type PaginationBarType = 'pill' | 'minimal' | 'luminous'

export interface PaginationBarProps {
  currentPage: number
  totalPages: number
  type?: PaginationBarType
  disabled?: boolean
  curve?: MotionCurve
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/web/icon-button'
import '@m3e/icons/outlined/chevron_left'
import '@m3e/icons/outlined/chevron_right'

import { computed, ref, watch } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import { prefersReducedMotion, resolveMotionCurve, safeAnimate } from '../motion'
import { BLOG_PAGINATION_LOCALES } from './i18n'
import { clampPage, parsePageCommit, sanitizePageInput } from './pagination'

const props = withDefaults(defineProps<PaginationBarProps>(), {
  disabled: false,
  curve: 'm3-expressive',
})

const emit = defineEmits<{
  'update:currentPage': [page: number]
  invalidInput: [raw: string]
}>()

const PAGINATION_TYPES: readonly PaginationBarType[] = ['pill', 'minimal', 'luminous']
const variant = useUiVariant(
  'PaginationBar',
  {
    get type() {
      return props.type
    },
  },
  { type: 'pill' },
  { type: PAGINATION_TYPES },
)
const resolvedType = computed<PaginationBarType>(() => variant.value.type)
const { t } = useComponentI18n('blogPagination', BLOG_PAGINATION_LOCALES)

const safeTotal = computed<number>(() =>
  Number.isFinite(props.totalPages) && props.totalPages >= 1
    ? Math.floor(props.totalPages)
    : 1,
)
const safeCurrent = computed<number>(() => clampPage(props.currentPage, safeTotal.value))

const draft = ref(String(safeCurrent.value))
const invalid = ref(false)
const statusMessage = ref('')
const inputWrapRef = ref<HTMLElement | null>(null)

watch(safeCurrent, (next) => {
  draft.value = String(next)
  invalid.value = false
  statusMessage.value = ''
})

const inputChars = computed<number>(() =>
  Math.max(1, draft.value.length, String(safeTotal.value).length),
)
const isFirst = computed(() => safeCurrent.value <= 1)
const isLast = computed(() => safeCurrent.value >= safeTotal.value)

function playInvalidShake(): void {
  const target = inputWrapRef.value
  if (!target || prefersReducedMotion() || props.curve === 'none') return
  const resolved = resolveMotionCurve(props.curve, {
    host: target,
    defaultSpeed: 'fast',
    defaultChannel: 'spatial',
  })
  const duration = Math.min(360, Math.max(220, resolved.durationMs || 280))
  safeAnimate(
    target,
    [
      { transform: 'translate3d(0, 0, 0)' },
      { transform: 'translate3d(-6px, 0, 0)' },
      { transform: 'translate3d(5px, 0, 0)' },
      { transform: 'translate3d(-3px, 0, 0)' },
      { transform: 'translate3d(0, 0, 0)' },
    ],
    {
      duration,
      easing: 'cubic-bezier(0.2, 0, 0, 1)',
    },
    'ease-out',
  )
}

function goPrev(): void {
  if (props.disabled || isFirst.value) return
  invalid.value = false
  statusMessage.value = ''
  emit('update:currentPage', safeCurrent.value - 1)
}

function goNext(): void {
  if (props.disabled || isLast.value) return
  invalid.value = false
  statusMessage.value = ''
  emit('update:currentPage', safeCurrent.value + 1)
}

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement | null
  if (!target) return
  const cleaned = sanitizePageInput(target.value)
  if (target.value !== cleaned) {
    target.value = cleaned
  }
  draft.value = cleaned
  if (invalid.value) {
    invalid.value = false
    statusMessage.value = ''
  }
}

function commitDraft(): void {
  if (props.disabled) return
  const raw = draft.value
  const result = parsePageCommit(raw, safeTotal.value)
  if (!result.valid) {
    invalid.value = true
    statusMessage.value = t('invalidPage', { total: safeTotal.value })
    emit('invalidInput', raw)
    draft.value = String(safeCurrent.value)
    playInvalidShake()
    return
  }
  invalid.value = false
  statusMessage.value = ''
  draft.value = String(result.page)
  if (result.page !== safeCurrent.value) {
    emit('update:currentPage', result.page)
  }
}
</script>

<template>
  <nav
    class="akari-pagination"
    :class="`akari-pagination--type-${resolvedType}`"
    :aria-label="t('navLabel')"
    data-akari-block="flow"
    :data-type="resolvedType"
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
  >
    <div class="akari-pagination__bar">
      <m3e-icon-button
        class="akari-pagination__btn"
        :aria-label="t('prevPage')"
        :aria-disabled="props.disabled || isFirst ? 'true' : undefined"
        :disabled="props.disabled || isFirst ? true : undefined"
        @click="goPrev"
      >
        <m3e-icon name="chevron_left" aria-hidden="true"></m3e-icon>
      </m3e-icon-button>

      <div
        ref="inputWrapRef"
        class="akari-pagination__field"
        :class="{ 'akari-pagination__field--invalid': invalid }"
      >
        <input
          class="akari-pagination__input"
          type="text"
          inputmode="numeric"
          pattern="[0-9]*"
          :value="draft"
          :disabled="props.disabled"
          :aria-label="t('pageInputLabel')"
          :aria-invalid="invalid ? 'true' : undefined"
          :style="{ '--akari-pager-chars': String(inputChars) }"
          @input="onInput"
          @keydown.enter.prevent="commitDraft"
          @blur="commitDraft"
        />
        <span class="akari-pagination__total">{{ t('ofTotal', { total: safeTotal }) }}</span>
      </div>

      <m3e-icon-button
        class="akari-pagination__btn"
        :aria-label="t('nextPage')"
        :aria-disabled="props.disabled || isLast ? 'true' : undefined"
        :disabled="props.disabled || isLast ? true : undefined"
        @click="goNext"
      >
        <m3e-icon name="chevron_right" aria-hidden="true"></m3e-icon>
      </m3e-icon-button>
    </div>

    <p class="akari-pagination__status" role="status" aria-live="polite">
      {{ statusMessage }}
    </p>
  </nav>
</template>

<style scoped>
.akari-pagination {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  margin-block: 24px;
}

.akari-pagination__bar {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--md-sys-shape-corner-full, 9999px);
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-pagination--type-pill .akari-pagination__bar {
  background: var(--md-sys-color-surface-container, #f3edf7);
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-pagination--type-pill .akari-pagination__bar {
  background: var(--md-sys-color-surface-container-high, #2b2930);
}

.akari-pagination--type-minimal .akari-pagination__bar {
  background: transparent;
  padding: 2px;
}

/* Variant: luminous (AI-era hue-shifted capsule energy) */
.akari-pagination--type-luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
}

.akari-pagination--type-luminous .akari-pagination__bar {
  border: 1.5px solid transparent;
  background:
    radial-gradient(
      ellipse 80% 120% at 10% 50%,
      color-mix(in oklab, var(--akari-energy-base) 12%, transparent) 0%,
      transparent 68%
    ) padding-box,
    radial-gradient(
      ellipse 80% 120% at 90% 50%,
      color-mix(in oklab, var(--akari-energy-shift) 12%, transparent) 0%,
      transparent 68%
    ) padding-box,
    linear-gradient(
      var(--md-sys-color-surface-container-low, #f7f2fa),
      var(--md-sys-color-surface-container-low, #f7f2fa)
    ) padding-box,
    linear-gradient(
      120deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 68%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 64%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 56%, transparent)
    ) border-box;
  box-shadow:
    0 8px 22px -10px color-mix(in oklab, var(--akari-energy-base) 26%, transparent),
    0 2px 10px -4px color-mix(in oklab, var(--akari-energy-shift) 20%, transparent);
}

:is([scheme='dark'], [data-theme='dark'], .dark)
  .akari-pagination--type-luminous
  .akari-pagination__bar {
  background:
    radial-gradient(
      ellipse 80% 120% at 10% 50%,
      color-mix(in oklab, var(--akari-energy-base) 20%, transparent) 0%,
      transparent 68%
    ) padding-box,
    radial-gradient(
      ellipse 80% 120% at 90% 50%,
      color-mix(in oklab, var(--akari-energy-shift) 20%, transparent) 0%,
      transparent 68%
    ) padding-box,
    linear-gradient(
      var(--md-sys-color-surface-container-low, #1d1b20),
      var(--md-sys-color-surface-container-low, #1d1b20)
    ) padding-box,
    linear-gradient(
      120deg var(--akari-in-oklch),
      color-mix(in oklab, var(--akari-energy-base) 78%, transparent),
      color-mix(in oklab, var(--akari-energy-shift) 74%, transparent),
      color-mix(in oklab, var(--akari-energy-spark) 64%, transparent)
    ) border-box;
  box-shadow:
    0 12px 28px -10px color-mix(in oklab, var(--md-sys-color-shadow, #000) 52%, transparent),
    0 4px 12px -4px color-mix(in oklab, var(--akari-energy-shift) 26%, transparent);
}

.akari-pagination--type-luminous .akari-pagination__input {
  border-color: color-mix(in oklab, var(--akari-energy-shift) 38%, var(--md-sys-color-outline-variant, #cac4d0));
}

.akari-pagination--type-luminous .akari-pagination__input:focus-visible {
  outline-color: var(--akari-energy-shift);
  border-color: var(--akari-energy-base);
}

.akari-pagination__btn {
  flex: none;
}

:dir(rtl) .akari-pagination__btn m3e-icon {
  transform: scaleX(-1);
}

.akari-pagination__field {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding-inline: 4px;
}

.akari-pagination__input {
  box-sizing: content-box;
  inline-size: calc(var(--akari-pager-chars, 1) * 1ch + 1.25rem);
  min-inline-size: 2.5rem;
  block-size: 36px;
  padding: 0 8px;
  border: 1px solid var(--md-sys-color-outline-variant, #cac4d0);
  border-radius: var(--md-sys-shape-corner-small, 8px);
  background: var(--md-sys-color-surface-container-lowest, #fff);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
  transition: border-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-pagination__input {
  background: var(--md-sys-color-surface-container-low, #1d1b20);
}

.akari-pagination__input:focus-visible {
  outline: 2px solid var(--md-sys-color-primary, #6750a4);
  outline-offset: 2px;
  border-color: var(--md-sys-color-primary, #6750a4);
}

.akari-pagination__field--invalid .akari-pagination__input {
  border-color: var(--md-sys-color-error, #b3261e);
}

.akari-pagination__input:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.akari-pagination__total {
  color: var(--md-sys-color-on-surface-variant, #49454f);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.akari-pagination__status {
  min-block-size: 18px;
  margin: 0;
  color: var(--md-sys-color-error, #b3261e);
  font-size: 12px;
  line-height: 18px;
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  .akari-pagination__input {
    transition: none;
  }
}

@media (forced-colors: active) {
  .akari-pagination--type-luminous .akari-pagination__bar {
    border-color: CanvasText;
    background: Canvas;
    box-shadow: none;
  }
}
</style>
