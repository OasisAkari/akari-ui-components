import {
  computed,
  getCurrentInstance,
  inject,
  provide,
  shallowReactive,
  shallowReadonly,
  toValue,
  type App,
  type Component,
  type ComputedRef,
  type MaybeRefOrGetter,
  type ObjectPlugin,
} from 'vue'
import type { AkariHostBridgeDefaults } from './context'
import {
  mergeNormalizedOverrides,
  normalizeMessagesInput,
  type AkariMessagesOverride,
} from './i18n'
import {
  AKARI_HERO_BACKDROPS_KEY,
  AKARI_HOST_BRIDGE_DEFAULTS_KEY,
  AKARI_HOST_REGISTRY_KEY,
  AKARI_UI_MESSAGES_KEY,
  AKARI_UI_VARIANTS_KEY,
} from './symbols'
import { mergeVariantMaps, type AkariVariantMap } from './variants'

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

export interface AkariHostRegistry {
  readonly heroBackdrops: AkariHeroBackdropRegistry
  readonly overlays: readonly Component[]
  readonly settingsPanels: readonly Component[]
  readonly layouts: Readonly<Record<string, Component>>
  registerHeroBackdrop: (name: string, component: Component) => () => void
  registerOverlay: (component: Component) => () => void
  registerSettingsPanel: (component: Component) => () => void
  registerLayout: (name: string, component: Component) => () => void
  applyPlugin: (plugin: AkariHostPlugin, ctx?: AkariHostPluginContext) => void
}

export function createHeroBackdropRegistry(
  initial?: Record<string, Component>,
): AkariHeroBackdropRegistry {
  const store = shallowReactive<Record<string, Component>>(initial ? { ...initial } : {})
  const readonlyStore = shallowReadonly(store) as Readonly<Record<string, Component>>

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

export function createHostRegistry(): AkariHostRegistry {
  const heroBackdrops = createHeroBackdropRegistry()
  const overlayList = shallowReactive<Component[]>([])
  const settingsPanelList = shallowReactive<Component[]>([])
  const layoutMap = shallowReactive<Record<string, Component>>({})

  const readonlyOverlays = shallowReadonly(overlayList) as readonly Component[]
  const readonlySettingsPanels = shallowReadonly(settingsPanelList) as readonly Component[]
  const readonlyLayouts = shallowReadonly(layoutMap) as Readonly<Record<string, Component>>

  function registerOverlay(component: Component): () => void {
    if (!overlayList.includes(component)) {
      overlayList.push(component)
    }
    return () => {
      const idx = overlayList.indexOf(component)
      if (idx !== -1) {
        overlayList.splice(idx, 1)
      }
    }
  }

  function registerSettingsPanel(component: Component): () => void {
    if (!settingsPanelList.includes(component)) {
      settingsPanelList.push(component)
    }
    return () => {
      const idx = settingsPanelList.indexOf(component)
      if (idx !== -1) {
        settingsPanelList.splice(idx, 1)
      }
    }
  }

  function registerLayout(name: string, component: Component): () => void {
    layoutMap[name] = component
    return () => {
      if (layoutMap[name] === component) {
        delete layoutMap[name]
      }
    }
  }

  function applyPlugin(plugin: AkariHostPlugin, ctx?: AkariHostPluginContext): void {
    if (plugin.heroBackdrops) {
      for (const [name, component] of Object.entries(plugin.heroBackdrops)) {
        heroBackdrops.register(name, component)
      }
    }
    if (plugin.overlays) {
      for (const component of plugin.overlays) {
        registerOverlay(component)
      }
    }
    if (plugin.settingsPanels) {
      for (const component of plugin.settingsPanels) {
        registerSettingsPanel(component)
      }
    }
    if (plugin.layouts) {
      for (const [name, component] of Object.entries(plugin.layouts)) {
        registerLayout(name, component)
      }
    }
    if (ctx) {
      plugin.setup?.(ctx)
    }
  }

  return {
    heroBackdrops,
    overlays: readonlyOverlays,
    settingsPanels: readonlySettingsPanels,
    layouts: readonlyLayouts,
    registerHeroBackdrop: heroBackdrops.register,
    registerOverlay,
    registerSettingsPanel,
    registerLayout,
    applyPlugin,
  }
}

const appRegistryMap = new WeakMap<App, AkariHostRegistry>()

function getAppScopedRegistry(app: App): AkariHostRegistry {
  let registry = appRegistryMap.get(app)
  if (!registry) {
    registry = createHostRegistry()
    appRegistryMap.set(app, registry)
  }
  return registry
}

export function provideHostRegistry(registry?: AkariHostRegistry): AkariHostRegistry {
  const active = registry ?? createHostRegistry()
  provide(AKARI_HOST_REGISTRY_KEY, active)
  provide(AKARI_HERO_BACKDROPS_KEY, active.heroBackdrops)
  return active
}

export function useHostRegistry(): AkariHostRegistry {
  const instance = getCurrentInstance()
  if (instance) {
    const injected = inject(AKARI_HOST_REGISTRY_KEY, null)
    if (injected) return injected
    return getAppScopedRegistry(instance.appContext.app)
  }
  return createHostRegistry()
}

export function provideHeroBackdrops(
  initial?: Record<string, Component>,
): AkariHeroBackdropRegistry {
  const registry = createHeroBackdropRegistry(initial)
  provide(AKARI_HERO_BACKDROPS_KEY, registry)
  return registry
}

export function useHeroBackdrops(): AkariHeroBackdropRegistry {
  const instance = getCurrentInstance()
  if (instance) {
    const injected = inject(AKARI_HERO_BACKDROPS_KEY, null)
    if (injected) return injected
    return useHostRegistry().heroBackdrops
  }
  return createHeroBackdropRegistry()
}

export function registerHeroBackdrop(name: string, component: Component): () => void {
  return useHeroBackdrops().register(name, component)
}

export function useHostOverlays(): ComputedRef<readonly Component[]> {
  const registry = useHostRegistry()
  return computed(() => registry.overlays)
}

export function useHostSettingsPanels(): ComputedRef<readonly Component[]> {
  const registry = useHostRegistry()
  return computed(() => registry.settingsPanels)
}

export function useHostLayouts(): ComputedRef<Readonly<Record<string, Component>>> {
  const registry = useHostRegistry()
  return computed(() => registry.layouts)
}

export interface AkariUiPluginOptions {
  components?: Record<string, Component>
  plugins?: AkariHostPlugin[]
  variants?: AkariVariantMap | MaybeRefOrGetter<AkariVariantMap>
  messages?: AkariMessagesOverride | MaybeRefOrGetter<AkariMessagesOverride>
  defaults?: AkariHostBridgeDefaults
  router?: unknown
}

export interface AkariUiPlugin extends ObjectPlugin {
  readonly registry: AkariHostRegistry
  readonly heroBackdrops: AkariHeroBackdropRegistry
  readonly overlays: readonly Component[]
  readonly settingsPanels: readonly Component[]
  readonly layouts: Readonly<Record<string, Component>>
  install(app: App): void
}

/**
 * Framework-agnostic Vue 3 plugin that installs an isolated host registry,
 * registers optional global components/plugins, and provides default variants,
 * messages, and host bridge defaults.
 */
export function createUiPlugin(options: AkariUiPluginOptions = {}): AkariUiPlugin {
  const registry = createHostRegistry()

  if (options.plugins) {
    for (const plugin of options.plugins) {
      registry.applyPlugin(plugin)
    }
  }

  return {
    registry,
    heroBackdrops: registry.heroBackdrops,
    overlays: registry.overlays,
    settingsPanels: registry.settingsPanels,
    layouts: registry.layouts,
    install(app: App) {
      app.provide(AKARI_HOST_REGISTRY_KEY, registry)
      app.provide(AKARI_HERO_BACKDROPS_KEY, registry.heroBackdrops)

      if (options.defaults) {
        app.provide(AKARI_HOST_BRIDGE_DEFAULTS_KEY, options.defaults)
      }

      if (options.variants) {
        const variants = options.variants
        app.provide(
          AKARI_UI_VARIANTS_KEY,
          computed(() => mergeVariantMaps(undefined, toValue(variants))),
        )
      }

      if (options.messages) {
        const messages = options.messages
        app.provide(
          AKARI_UI_MESSAGES_KEY,
          computed(() => mergeNormalizedOverrides(undefined, normalizeMessagesInput(toValue(messages)))),
        )
      }

      if (options.components) {
        for (const [name, component] of Object.entries(options.components)) {
          app.component(name, component)
        }
      }

      if (options.plugins) {
        for (const plugin of options.plugins) {
          plugin.setup?.({ app, router: options.router })
        }
      }
    },
  }
}
