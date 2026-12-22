import type { ComputedRef, InjectionKey } from 'vue'
import type { ResolvedAkariUiContext } from './context'
import type { AkariGpuState } from './gpu'
import type { AkariMessagesOverride } from './i18n'
import type { AkariHeroBackdropRegistry } from './plugin'
import type { AkariVariantMap } from './variants'

export const AKARI_UI_CONTEXT_KEY: InjectionKey<ComputedRef<ResolvedAkariUiContext>> =
  Symbol.for('akari:ui-context')

export const AKARI_UI_VARIANTS_KEY: InjectionKey<ComputedRef<AkariVariantMap>> =
  Symbol.for('akari:ui-variants')

export const AKARI_UI_MESSAGES_KEY: InjectionKey<ComputedRef<AkariMessagesOverride>> =
  Symbol.for('akari:ui-messages')

export const AKARI_HERO_BACKDROPS_KEY: InjectionKey<AkariHeroBackdropRegistry> =
  Symbol.for('akari:hero-backdrops')

export const AKARI_REFERENCE_DATA_KEY: InjectionKey<unknown> =
  Symbol.for('akari:reference-data')

export const AKARI_PIXEL_PREVIEW_CONFIG_KEY: InjectionKey<unknown> =
  Symbol.for('akari:pixel-preview-config')

export const AKARI_GPU_KEY: InjectionKey<AkariGpuState> =
  Symbol.for('akari:gpu')
