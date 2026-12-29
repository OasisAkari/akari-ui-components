<script lang="ts">
import type { CalloutType } from './CalloutBox.vue'

export interface NoticeBoxProps {
  type?:
    | 'info'
    | 'tip'
    | 'success'
    | 'warning'
    | 'warn'
    | 'error'
    | 'danger'
    | 'example'
    | 'help'
    | 'deprecated'
    | string
  title?: string
  collapsible?: boolean
  defaultOpen?: boolean
  visualType?: CalloutType
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import CalloutBox, { type CalloutKind } from './CalloutBox.vue'

const props = withDefaults(defineProps<NoticeBoxProps>(), {
  type: 'info',
  title: undefined,
  collapsible: false,
  defaultOpen: true,
  visualType: undefined,
})

const VALID_KINDS = new Set<CalloutKind>([
  'info',
  'tip',
  'warning',
  'danger',
  'example',
  'help',
  'deprecated',
])

const mappedKind = computed<CalloutKind>(() => {
  const normalized = props.type.trim().toLowerCase()
  if (normalized === 'error') return 'danger'
  if (normalized === 'warn') return 'warning'
  if (normalized === 'success') return 'tip'
  if (VALID_KINDS.has(normalized as CalloutKind)) {
    return normalized as CalloutKind
  }
  return 'info'
})
</script>

<template>
  <CalloutBox
    :kind="mappedKind"
    :title="title"
    :collapsible="collapsible"
    :default-open="defaultOpen"
    :type="visualType"
  >
    <slot />
  </CalloutBox>
</template>
