export {
  AKARI_GPU_KEY,
  AKARI_HERO_BACKDROPS_KEY,
  AKARI_PIXEL_PREVIEW_CONFIG_KEY,
  AKARI_REFERENCE_DATA_KEY,
  AKARI_UI_CONTEXT_KEY,
  AKARI_UI_MESSAGES_KEY,
  AKARI_UI_VARIANTS_KEY,
} from './symbols'

export {
  isExternalUrl,
  isSafeUrl,
  provideUiContext,
  useUiContext,
  type AkariMediaMeta,
  type AkariNavigateGuard,
  type AkariUiContext,
  type ResolvedAkariUiContext,
} from './context'

export {
  mergeVariantMaps,
  provideUiVariants,
  useUiVariant,
  type AkariVariantMap,
} from './variants'

export {
  formatTemplate,
  normalizeLocaleCode,
  provideUiMessages,
  useComponentI18n,
  type AkariComponentI18n,
  type AkariLocaleBundle,
  type AkariLocaleCode,
  type AkariMessagesOverride,
} from './i18n'

export {
  createHeroBackdropRegistry,
  provideHeroBackdrops,
  registerHeroBackdrop,
  useHeroBackdrops,
  type AkariHeroBackdropRegistry,
  type AkariHostPlugin,
  type AkariHostPluginContext,
} from './plugin'

export {
  nextLayoutFrame,
  whenHostReady,
  type HostReadyOptions,
} from './dom'

export {
  provideGpuTier,
  useGpuTier,
  type AkariGpuState,
} from './gpu'

export {
  configureGpuDetector,
  detectGpuTier,
  getGpuTier,
  hasUsableGpu,
  probeGpuEnvironment,
  resetGpuTierCache,
  type GpuClassifierMatch,
  type GpuClassifierRule,
  type GpuDetectOptions,
  type GpuDetectionResult,
  type GpuProbeSnapshot,
  type GpuTier,
  type GpuTierServiceOptions,
} from '../gpu'
