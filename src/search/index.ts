export { default as SearchTrigger } from './SearchTrigger.vue'
export { default as SearchDock } from './SearchDock.vue'
export { default as SearchDockField } from './SearchDockField.vue'
export { default as SearchDockLayer } from './SearchDockLayer.vue'
export {
  default as SearchDialog,
  type SearchDialogProps,
} from './SearchDialog.vue'

export { AKARI_SEARCH_KEY, AKARI_SEARCH_DOCK_KEY } from './symbols'
export { provideSearch, useSearch, useOptionalSearch } from './useSearch'
export {
  provideSearchDock,
  useSearchDock,
  useOptionalSearchDock,
} from './useSearchDock'
export {
  splitHighlight,
  type HighlightPart,
} from './highlight'
export {
  SEARCH_DOCK_BOX,
  SEARCH_DOCK_VARIANTS,
  SEARCH_DOCK_ALIGNS,
  SEARCH_DOCK_ANCHOR_NAME,
  SEARCH_DOCK_ANCHOR_ATTR,
  SEARCH_DOCK_ANCHORED_ATTR,
  normalizeSearchDockAnchor,
  searchDockSize,
  supportsSearchDockAnchor,
  resetSearchDockAnchorSupport,
  searchDockHasRoom,
  type SearchDockBounds,
  type SearchDockArea,
} from './dock'
export {
  SEARCH_LOCALES,
  pluralCategory,
  splitMessageTemplate,
  type SearchMessages,
} from './i18n'
export { createSearchPlugin, type SearchHostPlugin } from './plugin'
export type {
  AkariSearchResult,
  AkariSearchTriggerRole,
  SearchDialogType,
  SearchDialogMobileLayout,
  AkariSearchDockVariant,
  AkariSearchDockAlign,
  AkariSearchDockHomeAlign,
  AkariSearchDockAnchorOptions,
  ResolvedAkariSearchDockAnchorOptions,
  SearchExecuteContext,
  SearchExecuteFn,
  SearchProviderOptions,
  AkariSearchApi,
  SearchDockProviderOptions,
  AkariSearchDockApi,
} from './types'
