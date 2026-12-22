import type { AkariHostPlugin } from '../core'
import FluidWall from './FluidWall.vue'
import FluidWallPlayground from './FluidWallPlayground.vue'
import VineSeedControl from './VineSeedControl.vue'

export interface FluidPluginOptions {
  /** Also register FluidWall, FluidWallPlayground, and VineSeedControl globally on the Vue app. */
  globalComponents?: boolean
  /** Name under which FluidWall is registered in `heroBackdrops`. Defaults to `"fluid"`. */
  backdropName?: string
}

export function createFluidPlugin(options: FluidPluginOptions = {}): AkariHostPlugin {
  const backdropName = options.backdropName ?? 'fluid'
  return {
    name: 'akari-fluid',
    heroBackdrops: {
      [backdropName]: FluidWall,
    },
    setup({ app }) {
      if (options.globalComponents) {
        app.component('FluidWall', FluidWall)
        app.component('FluidWallPlayground', FluidWallPlayground)
        app.component('VineSeedControl', VineSeedControl)
      }
    },
  }
}
