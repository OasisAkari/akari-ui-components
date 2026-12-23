<script setup lang="ts">
defineProps<{
  modelValue: number
  label: string
  min: number
  max: number
  step?: number
}>()

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

function onChange(e: Event): void {
  const target = e.target as (HTMLElement & { value?: number | null }) | null
  const value = target?.value
  if (typeof value === 'number' && Number.isFinite(value)) {
    emit('update:modelValue', value)
  }
}
</script>

<template>
  <div class="wb-m3e-slider">
    <div class="wb-m3e-slider__head">
      <span>{{ label }}</span>
      <span class="wb-m3e-slider__value">{{ modelValue }}</span>
    </div>
    <m3e-slider
      discrete
      labelled
      :min="min"
      :max="max"
      :step="step ?? 1"
      @input="onChange"
      @change="onChange"
    >
      <m3e-slider-thumb :value="modelValue" />
    </m3e-slider>
  </div>
</template>
