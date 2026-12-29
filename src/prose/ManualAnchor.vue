<script lang="ts">
export interface ManualAnchorProps {
  id?: string
}
</script>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

const props = defineProps<ManualAnchorProps>()

const anchorRef = ref<HTMLElement | null>(null)
const derivedId = ref<string | undefined>(undefined)

const resolvedId = computed(() => props.id?.trim() || derivedId.value)

onMounted(() => {
  if (!props.id && anchorRef.value) {
    const text = anchorRef.value.textContent?.trim()
    if (text) derivedId.value = text
  }
})
</script>

<template>
  <span :id="resolvedId" ref="anchorRef" class="akari-manual-anchor">
    <slot />
  </span>
</template>

<style scoped>
.akari-manual-anchor {
  display: inline;
  border-radius: 6px;
  scroll-margin-block-start: calc(var(--akari-ui-app-bar-height, 64px) + 28px);
  transition:
    color 240ms cubic-bezier(0.2, 0, 0, 1),
    background-color 240ms cubic-bezier(0.2, 0, 0, 1);
}

.akari-manual-anchor:target {
  padding-inline: 0.25em;
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-primary-container) 65%,
    transparent
  );
  color: var(--md-sys-color-on-primary-container);
  animation: akari-anchor-pulse 1.4s cubic-bezier(0.2, 0, 0, 1);
}

@keyframes akari-anchor-pulse {
  0% {
    box-shadow: 0 0 0 0
      color-mix(in oklab, var(--md-sys-color-primary) 42%, transparent);
  }
  55% {
    box-shadow: 0 0 0 8px
      color-mix(in oklab, var(--md-sys-color-primary) 0%, transparent);
  }
  100% {
    box-shadow: 0 0 0 0 transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .akari-manual-anchor,
  .akari-manual-anchor:target {
    transition: none;
    animation: none;
  }
}
</style>
