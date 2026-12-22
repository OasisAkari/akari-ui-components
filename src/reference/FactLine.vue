<script lang="ts">
import type { FactSegment } from './commandParser'

export type FactLineType = 'subtle' | 'tinted'

export interface FactLineProps {
  segments?: FactSegment[]
  paragraphs?: FactSegment[][]
  text?: string
  type?: FactLineType
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useUiVariant } from '../core'
import { templateSegments } from './commandParser'

const props = defineProps<FactLineProps>()

const variant = useUiVariant('FactLine', props, {
  type: 'subtle' as FactLineType,
})

const resolvedType = computed<FactLineType>(() => variant.value.type)

const lines = computed<FactSegment[][]>(() => {
  if (props.paragraphs?.length) {
    return props.paragraphs
  }
  if (props.segments?.length) {
    return [props.segments]
  }
  if (props.text) {
    return props.text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => templateSegments(line))
      .filter((segs) => segs.length > 0)
  }
  return []
})
</script>

<template>
  <div
    v-if="lines.length"
    class="akari-fact-line"
    :class="`akari-fact-line--${resolvedType}`"
    data-akari-block="flow"
    :data-type="resolvedType"
  >
    <p v-for="(line, lineIndex) in lines" :key="lineIndex" class="akari-fact-line__text">
      <template v-for="(segment, index) in line" :key="index">
        <code v-if="'code' in segment" class="akari-fact-line__code">{{ segment.code }}</code>
        <span v-else>{{ segment.text }}</span>
      </template>
    </p>
  </div>
</template>

<style scoped>
.akari-fact-line {
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: stretch;
  margin-block: var(--akari-ui-fact-margin, 16px 24px);
  padding: var(--akari-ui-fact-padding, 16px 18px);
  border: none;
  border-radius: var(--akari-ui-fact-radius, var(--md-sys-shape-corner-large, 20px));
  background-color: var(--md-sys-color-surface-container-low, #f7f2fa);
  color: var(--md-sys-color-on-surface, #1d1b20);
}

.akari-fact-line--tinted {
  background-color: color-mix(
    in srgb,
    var(--md-sys-color-primary-container, #eaddff) 55%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
}

.akari-fact-line__text {
  margin: 0;
  max-inline-size: none;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 0.875rem;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.akari-fact-line__code {
  padding: 2px 7px;
  border: none;
  border-radius: var(--md-sys-shape-corner-extra-small, 7px);
  background-color: var(--md-sys-color-surface-container-lowest, #ffffff);
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-family: var(--akari-ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.8125rem;
}

:global(:is([scheme='dark'], [data-theme='dark'])) .akari-fact-line__code {
  background-color: var(--md-sys-color-surface-container, #211f26);
}
</style>
