<script setup lang="ts">
export interface WbSegmentedOption {
  value: string
  label: string
  icon?: string
}

defineProps<{
  modelValue: string
  options: ReadonlyArray<WbSegmentedOption>
  ariaLabel?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

function onChange(e: Event): void {
  const current = e.currentTarget as
    | (HTMLElement & { value?: string | readonly string[] | null })
    | null
  const target = e.target as (HTMLElement & { value?: string }) | null
  const raw = current?.value ?? target?.value
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value === 'string') {
    emit('update:modelValue', value)
  }
}
</script>

<template>
  <m3e-segmented-button :aria-label="ariaLabel" @change="onChange">
    <m3e-button-segment
      v-for="opt in options"
      :key="opt.value"
      :value="opt.value"
      :checked="opt.value === modelValue"
    >
      <m3e-icon v-if="opt.icon" slot="icon" :name="opt.icon" />
      {{ opt.label }}
    </m3e-button-segment>
  </m3e-segmented-button>
</template>
