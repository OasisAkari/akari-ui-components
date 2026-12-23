import { useData, useRoute, useRouter, withBase } from 'vitepress'
import {
  computed,
  getCurrentInstance,
  getCurrentScope,
  inject,
  onScopeDispose,
  type App,
  type Component,
  type ComputedRef,
  type ObjectPlugin,
} from 'vue'
import {
  AKARI_HERO_BACKDROPS_KEY,
  AKARI_HOST_BRIDGE_DEFAULTS_KEY,
  AKARI_HOST_REGISTRY_KEY,
  createHostRegistry,
  isExternalUrl,
  isSafeUrl,
  provideUiContext,
  type AkariHeroBackdropRegistry,
  type AkariHostPlugin,
  type AkariHostRegistry,
  type AkariMediaMeta,
  type AkariNavigateGuard,
  type AkariVariantMap,
  type HostReadyOptions,
  type ResolvedAkariUiContext,
} from '../core'

export interface VitePressUiBridgeOptions {
  resolveMediaMeta?: (src: string) => AkariMediaMeta | null
  contentSelector?: string
  teleportTarget?: string
  hostReady?: HostReadyOptions
}

export interface VitePressUiPluginOptions {
  components?: Record<string, Component>
  plugins?: AkariHostPlugin[]
  resolveMediaMeta?: (src: string) => AkariMediaMeta | null
  contentSelector?: string
  teleportTarget?: string
  hostReady?: HostReadyOptions
  router?: unknown
}

export interface VitePressUiPlugin extends ObjectPlugin {
  readonly registry: AkariHostRegistry
  readonly heroBackdrops: AkariHeroBackdropRegistry
  readonly overlays: readonly Component[]
  readonly settingsPanels: readonly Component[]
  readonly layouts: Readonly<Record<string, Component>>
  readonly resolveMediaMeta?: (src: string) => AkariMediaMeta | null
  install(app: App): void
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function extractPageVariants(frontmatter: Record<string, unknown>): AkariVariantMap {
  const raw = frontmatter.variants
  if (!isPlainRecord(raw)) return {}
  const result: AkariVariantMap = {}
  for (const [componentName, entry] of Object.entries(raw)) {
    if (isPlainRecord(entry)) {
      result[componentName] = entry
    }
  }
  return result
}

type RouteChangeHandler = (to: string) => boolean | void | PromiseLike<boolean | void>

export function provideVitePressUiBridge(
  options: VitePressUiBridgeOptions = {},
): ComputedRef<ResolvedAkariUiContext> {
  const { lang, site, title, page, frontmatter } = useData()
  const route = useRoute()
  const router = useRouter()
  const bridgeDefaults = getCurrentInstance() ? inject(AKARI_HOST_BRIDGE_DEFAULTS_KEY, null) : null

  const guards = new Set<AkariNavigateGuard>()
  let previousHandler: RouteChangeHandler | undefined
  let installed = false

  const wrappedHandler: RouteChangeHandler = async (to: string) => {
    if (previousHandler) {
      const prevResult = await previousHandler(to)
      if (prevResult === false) return false
    }
    if (guards.size === 0) return undefined
    const results = await Promise.all(Array.from(guards, (guard) => guard(to)))
    if (results.some((result) => result === false)) return false
    return undefined
  }

  function restoreHandler(): void {
    if (!installed) return
    if (router.onBeforeRouteChange === wrappedHandler) {
      router.onBeforeRouteChange = previousHandler
    }
    previousHandler = undefined
    installed = false
  }

  function onBeforeNavigate(guard: AkariNavigateGuard): () => void {
    if (!installed) {
      previousHandler = router.onBeforeRouteChange
      router.onBeforeRouteChange = wrappedHandler
      installed = true
    }
    guards.add(guard)
    return () => {
      guards.delete(guard)
      if (guards.size === 0) {
        restoreHandler()
      }
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      guards.clear()
      restoreHandler()
    })
  }

  const context = computed(() => ({
    lang: lang.value,
    base: site.value.base || '/',
    pagePath: route.path,
    pageTitle: title.value || page.value.title || '',
    pageVariants: extractPageVariants(frontmatter.value),
    resolveUrl: (href: string) => {
      if (
        !href ||
        isExternalUrl(href) ||
        !isSafeUrl(href) ||
        href.startsWith('#') ||
        href.startsWith('?') ||
        href.startsWith('./') ||
        href.startsWith('../')
      ) {
        return href
      }
      return withBase(href)
    },
    resolveMediaMeta: options.resolveMediaMeta ?? bridgeDefaults?.resolveMediaMeta,
    onBeforeNavigate,
    contentSelector: options.contentSelector ?? bridgeDefaults?.contentSelector ?? '.vp-doc',
    teleportTarget: options.teleportTarget ?? bridgeDefaults?.teleportTarget ?? 'body',
    hostReady: options.hostReady ?? bridgeDefaults?.hostReady,
  }))

  return provideUiContext(context)
}

export function createVitePressUiPlugin(
  options: VitePressUiPluginOptions = {},
): VitePressUiPlugin {
  const registry = createHostRegistry()

  // Register static plugin contributions eagerly so plugin.* fields are readable before install().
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
    resolveMediaMeta: options.resolveMediaMeta,
    install(app: App) {
      app.provide(AKARI_HOST_REGISTRY_KEY, registry)
      app.provide(AKARI_HERO_BACKDROPS_KEY, registry.heroBackdrops)
      app.provide(AKARI_HOST_BRIDGE_DEFAULTS_KEY, {
        resolveMediaMeta: options.resolveMediaMeta,
        contentSelector: options.contentSelector ?? '.vp-doc',
        teleportTarget: options.teleportTarget ?? 'body',
        hostReady: options.hostReady,
      })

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
