export {
  default as ReviewTool,
  type ReviewToolProps,
  type ReviewToolType,
} from './ReviewTool.vue'
export {
  default as ReviewSettings,
  type ReviewSettingsProps,
} from './ReviewSettings.vue'
export { createReviewPlugin } from './plugin'
export {
  REVIEW_LOCALES,
  getPhrasePunctuation,
  parseQuickPhrases,
  type ReviewMessages,
} from './i18n'
export {
  AKARI_REVIEW_KEY,
  AKARI_REVIEW_OPTIONS_KEY,
  formatReviewExport,
  provideReview,
  useReview,
  type ReviewAnnotation,
  type ReviewApi,
  type ReviewOptions,
} from './useReview'
