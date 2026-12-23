<script setup lang="ts">
defineProps<{
  modelValue: boolean
  label: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

function onChange(e: Event): void {
  const target = e.target as (HTMLElement & { checked?: boolean }) | null
  emit('update:modelValue', Boolean(target?.checked))
}
</script>

<template>
  <label class="wb-m3e-switch">
    <m3e-switch icons="selected" :checked="modelValue" @change="onChange" />
    <span>{{ label }}</span>
  </label>
</template>
