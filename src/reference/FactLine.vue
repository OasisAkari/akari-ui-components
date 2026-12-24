<script lang="ts">
import type { FactSegment } from './commandParser'

export type FactLineType = 'subtle' | 'tinted' | 'luminous'

export interface FactLineProps {
  segments?: FactSegment[]
  paragraphs?: FactSegment[][]
  text?: string
  type?: FactLineType
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import {
  parseInlineNodes,
  splitInlineParagraphs,
  useUiContext,
  useUiVariant,
  type InlineNode,
} from '../core'

const props = defineProps<FactLineProps>()

const variant = useUiVariant(
  'FactLine',
  props,
  { type: 'subtle' as FactLineType },
  { type: ['subtle', 'tinted', 'luminous'] as const },
)

const uiContext = useUiContext()
const resolvedType = computed<FactLineType>(() => variant.value.type)

const lines = computed<InlineNode[][]>(() => {
  if (props.paragraphs?.length) {
    return props.paragraphs
  }
  if (props.segments?.length) {
    return [props.segments]
  }
  if (props.text) {
    return splitInlineParagraphs(props.text)
      .map((line) => parseInlineNodes(line, { resolveUrl: uiContext.value.resolveUrl }))
      .filter((nodes) => nodes.length > 0)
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
    :data-akari-energy="resolvedType === 'luminous' ? '' : undefined"
    :data-akari-energy-surface="resolvedType === 'luminous' ? 'quiet' : undefined"
    :data-akari-lit="resolvedType === 'luminous' ? 'custom' : undefined"
  >
    <p v-for="(line, lineIndex) in lines" :key="lineIndex" class="akari-fact-line__text">
      <template v-for="(node, index) in line" :key="index">
        <a
          v-if="'link' in node"
          class="akari-fact-line__link"
          :href="node.link.href"
          :target="node.link.external ? '_blank' : undefined"
          :rel="node.link.external ? 'noopener noreferrer' : undefined"
        >
          <template v-for="(child, childIndex) in node.link.children" :key="childIndex">
            <code v-if="'code' in child" class="akari-fact-line__code">{{ child.code }}</code>
            <span v-else>{{ child.text }}</span>
          </template>
        </a>
        <code v-else-if="'code' in node" class="akari-fact-line__code">{{ node.code }}</code>
        <span v-else>{{ node.text }}</span>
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
  transition: background-color
    var(--md-sys-motion-spring-default-effects, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-fact-line {
  background-color: var(--md-sys-color-surface-container-low, #1d1b20);
  color: var(--md-sys-color-on-surface, #e6e0e9);
}

.akari-fact-line--tinted {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #eaddff) 55%,
    var(--md-sys-color-surface-container-low, #f7f2fa)
  );
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-fact-line--tinted {
  background-color: color-mix(
    in oklab,
    var(--md-sys-color-primary-container, #4f378b) 42%,
    var(--md-sys-color-surface-container-low, #1d1b20)
  );
}

.akari-fact-line--luminous {
  --akari-energy-source: var(--md-sys-color-primary, #6750a4);
  --akari-energy-radius: var(--akari-ui-fact-radius, var(--md-sys-shape-corner-large, 20px));
  background-color: transparent;
}

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-fact-line--luminous {
  background-color: transparent;
}

.akari-fact-line--luminous > * {
  position: relative;
  z-index: 1;
}

.akari-fact-line__text {
  margin: 0;
  max-inline-size: none;
  color: var(--md-sys-color-on-surface, #1d1b20);
  font-size: 0.875rem;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.akari-fact-line__link {
  padding-inline: 2px;
  margin-inline: -2px;
  border-radius: var(--md-sys-shape-corner-extra-small, 4px);
  color: var(--md-sys-color-primary, #6750a4);
  text-decoration: underline;
  text-decoration-color: color-mix(in oklab, var(--md-sys-color-primary, #6750a4) 55%, transparent);
  text-underline-offset: 2px;
  transition:
    color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    background-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00)),
    text-decoration-color var(--md-sys-motion-spring-fast-effects, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
}

.akari-fact-line__link:hover {
  background-color: color-mix(in oklab, var(--md-sys-color-primary, #6750a4) 10%, transparent);
  text-decoration-color: var(--md-sys-color-primary, #6750a4);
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

:is([scheme='dark'], [data-theme='dark'], .dark) .akari-fact-line__code {
  background-color: var(--md-sys-color-surface-container, #211f26);
}

@media (prefers-reduced-motion: reduce) {
  .akari-fact-line,
  .akari-fact-line__link {
    transition: none;
  }
}
</style>
