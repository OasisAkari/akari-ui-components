import type { ComputedRef, InjectionKey } from 'vue'
import type { AkariHostBridgeDefaults, ResolvedAkariUiContext } from './context'
import type { AkariGpuState } from './gpu'
import type { NormalizedAkariMessagesOverride } from './i18n'
import type { AkariHeroBackdropRegistry, AkariHostRegistry } from './plugin'
import type { AkariVariantMap } from './variants'

export const AKARI_UI_CONTEXT_KEY: InjectionKey<ComputedRef<ResolvedAkariUiContext>> =
  Symbol.for('akari:ui-context')

export const AKARI_UI_VARIANTS_KEY: InjectionKey<ComputedRef<AkariVariantMap>> =
  Symbol.for('akari:ui-variants')

export const AKARI_UI_MESSAGES_KEY: InjectionKey<ComputedRef<NormalizedAkariMessagesOverride>> =
  Symbol.for('akari:ui-messages')

export const AKARI_HERO_BACKDROPS_KEY: InjectionKey<AkariHeroBackdropRegistry> =
  Symbol.for('akari:hero-backdrops')

export const AKARI_HOST_REGISTRY_KEY: InjectionKey<AkariHostRegistry> =
  Symbol.for('akari:host-registry')

export const AKARI_HOST_BRIDGE_DEFAULTS_KEY: InjectionKey<AkariHostBridgeDefaults> =
  Symbol.for('akari:host-bridge-defaults')

export const AKARI_GPU_KEY: InjectionKey<AkariGpuState> =
  Symbol.for('akari:gpu')
