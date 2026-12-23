<script setup lang="ts">
import { useId } from 'vue'

defineProps<{
  modelValue: string
  label: string
  placeholder?: string
  compact?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const id = useId()

function onInput(e: Event): void {
  const target = e.target as HTMLInputElement | null
  if (target) {
    emit('update:modelValue', target.value)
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
    <input :id="id" type="text" :value="modelValue" :placeholder="placeholder" @input="onInput" />
  </m3e-form-field>
</template>
