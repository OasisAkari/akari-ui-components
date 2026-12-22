import {
  getCurrentInstance,
  inject,
  provide,
  readonly,
  shallowReactive,
  type App,
  type Component,
} from 'vue'
import { AKARI_HERO_BACKDROPS_KEY } from './symbols'

export interface AkariHostPluginContext {
  app: App
  router?: unknown
}

export interface AkariHostPlugin {
  name: string
  setup?: (ctx: AkariHostPluginContext) => void
  overlays?: Component[]
  settingsPanels?: Component[]
  layouts?: Record<string, Component>
  heroBackdrops?: Record<string, Component>
}

export interface AkariHeroBackdropRegistry {
  readonly backdrops: Readonly<Record<string, Component>>
  register: (name: string, component: Component) => () => void
  get: (name: string) => Component | undefined
  has: (name: string) => boolean
  list: () => string[]
}

export function createHeroBackdropRegistry(
  initial?: Record<string, Component>,
): AkariHeroBackdropRegistry {
  const store = shallowReactive<Record<string, Component>>(initial ? { ...initial } : {})
  const readonlyStore = readonly(store) as Readonly<Record<string, Component>>

  function register(name: string, component: Component): () => void {
    store[name] = component
    return () => {
      if (store[name] === component) {
        delete store[name]
      }
    }
  }

  function get(name: string): Component | undefined {
    return store[name]
  }

  function has(name: string): boolean {
    return Object.prototype.hasOwnProperty.call(store, name)
  }

  function list(): string[] {
    return Object.keys(store)
  }

  return {
    backdrops: readonlyStore,
    register,
    get,
    has,
    list,
  }
}

const fallbackBackdropRegistry = createHeroBackdropRegistry()

export function provideHeroBackdrops(
  initial?: Record<string, Component>,
): AkariHeroBackdropRegistry {
  const registry = createHeroBackdropRegistry(initial)
  provide(AKARI_HERO_BACKDROPS_KEY, registry)
  return registry
}

export function useHeroBackdrops(): AkariHeroBackdropRegistry {
  const injected = getCurrentInstance() ? inject(AKARI_HERO_BACKDROPS_KEY, null) : null
  return injected ?? fallbackBackdropRegistry
}

export function registerHeroBackdrop(name: string, component: Component): () => void {
  return useHeroBackdrops().register(name, component)
}
