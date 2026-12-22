import type { AkariHostPlugin } from '../core'

export { default as FluidWall } from './FluidWall.vue'
export { default as FluidWallPlayground } from './FluidWallPlayground.vue'
export { default as VineSeedControl } from './VineSeedControl.vue'
export { createFluidPlugin, type FluidPluginOptions } from './plugin'
export { FLUID_DEMO_LOCALES, type FluidDemoMessages } from './i18n'
export * from './fluid'
export * from './fluid-playground'
export * from './vineMeta'
export * from './env'

export type FluidWallType = 'interactive' | 'ambient' | 'static'
export type { AkariHostPlugin }
