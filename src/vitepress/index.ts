import { useData, useRoute, useRouter, withBase } from 'vitepress'
import {
  computed,
  getCurrentScope,
  onScopeDispose,
  type App,
  type Component,
  type ComputedRef,
  type ObjectPlugin,
} from 'vue'
import {
  AKARI_HERO_BACKDROPS_KEY,
  createHeroBackdropRegistry,
  isExternalUrl,
  isSafeUrl,
  provideUiContext,
  type AkariHeroBackdropRegistry,
  type AkariHostPlugin,
  type AkariMediaMeta,
  type AkariNavigateGuard,
  type AkariVariantMap,
  type ResolvedAkariUiContext,
} from '../core'

export interface VitePressUiBridgeOptions {
  resolveMediaMeta?: (src: string) => AkariMediaMeta | null
  contentSelector?: string
}

export interface VitePressUiPluginOptions {
  components?: Record<string, Component>
  plugins?: AkariHostPlugin[]
  resolveMediaMeta?: (src: string) => AkariMediaMeta | null
  router?: unknown
}

export interface VitePressUiPlugin extends ObjectPlugin {
  readonly heroBackdrops: AkariHeroBackdropRegistry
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

  const guards = new Set<AkariNavigateGuard>()
  let previousHandler: RouteChangeHandler | undefined
  let installed = false

  const wrappedHandler: RouteChangeHandler = async (to: string) => {
    if (previousHandler) {
      const prevResult = await previousHandler(to)
      if (prevResult === false) return false
    }
    for (const guard of Array.from(guards)) {
      const result = await guard(to)
      if (result === false) return false
    }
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
    resolveMediaMeta: options.resolveMediaMeta,
    onBeforeNavigate,
    contentSelector: options.contentSelector,
  }))

  return provideUiContext(context)
}

export function createVitePressUiPlugin(
  options: VitePressUiPluginOptions = {},
): VitePressUiPlugin {
  const heroBackdrops = createHeroBackdropRegistry()

  return {
    heroBackdrops,
    resolveMediaMeta: options.resolveMediaMeta,
    install(app: App) {
      app.provide(AKARI_HERO_BACKDROPS_KEY, heroBackdrops)

      if (options.components) {
        for (const [name, component] of Object.entries(options.components)) {
          app.component(name, component)
        }
      }

      if (options.plugins) {
        for (const plugin of options.plugins) {
          if (plugin.heroBackdrops) {
            for (const [name, component] of Object.entries(plugin.heroBackdrops)) {
              heroBackdrops.register(name, component)
            }
          }
          plugin.setup?.({ app, router: options.router })
        }
      }
    },
  }
}
