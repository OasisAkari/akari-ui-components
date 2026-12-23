<script lang="ts">
export interface ThemeSettingsSectionProps {
  id: string
  label: string
}
</script>

<script setup lang="ts">
import '@m3e/web/heading'

defineProps<ThemeSettingsSectionProps>()
</script>

<template>
  <section class="akari-settings__section">
    <m3e-heading :id="id" variant="label" size="large">{{ label }}</m3e-heading>
    <slot />
  </section>
</template>
