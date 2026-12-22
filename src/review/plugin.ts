import type { AkariHostPlugin } from '../core'
import ReviewSettings from './ReviewSettings.vue'
import ReviewTool from './ReviewTool.vue'
import { AKARI_REVIEW_OPTIONS_KEY, type ReviewOptions } from './useReview'

export function createReviewPlugin(options?: ReviewOptions): AkariHostPlugin {
  return {
    name: 'akari-review',
    setup({ app }) {
      if (options) {
        app.provide(AKARI_REVIEW_OPTIONS_KEY, options)
      }
    },
    overlays: [ReviewTool],
    settingsPanels: [ReviewSettings],
  }
}
