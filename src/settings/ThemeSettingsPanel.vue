<script lang="ts">
import type { AkariThemeSettings, SettingsSectionKey } from './constants'

export interface ThemeSettingsPanelProps {
  modelValue: AkariThemeSettings
  sections?: readonly SettingsSectionKey[]
  labels?: Partial<Record<SettingsSectionKey, string>>
  idPrefix?: string
  surface?: 'default' | 'luminous'
}
</script>

<script setup lang="ts">
import '@m3e/web/heading'
import '@m3e/web/chips'
import '@m3e/web/segmented-button'
import '@m3e/web/icon'
import '@m3e/icons/outlined/translate'
import '@m3e/icons/outlined/format_textdirection_l_to_r'
import '@m3e/icons/outlined/format_textdirection_r_to_l'

import { computed, nextTick } from 'vue'
import { useComponentI18n, useUiVariant } from '../core'
import {
  CONTRAST_OPTIONS,
  CONTRAST_VALUES,
  DIRECTION_OPTIONS,
  DIRECTION_VALUES,
  MOTION_OPTIONS,
  MOTION_VALUES,
  SECTION_LABEL_MESSAGES,
  SETTINGS_SECTION_KEYS,
  TEXT_SIZE_OPTIONS,
  TEXT_SIZE_VALUES,
  VARIANT_OPTIONS,
  VARIANT_VALUES,
} from './constants'
import { SETTINGS_LOCALES } from './i18n'
import { normalizeSettings } from './settings'
import ThemeSettingsSection from './ThemeSettingsSection.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<ThemeSettingsPanelProps>(), {
  sections: () => SETTINGS_SECTION_KEYS,
  labels: undefined,
  idPrefix: 'akari-settings',
})

const emit = defineEmits<{
  'update:modelValue': [settings: AkariThemeSettings]
  change: [key: keyof AkariThemeSettings, value: AkariThemeSettings[keyof AkariThemeSettings]]
}>()

const SURFACE_OPTIONS = ['default', 'luminous'] as const

const { t } = useComponentI18n('settings', SETTINGS_LOCALES)
const resolvedVariant = useUiVariant(
  'ThemeSettingsPanel',
  {
    get surface() {
      return props.surface
    },
  },
  { surface: 'default' },
  { surface: SURFACE_OPTIONS },
)

const headingIds = computed<Record<SettingsSectionKey, string>>(() => ({
  color: `${props.idPrefix}-color`,
  variant: `${props.idPrefix}-variant`,
  contrast: `${props.idPrefix}-contrast`,
  motion: `${props.idPrefix}-motion`,
  direction: `${props.idPrefix}-direction`,
  textSize: `${props.idPrefix}-text-size`,
}))

function sectionLabel(section: SettingsSectionKey): string {
  return props.labels?.[section] ?? t(SECTION_LABEL_MESSAGES[section])
}

interface ValueControl extends EventTarget {
  value?: string | readonly string[] | null
}

interface SelectableChip extends HTMLElement {
  selected: boolean
  value: string
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

// Selection is bound with `.prop` throughout. Bound as attributes, Vue writes
// `checked="false"` on segments m3e has not upgraded yet, which Lit then
// reads as checked; the single-select group keeps the first of them, so the
// panel showed the first option instead of the stored setting.

function stringValue(event: Event): string | undefined {
  const control = event.currentTarget as ValueControl | null
  const value = control?.value
  return typeof value === 'string' ? value : undefined
}

function oneOf<T extends string>(values: readonly T[], value: string | undefined): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
}

function emitSetting<K extends keyof AkariThemeSettings>(
  key: K,
  value: AkariThemeSettings[K],
): void {
  const next = normalizeSettings({ ...props.modelValue, [key]: value }, props.modelValue)
  emit('update:modelValue', next)
  emit('change', key, next[key])
}

function onColorChange(event: Event): void {
  const value = (event.currentTarget as HTMLInputElement | null)?.value
  if (value && HEX_COLOR.test(value)) {
    emitSetting('color', value.toLowerCase())
  }
}

function syncVariantChips(chipSet: HTMLElement | null): void {
  if (!chipSet) return
  chipSet.querySelectorAll<SelectableChip>('m3e-filter-chip').forEach((chip) => {
    chip.selected = chip.value === props.modelValue.variant
  })
}

function onVariantChange(event: Event): void {
  const chipSet = event.currentTarget as HTMLElement | null
  const value = stringValue(event)

  if (oneOf(VARIANT_VALUES, value)) {
    emitSetting('variant', value)
    return
  }

  // A single-select filter chip set can be left empty when the active chip is
  // clicked again. Restore the chip matching the current setting.
  void nextTick(() => syncVariantChips(chipSet))
}

function onContrastChange(event: Event): void {
  const value = stringValue(event)
  if (oneOf(CONTRAST_VALUES, value)) {
    emitSetting('contrast', value)
  }
}

function onMotionChange(event: Event): void {
  const value = stringValue(event)
  if (oneOf(MOTION_VALUES, value)) {
    emitSetting('motion', value)
  }
}

function onDirectionChange(event: Event): void {
  const value = stringValue(event)
  if (oneOf(DIRECTION_VALUES, value)) {
    emitSetting('direction', value)
  }
}

function onTextSizeChange(event: Event): void {
  const value = stringValue(event)
  if (oneOf(TEXT_SIZE_VALUES, value)) {
    emitSetting('textSize', value)
  }
}
</script>

<template>
  <div
    v-bind="$attrs"
    class="akari-settings"
    :data-surface="resolvedVariant.surface"
    :data-akari-energy="resolvedVariant.surface === 'luminous' ? '' : undefined"
    :data-akari-energy-m3e="resolvedVariant.surface === 'luminous' ? '' : undefined"
  >
    <template v-for="section in sections" :key="section">
      <ThemeSettingsSection
        v-if="section === 'color'"
        :id="headingIds.color"
        :label="sectionLabel('color')"
      >
        <input
          class="akari-settings__color"
          type="color"
          :value="modelValue.color"
          :aria-labelledby="headingIds.color"
          @change="onColorChange"
        />
      </ThemeSettingsSection>

      <ThemeSettingsSection
        v-else-if="section === 'variant'"
        :id="headingIds.variant"
        :label="sectionLabel('variant')"
      >
        <m3e-filter-chip-set :aria-labelledby="headingIds.variant" @change="onVariantChange">
          <m3e-filter-chip
            v-for="option in VARIANT_OPTIONS"
            :key="option.value"
            :selected.prop="modelValue.variant === option.value"
            :value="option.value"
            >{{ option.label }}</m3e-filter-chip
          >
        </m3e-filter-chip-set>
      </ThemeSettingsSection>

      <ThemeSettingsSection
        v-else-if="section === 'contrast'"
        :id="headingIds.contrast"
        :label="sectionLabel('contrast')"
      >
        <m3e-segmented-button :aria-labelledby="headingIds.contrast" @change="onContrastChange">
          <m3e-button-segment
            v-for="option in CONTRAST_OPTIONS"
            :key="option.value"
            :checked.prop="modelValue.contrast === option.value"
            :value="option.value"
            >{{ t(option.message) }}</m3e-button-segment
          >
        </m3e-segmented-button>
      </ThemeSettingsSection>

      <ThemeSettingsSection
        v-else-if="section === 'motion'"
        :id="headingIds.motion"
        :label="sectionLabel('motion')"
      >
        <m3e-segmented-button :aria-labelledby="headingIds.motion" @change="onMotionChange">
          <m3e-button-segment
            v-for="option in MOTION_OPTIONS"
            :key="option.value"
            :checked.prop="modelValue.motion === option.value"
            :value="option.value"
            >{{ t(option.message) }}</m3e-button-segment
          >
        </m3e-segmented-button>
      </ThemeSettingsSection>

      <ThemeSettingsSection
        v-else-if="section === 'direction'"
        :id="headingIds.direction"
        :label="sectionLabel('direction')"
      >
        <m3e-segmented-button :aria-labelledby="headingIds.direction" @change="onDirectionChange">
          <m3e-button-segment
            v-for="option in DIRECTION_OPTIONS"
            :key="option.value"
            :checked.prop="modelValue.direction === option.value"
            :value="option.value"
            ><m3e-icon slot="icon" :name.attr="option.icon"></m3e-icon
            >{{ t(option.message) }}</m3e-button-segment
          >
        </m3e-segmented-button>
      </ThemeSettingsSection>

      <ThemeSettingsSection
        v-else-if="section === 'textSize'"
        :id="headingIds.textSize"
        :label="sectionLabel('textSize')"
      >
        <m3e-segmented-button :aria-labelledby="headingIds.textSize" @change="onTextSizeChange">
          <m3e-button-segment
            v-for="option in TEXT_SIZE_OPTIONS"
            :key="option.value"
            :checked.prop="modelValue.textSize === option.value"
            :value="option.value"
            >{{ option.label }}</m3e-button-segment
          >
        </m3e-segmented-button>
      </ThemeSettingsSection>
    </template>
  </div>
</template>
