export {
  AKARI_GPU_KEY,
  AKARI_HERO_BACKDROPS_KEY,
  AKARI_HOST_BRIDGE_DEFAULTS_KEY,
  AKARI_HOST_REGISTRY_KEY,
  AKARI_UI_CONTEXT_KEY,
  AKARI_UI_MESSAGES_KEY,
  AKARI_UI_VARIANTS_KEY,
} from './symbols'

export {
  isExternalUrl,
  isSafeUrl,
  provideUiContext,
  useUiContext,
  type AkariHostBridgeDefaults,
  type AkariMediaMeta,
  type AkariNavigateGuard,
  type AkariUiContext,
  type ResolvedAkariUiContext,
} from './context'

export {
  mergeVariantMaps,
  provideUiVariants,
  useUiVariant,
  type AkariComponentVariants,
  type AkariVariantMap,
} from './variants'

export {
  formatTemplate,
  mergeNormalizedOverrides,
  normalizeLocaleCode,
  normalizeLocaleTag,
  normalizeMessagesInput,
  provideUiMessages,
  useComponentI18n,
  type AkariComponentI18n,
  type AkariLocaleBundle,
  type AkariLocaleCode,
  type AkariLocaleMessagesMap,
  type AkariLocaleTag,
  type AkariMessagesOverride,
  type AkariNamespaceMessages,
  type NormalizedAkariMessagesOverride,
} from './i18n'

export {
  formatInlineSegments,
  parseInlineCode,
  parseInlineNodes,
  splitInlineParagraphs,
  type InlineImageNode,
  type InlineLinkNode,
  type InlineNode,
  type InlineTextSegment,
  type ParseInlineOptions,
  type RichInlineNode,
} from './inlineFormat'

export {
  createHeroBackdropRegistry,
  createHostRegistry,
  createUiPlugin,
  provideHeroBackdrops,
  provideHostRegistry,
  registerHeroBackdrop,
  useHeroBackdrops,
  useHostLayouts,
  useHostOverlays,
  useHostRegistry,
  useHostSettingsPanels,
  type AkariHeroBackdropRegistry,
  type AkariHostPlugin,
  type AkariHostPluginContext,
  type AkariHostRegistry,
  type AkariUiPlugin,
  type AkariUiPluginOptions,
} from './plugin'

export {
  createNavigationGuardRegistry,
  type AkariNavigationGuardRegistry,
} from './navigation'

export {
  acquireScrollLock,
  nextLayoutFrame,
  whenHostReady,
  type HostReadyOptions,
} from './dom'

export {
  provideGpuTier,
  useGpuTier,
  type AkariGpuState,
  type GpuDetectionResult,
  type GpuTier,
  type GpuTierServiceOptions,
} from './gpu'

export { useMediaQuery } from './useMediaQuery'
export { useScrolledUnder } from './useScrolledUnder'
export { useTabScroll, type UseTabScrollOptions } from './useTabScroll'
