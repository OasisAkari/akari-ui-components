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
import '@m3e/web/menu'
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
import '@m3e/icons/outlined/article'
import '@m3e/icons/outlined/tag'
import '@m3e/icons/outlined/calendar_today'
import '@m3e/icons/outlined/schedule'
import '@m3e/icons/outlined/attach_file'
import '@m3e/icons/outlined/download'
import '@m3e/icons/outlined/arrow_drop_down'
import '@m3e/icons/outlined/keyboard_arrow_down'
import '@m3e/icons/outlined/more_horiz'
import '@m3e/icons/outlined/chevron_left'
import '@m3e/icons/outlined/chevron_right'
import '@m3e/icons/outlined/campaign'
import '@m3e/icons/outlined/pause'
import '@m3e/icons/outlined/play_arrow'
import '@m3e/icons/outlined/copyright'
import '@m3e/icons/outlined/open_in_new'
import '@m3e/icons/outlined/link'

import { createApp } from 'vue'
import { createUiPlugin } from '../../src/core'
import { createFluidPlugin } from '../../src/fluid'
import '../../src/motion/morph-dialog.css'
import '../../src/motion/state-transition.css'
import '../../src/blog/blog.css'
import '../../src/primitives/lazy-media.css'
import '../../src/primitives/patterns.css'
import '../../src/primitives/energy.css'
import '../../src/primitives/energy-m3e.css'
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
