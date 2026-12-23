import '@m3e/web/theme'
import '@m3e/web/icon'
import '@m3e/web/button'
import '@m3e/web/icon-button'
import '@m3e/web/segmented-button'
import '@m3e/web/switch'
import '@m3e/web/chips'
import '@m3e/web/select'
import '@m3e/web/option'
import '@m3e/web/form-field'
import '@m3e/web/slider'
import '@m3e/web/divider'
import '@m3e/web/card'
import '@m3e/web/nav-menu'
import '@m3e/web/tooltip'

import '@m3e/icons/outlined/settings'
import '@m3e/icons/outlined/palette'
import '@m3e/icons/outlined/dark_mode'
import '@m3e/icons/outlined/light_mode'
import '@m3e/icons/outlined/public'
import '@m3e/icons/outlined/shield'
import '@m3e/icons/outlined/code'
import '@m3e/icons/outlined/layers'
import '@m3e/icons/outlined/widgets'
import '@m3e/icons/outlined/rate_review'
import '@m3e/icons/outlined/close'
import '@m3e/icons/outlined/menu'
import '@m3e/icons/outlined/refresh'
import '@m3e/icons/outlined/bolt'
import '@m3e/icons/outlined/tune'
import '@m3e/icons/outlined/info'
import '@m3e/icons/outlined/check'
import '@m3e/icons/outlined/visibility'
import '@m3e/icons/outlined/search'
import '@m3e/icons/outlined/animation'
import '@m3e/icons/outlined/auto_stories'

import { createApp } from 'vue'
import { createUiPlugin } from '../../src/core'
import { createFluidPlugin } from '../../src/fluid'
import '../../src/motion/morph-dialog.css'
import '../../src/primitives/lazy-media.css'
import '../../src/primitives/patterns.css'
import { createReviewPlugin } from '../../src/review'
import { createSearchPlugin } from '../../src/search'
import '../../src/settings/settings.css'
import App from './App.vue'
import './styles.css'

const app = createApp(App)

app.use(
  createUiPlugin({
    defaults: {
      contentSelector: '#workbench-content',
      teleportTarget: 'body',
    },
    plugins: [
      createFluidPlugin(),
      createReviewPlugin({
        contentSelector: '#workbench-content',
      }),
      createSearchPlugin(),
    ],
  }),
)

app.mount('#app')
