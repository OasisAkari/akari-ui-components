<script setup lang="ts">
import { computed, useId } from 'vue'

export type WbSelectOption = string | { value: string; label: string }

const props = defineProps<{
  modelValue: string
  label: string
  options: ReadonlyArray<WbSelectOption>
  icon?: string
  compact?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const id = useId()

const normalized = computed(() =>
  props.options.map((opt) => (typeof opt === 'string' ? { value: opt, label: opt } : opt)),
)

function onChange(e: Event): void {
  const target = e.target as (HTMLElement & { value?: string | null }) | null
  const value = target?.value
  if (typeof value === 'string') {
    emit('update:modelValue', value)
  }
}
</script>

<template>
  <m3e-form-field
    variant="outlined"
    hide-subscript="always"
    class="wb-m3e-field"
    :class="{ 'wb-m3e-field--compact': compact }"
  >
    <label slot="label" :for="id">{{ label }}</label>
    <m3e-icon v-if="icon" slot="prefix" :name="icon" />
    <m3e-select :id="id" :value="modelValue" @change="onChange">
      <m3e-option
        v-for="opt in normalized"
        :key="opt.value"
        :value="opt.value"
        :selected="opt.value === modelValue"
      >
        {{ opt.label }}
      </m3e-option>
    </m3e-select>
  </m3e-form-field>
</template>
