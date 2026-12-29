<script lang="ts">
export interface BackBoxProps {
  fallback?: string
  label?: string
  onNavigate?: (href: string) => void | Promise<void>
}
</script>

<script setup lang="ts">
import '@m3e/web/icon'
import '@m3e/icons/outlined/arrow_back'
import { isExternalUrl, useComponentI18n, useUiContext } from '../core'
import { BACK_BOX_LOCALES } from './i18n'

const props = defineProps<BackBoxProps>()

const emit = defineEmits<{
  back: [href: string]
}>()

const uiContext = useUiContext()
const { t } = useComponentI18n('prose.backBox', BACK_BOX_LOCALES)

function resolveFallback(): string {
  const raw = props.fallback?.trim() || '/'
  return isExternalUrl(raw) ? raw : uiContext.value.resolveUrl(raw)
}

function onBack(): void {
  if (typeof window !== 'undefined' && window.history.length > 1) {
    window.history.back()
    return
  }
  const target = resolveFallback()
  emit('back', target)
  if (props.onNavigate) {
    void props.onNavigate(target)
    return
  }
  if (typeof window !== 'undefined') {
    window.location.assign(target)
  }
}
</script>

<template>
  <button
    type="button"
    class="akari-back-box"
    data-akari-lit
    @click="onBack"
  >
    <m3e-icon
      class="akari-back-box__icon"
      name="arrow_back"
      aria-hidden="true"
    ></m3e-icon>
    <span class="akari-back-box__label">
      <slot>{{ label || t('label') }}</slot>
    </span>
  </button>
</template>

<style scoped>
.akari-back-box {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  width: fit-content;
  max-inline-size: 100%;
  margin-block: 14px;
  padding: 12px 18px 12px 14px;
  border: 0;
  border-radius: var(--md-sys-shape-corner-large, 16px);
  background-color: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 500;
  line-height: 1.4;
  text-align: start;
  cursor: pointer;
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 280ms cubic-bezier(0.38, 1.21, 0.22, 1)),
    box-shadow var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1));
}

.akari-back-box:hover {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-primary) 12%,
    var(--md-sys-color-secondary-container)
  );
  transform: translateX(-2px);
}

.akari-back-box:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.akari-back-box__icon {
  flex: none;
  --m3e-icon-size: 18px;
}

.akari-back-box__label {
  min-width: 0;
  overflow-wrap: break-word;
}

@media (prefers-reduced-motion: reduce) {
  .akari-back-box {
    transition: none;
  }

  .akari-back-box:hover {
    transform: none;
  }
}

@media (forced-colors: active) {
  .akari-back-box {
    border: 1px solid ButtonText;
  }
}
</style>

<style>
[data-akari-energy] .akari-back-box {
  outline: 3px solid transparent;
  outline-offset: 0px;
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary)) 12%,
    var(--md-sys-color-surface-container-low)
  );
  box-shadow:
    inset 0 1px 0.5px color-mix(in oklab, #ffffff 72%, transparent),
    inset 0 -1.5px 1.5px color-mix(in oklab, var(--md-sys-color-shadow, #000) 7%, transparent),
    0 6px 18px -12px
      color-mix(
        in oklab,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 26%,
        transparent
      );
  transition:
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    transform var(--md-sys-motion-spring-fast-spatial, 280ms cubic-bezier(0.38, 1.21, 0.22, 1)),
    box-shadow var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1)),
    outline-color var(--md-sys-motion-duration-short-4, 180ms)
      var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)),
    outline-offset var(--md-sys-motion-spring-fast-spatial, 260ms cubic-bezier(0.27, 1.06, 0.18, 1));
}

[data-akari-energy] .akari-back-box:active,
[data-akari-energy] .akari-back-box:focus-visible {
  outline: 3px solid
    color-mix(
      in oklab,
      var(--akari-energy-base, var(--md-sys-color-primary)) 82%,
      transparent
    );
  outline-offset: 3px;
}

:is([scheme='dark'], [data-theme='dark'], .dark) [data-akari-energy] .akari-back-box:active,
:is([scheme='dark'], [data-theme='dark'], .dark) [data-akari-energy] .akari-back-box:focus-visible {
  outline-color: color-mix(
    in oklab,
    var(--akari-energy-shift, var(--md-sys-color-primary)) 86%,
    transparent
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) [data-akari-energy] .akari-back-box {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary)) 16%,
    var(--md-sys-color-surface-container-low)
  );
  box-shadow:
    inset 0 1px 0.5px
      color-mix(
        in oklab,
        #ffffff 18%,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 7%
      ),
    inset 0 -1.5px 2px color-mix(in oklab, #000000 34%, transparent),
    0 8px 20px -12px
      color-mix(
        in oklab,
        #000000 44%,
        var(--akari-energy-shift, var(--md-sys-color-primary)) 18%
      );
}

@media (forced-colors: active) {
  [data-akari-energy] .akari-back-box {
    box-shadow: none;
  }
}
</style>
