<script lang="ts">
export interface ReviewSettingsProps {}
</script>

<script setup lang="ts">
import { useComponentI18n } from '../core'
import { REVIEW_LOCALES } from './i18n'
import { useReview } from './useReview'

defineProps<ReviewSettingsProps>()

const review = useReview()
const { t } = useComponentI18n('review', REVIEW_LOCALES)
</script>

<template>
  <section class="akari-review-settings" :aria-label="t('title')">
    <h2 class="akari-review-settings__title">{{ t('title') }}</h2>

    <button
      class="akari-review-settings__switch"
      type="button"
      role="switch"
      :aria-checked="review.enabled.value"
      @click="review.toggleEnabled"
    >
      <span>{{ t('enableToggle') }}</span>
      <span class="akari-review-settings__track" aria-hidden="true"><i></i></span>
    </button>

    <p class="akari-review-settings__hint">
      {{ t('hint') }}
    </p>

    <div v-if="review.current.value.length" class="akari-review-settings__list">
      <article
        v-for="item in review.current.value"
        :key="item.id"
        class="akari-review-settings__item"
      >
        <blockquote>{{ item.quote }}</blockquote>
        <p v-if="item.comment">{{ item.comment }}</p>
        <button type="button" @click="review.removeAnnotation(item.id)">
          {{ t('delete') }}
        </button>
      </article>
    </div>
    <p v-else class="akari-review-settings__hint">{{ t('emptyPage') }}</p>

    <p v-if="review.status.value" class="akari-review-settings__status">
      {{ review.status.value }}
    </p>

    <div class="akari-review-settings__actions">
      <button
        type="button"
        :disabled="!review.total.value"
        @click="review.copyExport"
      >
        {{ t('copyAll') }}
      </button>
      <button
        type="button"
        :disabled="!review.total.value"
        @click="review.downloadExport"
      >
        {{ t('downloadMarkdown') }}
      </button>
      <button
        v-if="review.current.value.length"
        type="button"
        @click="review.clearPage"
      >
        {{ t('clearPage') }}
      </button>
      <button
        type="button"
        :disabled="!review.total.value"
        @click="review.clearAll"
      >
        {{ t('clearAll') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.akari-review-settings {
  --_on-surface: var(--md-sys-color-on-surface, #1d1b20);
  --_on-surface-variant: var(--md-sys-color-on-surface-variant, #49454f);
  --_outline: var(--md-sys-color-outline, #79747e);
  --_outline-variant: var(--md-sys-color-outline-variant, #cac4d0);
  --_primary: var(--md-sys-color-primary, #6750a4);
  --_on-primary: var(--md-sys-color-on-primary, #ffffff);
  --_surface-container: var(--md-sys-color-surface-container, #f3edf7);
  --_surface-track: var(--md-sys-color-surface-container-highest, #e6e0e9);

  display: grid;
  gap: 8px;
  padding-block-start: var(--akari-ui-gap, 16px);
  border-block-start: 1px solid var(--_outline-variant);
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-review-settings {
  --_on-surface: var(--md-sys-color-on-surface, #e6e0e9);
  --_on-surface-variant: var(--md-sys-color-on-surface-variant, #cac4d0);
  --_outline: var(--md-sys-color-outline, #938f99);
  --_outline-variant: var(--md-sys-color-outline-variant, #49454f);
  --_primary: var(--md-sys-color-primary, #d0bcff);
  --_on-primary: var(--md-sys-color-on-primary, #381e72);
  --_surface-container: var(--md-sys-color-surface-container-high, #2b2930);
  --_surface-track: var(--md-sys-color-surface-container-highest, #36343b);
}

.akari-review-settings__title {
  margin: 0;
  color: var(--_on-surface);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 500;
}

.akari-review-settings__switch {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.875rem;
  text-align: start;
  cursor: pointer;
}

.akari-review-settings__track {
  display: flex;
  width: 34px;
  height: 20px;
  align-items: center;
  padding: 2px;
  border: 0;
  border-radius: 999px;
  background: var(--_surface-track);
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-review-settings__track i {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--_on-surface-variant);
  transition:
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-review-settings__switch[aria-checked='true'] .akari-review-settings__track {
  border-color: var(--_primary);
  background: var(--_primary);
}

.akari-review-settings__switch[aria-checked='true'] .akari-review-settings__track i {
  transform: translateX(14px);
  background: var(--_on-primary);
}

:is([dir='rtl'], :dir(rtl)) .akari-review-settings__switch[aria-checked='true'] .akari-review-settings__track i {
  transform: translateX(-14px);
}

.akari-review-settings__hint,
.akari-review-settings__status {
  margin: 0;
  color: var(--_on-surface-variant);
  font-size: 0.8125rem;
  line-height: 1.5;
}

.akari-review-settings__status {
  color: var(--_primary);
}

.akari-review-settings__list {
  display: grid;
  gap: 8px;
  max-height: 220px;
  overflow: auto;
}

.akari-review-settings__item {
  padding: 8px 10px;
  border: 0;
  border-radius: 12px;
  background: var(--_surface-container);
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-review-settings__item blockquote {
  margin: 0;
  color: var(--_on-surface-variant);
  font-size: 0.8125rem;
  line-height: 1.5;
}

.akari-review-settings__item p {
  margin: 4px 0 0;
  font-size: 0.875rem;
  line-height: 1.5;
}

.akari-review-settings__item button {
  margin-block-start: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--_primary);
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;
  transition:
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9));
}

.akari-review-settings__item button:active:not(:disabled) {
  transform: scale(0.96);
}

.akari-review-settings__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.akari-review-settings__actions button {
  min-height: 34px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: var(--_surface-container);
  color: var(--_on-surface);
  font: inherit;
  font-size: 0.8125rem;
  cursor: pointer;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    opacity var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.9));
}

.akari-review-settings__actions button:hover:not(:disabled) {
  background: color-mix(in oklab, var(--_primary) 10%, var(--_surface-container));
}

.akari-review-settings__actions button:active:not(:disabled) {
  transform: scale(0.96);
}

.akari-review-settings__actions button:disabled {
  opacity: 0.45;
  cursor: default;
}

@media (forced-colors: active) {
  .akari-review-settings__track,
  .akari-review-settings__actions button {
    border: 1px solid ButtonText;
  }

  .akari-review-settings__item {
    border: 1px solid CanvasText;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-review-settings__track,
  .akari-review-settings__track i,
  .akari-review-settings__item,
  .akari-review-settings__item button,
  .akari-review-settings__actions button {
    transition: none;
  }

  .akari-review-settings__item button:active:not(:disabled),
  .akari-review-settings__actions button:active:not(:disabled) {
    transform: none;
  }
}
</style>
