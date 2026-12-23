import type { SettingsMessages } from './i18n'

export type AkariThemeVariant =
  | 'tonal-spot'
  | 'vibrant'
  | 'fidelity'
  | 'expressive'
  | 'monochrome'
  | 'neutral'
  | 'rainbow'
  | 'fruit-salad'

/**
 * Appearance: light, dark, the system's preference (`auto`, which falls back
 * to the time of day when the system cannot say), or the time of day.
 */
export type AkariColorScheme = 'light' | 'dark' | 'auto' | 'time'
export type AkariContrastLevel = 'standard' | 'medium' | 'high'
export type AkariMotionScheme = 'standard' | 'expressive'
/** Text direction: the page language's own (`auto`), or forced one way. */
export type AkariDirection = 'auto' | 'ltr' | 'rtl'
export type AkariTextSize = '16px' | '24px' | '32px'

export type SettingsSectionKey =
  | 'color'
  | 'variant'
  | 'contrast'
  | 'motion'
  | 'direction'
  | 'textSize'

export interface AkariThemeSettings {
  color: string
  variant: AkariThemeVariant
  scheme: AkariColorScheme
  contrast: AkariContrastLevel
  motion: AkariMotionScheme
  direction: AkariDirection
  textSize: AkariTextSize
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

// Appearance typically has a toggle button of its own and is not a section of the panel.
export const SETTINGS_SECTION_KEYS: SettingsSectionKey[] = [
  'color',
  'variant',
  'contrast',
  'motion',
  'direction',
  'textSize',
]

/** Message key holding the default heading of each settings section. */
export const SECTION_LABEL_MESSAGES: Record<SettingsSectionKey, keyof SettingsMessages & string> = {
  color: 'color',
  variant: 'variant',
  contrast: 'contrast',
  motion: 'motion',
  direction: 'direction',
  textSize: 'textSize',
}

export const DEFAULT_SETTINGS: AkariThemeSettings = {
  color: '#6750a4',
  variant: 'tonal-spot',
  scheme: 'auto',
  contrast: 'standard',
  motion: 'expressive',
  direction: 'auto',
  textSize: '16px',
}

export const VARIANT_VALUES: AkariThemeVariant[] = [
  'tonal-spot',
  'vibrant',
  'fidelity',
  'expressive',
  'monochrome',
  'neutral',
  'rainbow',
  'fruit-salad',
]

export const VARIANT_OPTIONS: ReadonlyArray<{
  value: AkariThemeVariant
  label: string
}> = [
  { value: 'tonal-spot', label: 'Tonal Spot' },
  { value: 'vibrant', label: 'Vibrant' },
  { value: 'fidelity', label: 'Fidelity' },
  { value: 'expressive', label: 'Expressive' },
  { value: 'monochrome', label: 'Monochrome' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'rainbow', label: 'Rainbow' },
  { value: 'fruit-salad', label: 'Fruit Salad' },
]

export const SCHEME_VALUES: AkariColorScheme[] = ['light', 'auto', 'dark', 'time']

/** Name and icon of each appearance mode, for the appearance button. */
export const SCHEME_OPTIONS: Readonly<
  Record<AkariColorScheme, { message: keyof SettingsMessages & string; icon: string }>
> = {
  auto: { message: 'schemeAuto', icon: 'brightness_auto' },
  light: { message: 'schemeLight', icon: 'light_mode' },
  dark: { message: 'schemeDark', icon: 'dark_mode' },
  time: { message: 'schemeTime', icon: 'schedule' },
}

export const CONTRAST_VALUES: AkariContrastLevel[] = ['standard', 'medium', 'high']

export const CONTRAST_OPTIONS: ReadonlyArray<{
  value: AkariContrastLevel
  message: keyof SettingsMessages & string
}> = [
  { value: 'standard', message: 'contrastStandard' },
  { value: 'medium', message: 'contrastMedium' },
  { value: 'high', message: 'contrastHigh' },
]

export const MOTION_VALUES: AkariMotionScheme[] = ['standard', 'expressive']

export const MOTION_OPTIONS: ReadonlyArray<{
  value: AkariMotionScheme
  message: keyof SettingsMessages & string
}> = [
  { value: 'standard', message: 'motionStandard' },
  { value: 'expressive', message: 'motionExpressive' },
]

export const DIRECTION_VALUES: AkariDirection[] = ['auto', 'ltr', 'rtl']

export const DIRECTION_OPTIONS: ReadonlyArray<{
  value: AkariDirection
  message: keyof SettingsMessages & string
  icon: string
}> = [
  {
    value: 'auto',
    message: 'directionAuto',
    icon: 'translate',
  },
  {
    value: 'ltr',
    message: 'directionLtr',
    icon: 'format_textdirection_l_to_r',
  },
  {
    value: 'rtl',
    message: 'directionRtl',
    icon: 'format_textdirection_r_to_l',
  },
]

export const TEXT_SIZE_VALUES: AkariTextSize[] = ['16px', '24px', '32px']

export const TEXT_SIZE_OPTIONS: ReadonlyArray<{
  value: AkariTextSize
  label: string
}> = [
  { value: '16px', label: '100%' },
  { value: '24px', label: '150%' },
  { value: '32px', label: '200%' },
]
