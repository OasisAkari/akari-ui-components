import type { Component } from 'vue'
import type { AkariHostPlugin } from '../core'
import SearchDialog from './SearchDialog.vue'
import SearchDock from './SearchDock.vue'
import SearchDockLayer from './SearchDockLayer.vue'
import SearchTrigger from './SearchTrigger.vue'

export interface SearchHostPlugin extends AkariHostPlugin {
  components: {
    SearchDock: Component
    SearchTrigger: Component
  }
}

export function createSearchPlugin(): SearchHostPlugin {
  return {
    name: 'akari-search',
    components: {
      SearchDock,
      SearchTrigger,
    },
    overlays: [SearchDockLayer, SearchDialog],
    setup({ app }) {
      if (!app.component('SearchDock')) {
        app.component('SearchDock', SearchDock)
      }
      if (!app.component('SearchTrigger')) {
        app.component('SearchTrigger', SearchTrigger)
      }
    },
  }
}
