<script lang="ts">
export interface TextFocusProps {
  emphasis?: 'accent' | 'pill'
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

withDefaults(defineProps<TextFocusProps>(), {
  emphasis: 'pill',
})

const textRef = ref<HTMLElement | null>(null)
const focused = ref(false)
let observer: IntersectionObserver | undefined

onMounted(() => {
  const el = textRef.value
  if (!el) return

  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (prefersReduced || typeof IntersectionObserver === 'undefined') {
    focused.value = true
    return
  }

  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        focused.value = true
        observer?.disconnect()
        observer = undefined
      }
    },
    { rootMargin: '-15% 0px -15% 0px', threshold: 0.2 },
  )
  observer.observe(el)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = undefined
})
</script>

<template>
  <span
    ref="textRef"
    class="akari-text-focus"
    :class="[
      `akari-text-focus--${emphasis}`,
      { 'is-focused': focused },
    ]"
  >
    <slot />
  </span>
</template>

<style scoped>
.akari-text-focus {
  display: inline;
  border-radius: 6px;
  font-weight: inherit;
  transform-origin: center center;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
  transition:
    color 320ms cubic-bezier(0.2, 0, 0, 1),
    background-color 320ms cubic-bezier(0.2, 0, 0, 1),
    box-shadow 360ms cubic-bezier(0.2, 0, 0, 1);
}

.akari-text-focus--pill {
  padding-inline: 0.22em;
  padding-block: 0.04em;
}

.akari-text-focus.is-focused {
  color: var(--md-sys-color-primary);
  font-weight: 600;
}

.akari-text-focus--pill.is-focused {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-primary-container) 55%,
    transparent
  );
  animation: akari-text-focus-pulse 420ms cubic-bezier(0.38, 1.21, 0.22, 1);
}

@keyframes akari-text-focus-pulse {
  0% {
    transform: scale(1);
  }
  45% {
    transform: scale(1.03);
  }
  100% {
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-text-focus,
  .akari-text-focus--pill.is-focused {
    transition: none;
    animation: none;
  }
}

@media (forced-colors: active) {
  .akari-text-focus.is-focused {
    color: Highlight;
    outline: 1px solid Highlight;
  }
}
</style>

<style>
[data-akari-energy] .akari-text-focus--pill.is-focused {
  background-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary)) 18%,
    transparent
  );
  box-shadow: 0 0 16px -6px
    color-mix(
      in oklab,
      var(--akari-energy-shift, var(--md-sys-color-primary)) 45%,
      transparent
    );
}

[data-akari-energy] .akari-text-focus--accent.is-focused {
  text-decoration: underline;
  text-decoration-color: color-mix(
    in oklab,
    var(--akari-energy-base, var(--md-sys-color-primary)) 65%,
    transparent
  );
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
}
</style>
